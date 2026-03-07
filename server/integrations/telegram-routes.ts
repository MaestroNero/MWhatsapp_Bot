/**
 * Telegram Bot API Routes
 */

import { Router, Request, Response } from "express";
import { telegramBot } from "./telegram-bot";

const router = Router();

/**
 * GET /api/telegram/status
 * Get bot status
 */
router.get("/status", (req: Request, res: Response) => {
  res.json({
    isActive: telegramBot.isActive(),
    hasToken: !!process.env.TELEGRAM_BOT_TOKEN,
    hasAdminId: !!process.env.TELEGRAM_ADMIN_CHAT_ID,
  });
});

/**
 * POST /api/telegram/start
 * Start the bot
 */
router.post("/start", async (req: Request, res: Response) => {
  try {
    const token = process.env.TELEGRAM_BOT_TOKEN;
    const adminChatId = process.env.TELEGRAM_ADMIN_CHAT_ID;

    if (!token) {
      return res.status(400).json({ success: false, error: "TELEGRAM_BOT_TOKEN not configured" });
    }

    await telegramBot.initialize({
      token,
      adminChatId: adminChatId || "",
      isActive: true,
    });

    res.json({ success: true, message: "Bot started" });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/telegram/stop
 * Stop the bot
 */
router.post("/stop", async (req: Request, res: Response) => {
  try {
    await telegramBot.stop();
    res.json({ success: true, message: "Bot stopped" });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/telegram/notify
 * Send notification to admin
 */
router.post("/notify", async (req: Request, res: Response) => {
  try {
    const { message, silent } = req.body;

    if (!message) {
      return res.status(400).json({ success: false, error: "Message required" });
    }

    await telegramBot.sendNotification(message, { silent });
    res.json({ success: true });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/telegram/test
 * Send test message
 */
router.post("/test", async (req: Request, res: Response) => {
  try {
    await telegramBot.sendNotification("🧪 *رسالة اختبار*\n\nهذه رسالة اختبار من NexusFlow");
    res.json({ success: true, message: "Test message sent" });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * GET /api/telegram/stats
 * Get Telegram bot statistics
 */
router.get("/stats", async (req: Request, res: Response) => {
  try {
    // Get message stats from database
    const { storage } = await import("../storage");
    const stats = await storage.getMessageStats();
    
    res.json({
      messagesToday: stats.today || 0,
      messagesTotal: stats.total || 0,
      commandsUsed: 0, // TODO: Track command usage
      lastActive: stats.lastActive || null,
      successRate: stats.total ? Math.round((stats.success / stats.total) * 100) : 0,
    });
  } catch (error: any) {
    console.error("[Telegram Routes] Stats error:", error);
    res.status(500).json({ 
      messagesToday: 0, 
      messagesTotal: 0, 
      commandsUsed: 0, 
      lastActive: null 
    });
  }
});

export default router;
