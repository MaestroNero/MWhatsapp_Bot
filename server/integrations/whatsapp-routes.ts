import { runCampaign } from "../campaign-runner";
import { z } from "zod";
import { createCampaign, saveCampaign, listCampaigns, recordCampaignDelivery } from "../campaign-store";
import { campaignCounts, campaignOutcome, type CampaignRecipient } from "../../shared/campaigns";
/**
 * WhatsApp API Routes
 * Handles WhatsApp connection, QR code, and messaging
 */

import { Router, Request, Response, NextFunction } from "express";
import { whatsappService, WhatsAppMessage } from "./whatsapp";
import { storage } from "../storage";
import { wsEvents } from "../websocket";

// Active broadcast tracking for abort support
let activeBroadcast: { aborted: boolean; paused: boolean; id: string } | null = null;

const router = Router();

const roleRank: Record<string, number> = { super_admin: 4, admin: 3, moderator: 2, viewer: 1 };

function requireRole(minRole: string) {
  return (req: Request, res: Response, next: NextFunction) => {
    const role = (req as any).user?.role || "viewer";
    if ((roleRank[role] || 0) < (roleRank[minRole] || 0)) {
      return res.status(403).json({ message: "لا تملك صلاحية لهذا الإجراء" });
    }
    next();
  };
}

// Store for SSE clients
const sseClients: Set<Response> = new Set();

/**
 * GET /api/whatsapp/status
 * Get current WhatsApp connection status
 */
router.get("/status", requireRole("moderator"), (req: Request, res: Response) => {
  const status = whatsappService.getStatus();
  res.json(status);
});

/**
 * GET /api/whatsapp/qr
 * Get QR code for authentication (SSE stream)
 */
router.get("/qr", requireRole("moderator"), (req: Request, res: Response) => {
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no"); // Disable nginx buffering

  // Send current status immediately (includes any existing QR code)
  const status = whatsappService.getStatus();
  try {
    res.write(`data: ${JSON.stringify({ type: "status", data: status })}\n\n`);
    // If QR already exists, send it explicitly too
    if (status.qrCode) {
      res.write(`data: ${JSON.stringify({ type: "qr", data: status.qrCode })}\n\n`);
    }
  } catch (e) {
    // Client already disconnected
    return;
  }

  // Add to SSE clients
  sseClients.add(res);

  // Safe write helper
  const safeWrite = (data: string) => {
    try {
      if (!res.writableEnded) {
        res.write(data);
      }
    } catch (e) {
      // Client disconnected
    }
  };

  // Handle status updates
  const statusHandler = (newStatus: any) => {
    safeWrite(`data: ${JSON.stringify({ type: "status", data: newStatus })}\n\n`);
  };

  // Handle QR code updates
  const qrHandler = (qr: string) => {
    safeWrite(`data: ${JSON.stringify({ type: "qr", data: qr })}\n\n`);
  };

  // Handle ready event
  const readyHandler = () => {
    safeWrite(`data: ${JSON.stringify({ type: "ready" })}\n\n`);
  };

  // Handle disconnected event
  const disconnectedHandler = (reason: string) => {
    safeWrite(`data: ${JSON.stringify({ type: "disconnected", data: reason })}\n\n`);
  };

  whatsappService.on("status", statusHandler);
  whatsappService.on("qr", qrHandler);
  whatsappService.on("ready", readyHandler);
  whatsappService.on("disconnected", disconnectedHandler);

  // Send keepalive every 30 seconds to prevent timeout
  const keepalive = setInterval(() => {
    safeWrite(`: keepalive\n\n`);
  }, 30000);

  // Clean up on client disconnect
  req.on("close", () => {
    clearInterval(keepalive);
    sseClients.delete(res);
    whatsappService.off("status", statusHandler);
    whatsappService.off("qr", qrHandler);
    whatsappService.off("ready", readyHandler);
    whatsappService.off("disconnected", disconnectedHandler);
  });
});

/**
 * POST /api/whatsapp/connect
 * Initialize WhatsApp connection
 */
