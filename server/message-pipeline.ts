// Unified inbound pipeline for channels beyond the WhatsApp session:
// Telegram customers, Facebook Messenger and Instagram Direct.
//
//   receive → dedupe → contact → block check → blocked words → handoff check
//           → bot settings → workflow → keyword rules / AI / welcome → save → reply
//
// Every external effect goes through PipelineDeps so the whole flow is testable.
import { channelInfo, channelRecipientId, contactKey } from "@shared/channels";
import type { ChannelId } from "@shared/channels";
import type { InboundMessage, SendResult } from "./channels/types";
import { buildBlockNotice, buildWarningNotice, defaultRuleNotice, renderTemplateVars } from "./message-utils";

export interface PipelineResult {
  status: "duplicate" | "blocked" | "blocked_word" | "handoff" | "replied" | "no_reply" | "send_failed";
  reply: string | null;
  responseMethod: string;
}

type Storage = typeof import("./storage")["storage"];

export interface PipelineDeps {
  storage: Pick<Storage,
    | "getMessageByMessageId" | "getContactByPhone" | "createContact" | "incrementContactMessages"
    | "unblockContact" | "updateContact" | "createViolation" | "createMessage" | "updateMessage"
    | "getAntiSpamConfig" | "getBotSettings" | "getMessageStats">;
  checkBlockedWords: typeof import("./keyword-engine")["checkBlockedWords"];
  processKeywordRules: typeof import("./keyword-engine")["processKeywordRules"];
  runWorkflow(content: string, key: string, name: string | undefined, platform: ChannelId): Promise<{ response?: string | null; handled?: boolean } | null>;
  generateAiReply: typeof import("./ai-client")["generateAiReply"];
  enforceBlock: typeof import("./moderation")["enforceBlock"];
  recordIncomingConversation(id: string): Promise<void>;
  isConversationPaused(id: string): Promise<boolean>;
  fetchProfileName(platform: ChannelId, senderId: string): Promise<string | null>;
  send(platform: ChannelId, recipientId: string, text: string): Promise<SendResult>;
  notifyAdmin(text: string, msg: InboundMessage, key: string, name: string): Promise<void>;
  emit: {
    newMessage(payload: Record<string, unknown>): void;
    stats(stats: unknown): void;
    dataChanged(entity: string): void;
  };
  wait(ms: number): Promise<void>;
  /** SaaS usage meter (one message). */
  recordUsage(): Promise<void>;
}

let deps: PipelineDeps | null = null;

async function loadDefaultDeps(): Promise<PipelineDeps> {
  const [{ storage }, keyword, ai, moderation, workspace, ws, registry, meta, telegram] = await Promise.all([
    import("./storage"),
    import("./keyword-engine"),
    import("./ai-client"),
    import("./moderation"),
    import("./workspace-routes"),
    import("./websocket"),
    import("./channels/registry"),
    import("./channels/meta"),
    import("./integrations/telegram-bot-enhanced"),
  ]);
  return {
    storage,
    checkBlockedWords: keyword.checkBlockedWords,
    processKeywordRules: keyword.processKeywordRules,
    async runWorkflow(content, key, name, platform) {
      const { workflowEngine } = await import("./workflow-engine");
      return workflowEngine.processIncomingMessage(content, key, name, false, platform);
    },
    generateAiReply: ai.generateAiReply,
    enforceBlock: moderation.enforceBlock,
    recordIncomingConversation: workspace.recordIncomingConversation,
    isConversationPaused: workspace.isConversationPaused,
    async fetchProfileName(platform, senderId) {
      return platform === "messenger" || platform === "instagram" ? meta.fetchMetaProfileName(platform, senderId) : null;
    },
    async send(platform, recipientId, text) {
      const adapter = registry.getChannelAdapter(platform);
      return adapter ? adapter.sendText(recipientId, text) : { ok: false, error: `No adapter for ${platform}` };
    },
    async notifyAdmin(text, msg, key, name) {
      await telegram.telegramBotEnhanced.forwardMessage({
        messageId: msg.messageId, senderPhone: key, senderName: name, messageContent: text, isGroup: false,
      });
    },
    emit: {
      newMessage: ws.emitNewMessage,
      stats: ws.emitStatsUpdate,
      dataChanged: (entity) => ws.emitDataChanged(entity, "updated"),
    },
    wait: (ms) => new Promise((r) => setTimeout(r, ms)),
    async recordUsage() {
      const [{ saasService }, { LEGACY_TENANT_ID }] = await Promise.all([import("./saas/service"), import("@shared/saas-schema")]);
      await saasService.incrementUsage(LEGACY_TENANT_ID, "messages", 1);
    },
  };
}

