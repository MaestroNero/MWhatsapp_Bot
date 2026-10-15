// Handles messages from the linked WhatsApp session: saves them, applies protection,
// workflows and keyword rules, and returns the reply text (or null) for the session to send.
import type { WhatsAppMessage } from "./integrations/whatsapp";
import { whatsappService } from "./integrations/whatsapp";
import { telegramBotEnhanced as telegramBot } from "./integrations/telegram-bot-enhanced";
import { storage } from "./storage";
import { checkBlockedWords, processKeywordRules } from "./keyword-engine";
import { emitDataChanged, emitNewMessage } from "./websocket";
import { isConversationPaused, recordIncomingConversation } from "./workspace-routes";
import { generateAiReply } from "./ai-client";
import { enforceBlock } from "./moderation";
import { buildWarningNotice, defaultRuleNotice, mediaMetadata, renderTemplateVars } from "./message-utils";
import { emitStats } from "./stats";

export async function handleWhatsAppMessage(msg: WhatsAppMessage): Promise<string | null> {
  try {
    console.log(`[WhatsApp] 📩 ${msg.senderName} (${msg.from}): "${msg.body.substring(0, 80)}"${msg.isGroup ? ` [Group: ${msg.groupName}]` : ""}${msg.fromMe ? " [fromMe]" : ""}`);
    
    // Skip WhatsApp Status/Story only — @lid is a normal DM identity
    const senderPhone = msg.from.replace(/@(c\.us|g\.us|s\.whatsapp\.net|lid)$/i, "");
    if (msg.from === "status@broadcast" || msg.from?.includes("@broadcast") || senderPhone === "status@broadcast") {
      console.log(`[WhatsApp] ⏭️ Skipping status broadcast from: ${msg.from}`);
      return null;
    }

    const conversationId =
      msg.conversationId ||
      (msg.isGroup ? (msg.groupId || `${senderPhone}@g.us`) : (msg.from.includes("@") ? msg.from : `${senderPhone}@c.us`));

    // Own messages: persist for Conversations UI only — never run bot/AI
    if (msg.fromMe) {
      const botSettings = await storage.getBotSettings();
      if (botSettings.saveConversations) {
        const existing = await storage.getMessageByMessageId(msg.id);
        if (!existing) {
          const savedMsg = await storage.createMessage({
            messageId: msg.id,
            webhookId: "whatsapp-live",
            senderName: "أنت",
            senderPhone,
            senderPlatform: "whatsapp",
            content: msg.body,
            messageType: msg.mediaType || "text",
            status: "sent",
            isGroup: msg.isGroup,
            groupName: msg.groupName,
            responseMethod: "from_me",
            direction: "outbound",
            conversationId,
            metadata: mediaMetadata(msg),
          });
          emitNewMessage({
            id: savedMsg?.id || msg.id,
            messageId: msg.id,
            senderName: "أنت",
            senderPhone,
            content: msg.body,
            messageType: msg.mediaType || "text",
            platform: "whatsapp",
            isGroup: msg.isGroup,
            groupName: msg.groupName,
            status: "sent",
            direction: "outbound",
            conversationId,
            createdAt: new Date().toISOString(),
            metadata: mediaMetadata(msg),
          });
          emitDataChanged("whatsapp-chats", "updated");
        }
      }
      return null;
    }
    
    // Get bot settings
    const botSettings = await storage.getBotSettings();
    
    // ===== Create/update contact for private messages =====
    let contact = await storage.getContactByPhone(senderPhone);
    const isNewContact = !contact;
    
    try {
      // Create or update contact for ALL messages (private and group)
      if (isNewContact) {
        contact = await storage.createContact({
          phone: senderPhone,
          name: msg.isGroup ? (msg.groupName || msg.senderName || null) : (msg.senderName || null),
          platform: "whatsapp",
          totalMessages: 1,
          lastMessageAt: new Date() as any,
        }) || null;
      } else if (contact) {
        // Use direct SQL increment for totalMessages to avoid race conditions
        await storage.incrementContactMessages(contact.id, {
          name: msg.isGroup ? (msg.groupName || contact.name) : (msg.senderName || contact.name),
        });
      }
    } catch (contactError) {
      console.error("[WhatsApp] Contact create/update error:", (contactError as Error).message);
      // Continue — don't let contact error prevent message saving
    }
    
    // ===== Check if contact is blocked (with auto-unblock on expiry) =====
    if (contact?.isBlocked) {
      if (contact.blockExpiresAt && new Date(contact.blockExpiresAt) < new Date()) {
        // Block expired — auto-unblock (DB + real WhatsApp)
        await storage.unblockContact(contact.id);
        await whatsappService.unblockContact(senderPhone);
        whatsappService.cancelAutoUnblock(senderPhone);
        contact = await storage.getContactByPhone(senderPhone);
        console.log(`[WhatsApp] 🔓 Auto-unblocked ${senderPhone} (block expired)`);
      } else {
        // Still blocked — silently drop message + re-apply block
        const remaining = contact.blockExpiresAt
          ? Math.ceil((new Date(contact.blockExpiresAt).getTime() - Date.now()) / 60000)
          : null;
        console.log(`[WhatsApp] 🚫 Blocked contact ${senderPhone} tried to send. Remaining: ${remaining ? remaining + ' min' : 'permanent'}`);
        
        // Save the blocked message in DB for records
        await storage.createMessage({
          messageId: msg.id,
          webhookId: "whatsapp-live",
          senderName: msg.senderName,
          senderPhone,
          senderPlatform: "whatsapp",
          content: msg.body,
          messageType: msg.mediaType || "text",
          status: "blocked",
          isGroup: msg.isGroup,
          groupName: msg.groupName,
          responseMethod: "contact_blocked",
          conversationId: msg.isGroup ? (msg.groupId || msg.groupName || senderPhone) : (msg.from.includes("@") ? msg.from : `${senderPhone}@c.us`),
        });
        
        // Re-apply real WhatsApp block immediately (they bypassed somehow)
        try {
          await whatsappService.blockContact(senderPhone);
          console.log(`[WhatsApp] 🔒 Re-applied real block on ${senderPhone}`);
        } catch (e) {
          console.error(`[WhatsApp] Failed to re-apply block on ${senderPhone}:`, e);
        }
        
        // Return null — do NOT send any reply to already-blocked user
        return null;
      }
    }
    
    // Forward to Telegram if configured
    try {
      await telegramBot.forwardMessage({
        messageId: msg.id,
        senderPhone,
        senderName: msg.senderName || "Unknown",
        messageContent: msg.body,
        isGroup: msg.isGroup,
        groupName: msg.groupName,
      });
    } catch (telegramError) {
      // Silent - telegram may not be configured
    }
    
    // ===== Check blocked words =====
    if (msg.body && msg.body.trim()) {
      try {
        const blockedCheck = await checkBlockedWords(msg.body);
        if (blockedCheck.blocked) {
          const spamConfig = await storage.getAntiSpamConfig();
          const warningsThreshold = spamConfig.warningsBeforeBlock || 3;

          console.log(`[WhatsApp] 🚫 Blocked word detected: "${blockedCheck.word}" from ${senderPhone} (severity: ${blockedCheck.severity}, action: ${blockedCheck.action})`);

          // Count the warning; block once the threshold (or high severity) is reached,
          // or immediately when the word's action is "block" — but never twice.
          let warnCount = 1;
          let wasBlocked = false;
          if (contact) {
            warnCount = (contact.warnings || 0) + 1;
            await storage.updateContact(contact.id, { warnings: warnCount } as any);
            const thresholdReached = blockedCheck.severity === "high" || warnCount >= warningsThreshold;
            if (thresholdReached || blockedCheck.action === "block") {
              wasBlocked = true;
              await enforceBlock({
                contactId: contact.id,
                platform: "whatsapp",
                phone: senderPhone,
                dbReason: thresholdReached
                  ? `كلمة محظورة: ${blockedCheck.word}`
                  : `كلمة محظورة (حظر فوري): ${blockedCheck.word}`,
                reason: `كلمة محظورة (${blockedCheck.word})`,
                source: `blocked word, warnings ${warnCount}/${warningsThreshold}`,
              });
            }
          }

          await storage.createViolation({
            contactPhone: senderPhone,
            contactName: msg.senderName || null,
            platform: "whatsapp",
            messageContent: msg.body,
            violationType: "blocked_word",
            matchedWord: blockedCheck.word || null,
            severity: blockedCheck.severity || "medium",
            actionTaken: blockedCheck.action || "warn",
          });

          const blockedMsg = await storage.createMessage({
            messageId: msg.id,
            webhookId: "whatsapp-live",
            senderName: msg.senderName,
            senderPhone,
            senderPlatform: "whatsapp",
            content: msg.body,
            messageType: msg.mediaType || "text",
            status: "blocked",
            isGroup: msg.isGroup,
            groupName: msg.groupName,
            responseMethod: "blocked_word",
            conversationId: msg.isGroup ? (msg.groupId || msg.groupName || senderPhone) : senderPhone,
          });

          emitNewMessage({
            id: blockedMsg?.id || msg.id,
            messageId: msg.id,
            senderName: msg.senderName,
            senderPhone,
            content: msg.body,
            messageType: msg.mediaType || "text",
            platform: "whatsapp",
            isGroup: msg.isGroup,
            groupName: msg.groupName,
            status: "blocked",
            responseMethod: "blocked_word",
            createdAt: new Date().toISOString(),
          });
          await emitStats();

          try {
            await telegramBot.forwardMessage({
              messageId: msg.id,
              senderPhone,
              senderName: msg.senderName || "Unknown",
              messageContent: `🚫 [كلمة محظورة: ${blockedCheck.word}] (${blockedCheck.severity})\n\n${msg.body}`,
              isGroup: msg.isGroup,
              groupName: msg.groupName,
            });
          } catch (e) {
            console.warn("[WhatsApp] Telegram violation notice failed:", (e as Error).message);
          }

          // "warn" replies with a warning unless the contact was just blocked;
          // "block" and "delete" send nothing (the block notice goes out directly).
          if (blockedCheck.action === "warn" && !wasBlocked) {
            return buildWarningNotice(warnCount, warningsThreshold, blockedCheck.word || "", spamConfig.warningMessage);
          }
          return null;
        }
      } catch (blockedError) {
        console.error("[WhatsApp] Blocked words check error:", (blockedError as Error).message);
      }
    }
    
    await recordIncomingConversation(msg.isGroup ? (msg.groupId || msg.from) : senderPhone);

    // ===== Check if bot should respond =====
    let shouldRespond = true;
    let skipReason = "";
    
    if (!botSettings.isActive) {
      shouldRespond = false;
      skipReason = "bot_disabled";
    }
    
    // Check message age
    const messageAge = (Date.now() - msg.timestamp) / 1000;
    if (shouldRespond && !botSettings.replyToOldMessages && messageAge > botSettings.maxMessageAge) {
      shouldRespond = false;
      skipReason = "old_message";
    }
    
    // Check group/private settings
    if (shouldRespond && msg.isGroup && !botSettings.replyToGroups) {
      shouldRespond = false;
      skipReason = "groups_disabled";
      console.log(`[WhatsApp] ⛔ shouldRespond=false: replyToGroups is OFF in bot settings. Group: ${msg.groupId}`);
    }
    
    if (shouldRespond && !msg.isGroup && !botSettings.replyToPrivate) {
      shouldRespond = false;
      skipReason = "private_disabled";
    }
    
    // Check allowed groups
    if (shouldRespond && msg.isGroup && botSettings.allowedGroups) {
      const allowedGroupIds = botSettings.allowedGroups.split(",").map(s => s.trim()).filter(Boolean);
      if (allowedGroupIds.length > 0 && !allowedGroupIds.includes(msg.groupId || "")) {
        shouldRespond = false;
        skipReason = "group_not_allowed";
        console.log(`[WhatsApp] ⛔ shouldRespond=false: groupId "${msg.groupId}" not in allowedGroups [${botSettings.allowedGroups}] (bot settings)`);
      }
    }
    
    // Check blocked (already handled above — this is extra safety for ignoreBlockedContacts setting)
    if (shouldRespond && contact?.isBlocked) {
      shouldRespond = false;
      skipReason = "blocked";
    }
    
    // Check new contacts only
    if (shouldRespond && botSettings.replyToNewContactsOnly && !isNewContact) {
      shouldRespond = false;
      skipReason = "existing_contact";
    }
    
    if (await isConversationPaused(msg.isGroup ? (msg.groupId || msg.from) : senderPhone)) {
      shouldRespond = false; skipReason = "human_handoff";
    }

    // ===== Process workflow engine FIRST (active sessions & triggers) =====
    let response: string | null = null;
    let responseMethod = shouldRespond ? "no_match" : skipReason;
    
    if (shouldRespond) {
      try {
        const { workflowEngine } = await import("./workflow-engine");
        const wfResult = await workflowEngine.processIncomingMessage(
          msg.body, senderPhone, msg.senderName, msg.isGroup, "whatsapp"
        );
        if (wfResult) {
          responseMethod = "workflow";
          if (wfResult.response) {
            response = wfResult.response;
            console.log(`[WhatsApp] 🔄 Workflow response for ${senderPhone}: "${response?.substring(0, 60)}"`);
          } else if (wfResult.handled) {
            console.log(`[WhatsApp] 🔄 Workflow handled (no text) for ${senderPhone}`);
          }
          // Active/new session always skips keyword engine — even when response is null
        }
      } catch (wfError) {
        console.error("[WhatsApp] Workflow engine error:", (wfError as Error).message);
      }
    }
    
    // ===== Process keyword engine (only if workflow didn't handle it) =====
    const keywordResult = (shouldRespond && responseMethod !== "workflow" && !response) ? await processKeywordRules(msg.body, msg.isGroup, "whatsapp", senderPhone, msg.mediaType || "text", msg.groupId) : { matched: false };
    
    if (keywordResult.matched) {
      responseMethod = "keyword";
      console.log(`[WhatsApp] ✓ Rule: ${keywordResult.rule?.name}`);
      if (keywordResult.action === "ignore") {
        responseMethod = "ignore";
      } else if (keywordResult.action === "block") {
        responseMethod = "block";
        // Block the contact (DB + real WhatsApp); the notice is sent directly, so no reply
        if (contact) {
          const ruleReason = `قاعدة: ${keywordResult.rule?.name || 'auto'}`;
          await enforceBlock({
            contactId: contact.id,
            platform: "whatsapp",
            phone: senderPhone,
            dbReason: ruleReason,
            reason: ruleReason,
            fallbackNotice: defaultRuleNotice,
            source: `keyword rule ${keywordResult.rule?.name || ""}`.trim(),
          });
          response = null;
        }
      } else if (keywordResult.action === "notify_admin") {
        // Send to Telegram admin + optionally reply
        try {
          await telegramBot.forwardMessage({
            messageId: msg.id,
            senderPhone,
            senderName: msg.senderName || "Unknown",
            messageContent: `⚠️ [تصعيد تلقائي - قاعدة: ${keywordResult.rule?.name}]\n\n${msg.body}`,
            isGroup: msg.isGroup,
            groupName: msg.groupName,
          });
        } catch (e) { console.error("[WhatsApp] Notify admin error:", (e as Error).message); }
        if (keywordResult.response) {
          response = keywordResult.response;
          responseMethod = "notify_admin";
        }
      } else if (keywordResult.action === "escalate") {
        // Escalate: reply + notify admin
        response = keywordResult.response || null;
        responseMethod = "escalate";
        try {
          await telegramBot.forwardMessage({
            messageId: msg.id,
            senderPhone,
            senderName: msg.senderName || "Unknown",
            messageContent: `🔴 [تصعيد - قاعدة: ${keywordResult.rule?.name}]\n\n${msg.body}`,
            isGroup: msg.isGroup,
            groupName: msg.groupName,
          });
        } catch (e) { console.error("[WhatsApp] Escalate notify error:", (e as Error).message); }
      } else if (keywordResult.response) {
        response = keywordResult.response;
      } else if (keywordResult.action === "forward_ai") {
        const reply = await generateAiReply({ content: msg.body, groupId: msg.isGroup ? msg.groupId : null });
        if (reply.status === "ok") {
          response = reply.text;
          responseMethod = "ai";
        } else if (reply.status === "error") {
          console.error("[WhatsApp] AI error:", reply.error.message);
          response = reply.text;
          responseMethod = "ai_fallback";
        }
      }
    } else if (shouldRespond && responseMethod !== "workflow" && isNewContact && botSettings.welcomeEnabled && botSettings.welcomeMessage) {
      // Send welcome message for new contacts
      response = botSettings.welcomeMessage;
      responseMethod = "welcome";
    } else if (!shouldRespond) {
      // Log why we skipped responding
      console.log(`[WhatsApp] ⏭️ No response: ${skipReason}`);
    }
    
    // Render template variables ({{name}}, {{phone}}, ...) first so the stored reply matches what is sent
    if (response) {
      response = renderTemplateVars(response, {
        name: msg.senderName || contact?.name || senderPhone,
        phone: senderPhone,
        platform: "whatsapp",
        group: msg.groupName,
      });
    }

    // ALWAYS save message to database (regardless of response)
    if (botSettings.saveConversations) {
      const metadata = mediaMetadata(msg);
      const status = response ? "success" : "no_response";
      const savedMsg = await storage.createMessage({
        messageId: msg.id,
        webhookId: "whatsapp-live",
        senderName: msg.senderName,
        senderPhone,
        senderPlatform: "whatsapp",
        content: msg.body,
        messageType: msg.mediaType || "text",
        status,
        aiResponse: response || undefined,
        isGroup: msg.isGroup,
        groupName: msg.groupName,
        responseMethod,
        matchedRuleId: keywordResult.rule?.id,
        conversationId,
        metadata,
      });

      // SaaS usage meter (legacy/primary tenant by default)
      try {
        const { saasService } = await import("./saas/service");
        const { LEGACY_TENANT_ID } = await import("@shared/saas-schema");
        await saasService.incrementUsage(LEGACY_TENANT_ID, "messages", 1);
      } catch { /* non-blocking */ }

      // Emit real-time event to all connected clients
      emitNewMessage({
        id: savedMsg?.id || msg.id,
        messageId: msg.id,
        senderName: msg.senderName,
        senderPhone,
        content: msg.body,
        messageType: msg.mediaType || "text",
        platform: "whatsapp",
        isGroup: msg.isGroup,
        groupName: msg.groupName,
        aiResponse: response,
        status,
        responseMethod,
        direction: "inbound",
        conversationId,
        createdAt: new Date().toISOString(),
        metadata,
      });
      emitDataChanged("whatsapp-chats", "updated");
      await emitStats();
    }

    // Add typing delay: use rule-specific delay if available, else global bot delay
    const ruleDelay = keywordResult.matched && (keywordResult as any).replyDelay ? (keywordResult as any).replyDelay : 0;
    const effectiveDelay = ruleDelay > 0 ? ruleDelay : botSettings.replyDelay;
    if (response && effectiveDelay > 0) {
      await new Promise(resolve => setTimeout(resolve, effectiveDelay));
    }
    
    return response;
  } catch (error) {
    console.error("[WhatsApp] Handler error:", (error as Error).message);
    return null;
  }
}
