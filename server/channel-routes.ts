// Channels (connection status + Meta setup), the Meta webhook, and the unified inbox API.
import { Router, type Request } from "express";
import crypto from "node:crypto";
import { z } from "zod";
import { channelRecipientId, isChannelId, type MetaChannelConfig } from "@shared/channels";
import { authMiddleware } from "./auth";
import { storage } from "./storage";
import { emitDataChanged, emitNewMessage } from "./websocket";
import { getChannelAdapter, listChannelStatuses } from "./channels/registry";
import { getMetaConfig, inspectMetaPage, parseMetaWebhook, saveMetaConfig, verifyMetaSignature, GRAPH_VERSION } from "./channels/meta";
import { processInbound } from "./message-pipeline";
import { getCloudConfig, inspectCloudNumber, parseCloudWebhook, saveCloudConfig } from "./channels/whatsapp-cloud";
import { getConversationProfile, getChannelAnalytics, getChannelVolume, getConversationMessages, getConversationPlatform, listInboxConversations } from "./inbox-store";

// ─── Public: Meta webhook (verification + events) ───
export const metaWebhookRouter = Router();

metaWebhookRouter.get("/", async (req, res) => {
  const { config } = await getMetaConfig();
  const ok = req.query["hub.mode"] === "subscribe" && config.verifyToken && req.query["hub.verify_token"] === config.verifyToken;
  if (!ok) return res.sendStatus(403);
  res.status(200).send(String(req.query["hub.challenge"] ?? ""));
});

metaWebhookRouter.post("/", async (req: Request, res) => {
  const { config, isActive } = await getMetaConfig();
  if (!verifyMetaSignature(req.rawBody as Buffer | undefined, req.header("x-hub-signature-256"), config.appSecret)) {
    return res.sendStatus(401);
  }
  // Acknowledge immediately; Meta retries slow webhooks.
  res.sendStatus(200);
  if (!isActive) return;
  const events = parseMetaWebhook(req.body).filter((m) =>
    m.platform === "messenger" ? config.messengerEnabled !== false : config.instagramEnabled !== false);
  for (const msg of events) {
    try {
      const result = await processInbound(msg);
      console.log(`[${msg.platform}] ${msg.senderId}: ${result.status} (${result.responseMethod})`);
    } catch (e) {
      console.error(`[${msg.platform}] Pipeline error:`, (e as Error).message);
    }
  }
});

// ─── Public: WhatsApp Cloud API webhook ───
export const cloudWebhookRouter = Router();

cloudWebhookRouter.get("/", async (req, res) => {
  const { config } = await getCloudConfig();
  const ok = req.query["hub.mode"] === "subscribe" && config.verifyToken && req.query["hub.verify_token"] === config.verifyToken;
  if (!ok) return res.sendStatus(403);
  res.status(200).send(String(req.query["hub.challenge"] ?? ""));
});

cloudWebhookRouter.post("/", async (req: Request, res) => {
  const { config, isActive } = await getCloudConfig();
  if (!verifyMetaSignature(req.rawBody as Buffer | undefined, req.header("x-hub-signature-256"), config.appSecret)) {
    return res.sendStatus(401);
  }
  res.sendStatus(200);
  if (!isActive) return;
  for (const msg of parseCloudWebhook(req.body)) {
    try {
      const result = await processInbound(msg);
      console.log(`[whatsapp_cloud] ${msg.senderId}: ${result.status} (${result.responseMethod})`);
    } catch (e) {
      console.error("[whatsapp_cloud] Pipeline error:", (e as Error).message);
    }
  }
});

// ─── Authenticated: channel settings ───
export const channelsRouter = Router();
channelsRouter.use(authMiddleware());

channelsRouter.get("/", async (_req, res) => {
  res.json(await listChannelStatuses());
});

channelsRouter.get("/meta", authMiddleware("admin"), async (req, res) => {
  const { config, isActive } = await getMetaConfig();
  const base = process.env.PUBLIC_URL || `${req.protocol}://${req.get("host")}`;
  res.json({
    isActive,
    pageId: config.pageId ?? null,
    pageName: config.pageName ?? null,
    instagramAccountId: config.instagramAccountId ?? null,
    messengerEnabled: config.messengerEnabled !== false,
    instagramEnabled: config.instagramEnabled !== false,
    hasPageToken: Boolean(config.pageAccessToken),
    hasAppSecret: Boolean(config.appSecret),
    verifyToken: config.verifyToken ?? null,
    webhookUrl: `${base}/api/channels/meta/webhook`,
    graphVersion: GRAPH_VERSION,
  });
});

channelsRouter.get("/whatsapp-cloud", authMiddleware("admin"), async (req, res) => {
  const { config, isActive } = await getCloudConfig();
  const base = process.env.PUBLIC_URL || `${req.protocol}://${req.get("host")}`;
  res.json({
    isActive,
    phoneNumberId: config.phoneNumberId ?? null,
    displayPhone: config.displayPhone ?? null,
    verifiedName: config.verifiedName ?? null,
    hasAccessToken: Boolean(config.accessToken),
    hasAppSecret: Boolean(config.appSecret),
    verifyToken: config.verifyToken ?? null,
    webhookUrl: `${base}/api/channels/whatsapp-cloud/webhook`,
  });
});

const cloudSchema = z.object({
  phoneNumberId: z.string().trim().regex(/^\d{5,30}$/, "معرف الرقم أرقام فقط").optional().or(z.literal("")),
  accessToken: z.string().trim().max(1000).optional(),
  appSecret: z.string().trim().max(200).optional(),
  isActive: z.boolean(),
});