async function getDeps() {
  deps ??= await loadDefaultDeps();
  return deps;
}

/** Test hook: replace the dependencies (pass null to restore defaults). */
export function setPipelineDeps(next: PipelineDeps | null) {
  deps = next;
}

export async function processInbound(msg: InboundMessage): Promise<PipelineResult> {
  const d = await getDeps();
  const { storage } = d;
  const key = contactKey(msg.platform, msg.senderId);
  const label = channelInfo(msg.platform).label;
  const tag = `[${msg.platform}]`;

  if (await storage.getMessageByMessageId(msg.messageId)) {
    return { status: "duplicate", reply: null, responseMethod: "duplicate" };
  }

  // ── Contact ──
  let contact = await storage.getContactByPhone(key);
  const isNewContact = !contact;
  let name = msg.senderName || contact?.name || null;
  if (!name) name = await d.fetchProfileName(msg.platform, msg.senderId).catch(() => null);
  const displayName = name || `${label} ${msg.senderId.slice(-4)}`;
  if (!contact) {
    contact = await storage.createContact({ phone: key, name: displayName, platform: msg.platform, totalMessages: 1, lastMessageAt: new Date() as any }) || undefined;
  } else {
    await storage.incrementContactMessages(contact.id, { name: name || contact.name });
  }

  const base = {
    messageId: msg.messageId,
    webhookId: `${msg.platform}-live`,
    senderName: displayName,
    senderPhone: key,
    senderPlatform: msg.platform,
    content: msg.content,
    messageType: msg.messageType || "text",
    isGroup: false,
    direction: "inbound",
    conversationId: key,
    metadata: msg.metadata,
  };
  const save = async (fields: { status: string; responseMethod: string; aiResponse?: string | null; matchedRuleId?: number }) => {
    const saved = await storage.createMessage({ ...base, ...fields, aiResponse: fields.aiResponse ?? undefined } as any);
    await d.recordUsage().catch(() => { /* metering never blocks messaging */ });
    d.emit.newMessage({ ...base, ...fields, id: saved?.id ?? msg.messageId, platform: msg.platform, createdAt: new Date().toISOString() });
    d.emit.dataChanged("inbox");
    try {
      d.emit.stats(await storage.getMessageStats());
    } catch (e) {
      console.error(`${tag} Stats update failed:`, (e as Error).message);
    }
    return saved;
  };

  // ── Blocked contact ──
  if (contact?.isBlocked) {
    if (contact.blockExpiresAt && new Date(contact.blockExpiresAt) < new Date()) {
      await storage.unblockContact(contact.id);
    } else {
      await save({ status: "blocked", responseMethod: "contact_blocked" });
      return { status: "blocked", reply: null, responseMethod: "contact_blocked" };
    }
  }

  // ── Blocked words ──
  const blockedCheck = await d.checkBlockedWords(msg.content);
  if (blockedCheck.blocked) {
    const spam = await storage.getAntiSpamConfig();
    const threshold = spam.warningsBeforeBlock || 3;
    let warnCount = 1;
    let wasBlocked = false;
    if (contact) {
      warnCount = (contact.warnings || 0) + 1;
      await storage.updateContact(contact.id, { warnings: warnCount } as any);
      if (blockedCheck.severity === "high" || warnCount >= threshold || blockedCheck.action === "block") {
        wasBlocked = true;
        await d.enforceBlock({
          contactId: contact.id, platform: msg.platform, phone: key,
          dbReason: `كلمة محظورة: ${blockedCheck.word}`, reason: `كلمة محظورة (${blockedCheck.word})`,
          source: `${msg.platform} blocked word`,
        });
      }
    }
    await storage.createViolation({
      contactPhone: key, contactName: displayName, platform: msg.platform, messageContent: msg.content,
      violationType: "blocked_word", matchedWord: blockedCheck.word || null,
      severity: blockedCheck.severity || "medium", actionTaken: blockedCheck.action || "warn",
    });
    // enforceBlock only messages WhatsApp users itself; other channels get the notice here.
    const blockNotice = wasBlocked && msg.platform !== "whatsapp" && spam.sendBlockNotification !== false
      ? buildBlockNotice({ durationSec: spam.blockDuration || 3600, reason: `كلمة محظورة (${blockedCheck.word})`, customTemplate: spam.blockNotificationMessage })
      : null;
    const warning = blockedCheck.action === "warn" && !wasBlocked
      ? buildWarningNotice(warnCount, threshold, blockedCheck.word || "", spam.warningMessage)
      : blockNotice;
    await save({ status: "blocked", responseMethod: "blocked_word", aiResponse: warning });
    if (warning) await d.send(msg.platform, channelRecipientId(msg.platform, key), warning);
    return { status: "blocked_word", reply: warning, responseMethod: "blocked_word" };
  }

  // ── Human handoff ──
  await d.recordIncomingConversation(key);
  if (await d.isConversationPaused(key)) {
    await save({ status: "received", responseMethod: "human_handoff" });
    return { status: "handoff", reply: null, responseMethod: "human_handoff" };
  }

  // ── Decide the reply ──
  const settings = await storage.getBotSettings();
  let skip: string | null = null;
  if (!settings.isActive) skip = "bot_disabled";
  else if (!settings.replyToPrivate) skip = "private_disabled";
  else if (settings.replyToNewContactsOnly && !isNewContact) skip = "existing_contact";

  let reply: string | null = null;
  let responseMethod = skip ?? "no_match";
  let matchedRuleId: number | undefined;
  let ruleDelay = 0;

  if (!skip) {
    try {
      const wf = await d.runWorkflow(msg.content, key, displayName, msg.platform);
      if (wf) {
        responseMethod = "workflow";
        reply = wf.response ?? null;
      }
    } catch (e) {
      console.error(`${tag} Workflow error:`, (e as Error).message);
    }
  }

  if (!skip && responseMethod !== "workflow") {
    const rule = await d.processKeywordRules(msg.content, false, msg.platform, key, msg.messageType || "text");
    if (rule.matched) {
      responseMethod = "keyword";
      matchedRuleId = rule.rule?.id;
      ruleDelay = (rule as any).replyDelay || 0;
      switch (rule.action) {
        case "ignore":
          responseMethod = "ignore";
          break;
        case "block":
          responseMethod = "block";
          if (contact) {
            const why = `قاعدة: ${rule.rule?.name || "auto"}`;
            await d.enforceBlock({ contactId: contact.id, platform: msg.platform, phone: key, dbReason: why, reason: why, fallbackNotice: defaultRuleNotice, source: `${msg.platform} rule` });
            const spam = await storage.getAntiSpamConfig();
            if (msg.platform !== "whatsapp" && spam.sendBlockNotification !== false) {
              reply = buildBlockNotice({ durationSec: spam.blockDuration || 3600, reason: why, customTemplate: spam.blockNotificationMessage, fallback: defaultRuleNotice });
            }
          }
          break;
        case "notify_admin":
        case "escalate":
          responseMethod = rule.action;
          reply = rule.response || null;
          await d.notifyAdmin(`⚠️ [${label} - قاعدة: ${rule.rule?.name}]\n\n${msg.content}`, msg, key, displayName)
            .catch((e) => console.error(`${tag} Admin notify failed:`, (e as Error).message));
          break;
        default:
          if (rule.response) {
            reply = rule.response;
          } else if (rule.action === "forward_ai") {
            const ai = await d.generateAiReply({ content: msg.content });
            if (ai.status === "ok") { reply = ai.text; responseMethod = "ai"; }
            else if (ai.status === "error") { console.error(`${tag} AI error:`, ai.error.message); reply = ai.text; responseMethod = "ai_fallback"; }
          }
      }
    } else if (isNewContact && settings.welcomeEnabled && settings.welcomeMessage) {
      reply = settings.welcomeMessage;
      responseMethod = "welcome";
    }
  }

  if (reply) reply = renderTemplateVars(reply, { name: displayName, phone: key, platform: msg.platform });

  const saved = await save({ status: reply ? "success" : "no_response", responseMethod, aiResponse: reply, matchedRuleId });
  if (!reply) return { status: "no_reply", reply: null, responseMethod };

  const delay = ruleDelay > 0 ? ruleDelay : settings.replyDelay;
  if (delay > 0) await d.wait(delay);
  const sent = await d.send(msg.platform, channelRecipientId(msg.platform, key), reply);
  if (!sent.ok) {
    console.error(`${tag} Reply to ${key} failed:`, sent.error);
    if (saved?.id) await storage.updateMessage(saved.id, { status: "error" });
    return { status: "send_failed", reply, responseMethod };
  }
  return { status: "replied", reply, responseMethod };
}
