/**
 * WhatsApp API Routes
 * Handles WhatsApp connection, QR code, and messaging
 */

import { Router, Request, Response } from "express";
import { whatsappService, WhatsAppMessage } from "./whatsapp";
import { storage } from "../storage";
import { wsEvents } from "../websocket";

// Active broadcast tracking for abort support
let activeBroadcast: { aborted: boolean; paused: boolean; id: string } | null = null;

const router = Router();

// Store for SSE clients
const sseClients: Set<Response> = new Set();

/**
 * GET /api/whatsapp/status
 * Get current WhatsApp connection status
 */
router.get("/status", (req: Request, res: Response) => {
  const status = whatsappService.getStatus();
  res.json(status);
});

/**
 * GET /api/whatsapp/qr
 * Get QR code for authentication (SSE stream)
 */
router.get("/qr", (req: Request, res: Response) => {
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
router.post("/connect", async (req: Request, res: Response) => {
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
router.post("/disconnect", async (req: Request, res: Response) => {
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
router.post("/restart", async (req: Request, res: Response) => {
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
router.post("/sync-chats", async (req: Request, res: Response) => {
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
router.post("/refresh-qr", async (req: Request, res: Response) => {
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
router.post("/send", async (req: Request, res: Response) => {
  try {
    const { to, message, mediaUrl, mediaType, caption, mediaBase64, mediaMimetype, mediaFilename } = req.body;

    console.log(`[WhatsApp Route] Send request: to=${to}, hasMessage=${!!message}, hasMediaBase64=${!!mediaBase64}, mediaMimetype=${mediaMimetype}, mediaFilename=${mediaFilename}, mediaType=${mediaType}, hasMediaUrl=${!!mediaUrl}`);

    if (!to || (!message && !mediaBase64 && !mediaUrl)) {
      return res.status(400).json({ success: false, error: "Missing 'to' or 'message'" });
    }

    // Block sending to status@broadcast — would create a WhatsApp Status instead of a DM
    if (to === "status@broadcast" || to?.includes("@broadcast") || to?.includes("@lid")) {
      return res.status(400).json({ success: false, error: "لا يمكن إرسال رسالة إلى الحالة/Status" });
    }

    const sendOptions: any = {
      to,
      message: message || caption || "",
      caption,
    };

    // Attach media — prefer base64, fallback to URL
    if (mediaBase64 && mediaMimetype) {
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

    // Determine if this was a media message
    const hasMedia = !!(mediaBase64 || mediaUrl);

    // Save outgoing message to database
    if (result) {
      try {
        const { storage } = await import("../storage");
        const senderPhone = to.replace("@c.us", "").replace("@g.us", "");
        const isGroup = to.includes("@g.us");
        const savedMsg = await storage.createMessage({
          messageId: `out-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          webhookId: "manual",
          senderName: "أنت",
          senderPhone,
          senderPlatform: "whatsapp",
          content: message || (hasMedia ? `[${mediaFilename || "ملف"}]` : ""),
          messageType: hasMedia ? (mediaType || "media") : "text",
          status: "sent",
          responseMethod: "manual",
          direction: "outbound",
          isGroup,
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
          const { emitNewMessage } = await import("../websocket");
          emitNewMessage({
            id: savedMsg.id,
            messageId: savedMsg.messageId,
            senderName: "أنت",
            senderPhone: savedMsg.senderPhone || senderPhone,
            content: message,
            platform: "whatsapp",
            isGroup,
            status: "sent",
            direction: "outbound",
            createdAt: new Date().toISOString(),
          });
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
router.post("/send-group", async (req: Request, res: Response) => {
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
 * Get all chats
 */
router.get("/chats", async (req: Request, res: Response) => {
  try {
    const chats = await whatsappService.getChats();

    const formattedChats = chats.map((chat: any) => ({
      id: chat.id._serialized,
      name: chat.name,
      isGroup: chat.isGroup,
      unreadCount: chat.unreadCount,
      timestamp: chat.timestamp,
    }));

    res.json(formattedChats);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

/**
 * GET /api/whatsapp/groups
 * Get all groups
 */
router.get("/groups", async (req: Request, res: Response) => {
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
router.post("/broadcast", async (req: Request, res: Response) => {
  try {
    const { contacts, message, mediaUrl, delayBetweenMessages } = req.body;

    if (!contacts || !Array.isArray(contacts) || !message) {
      return res.status(400).json({ success: false, error: "Missing 'contacts' array or 'message'" });
    }

    // Use user-specified delay or default to 3 seconds
    const delay = typeof delayBetweenMessages === "number" && delayBetweenMessages > 0
      ? delayBetweenMessages
      : 3000;

    // Set up broadcast tracking
    const broadcastId = `bc_${Date.now()}`;
    activeBroadcast = { aborted: false, paused: false, id: broadcastId };

    const results = {
      total: contacts.length,
      sent: 0,
      failed: 0,
      errors: [] as string[],
    };

    // Load all contacts from DB for variable substitution
    const allContacts = await storage.getContacts();
    const contactMap = new Map<string, any>();
    for (const c of allContacts) {
      contactMap.set(c.phone, c);
    }

    // Emit broadcast start
    wsEvents.emit("broadcast:progress", {
      broadcastId,
      status: "started",
      total: contacts.length,
      sent: 0,
      failed: 0,
      current: 0,
    });

    for (let i = 0; i < contacts.length; i++) {
      const contact = contacts[i];

      // Check if broadcast was aborted
      if (activeBroadcast?.aborted) {
        wsEvents.emit("broadcast:progress", {
          broadcastId,
          status: "aborted",
          total: contacts.length,
          sent: results.sent,
          failed: results.failed,
          current: i,
        });
        break;
      }

      // Wait while paused
      while (activeBroadcast?.paused && !activeBroadcast?.aborted) {
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      if (activeBroadcast?.aborted) break;

      try {
        // Variable substitution
        const contactInfo = contactMap.get(contact);
        let personalizedMessage = message
          .replace(/\{\{name\}\}/g, contactInfo?.name || contact)
          .replace(/\{\{phone\}\}/g, contact);

        await whatsappService.sendMessage({
          to: contact,
          message: personalizedMessage,
          mediaUrl,
        });
        results.sent++;
      } catch (error: any) {
        results.failed++;
        results.errors.push(`${contact}: ${error.message}`);
      }

      // Emit progress
      wsEvents.emit("broadcast:progress", {
        broadcastId,
        status: "sending",
        total: contacts.length,
        sent: results.sent,
        failed: results.failed,
        current: i + 1,
        currentContact: contact,
      });

      // Add user-specified delay between messages
      if (i < contacts.length - 1 && !activeBroadcast?.aborted) {
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }

    // Emit completion
    wsEvents.emit("broadcast:progress", {
      broadcastId,
      status: activeBroadcast?.aborted ? "aborted" : "completed",
      total: contacts.length,
      sent: results.sent,
      failed: results.failed,
      current: contacts.length,
    });

    activeBroadcast = null;
    res.json({ success: true, results, broadcastId });
  } catch (error: any) {
    activeBroadcast = null;
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/whatsapp/broadcast/pause
 * Pause active broadcast
 */
router.post("/broadcast/pause", (req: Request, res: Response) => {
  if (activeBroadcast) {
    activeBroadcast.paused = true;
    wsEvents.emit("broadcast:progress", { broadcastId: activeBroadcast.id, status: "paused" });
    res.json({ success: true, message: "Broadcast paused" });
  } else {
    res.json({ success: false, message: "No active broadcast" });
  }
});

/**
 * POST /api/whatsapp/broadcast/resume
 * Resume paused broadcast
 */
router.post("/broadcast/resume", (req: Request, res: Response) => {
  if (activeBroadcast) {
    activeBroadcast.paused = false;
    wsEvents.emit("broadcast:progress", { broadcastId: activeBroadcast.id, status: "resumed" });
    res.json({ success: true, message: "Broadcast resumed" });
  } else {
    res.json({ success: false, message: "No active broadcast" });
  }
});

/**
 * POST /api/whatsapp/broadcast/abort
 * Abort active broadcast
 */
router.post("/broadcast/abort", (req: Request, res: Response) => {
  if (activeBroadcast) {
    activeBroadcast.aborted = true;
    activeBroadcast.paused = false;
    res.json({ success: true, message: "Broadcast abort requested" });
  } else {
    res.json({ success: false, message: "No active broadcast" });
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

      // Send response if any — but NEVER to status@broadcast or @lid
      if (response && msg.from !== "status@broadcast" && !msg.from?.includes("@broadcast") && !msg.from?.includes("@lid")) {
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