channelsRouter.put("/whatsapp-cloud", authMiddleware("admin"), async (req, res) => {
  const parsed = cloudSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
  const { isActive, ...input } = parsed.data;
  const current = (await getCloudConfig()).config;
  const next: Record<string, string | undefined> = { ...input, phoneNumberId: input.phoneNumberId || undefined };
  if (!current.verifyToken) next.verifyToken = crypto.randomBytes(16).toString("hex");
  const token = input.accessToken || current.accessToken;
  const phoneNumberId = input.phoneNumberId || current.phoneNumberId;
  if (token && phoneNumberId && (input.accessToken || input.phoneNumberId)) {
    try {
      Object.assign(next, await inspectCloudNumber(phoneNumberId, token));
    } catch (e) {
      return res.status(400).json({ message: `تعذر التحقق من الرقم: ${(e as Error).message}` });
    }
  }
  await saveCloudConfig(next, isActive && Boolean(token && phoneNumberId));
  await storage.createAuditLog({ userId: (req as any).user.userId, action: "update_whatsapp_cloud", details: JSON.stringify({ isActive }) });
  emitDataChanged("channels", "updated");
  res.json({ ok: true });
});

const metaSchema = z.object({
  pageAccessToken: z.string().trim().max(1000).optional(),
  appSecret: z.string().trim().max(200).optional(),
  verifyToken: z.string().trim().max(200).optional(),
  messengerEnabled: z.boolean().optional(),
  instagramEnabled: z.boolean().optional(),
  isActive: z.boolean(),
});

channelsRouter.put("/meta", authMiddleware("admin"), async (req, res) => {
  const parsed = metaSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
  const { isActive, ...input } = parsed.data;
  const next: MetaChannelConfig = { ...input };

  const current = (await getMetaConfig()).config;
  if (!next.verifyToken && !current.verifyToken) next.verifyToken = crypto.randomBytes(16).toString("hex");

  const token = input.pageAccessToken || current.pageAccessToken;
  if (input.pageAccessToken) {
    try {
      const page = await inspectMetaPage(input.pageAccessToken);
      Object.assign(next, { pageId: page.id, pageName: page.name, instagramAccountId: page.instagramAccountId });
    } catch (e) {
      return res.status(400).json({ message: `رمز الصفحة غير صالح: ${(e as Error).message}` });
    }
  }
  await saveMetaConfig(next, isActive && Boolean(token));

  // Subscribe the page to message events (best effort; also done in the Meta dashboard).
  const pageId = next.pageId || current.pageId;
  if (token && pageId && input.pageAccessToken) {
    fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${pageId}/subscribed_apps?subscribed_fields=messages,messaging_postbacks&access_token=${encodeURIComponent(token)}`, { method: "POST" })
      .catch((e) => console.warn("[Meta] Page subscription failed:", e.message));
  }
  await storage.createAuditLog({ userId: (req as any).user.userId, action: "update_meta_channel", details: JSON.stringify({ isActive, messenger: next.messengerEnabled, instagram: next.instagramEnabled }) });
  emitDataChanged("channels", "updated");
  res.json({ ok: true });
});

// ─── Authenticated: unified inbox ───
export const inboxRouter = Router();
inboxRouter.use(authMiddleware());

inboxRouter.get("/conversations", async (req, res) => {
  const platform = typeof req.query.platform === "string" && isChannelId(req.query.platform) ? req.query.platform : undefined;
  const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : undefined;
  res.json(await listInboxConversations({ platform, search: search || undefined }));
});

inboxRouter.get("/conversations/:id/messages", async (req, res) => {
  res.json(await getConversationMessages(String(req.params.id)));
});

inboxRouter.get("/conversations/:id/profile", async (req, res) => {
  res.json(await getConversationProfile(String(req.params.id)));
});

inboxRouter.get("/volume", async (_req, res) => {
  res.json(await getChannelVolume());
});

inboxRouter.get("/analytics", async (req, res) => {
  const days = Number(req.query.days) || 30;
  res.json(await getChannelAnalytics(days));
});

const replySchema = z.object({ text: z.string().trim().min(1, "اكتب رسالة").max(4000) });

inboxRouter.post("/conversations/:id/reply", authMiddleware("moderator"), async (req, res) => {
  const parsed = replySchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
  const conversationId = String(req.params.id);
  const conv = await getConversationPlatform(conversationId);
  if (!conv || !isChannelId(conv.platform)) return res.status(404).json({ message: "المحادثة غير موجودة" });
  const adapter = getChannelAdapter(conv.platform);
  if (!adapter) return res.status(400).json({ message: "لا يمكن الرد على هذه القناة من صندوق الوارد" });

  const recipient = channelRecipientId(conv.platform, conversationId);
  const result = await adapter.sendText(recipient, parsed.data.text);
  const user = (req as any).user;
  const saved = await storage.createMessage({
    messageId: result.messageId || `out:${conv.platform}:${crypto.randomUUID()}`,
    webhookId: "inbox",
    senderName: user?.displayName || user?.username || "فريق الدعم",
    senderPhone: conversationId.replace(/@.*$/, "").slice(0, 30),
    senderPlatform: conv.platform,
    content: parsed.data.text,
    status: result.ok ? "sent" : "error",
    responseMethod: "manual",
    direction: "outbound",
    isGroup: conv.isGroup,
    conversationId,
  } as any);
  emitNewMessage({ ...saved, platform: conv.platform });
  emitDataChanged("inbox", "updated");
  if (!result.ok) return res.status(502).json({ message: result.error || "تعذر الإرسال", message_id: saved?.id });
  res.json(saved);
});