router.post("/connect", requireRole("moderator"), async (req: Request, res: Response) => {
  try {
    const status = whatsappService.getStatus();

    if (status.isReady) {
      return res.json({ success: true, message: "Already connected", status });
    }

    // Start initialization (initialize() is idempotent - it skips if already running)
    whatsappService.initialize().catch((error) => {
      console.error("[WhatsApp Route] Init error:", error);
    });

    res.json({ success: true, message: "Connection initiated", status: whatsappService.getStatus() });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/whatsapp/disconnect
 * Disconnect WhatsApp
 */
router.post("/disconnect", requireRole("moderator"), async (req: Request, res: Response) => {
  try {
    await whatsappService.logout();
    res.json({ success: true, message: "Disconnected" });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/whatsapp/restart
 * Restart WhatsApp connection
 */
router.post("/restart", requireRole("moderator"), async (req: Request, res: Response) => {
  try {
    await whatsappService.restart();
    res.json({ success: true, message: "Restarting..." });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/whatsapp/sync-chats
 * Sync existing WhatsApp chats into the database so they appear in conversations
 */
router.post("/sync-chats", requireRole("moderator"), async (req: Request, res: Response) => {
  try {
    const limit = parseInt(req.query.limit as string) || 60;
    const result = await whatsappService.syncChatsToDb(limit);
    res.json({ success: true, ...result });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/whatsapp/refresh-qr
 * Force-generate a new QR code without clearing session
 */
router.post("/refresh-qr", requireRole("moderator"), async (req: Request, res: Response) => {
  try {
    whatsappService.refreshQR().catch((error) => {
      console.error("[WhatsApp Route] Refresh QR error:", error);
    });
    res.json({ success: true, message: "Refreshing QR code..." });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/whatsapp/send
 * Send a message (with optional base64 media)
 */
router.post("/send", requireRole("moderator"), async (req: Request, res: Response) => {
  try {
    const { to, message, mediaUrl, mediaType, caption, mediaBase64, mediaMimetype, mediaFilename } = req.body;

    console.log(`[WhatsApp Route] Send request: to=${to}, hasMessage=${!!message}, hasMediaBase64=${!!mediaBase64}, mediaMimetype=${mediaMimetype}, mediaFilename=${mediaFilename}, mediaType=${mediaType}, hasMediaUrl=${!!mediaUrl}`);

    if (!to || (!message && !mediaBase64 && !mediaUrl)) {
      return res.status(400).json({ success: false, error: "Missing 'to' or 'message'" });
    }

    // Block ONLY WhatsApp Status/Story — @lid is a normal private chat ID
    if (to === "status@broadcast" || to?.includes("@broadcast")) {
      return res.status(400).json({ success: false, error: "لا يمكن إرسال رسالة إلى الحالة/Status" });
    }

    const sendOptions: any = {
      to,
      message: message || caption || "",
      caption,
    };

    // Attach media — prefer base64, fallback to URL
    if (mediaBase64 && mediaMimetype) {
      // Cap ~16MB decoded ≈ ~22MB base64 to avoid memory DoS
      if (String(mediaBase64).length > 22 * 1024 * 1024) {
        return res.status(413).json({ success: false, error: "حجم الملف أكبر من المسموح (16MB)" });
      }
      sendOptions.mediaBase64 = mediaBase64;
      sendOptions.mediaMimetype = mediaMimetype;
      sendOptions.mediaFilename = mediaFilename;
      sendOptions.mediaType = mediaType;
      console.log(`[WhatsApp Route] 📎 Sending with base64 media: ${mediaMimetype}, filename=${mediaFilename}, base64Length=${mediaBase64.length}`);
    } else if (mediaUrl) {
      sendOptions.mediaUrl = mediaUrl;
      sendOptions.mediaType = mediaType;
      console.log(`[WhatsApp Route] 📎 Sending with mediaUrl: ${mediaUrl}`);
    }

    const result = await whatsappService.sendMessage(sendOptions);

    // Determine if this was a media message — persist a local copy for UI
    let savedMediaMeta: any = undefined;
    if (mediaBase64 && mediaMimetype) {
      try {
        const fs = await import("fs");
        const path = await import("path");
        const MEDIA_DIR = path.resolve("./data/media");
        if (!fs.existsSync(MEDIA_DIR)) fs.mkdirSync(MEDIA_DIR, { recursive: true });
        const ext = (mediaMimetype.split("/")[1] || "bin").split(";")[0].replace("jpeg", "jpg");
        const filename = `out_${Date.now()}.${ext}`;
        fs.writeFileSync(path.join(MEDIA_DIR, filename), Buffer.from(mediaBase64, "base64"));
        savedMediaMeta = {
          hasMedia: true,
          mediaType: mediaType || mediaMimetype.split("/")[0] || "document",
          mediaUrl: `/api/media/${filename}`,
          mediaPath: filename,
          mediaFilename: mediaFilename || filename,
          mediaMimetype,
        };
      } catch (e) {
        console.warn("[WhatsApp Route] Failed to mirror outbound media:", (e as Error).message);
      }
    } else if (mediaUrl) {
      savedMediaMeta = {
        hasMedia: true,
        mediaType: mediaType || "document",
        mediaUrl,
        mediaFilename: mediaFilename || "file",
      };
    }

    const hasMedia = !!savedMediaMeta;

    // Save outgoing message to database
    if (result) {
      try {
        const { storage } = await import("../storage");
        const chatId = to.includes("@") ? to : `${to}@c.us`;
        const senderPhone = chatId.replace(/@.*/, "");
        const isGroup = chatId.includes("@g.us");
        const savedMsg = await storage.createMessage({
          messageId: `out-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          webhookId: "manual",
          senderName: "أنت",
          senderPhone,
          senderPlatform: "whatsapp",
          content: message || (hasMedia ? `[${mediaFilename || "ملف"}]` : ""),
          messageType: hasMedia ? (mediaType || savedMediaMeta.mediaType || "media") : "text",
          status: "sent",
          responseMethod: "manual",
          direction: "outbound",
          isGroup,
          conversationId: chatId,
          metadata: savedMediaMeta,
        });

        // Update contact lastMessageAt so conversation sort stays fresh
        try {
          const contact = await storage.getContactByPhone(senderPhone);
          if (contact) {
            await storage.incrementContactMessages(contact.id);
          } else if (!isGroup) {
            // Create contact for private outbound if doesn't exist yet
            await storage.createContact({
              phone: senderPhone,
              name: null,
              platform: "whatsapp",
              totalMessages: 1,
              lastMessageAt: new Date() as any,
            });
          }
        } catch (contactErr) {
          // Non-critical
        }

        // Emit via WebSocket so other tabs see it in real-time
        if (savedMsg) {
          const { emitNewMessage, emitDataChanged } = await import("../websocket");
          emitNewMessage({
            id: savedMsg.id,
            messageId: savedMsg.messageId,
            senderName: "أنت",
            senderPhone: savedMsg.senderPhone || senderPhone,
            content: message || (hasMedia ? `[${mediaFilename || "ملف"}]` : ""),
            messageType: hasMedia ? (mediaType || "media") : "text",
            platform: "whatsapp",
            isGroup,
            status: "sent",
            direction: "outbound",
            conversationId: chatId,
            createdAt: new Date().toISOString(),
            metadata: savedMediaMeta,
          });
          emitDataChanged("whatsapp-chats", "updated");
        }
      } catch (e) {
        console.error("[WhatsApp] Failed to save outgoing message:", e);
      }
    }

    res.json({ success: result });
  } catch (error: any) {
    console.error("[WhatsApp Route] Send error:", error.message, error.stack?.split("\n")[1]);
    const errorMap: Record<string, string> = {
      "WhatsApp client is not ready": "واتساب غير متصل - يرجى الانتظار حتى يتم الاتصال",
      "Cannot send to status@broadcast": "لا يمكن الإرسال إلى الحالة",
    };
    const userMessage = errorMap[error.message] || `فشل الإرسال: ${error.message}`;
    res.status(500).json({ success: false, error: userMessage });
  }
});

/**
 * POST /api/whatsapp/send-group
 * Send a message to a group
 */
router.post("/send-group", requireRole("moderator"), async (req: Request, res: Response) => {
  try {
    const { groupId, message } = req.body;

    if (!groupId || !message) {
      return res.status(400).json({ success: false, error: "Missing 'groupId' or 'message'" });
    }

    const result = await whatsappService.sendGroupMessage(groupId, message);

    res.json({ success: result });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/whatsapp/chats
 * WhatsApp Web style chat list
 */
router.get("/chats", requireRole("moderator"), async (req: Request, res: Response) => {
  try {
    if (!whatsappService.getStatus().isReady) {
      return res.status(503).json({ error: "WhatsApp not connected", chats: [] });
    }
    const chats = await whatsappService.listChatsForUi();
    res.json(chats);
  } catch (error: any) {
    res.status(500).json({ error: error.message, chats: [] });
  }
});

/**
 * GET /api/whatsapp/chats/:chatId/messages
 * Load per-chat history via fetchMessages
 */
router.get("/chats/:chatId/messages", requireRole("moderator"), async (req: Request, res: Response) => {
  try {
    if (!whatsappService.getStatus().isReady) {
      return res.status(503).json({ error: "WhatsApp not connected", messages: [], hasMore: false });
    }
    const chatId = decodeURIComponent(String(req.params.chatId));
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const before = typeof req.query.before === "string" ? req.query.before : undefined;
    const result = await whatsappService.fetchChatMessages(chatId, { limit, before });
    res.json(result);
  } catch (error: any) {
    res.status(500).json({ error: error.message, messages: [], hasMore: false });
  }
});

/**
 * POST /api/whatsapp/chats/:chatId/seen
 * Mark chat as read on WhatsApp
 */
router.post("/chats/:chatId/seen", requireRole("moderator"), async (req: Request, res: Response) => {
  try {
    const chatId = decodeURIComponent(String(req.params.chatId));
    const ok = await whatsappService.markChatSeen(chatId);
    res.json({ success: ok });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/whatsapp/messages/:messageId/media
 * Download & attach media for a message that arrived without a local file
 */
router.post("/messages/:messageId/media", requireRole("moderator"), async (req: Request, res: Response) => {
  try {
    const messageId = decodeURIComponent(String(req.params.messageId));
    const meta = await whatsappService.ensureMessageMedia(messageId);
    if (!meta?.mediaUrl) {
      return res.status(404).json({ success: false, error: "تعذر تحميل الوسائط" });
    }
    res.json({ success: true, metadata: meta });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/whatsapp/groups
 * Get all groups
 */
router.get("/groups", requireRole("moderator"), async (req: Request, res: Response) => {
  try {
    const groups = await whatsappService.getGroups();

    const formattedGroups = groups.map((group: any) => ({
      id: group.id._serialized,
      name: group.name,
      participantsCount: group.participants?.length || 0,
    }));

    res.json(formattedGroups);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * POST /api/whatsapp/broadcast
 * Send broadcast message to multiple contacts
 */
router.get("/broadcast/active", requireRole("moderator"), async (_req, res) => {
  if (!activeBroadcast?.id) return res.json(null);
  const row = (await listCampaigns()).find(c => c.id === activeBroadcast?.id);
  res.json(row ? { ...row, broadcastId: row.id, current: row.sent + row.failed, status: activeBroadcast?.paused ? "paused" : "sending" } : null);
});

router.get("/broadcast/history", requireRole("moderator"), async (_req, res) => {
  try { res.json(await listCampaigns()); }
  catch { res.status(500).json({ message: "تعذر تحميل سجل الحملات" }); }
});

router.post("/broadcast", requireRole("moderator"), async (req: Request, res: Response) => {
  if (activeBroadcast) return res.status(409).json({ message: "هناك حملة قيد التنفيذ؛ انتظر اكتمالها أو أوقفها" });
  const parsed = z.object({
    contacts: z.array(z.string().regex(/^[+\d][\d\s-]{4,29}$|^\d+(?:-\d+)?@g\.us$/)).min(1).max(5000),
    message: z.string().trim().min(1).max(10000),
    mediaUrl: z.string().url().refine(v => /^https?:\/\//.test(v)).optional(),
    delayBetweenMessages: z.number().int().min(500).max(60000).default(3000),
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "تحقق من المستلمين والرسالة والرابط والفاصل الزمني" });
  if (!whatsappService.getStatus().isReady) return res.status(409).json({ message: "واتساب غير متصل" });
  const control = { aborted: false, paused: false, id: "" };
  activeBroadcast = control;
  const { message, mediaUrl, delayBetweenMessages: delay } = parsed.data;
  const recipients: CampaignRecipient[] = Array.from(new Set(parsed.data.contacts)).map(phone => ({ phone, status: "pending" }));
  const results = { total: recipients.length, sent: 0, failed: 0, errors: [] as string[] };
  const emit = (status: string, recipient?: CampaignRecipient) => wsEvents.emit("broadcast:progress", {
    broadcastId: control.id, status, ...campaignCounts(recipients), current: results.sent + results.failed,
    currentContact: recipient?.phone, recipientStatus: recipient?.status, error: recipient?.error,
  });
  try {
    const allContacts = await storage.getContacts();
    const contactMap = new Map(allContacts.map(c => [c.phone, c]));
    recipients.forEach(r => { r.name = contactMap.get(r.phone)?.name || undefined; });
    control.id = await createCampaign(message, recipients, mediaUrl, (req as any).user?.userId);
    emit("started");
    await runCampaign({ recipients, control, delay,
      send: async recipient => {
        if (contactMap.get(recipient.phone)?.isBlocked) throw new Error("جهة الاتصال محظورة");
        await whatsappService.sendMessage({ to: recipient.phone, mediaUrl,
          message: message.replace(/\{\{name\}\}/g, recipient.name || recipient.phone).replace(/\{\{phone\}\}/g, recipient.phone) });
      },
      persist: async recipient => {
        results.sent = campaignCounts(recipients).sent;
        results.failed = campaignCounts(recipients).failed;
        if (recipient.error) results.errors.push(`${recipient.phone}: ${recipient.error}`);
        await saveCampaign(control.id, recipients, "sending");
        if (recipient.status === "sent") await recordCampaignDelivery(control.id, recipient, message, mediaUrl).catch(error => console.error("Campaign message log failed:", error.message));
        emit("sending", recipient);
      },
    });
    const status = campaignOutcome(recipients, control.aborted);
    await saveCampaign(control.id, recipients, status);
    emit(status);
    res.json({ success: true, results, recipients, status, broadcastId: control.id });
  } catch (error: any) {
    if (control.id) await saveCampaign(control.id, recipients, "interrupted").catch(() => {});
    emit("interrupted");
    res.status(500).json({ message: error.message });
  } finally {
    if (activeBroadcast === control) activeBroadcast = null;
  }
});

/**
 * POST /api/whatsapp/broadcast/pause
 * Pause active broadcast
 */
router.post("/broadcast/pause", requireRole("moderator"), (req: Request, res: Response) => {
  if (activeBroadcast && req.body.broadcastId === activeBroadcast.id) {
    activeBroadcast.paused = true;
    wsEvents.emit("broadcast:progress", { broadcastId: activeBroadcast.id, status: "paused" });
    res.json({ success: true, message: "Broadcast paused" });
  } else {
    res.status(409).json({ success: false, message: "الحملة المطلوبة ليست نشطة" });
  }
});

/**
 * POST /api/whatsapp/broadcast/resume
 * Resume paused broadcast
 */
router.post("/broadcast/resume", requireRole("moderator"), (req: Request, res: Response) => {
  if (activeBroadcast && req.body.broadcastId === activeBroadcast.id) {
    activeBroadcast.paused = false;
    wsEvents.emit("broadcast:progress", { broadcastId: activeBroadcast.id, status: "resumed" });
    res.json({ success: true, message: "Broadcast resumed" });
  } else {
    res.status(409).json({ success: false, message: "الحملة المطلوبة ليست نشطة" });
  }
});

/**
 * POST /api/whatsapp/broadcast/abort
 * Abort active broadcast
 */
router.post("/broadcast/abort", requireRole("moderator"), (req: Request, res: Response) => {
  if (activeBroadcast && req.body.broadcastId === activeBroadcast.id) {
    activeBroadcast.aborted = true;
    activeBroadcast.paused = false;
    res.json({ success: true, message: "Broadcast abort requested" });
  } else {
    res.status(409).json({ success: false, message: "الحملة المطلوبة ليست نشطة" });
  }
});

export default router;

/**
 * Setup WhatsApp message handler
 * Called from main server to process incoming messages
 */
export function setupWhatsAppHandler(processMessage: (msg: WhatsAppMessage) => Promise<string | null>) {
  whatsappService.onMessage(async (msg) => {
    try {
      console.log(`[WhatsApp] Message from ${msg.senderName}: ${msg.body}`);

      // Process message and get response
      const response = await processMessage(msg);

      // Send response if any — never to status@broadcast
      if (response && msg.from !== "status@broadcast" && !msg.from?.includes("@broadcast")) {
        await whatsappService.sendMessage({
          to: msg.from,
          message: response,
        });
      }
    } catch (error) {
      console.error("[WhatsApp] Handler error:", error);
    }
  });
}
