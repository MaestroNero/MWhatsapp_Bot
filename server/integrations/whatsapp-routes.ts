/**
 * WhatsApp API Routes
 * Handles WhatsApp connection, QR code, and messaging
 */

import { Router, Request, Response } from "express";
import { whatsappService, WhatsAppMessage } from "./whatsapp";
import { storage } from "../storage";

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
 * Send a message
 */
router.post("/send", async (req: Request, res: Response) => {
  try {
    const { to, message, mediaUrl, mediaType, caption } = req.body;

    if (!to || !message) {
      return res.status(400).json({ success: false, error: "Missing 'to' or 'message'" });
    }

    const result = await whatsappService.sendMessage({
      to,
      message,
      mediaUrl,
      mediaType,
      caption,
    });

    res.json({ success: result });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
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
    const { contacts, message, mediaUrl } = req.body;

    if (!contacts || !Array.isArray(contacts) || !message) {
      return res.status(400).json({ success: false, error: "Missing 'contacts' array or 'message'" });
    }

    const results = {
      total: contacts.length,
      sent: 0,
      failed: 0,
      errors: [] as string[],
    };

    for (const contact of contacts) {
      try {
        await whatsappService.sendMessage({
          to: contact,
          message,
          mediaUrl,
        });
        results.sent++;

        // Add delay to avoid rate limiting
        await new Promise((resolve) => setTimeout(resolve, 1000));
      } catch (error: any) {
        results.failed++;
        results.errors.push(`${contact}: ${error.message}`);
      }
    }

    res.json({ success: true, results });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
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

      // Send response if any
      if (response) {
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
