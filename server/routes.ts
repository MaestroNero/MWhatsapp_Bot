import type { Express, Request, Response, NextFunction } from "express";
import { type Server } from "http";
import * as fs from "fs";
import * as path from "path";
import { storage, verifyPassword } from "./storage";
import { authMiddleware, createSession, deleteSession, getSession } from "./auth";
import { api } from "@shared/routes";
import { z } from "zod";
import {
  insertUserSchema, insertContactSchema, insertGroupSchema,
  insertKeywordRuleSchema, insertTemplateSchema, insertBlockedWordSchema,
  updateUserSchema, updateContactSchema, blockContactSchema,
  updateGroupSchema, updateKeywordRuleSchema, updateTemplateSchema,
  updateBlockedWordSchema, updateAiConfigSchema, updateAntiSpamSchema,
  updateAutoReplySchema, updateTelegramConfigSchema, updateBotSettingsSchema,
  testRuleSchema, scheduleMessageSchema, scheduleBroadcastSchema, editJobSchema,
  updateWorkflowSchema, updateProductSchema, updateOrderSchema,
} from "@shared/schema";
import OpenAI from "openai";
import { processKeywordRules, checkBlockedWords, testMessage } from "./keyword-engine";
import { whatsappService } from "./integrations/whatsapp";
// import { telegramBot } from "./integrations/telegram-bot"; // Old version
import { telegramBotEnhanced as telegramBot } from "./integrations/telegram-bot-enhanced"; // Enhanced version with Reply Keyboard
import { emitNewMessage, emitMessageStatus, emitStatsUpdate, emitNotification, emitDataChanged } from "./websocket";
import { db } from "./db";
import { contacts, messages, violations, telegramForwardLog, telegramConfig as telegramConfigTable } from "@shared/schema";
import { gt, lt, and, eq } from "drizzle-orm";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { log } from "./index";

// ========================
// AI CLIENT - dynamic based on stored config
// ========================
let ai: OpenAI = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY || "dummy",
  baseURL: process.env.OPENAI_BASE_URL,
});

// Provider base URLs
const PROVIDER_URLS: Record<string, string> = {
  openai: "https://api.openai.com/v1",
  anthropic: "https://api.anthropic.com/v1",
  groq: "https://api.groq.com/openai/v1",
  google: "https://generativelanguage.googleapis.com/v1beta/openai",
  copilot: "https://api.githubcopilot.com",
  deepseek: "https://api.deepseek.com/v1",
  openrouter: "https://openrouter.ai/api/v1",
  xai: "https://api.x.ai/v1",
  together: "https://api.together.xyz/v1",
  custom: "http://localhost:11434/v1",
};

async function getAiClient(): Promise<OpenAI> {
  try {
    const cfg = await storage.getAiConfig();
    if (cfg.apiKey) {
      const baseURL = cfg.baseUrl || PROVIDER_URLS[cfg.provider] || PROVIDER_URLS.openai;
      return new OpenAI({ apiKey: cfg.apiKey, baseURL });
    }
  } catch {}
  return ai;
}

// Rebuild global AI client from config on startup
(async () => {
  try {
    const cfg = await storage.getAiConfig();
    if (cfg.apiKey) {
      const baseURL = cfg.baseUrl || PROVIDER_URLS[cfg.provider] || PROVIDER_URLS.openai;
      ai = new OpenAI({ apiKey: cfg.apiKey, baseURL });
      console.log(`[AI] Config loaded: provider=${cfg.provider}, model=${cfg.model}`);
    }
  } catch {}
})();

// ========================
// RATE LIMITERS
// ========================
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // max 10 login attempts per IP per window
  message: { message: "محاولات كثيرة - يرجى المحاولة بعد 15 دقيقة" },
  standardHeaders: true,
  legacyHeaders: false,
});

const webhookLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 120, // max 120 webhook calls per minute
  message: { message: "Too many requests" },
  standardHeaders: true,
  legacyHeaders: false,
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200, // 200 requests per minute per IP
  message: { message: "طلبات كثيرة - يرجى الانتظار" },
  standardHeaders: true,
  legacyHeaders: false,
});

// ========================
// REGISTER ALL ROUTES
// ========================
export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  // Cookie parser for auth tokens
  app.use(cookieParser());

  // CSRF-ish: for cookie-authenticated mutating requests, require same-origin
  app.use("/api", (req, res, next) => {
    if (!["POST", "PUT", "PATCH", "DELETE"].includes(req.method)) return next();
    // Public webhook + login are exempt (webhook uses shared secret; login has no cookie yet)
    if (
      req.path.startsWith("/v1/webhooks/") ||
      req.path === "/auth/login" ||
      req.path === "/auth/register" ||
      req.path === "/auth/forgot-password" ||
      req.path === "/auth/reset-password"
    ) return next();
    const hasCookie = !!req.cookies?.token;
    if (!hasCookie) return next(); // Bearer-only clients don't need Origin
    const origin = req.headers.origin || "";
    const referer = req.headers.referer || "";
    const host = req.headers.host || "";
    const allowed = (process.env.CORS_ORIGINS || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const okOrigin =
      !origin ||
      origin.includes(host) ||
      allowed.some((o) => origin === o) ||
      (process.env.NODE_ENV !== "production" && /localhost|127\.0\.0\.1/.test(origin));
    const okReferer = !referer || referer.includes(host) || allowed.some((o) => referer.startsWith(o));
    if (!okOrigin || !okReferer) {
      return res.status(403).json({ message: "Origin غير مسموح" });
    }
    next();
  });

  // Apply general API rate limit
  app.use("/api/", apiLimiter);

  // ========================
  // MEDIA SERVING ENDPOINT
  // ========================
  const MEDIA_DIR = path.resolve("./data/media");
  app.get("/api/media/:filename", authMiddleware(), (req: Request, res: Response) => {
    try {
      const filename = path.basename(String(req.params.filename));
      // Security: prevent directory traversal (canonical path check)
      if (!filename || filename !== String(req.params.filename) || filename.includes("..")) {
        return res.status(400).json({ error: "Invalid filename" });
      }
      const filepath = path.resolve(MEDIA_DIR, filename);
      if (!filepath.startsWith(MEDIA_DIR + path.sep)) {
        return res.status(400).json({ error: "Invalid filename" });
      }
      if (!fs.existsSync(filepath)) {
        return res.status(404).json({ error: "Media not found" });
      }
      // Determine content type from extension
      const ext = path.extname(filename).toLowerCase();
      const mimeMap: Record<string, string> = {
        ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp",
        ".mp4": "video/mp4", ".avi": "video/x-msvideo", ".mov": "video/quicktime", ".webm": "video/webm",
        ".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".opus": "audio/opus", ".m4a": "audio/mp4",
        ".pdf": "application/pdf", ".doc": "application/msword", ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".xls": "application/vnd.ms-excel", ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        ".zip": "application/zip", ".rar": "application/x-rar-compressed",
      };
      const contentType = mimeMap[ext] || "application/octet-stream";
      res.setHeader("Content-Type", contentType);
      res.setHeader("Cache-Control", "public, max-age=86400");
      const stat = fs.statSync(filepath);
      res.setHeader("Content-Length", stat.size);
      fs.createReadStream(filepath).pipe(res);
    } catch (err) {
      console.error("[Media] Error serving file:", err);
      res.status(500).json({ error: "Failed to serve media" });
    }
  });

  // Seed defaults on startup
  storage.seedDefaults().catch(console.error);

  // SaaS layer (public site, customer, super-admin APIs)
  const { registerSaasRoutes } = await import("./routes-saas");
  registerSaasRoutes(app);

  const { registerApiV1Routes, registerWhatsAppCloudWebhook } = await import("./routes-api-v1");
  registerApiV1Routes(app);
  registerWhatsAppCloudWebhook(app);

  // ======================
  // AUTH ROUTES
  // ======================
  app.post(api.auth.login.path, loginLimiter, async (req, res) => {
    try {
      const { username, password } = api.auth.login.input.parse(req.body);
      const user = await storage.getUserByUsername(username);

      if (!user) return res.status(401).json({ message: "اسم المستخدم أو كلمة المرور غير صحيحة" });
      if (!user.isActive) return res.status(401).json({ message: "الحساب معطل" });
      if (user.lockedUntil && user.lockedUntil > new Date()) {
        return res.status(401).json({ message: "الحساب مقفل مؤقتاً بسبب محاولات فاشلة متعددة" });
      }

      const valid = verifyPassword(password, user.password);
      if (!valid) {
        await storage.recordFailedLogin(user.id);
        return res.status(401).json({ message: "اسم المستخدم أو كلمة المرور غير صحيحة" });
      }

      await storage.recordLogin(user.id);
      const token = createSession({
        userId: user.id,
        role: user.role,
        username: user.username,
        tenantId: (user as any).tenantId ?? null,
      });

      await storage.createAuditLog({
        userId: user.id,
        action: "login",
        target: "auth",
        details: `تسجيل دخول: ${user.username}`,
        ipAddress: req.ip,
      });

      res.cookie("token", token, { httpOnly: true, maxAge: 7 * 24 * 60 * 60 * 1000, sameSite: "lax", path: "/", secure: process.env.NODE_ENV === "production" });
      const { password: _, ...safeUser } = user;
      const homePath =
        user.role === "super_admin" ? "/admin" : user.role === "customer" ? "/dashboard" : "/app";
      // Cookie is the sole auth transport — do not echo the session token in JSON
      res.json({ user: safeUser, homePath });
    } catch (err) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      return res.status(500).json({ message: "خطأ في الخادم" });
    }
  });

  app.post(api.auth.logout.path, (req, res) => {
    const token = req.headers.authorization?.replace("Bearer ", "") || req.cookies?.token;
    if (token) {
      deleteSession(token);
    }
    res.clearCookie("token");
    res.json({ message: "تم تسجيل الخروج" });
  });

  app.get(api.auth.me.path, authMiddleware(), async (req, res) => {
    const session = (req as any).user;
    const user = await storage.getUser(session.userId);
    if (!user) return res.status(401).json({ message: "المستخدم غير موجود" });
    const { password: _, ...safeUser } = user;
    res.json(safeUser);
  });

  // ======================
  // USERS ROUTES (admin only)
  // ======================
  app.get(api.users.list.path, authMiddleware("admin"), async (_req, res) => {
    const all = await storage.getUsers();
    const safe = all.map(({ password: _, ...u }) => u);
    res.json(safe);
  });

  app.post(api.users.create.path, authMiddleware("super_admin"), async (req, res) => {
    try {
      const data = insertUserSchema.parse(req.body);
      const user = await storage.createUser(data);
      const { password: _, ...safe } = user;
      await storage.createAuditLog({ userId: (req as any).user.userId, action: "create_user", target: `user:${user.id}`, details: `إنشاء مستخدم: ${user.username}` });
      res.json(safe);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      if (err?.code === "ER_DUP_ENTRY") return res.status(400).json({ message: "اسم المستخدم موجود مسبقاً" });
      res.status(500).json({ message: "خطأ في إنشاء المستخدم" });
    }
  });

  app.patch("/api/users/:id", authMiddleware("super_admin"), async (req, res) => {
    try {
      const data = updateUserSchema.parse(req.body);
      const user = await storage.updateUser(Number(req.params.id), data);
      if (!user) return res.status(404).json({ message: "المستخدم غير موجود" });
      const { password: _, ...safe } = user;
      res.json(safe);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في تحديث المستخدم" });
    }
  });

  app.delete("/api/users/:id", authMiddleware("super_admin"), async (req, res) => {
    await storage.deleteUser(Number(req.params.id));
    res.json({ message: "تم حذف المستخدم" });
  });

  // ======================
  // ANALYTICS ROUTES
  // ======================
  app.get("/api/analytics/overview", authMiddleware(), async (req, res) => {
    const period = (req.query.period as string) || "7d";
    const data = await storage.getAnalyticsOverview(period);
    res.json(data);
  });

  app.get("/api/analytics/timeline", authMiddleware(), async (req, res) => {
    const period = (req.query.period as string) || "7d";
    const data = await storage.getAnalyticsTimeline(period);
    res.json(data);
  });

  app.get("/api/analytics/heatmap", authMiddleware(), async (req, res) => {
    const period = (req.query.period as string) || "7d";
    const data = await storage.getAnalyticsHourlyHeatmap(period);
    res.json(data);
  });

  app.get("/api/analytics/top-contacts", authMiddleware(), async (req, res) => {
    const period = (req.query.period as string) || "7d";
    const limit = Number(req.query.limit) || 10;
    const data = await storage.getAnalyticsTopContacts(period, limit);
    res.json(data);
  });

  app.get("/api/analytics/previous-period", authMiddleware(), async (req, res) => {
    const period = (req.query.period as string) || "7d";
    const data = await storage.getAnalyticsPreviousPeriod(period);
    res.json(data);
  });

  app.get("/api/analytics/media-stats", authMiddleware(), async (req, res) => {
    const period = (req.query.period as string) || "7d";
    const data = await storage.getAnalyticsMediaStats(period);
    res.json(data);
  });

  app.get("/api/analytics/export", authMiddleware(), async (req, res) => {
    const period = (req.query.period as string) || "7d";
    const rows = await storage.getAnalyticsExport(period);
    
    // Build CSV
    const header = "ID,الاسم,الهاتف,المنصة,المحتوى,الاتجاه,مجموعة,اسم المجموعة,الحالة,رد AI,التاريخ";
    const csvRows = rows.map((r: any) => {
      const content = String(r.content || "").replace(/"/g, '""').replace(/\n/g, " ");
      const aiResp = String(r.aiResponse || "").replace(/"/g, '""').replace(/\n/g, " ");
      return `${r.id},"${r.senderName || ""}","${r.senderPhone || ""}","${r.platform}","${content}","${r.direction}","${r.isGroup ? "نعم" : "لا"}","${r.groupName || ""}","${r.status}","${aiResp}","${r.createdAt}"`;
    });
    
    const csv = "\uFEFF" + header + "\n" + csvRows.join("\n"); // BOM for Arabic support in Excel
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename=analytics-${period}-${new Date().toISOString().split("T")[0]}.csv`);
    res.send(csv);
  });

  // ======================
  // MESSAGES ROUTES
  // ======================
  app.get("/api/messages/stats", authMiddleware(), async (_req, res) => {
    const stats = await storage.getMessageStats();
    res.json(stats);
  });

  app.get(api.messages.list.path, authMiddleware(), async (req, res) => {
    const { platform, status, search, limit, offset, conversationId } = req.query;
    const clampedLimit = Math.min(Math.max(Number(limit) || 100, 1), 500);
    const clampedOffset = Math.max(Number(offset) || 0, 0);
    const msgs = await storage.getMessages({
      platform: platform as string,
      status: status as string,
      search: search as string,
      conversationId: conversationId as string,
      limit: clampedLimit,
      offset: clampedOffset,
    });
    res.json(msgs);
  });

  app.get("/api/messages/:id", authMiddleware(), async (req, res) => {
    const msg = await storage.getMessage(Number(req.params.id));
    if (!msg) return res.status(404).json({ message: "الرسالة غير موجودة" });
    res.json(msg);
  });

  // Edit message content
  app.patch("/api/messages/:id", authMiddleware("moderator"), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const msg = await storage.getMessage(id);
      if (!msg) return res.status(404).json({ message: "الرسالة غير موجودة" });
      const { content } = req.body;
      if (!content || typeof content !== "string" || content.trim().length === 0) {
        return res.status(400).json({ message: "محتوى الرسالة مطلوب" });
      }
      await storage.updateMessage(id, { content: content.trim() });
      const updated = await storage.getMessage(id);
      emitDataChanged("messages");
      res.json(updated);
    } catch (error) {
      res.status(500).json({ message: "فشل تعديل الرسالة" });
    }
  });

  app.delete("/api/messages/:id", authMiddleware("admin"), async (req, res) => {
    await storage.deleteMessage(Number(req.params.id));
    emitDataChanged("messages");
    res.json({ message: "تم حذف الرسالة" });
  });

  // ======================
  // WEBHOOK (public endpoint - rate limited + shared secret)
  // ======================
  app.post(api.webhook.receive.path, webhookLimiter, async (req, res) => {
    try {
      const webhookSecret = process.env.WEBHOOK_SECRET;
      if (!webhookSecret) {
        return res.status(503).json({ message: "Webhook not configured (WEBHOOK_SECRET missing)" });
      }
      // Header-only — never accept ?secret= (leaks via logs/proxies)
      const providedSecret =
        (req.headers["x-webhook-secret"] as string | undefined) ||
        (req.headers["x-api-key"] as string | undefined);
      const sessionToken = req.headers.authorization?.replace("Bearer ", "") || req.cookies?.token;
      const hasSession = !!(sessionToken && getSession(sessionToken));

      if (!hasSession && providedSecret !== webhookSecret) {
        return res.status(401).json({ message: "Webhook secret required" });
      }

      const input = api.webhook.receive.input.parse(req.body);
      const senderPhone = input.sender.phone || input.sender.id;

      // 1. Check if sender is blocked
      const contact = await storage.getContactByPhone(senderPhone);
      if (contact?.isBlocked) {
        // Check if block expired
        if (contact.blockExpiresAt && contact.blockExpiresAt < new Date()) {
          await storage.unblockContact(contact.id);
          // Real WhatsApp unblock
          if (contact.platform === "whatsapp" && contact.phone) {
            await whatsappService.unblockContact(contact.phone);
            whatsappService.cancelAutoUnblock(contact.phone);
          }
        } else {
          return res.status(200).json({ status: "blocked", data: { message_id: input.message.id } });
        }
      }

      // 2. Check group settings
      const isGroup = !!input.group;
      if (isGroup && input.group) {
        const group = await storage.getGroupByGroupId(input.group.id);
        if (group && !group.isActive) {
          return res.status(200).json({ status: "group_disabled", data: { message_id: input.message.id } });
        }
      }

      // 3. Check blocked words
      const blockedCheck = await checkBlockedWords(input.message.content);
      if (blockedCheck.blocked) {
        // Get anti-spam config for dynamic thresholds
        const spamConfig = await storage.getAntiSpamConfig();
        const warningsThreshold = spamConfig.warningsBeforeBlock || 3;
        const blockDurationSec = spamConfig.blockDuration || 3600;
        const blockDelay = ((spamConfig as any).blockDelaySeconds ?? 5) * 1000;
        const shouldNotify = (spamConfig as any).sendBlockNotification !== false;
        const customBlockMsg = (spamConfig as any).blockNotificationMessage || null;
        
        // Auto-create or update contact, log violation
        const existingContact = contact || await storage.getContactByPhone(senderPhone);
        if (existingContact) {
          const newWarnings = (existingContact.warnings || 0) + 1;
          await storage.updateContact(existingContact.id, { warnings: newWarnings } as any);
          // Auto block based on config thresholds
          if (blockedCheck.severity === "high" || newWarnings >= warningsThreshold) {
            await storage.blockContact(existingContact.id, `كلمة محظورة: ${blockedCheck.word}`, blockDurationSec);
            // Delayed real WhatsApp block: send notification first, then block after configured delay
            if (existingContact.platform === "whatsapp" && existingContact.phone) {
              const blockPhone = existingContact.phone;
              const blockDur = blockDurationSec;
              const durationText = blockDur === 0 ? "دائم" : blockDur >= 86400 ? `${Math.floor(blockDur / 86400)} يوم` : blockDur >= 3600 ? `${Math.floor(blockDur / 3600)} ساعة` : `${Math.ceil(blockDur / 60)} دقيقة`;
              // Send block notification BEFORE blocking (if enabled)
              if (shouldNotify) {
                try {
                  const notifMsg = customBlockMsg
                    ? customBlockMsg.replace('{duration}', durationText).replace('{reason}', `كلمة محظورة (${blockedCheck.word})`)
                    : `🚫 تم حظرك لمدة ${durationText} بسبب مخالفة السياسة.\nالسبب: كلمة محظورة (${blockedCheck.word})\n\nسيتم رفع الحظر تلقائياً بعد انتهاء المدة.`;
                  await whatsappService.sendMessage({ to: blockPhone, message: notifMsg });
                } catch (e) { /* silent */ }
              }
              // Delay then apply real block
              setTimeout(async () => {
                try {
                  console.log(`[WhatsApp] ⏰ Delayed block timer fired for ${blockPhone} (keyword match), applying real block...`);
                  const blockResult = await whatsappService.blockContact(blockPhone);
                  console.log(`[WhatsApp] 🔒 Delayed block ${blockResult ? 'SUCCESS' : 'FAILED'} for ${blockPhone}`);
                  if (blockDur > 0) {
                    whatsappService.scheduleAutoUnblock(blockPhone, blockDur, async (phone: string) => {
                      const c = await storage.getContactByPhone(phone);
                      if (c) await storage.unblockContact(c.id);
                      emitDataChanged("contacts", "updated");
                    });
                  }
                } catch (e) { console.error(`[WhatsApp] Delayed block error:`, e); }
              }, blockDelay);
            }
          }
        }

        await storage.createViolation({
          contactPhone: senderPhone,
          contactName: input.sender.name || null,
          platform: input.sender.platform,
          messageContent: input.message.content,
          violationType: "blocked_word",
          matchedWord: blockedCheck.word || null,
          severity: blockedCheck.severity || "medium",
          actionTaken: blockedCheck.action || "warn",
        });

        // Save message as blocked
        const blockedMsg = await storage.createMessage({
          messageId: input.message.id,
          webhookId: input.webhook_id,
          senderName: input.sender.name,
          senderPhone,
          senderPlatform: input.sender.platform,
          content: input.message.content,
          status: "blocked",
          isGroup,
          groupName: input.group?.name,
          responseMethod: "blocked_word",
        });

        emitNewMessage({
          id: blockedMsg?.id || input.message.id,
          messageId: input.message.id,
          senderName: input.sender.name,
          senderPhone,
          content: input.message.content,
          platform: input.sender.platform,
          isGroup,
          groupName: input.group?.name,
          status: "blocked",
          responseMethod: "blocked_word",
          createdAt: new Date().toISOString(),
        });
        try { const s = await storage.getMessageStats(); emitStatsUpdate(s); } catch(e) {}

        return res.status(200).json({ status: "blocked_word", data: { message_id: input.message.id } });
      }

      // 4. Auto-create/update contact
      if (!contact) {
        await storage.createContact({
          phone: senderPhone,
          name: isGroup ? (input.group?.name || input.sender.name || null) : (input.sender.name || null),
          platform: input.sender.platform,
          totalMessages: 1,
          lastMessageAt: new Date() as any,
        });
      } else {
        await storage.incrementContactMessages(contact.id, {
          name: isGroup ? (input.group?.name || contact.name) : (input.sender.name || contact.name),
        });
      }

      // 5. Process keyword rules
      const keywordResult = await processKeywordRules(input.message.content, isGroup, input.sender.platform, senderPhone, input.message.type, input.group?.id);

      if (keywordResult.matched) {
        if (keywordResult.action === "ignore") {
          const ignoredMsg = await storage.createMessage({
            messageId: input.message.id,
            webhookId: input.webhook_id,
            senderName: input.sender.name,
            senderPhone,
            senderPlatform: input.sender.platform,
            content: input.message.content,
            status: "ignored",
            isGroup,
            groupName: input.group?.name,
            responseMethod: "keyword_ignore",
            matchedRuleId: keywordResult.rule?.id,
          });
          emitNewMessage({
            id: ignoredMsg?.id || input.message.id,
            messageId: input.message.id,
            senderName: input.sender.name,
            senderPhone,
            content: input.message.content,
            platform: input.sender.platform,
            isGroup,
            status: "ignored",
            responseMethod: "keyword_ignore",
            createdAt: new Date().toISOString(),
          });
          try { const s = await storage.getMessageStats(); emitStatsUpdate(s); } catch(e) {}
          return res.status(200).json({ status: "ignored" });
        }

        if (keywordResult.action === "block") {
          const existingContact = await storage.getContactByPhone(senderPhone);
          if (existingContact) {
            const spamCfg = await storage.getAntiSpamConfig();
            const dur = spamCfg.blockDuration || 3600;
            const kwBlockDelay = ((spamCfg as any).blockDelaySeconds ?? 5) * 1000;
            const kwShouldNotify = (spamCfg as any).sendBlockNotification !== false;
            const kwCustomBlockMsg = (spamCfg as any).blockNotificationMessage || null;
            await storage.blockContact(existingContact.id, "Auto-blocked by rule", dur);
            // Real WhatsApp block with delay + schedule auto-unblock
            if (existingContact.platform === "whatsapp" && existingContact.phone) {
              const kwBlockPhone = existingContact.phone;
              const durationText = dur === 0 ? "دائم" : dur >= 86400 ? `${Math.floor(dur / 86400)} يوم` : dur >= 3600 ? `${Math.floor(dur / 3600)} ساعة` : `${Math.ceil(dur / 60)} دقيقة`;
              if (kwShouldNotify) {
                try {
                  const notifMsg = kwCustomBlockMsg
                    ? kwCustomBlockMsg.replace('{duration}', durationText).replace('{reason}', `قاعدة: ${keywordResult.rule?.name || 'auto'}`)
                    : `🚫 تم حظرك لمدة ${durationText} بسبب مخالفة القواعد.\nسيتم رفع الحظر تلقائياً بعد انتهاء المدة.`;
                  await whatsappService.sendMessage({ to: kwBlockPhone, message: notifMsg });
                } catch (e) { /* silent */ }
              }
              setTimeout(async () => {
                try {
                  console.log(`[WhatsApp] ⏰ Delayed block timer fired for ${kwBlockPhone} (keyword rule), applying real block...`);
                  const blockResult = await whatsappService.blockContact(kwBlockPhone);
                  console.log(`[WhatsApp] 🔒 Delayed block ${blockResult ? 'SUCCESS' : 'FAILED'} for ${kwBlockPhone} (keyword rule)`);
                  if (dur > 0) {
                    whatsappService.scheduleAutoUnblock(kwBlockPhone, dur, async (phone: string) => {
                      const c = await storage.getContactByPhone(phone);
                      if (c) await storage.unblockContact(c.id);
                      emitDataChanged("contacts", "updated");
                    });
                  }
                } catch (e) { console.error(`[WhatsApp] Delayed block error:`, e); }
              }, kwBlockDelay);
            }
          }
          return res.status(200).json({ status: "blocked" });
        }

        if (keywordResult.response && keywordResult.action !== "forward_ai") {
          // Replace template variables before saving/sending
          let finalResponse = keywordResult.response;
          const contactName = input.sender.name || senderPhone;
          finalResponse = finalResponse
            .replace(/\{\{name\}\}/gi, contactName)
            .replace(/\{\{phone\}\}/gi, senderPhone)
            .replace(/\{\{platform\}\}/gi, input.sender.platform || "unknown")
            .replace(/\{\{group\}\}/gi, input.group?.name || "")
            .replace(/\{\{date\}\}/gi, new Date().toLocaleDateString("ar-SA"))
            .replace(/\{\{time\}\}/gi, new Date().toLocaleTimeString("ar-SA"));

          // Template or text reply
          const msg = await storage.createMessage({
            messageId: input.message.id,
            webhookId: input.webhook_id,
            senderName: input.sender.name,
            senderPhone,
            senderPlatform: input.sender.platform,
            content: input.message.content,
            status: "success",
            aiResponse: finalResponse,
            isGroup,
            groupName: input.group?.name,
            responseMethod: keywordResult.action === "reply_template" ? "template" : "keyword",
            matchedRuleId: keywordResult.rule?.id,
          });

          emitNewMessage({
            id: msg?.id || input.message.id,
            messageId: input.message.id,
            senderName: input.sender.name,
            senderPhone,
            content: input.message.content,
            platform: input.sender.platform,
            isGroup,
            aiResponse: finalResponse,
            status: "success",
            responseMethod: keywordResult.action === "reply_template" ? "template" : "keyword",
            createdAt: new Date().toISOString(),
          });
          try { const s = await storage.getMessageStats(); emitStatsUpdate(s); } catch(e) {}

          return res.status(200).json({
            status: "success",
            data: { message_id: msg.messageId, response: { content: finalResponse } },
          });
        }
      }

      // 6. No rule matched or forward_ai → Use AI
      const msg = await storage.createMessage({
        messageId: input.message.id,
        webhookId: input.webhook_id,
        senderName: input.sender.name,
        senderPhone,
        senderPlatform: input.sender.platform,
        content: input.message.content,
        status: "processing",
        isGroup,
        groupName: input.group?.name,
        responseMethod: "ai",
        matchedRuleId: keywordResult.rule?.id,
      });

      emitNewMessage({
        id: msg?.id || input.message.id,
        messageId: input.message.id,
        senderName: input.sender.name,
        senderPhone,
        content: input.message.content,
        platform: input.sender.platform,
        isGroup,
        status: "processing",
        responseMethod: "ai",
        createdAt: new Date().toISOString(),
      });
      try { const s = await storage.getMessageStats(); emitStatsUpdate(s); } catch(e) {}

      res.status(200).json({ status: "processing", data: { message_id: msg.messageId } });

      // 7. Process AI asynchronously
      (async () => {
        try {
          const aiCfg = await storage.getAiConfig();
          if (!aiCfg.isActive) {
            await storage.updateMessage(msg.id, { status: "success", aiResponse: aiCfg.fallbackResponse });
            return;
          }

          // Check group custom prompt
          let systemPrompt = aiCfg.systemPrompt;
          if (isGroup && input.group) {
            const grp = await storage.getGroupByGroupId(input.group.id);
            if (grp?.customPrompt) systemPrompt = grp.customPrompt;
          }

          const aiClient = await getAiClient();
          const response = await aiClient.chat.completions.create({
            model: aiCfg.model,
            temperature: parseFloat(aiCfg.temperature),
            max_tokens: aiCfg.maxTokens,
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: input.message.content },
            ],
          });

          const aiText = response.choices[0]?.message.content || aiCfg.fallbackResponse;
          await storage.updateMessage(msg.id, { status: "success", aiResponse: aiText });
          emitMessageStatus(msg.messageId, "success");
          try { const s = await storage.getMessageStats(); emitStatsUpdate(s); } catch(e) {}
        } catch (error) {
          console.error("AI processing error:", error);
          const aiCfg = await storage.getAiConfig();
          await storage.updateMessage(msg.id, { status: "error", aiResponse: aiCfg.fallbackResponse });
          emitMessageStatus(msg.messageId, "error");
          try { const s = await storage.getMessageStats(); emitStatsUpdate(s); } catch(e) {}
        }
      })();
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message, field: err.errors[0].path.join(".") });
      }
      if ((err as any).code === "ER_DUP_ENTRY") {
        return res.status(400).json({ message: "تم معالجة هذا الـ Message ID مسبقاً" });
      }
      return res.status(500).json({ message: "خطأ داخلي في الخادم" });
    }
  });

  // ======================
  // CONTACTS ROUTES
  // ======================
  app.get(api.contacts.list.path, authMiddleware(), async (req, res) => {
    const { search, category, blocked } = req.query;
    const contacts = await storage.getContacts({
      search: search as string,
      category: category as string,
      isBlocked: blocked === "true" ? true : blocked === "false" ? false : undefined,
    });
    res.json(contacts);
  });

  app.get("/api/contacts/:id", authMiddleware(), async (req, res) => {
    const c = await storage.getContact(Number(req.params.id));
    if (!c) return res.status(404).json({ message: "جهة الاتصال غير موجودة" });
    res.json(c);
  });

  app.post(api.contacts.create.path, authMiddleware("moderator"), async (req, res) => {
    try {
      const data = insertContactSchema.parse(req.body);
      const c = await storage.createContact(data);
      emitDataChanged("contacts", "created");
      res.json(c);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      if (err?.code === "ER_DUP_ENTRY") return res.status(400).json({ message: "رقم الهاتف موجود مسبقاً" });
      res.status(500).json({ message: "خطأ في إنشاء جهة الاتصال" });
    }
  });

  app.patch("/api/contacts/:id", authMiddleware("moderator"), async (req, res) => {
    try {
      const data = updateContactSchema.parse(req.body);
      const contactId = Number(req.params.id);
      
      // Get old contact first to check if name changed
      const oldContact = await storage.getContact(contactId);
      if (!oldContact) return res.status(404).json({ message: "جهة الاتصال غير موجودة" });
      
      const c = await storage.updateContact(contactId, data);
      if (!c) return res.status(404).json({ message: "جهة الاتصال غير موجودة" });
      
      // If name changed, propagate to all related records
      if (data.name && data.name !== oldContact.name && oldContact.phone) {
        const phone = oldContact.phone;
        const newName = data.name;
        try {
          // Update sender_name in messages table
          await db.update(messages)
            .set({ senderName: newName })
            .where(eq(messages.senderPhone, phone));
          
          // Update contact_name in violations table
          await db.update(violations)
            .set({ contactName: newName })
            .where(eq(violations.contactPhone, phone));
          
          // Update sender_name in telegram_forward_log table
          await db.update(telegramForwardLog)
            .set({ senderName: newName })
            .where(eq(telegramForwardLog.senderPhone, phone));
          
          console.log(`[Contacts] Name propagated: "${oldContact.name}" → "${newName}" for ${phone} (messages + violations + telegram logs)`);
        } catch (propagateErr) {
          console.error(`[Contacts] Name propagation error:`, propagateErr);
          // Don't fail the main request — contact was already updated
        }
      }
      
      emitDataChanged("contacts", "updated");
      res.json(c);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في تحديث جهة الاتصال" });
    }
  });

  app.delete("/api/contacts/:id", authMiddleware("admin"), async (req, res) => {
    await storage.deleteContact(Number(req.params.id));
    await storage.createAuditLog({ userId: (req as any).user.userId, action: "delete_contact", target: `contact:${req.params.id}` });
    emitDataChanged("contacts", "deleted");
    res.json({ message: "تم حذف جهة الاتصال" });
  });

  app.post("/api/contacts/:id/block", authMiddleware("moderator"), async (req, res) => {
    try {
      const { reason, duration } = blockContactSchema.parse(req.body);
      const c = await storage.blockContact(Number(req.params.id), reason, duration);
      if (!c) return res.status(404).json({ message: "جهة الاتصال غير موجودة" });
      // Delayed real WhatsApp block: send notification first, wait configured delay, then block
      if (c.phone && c.platform === "whatsapp") {
        const spamConfig = await storage.getAntiSpamConfig();
        const blockDelay = ((spamConfig as any).blockDelaySeconds ?? 5) * 1000;
        const shouldNotify = (spamConfig as any).sendBlockNotification !== false;
        const customBlockMsg = (spamConfig as any).blockNotificationMessage || null;
        const blockPhone = c.phone;
        const blockDur = duration || 0;
        const durationText = blockDur === 0 ? "دائم" : blockDur >= 86400 ? `${Math.floor(blockDur / 86400)} يوم` : blockDur >= 3600 ? `${Math.floor(blockDur / 3600)} ساعة` : `${Math.ceil(blockDur / 60)} دقيقة`;
        // Send block notification BEFORE blocking (if enabled)
        if (shouldNotify) {
          try {
            const notifMsg = customBlockMsg
              ? customBlockMsg.replace('{duration}', durationText).replace('{reason}', reason || 'مخالفة السياسة')
              : `🚫 تم حظرك لمدة ${durationText}.\nالسبب: ${reason || 'مخالفة السياسة'}\n\nسيتم رفع الحظر تلقائياً بعد انتهاء المدة.`;
            await whatsappService.sendMessage({ to: blockPhone, message: notifMsg });
          } catch (e) { /* silent */ }
        }
        // Delay then apply real block
        setTimeout(async () => {
          try {
            console.log(`[WhatsApp] ⏰ Delayed manual block timer fired for ${blockPhone}, applying real block...`);
            const blockResult = await whatsappService.blockContact(blockPhone);
            console.log(`[WhatsApp] 🔒 Delayed manual block ${blockResult ? 'SUCCESS' : 'FAILED'} for ${blockPhone}`);
            if (blockDur > 0) {
              whatsappService.scheduleAutoUnblock(blockPhone, blockDur, async (phone: string) => {
                const contact = await storage.getContactByPhone(phone);
                if (contact) await storage.unblockContact(contact.id);
                emitDataChanged("contacts", "updated");
              });
            }
          } catch (e) { console.error(`[WhatsApp] Delayed block error:`, e); }
        }, blockDelay);
      }
      await storage.createAuditLog({ userId: (req as any).user.userId, action: "block_contact", target: `contact:${req.params.id}`, details: reason });
      emitDataChanged("contacts", "updated");
      res.json(c);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في حظر جهة الاتصال" });
    }
  });

  app.post("/api/contacts/:id/unblock", authMiddleware("moderator"), async (req, res) => {
    const c = await storage.unblockContact(Number(req.params.id));
    if (!c) return res.status(404).json({ message: "جهة الاتصال غير موجودة" });
    // Real WhatsApp unblock
    if (c.phone && c.platform === "whatsapp") {
      await whatsappService.unblockContact(c.phone);
      whatsappService.cancelAutoUnblock(c.phone);
    }
    await storage.createAuditLog({ userId: (req as any).user.userId, action: "unblock_contact", target: `contact:${req.params.id}` });
    emitDataChanged("contacts", "updated");
    res.json(c);
  });

  // ======================
  // PENALTIES MANAGEMENT (Security Page)
  // ======================
  
  // Get all penalized contacts (blocked or with warnings > 0)
  app.get("/api/penalties/contacts", authMiddleware(), async (_req, res) => {
    try {
      const allContacts = await storage.getContacts();
      const penalized = allContacts.filter((c: any) => c.isBlocked || (c.warnings && c.warnings > 0));
      res.json(penalized);
    } catch (err) {
      res.status(500).json({ message: "خطأ في جلب العقوبات" });
    }
  });

  // Reset warnings for a contact  
  app.post("/api/contacts/:id/reset-warnings", authMiddleware("moderator"), async (req, res) => {
    try {
      const c = await storage.updateContact(Number(req.params.id), { warnings: 0 } as any);
      if (!c) return res.status(404).json({ message: "جهة الاتصال غير موجودة" });
      await storage.createAuditLog({ userId: (req as any).user.userId, action: "reset_warnings", target: `contact:${req.params.id}` });
      emitDataChanged("contacts", "updated");
      res.json(c);
    } catch (err) {
      res.status(500).json({ message: "خطأ في إعادة تعيين التحذيرات" });
    }
  });

  // Bulk reset all warnings
  app.post("/api/penalties/reset-all-warnings", authMiddleware("admin"), async (_req, res) => {
    try {
      await db.update(contacts).set({ warnings: 0, updatedAt: new Date() }).where(gt(contacts.warnings, 0));
      await storage.createAuditLog({ userId: (_req as any).user.userId, action: "reset_all_warnings", target: "all" });
      emitDataChanged("contacts", "updated");
      res.json({ message: "تم إعادة تعيين جميع التحذيرات" });
    } catch (err) {
      res.status(500).json({ message: "خطأ في إعادة تعيين التحذيرات" });
    }
  });

  // Bulk unblock all contacts
  app.post("/api/penalties/unblock-all", authMiddleware("admin"), async (_req, res) => {
    try {
      const blockedContacts = await storage.getContacts({ isBlocked: true });
      let count = 0;
      for (const c of blockedContacts) {
        await storage.unblockContact(c.id);
        if (c.phone && c.platform === "whatsapp") {
          try {
            await whatsappService.unblockContact(c.phone);
            whatsappService.cancelAutoUnblock(c.phone);
          } catch (e) { /* silent */ }
        }
        count++;
      }
      await storage.createAuditLog({ userId: (_req as any).user.userId, action: "unblock_all", target: `${count} contacts` });
      emitDataChanged("contacts", "updated");
      res.json({ message: `تم فك حظر ${count} جهة اتصال`, count });
    } catch (err) {
      res.status(500).json({ message: "خطأ في فك الحظر الجماعي" });
    }
  });

  // Auto-clear expired warnings (called periodically or on demand)
  app.post("/api/penalties/clear-expired-warnings", authMiddleware("admin"), async (_req, res) => {
    try {
      const spamConfig = await storage.getAntiSpamConfig();
      const expiryDays = (spamConfig as any).warningExpiryDays ?? 7;
      if (expiryDays <= 0) return res.json({ message: "تنظيف التحذيرات معطل", cleared: 0 });
      const cutoffDate = new Date(Date.now() - expiryDays * 24 * 60 * 60 * 1000);
      // Reset warnings for contacts whose last warning was before the cutoff
      // We use updatedAt as a proxy for last warning time
      const result = await db.update(contacts)
        .set({ warnings: 0, updatedAt: new Date() })
        .where(and(
          gt(contacts.warnings, 0),
          eq(contacts.isBlocked, false),
          lt(contacts.updatedAt, cutoffDate)
        ));
      emitDataChanged("contacts", "updated");
      res.json({ message: "تم تنظيف التحذيرات المنتهية", cleared: (result as any)[0]?.affectedRows || 0 });
    } catch (err) {
      res.status(500).json({ message: "خطأ في تنظيف التحذيرات" });
    }
  });

  // ======================
  // GROUPS ROUTES
  // ======================
  app.get(api.groups.list.path, authMiddleware(), async (_req, res) => {
    res.json(await storage.getGroups());
  });

  app.get("/api/groups/:id", authMiddleware(), async (req, res) => {
    const g = await storage.getGroup(Number(req.params.id));
    if (!g) return res.status(404).json({ message: "المجموعة غير موجودة" });
    res.json(g);
  });

  app.post(api.groups.create.path, authMiddleware("admin"), async (req, res) => {
    try {
      const data = insertGroupSchema.parse(req.body);
      const g = await storage.createGroup(data);
      res.json(g);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      if (err?.code === "ER_DUP_ENTRY") return res.status(400).json({ message: "المجموعة موجودة مسبقاً" });
      res.status(500).json({ message: "خطأ في إنشاء المجموعة" });
    }
  });

  app.patch("/api/groups/:id", authMiddleware("admin"), async (req, res) => {
    try {
      const data = updateGroupSchema.parse(req.body);
      const g = await storage.updateGroup(Number(req.params.id), data);
      if (!g) return res.status(404).json({ message: "المجموعة غير موجودة" });
      res.json(g);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في تحديث المجموعة" });
    }
  });

  app.delete("/api/groups/:id", authMiddleware("admin"), async (req, res) => {
    await storage.deleteGroup(Number(req.params.id));
    res.json({ message: "تم حذف المجموعة" });
  });

  // ======================
  // KEYWORD RULES ROUTES
  // ======================
  app.get(api.rules.list.path, authMiddleware(), async (_req, res) => {
    res.json(await storage.getKeywordRules());
  });

  app.get("/api/rules/:id", authMiddleware(), async (req, res) => {
    const r = await storage.getKeywordRule(Number(req.params.id));
    if (!r) return res.status(404).json({ message: "القاعدة غير موجودة" });
    res.json(r);
  });

  app.post(api.rules.create.path, authMiddleware("admin"), async (req, res) => {
    try {
      const data = insertKeywordRuleSchema.parse(req.body);
      const r = await storage.createKeywordRule(data);
      await storage.createAuditLog({ userId: (req as any).user.userId, action: "create_rule", target: `rule:${r.id}`, details: `قاعدة جديدة: ${r.name}` });
      emitDataChanged("rules", "created");
      res.json(r);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في إنشاء القاعدة" });
    }
  });

  app.patch("/api/rules/:id", authMiddleware("admin"), async (req, res) => {
    try {
      const data = updateKeywordRuleSchema.parse(req.body);
      const r = await storage.updateKeywordRule(Number(req.params.id), data);
      if (!r) return res.status(404).json({ message: "القاعدة غير موجودة" });
      emitDataChanged("rules", "updated");
      res.json(r);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في تحديث القاعدة" });
    }
  });

  app.delete("/api/rules/:id", authMiddleware("admin"), async (req, res) => {
    await storage.deleteKeywordRule(Number(req.params.id));
    await storage.createAuditLog({ userId: (req as any).user.userId, action: "delete_rule", target: `rule:${req.params.id}` });
    emitDataChanged("rules", "deleted");
    res.json({ message: "تم حذف القاعدة" });
  });

  // Reset hit count for a rule
  app.post("/api/rules/:id/reset-hits", authMiddleware("admin"), async (req, res) => {
    await storage.resetRuleHitCount(Number(req.params.id));
    emitDataChanged("rules", "updated");
    res.json({ message: "تم إعادة تعيين العداد" });
  });

  // Clone a rule
  app.post("/api/rules/:id/clone", authMiddleware("admin"), async (req, res) => {
    try {
      const original = await storage.getKeywordRule(Number(req.params.id));
      if (!original) return res.status(404).json({ message: "القاعدة غير موجودة" });
      const { id, createdAt, updatedAt, hitCount, ...cloneData } = original as any;
      cloneData.name = `${original.name} (نسخة)`;
      const cloned = await storage.createKeywordRule(cloneData);
      emitDataChanged("rules", "created");
      res.json(cloned);
    } catch (err) {
      res.status(500).json({ message: "خطأ في نسخ القاعدة" });
    }
  });

  // Export all rules as JSON
  app.get("/api/rules/export/all", authMiddleware("admin"), async (_req, res) => {
    const allRules = await storage.getKeywordRules();
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", "attachment; filename=rules-export.json");
    res.json(allRules);
  });

  // Import rules from JSON
  app.post("/api/rules/import", authMiddleware("admin"), async (req, res) => {
    try {
      const rules = req.body;
      if (!Array.isArray(rules)) return res.status(400).json({ message: "البيانات يجب أن تكون مصفوفة" });
      let imported = 0;
      for (const rule of rules) {
        const { id, createdAt, updatedAt, hitCount, ...ruleData } = rule;
        await storage.createKeywordRule(ruleData);
        imported++;
      }
      emitDataChanged("rules", "created");
      res.json({ message: `تم استيراد ${imported} قاعدة`, count: imported });
    } catch (err) {
      res.status(500).json({ message: "خطأ في استيراد القواعد" });
    }
  });

  app.post(api.rules.test.path, authMiddleware(), async (req, res) => {
    try {
      const { content, isGroup, platform } = testRuleSchema.parse(req.body);
      const result = await testMessage(content, isGroup, platform);
      res.json(result);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في اختبار القاعدة" });
    }
  });

  // ======================
  // TEMPLATES ROUTES
  // ======================
  app.get(api.templates.list.path, authMiddleware(), async (_req, res) => {
    res.json(await storage.getTemplates());
  });

  // Export/import/bulk MUST be registered before "/:id" or "export" is treated as an id
  app.get("/api/templates/export", authMiddleware("admin"), async (_req, res) => {
    const all = await storage.getTemplates();
    const exportData = all.map(({ id, usageCount, createdAt, updatedAt, ...rest }: any) => rest);
    res.setHeader("Content-Disposition", "attachment; filename=templates-export.json");
    res.json(exportData);
  });

  app.post("/api/templates/import", authMiddleware("admin"), async (req, res) => {
    try {
      const items = req.body;
      if (!Array.isArray(items)) return res.status(400).json({ message: "يجب إرسال مصفوفة من القوالب" });
      let imported = 0, skipped = 0;
      for (const item of items) {
        try {
          const data = insertTemplateSchema.parse(item);
          await storage.createTemplate(data);
          imported++;
        } catch { skipped++; }
      }
      emitDataChanged("templates", "created");
      res.json({ message: `تم استيراد ${imported} قالب، تم تخطي ${skipped}` });
    } catch {
      res.status(500).json({ message: "خطأ في استيراد القوالب" });
    }
  });

  app.post("/api/templates/bulk", authMiddleware("admin"), async (req, res) => {
    try {
      const { action, ids, data } = req.body;
      if (!Array.isArray(ids) || ids.length === 0) return res.status(400).json({ message: "يجب تحديد قوالب" });
      if (action === "delete") {
        await storage.bulkDeleteTemplates(ids);
      } else if (action === "update") {
        await storage.bulkUpdateTemplates(ids, data || {});
      } else {
        return res.status(400).json({ message: "إجراء غير صالح" });
      }
      emitDataChanged("templates", action === "delete" ? "deleted" : "updated");
      res.json({ message: `تم تنفيذ العملية على ${ids.length} قالب` });
    } catch {
      res.status(500).json({ message: "خطأ في العملية الجماعية" });
    }
  });

  app.get("/api/templates/:id", authMiddleware(), async (req, res) => {
    const t = await storage.getTemplate(Number(req.params.id));
    if (!t) return res.status(404).json({ message: "القالب غير موجود" });
    res.json(t);
  });

  app.post(api.templates.create.path, authMiddleware("admin"), async (req, res) => {
    try {
      const data = insertTemplateSchema.parse(req.body);
      const t = await storage.createTemplate(data);
      emitDataChanged("templates", "created");
      res.json(t);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      if (err?.code === "ER_DUP_ENTRY") return res.status(400).json({ message: "اسم القالب موجود مسبقاً" });
      res.status(500).json({ message: "خطأ في إنشاء القالب" });
    }
  });

  app.patch("/api/templates/:id", authMiddleware("admin"), async (req, res) => {
    try {
      const data = updateTemplateSchema.parse(req.body);
      const t = await storage.updateTemplate(Number(req.params.id), data);
      if (!t) return res.status(404).json({ message: "القالب غير موجود" });
      emitDataChanged("templates", "updated");
      res.json(t);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في تحديث القالب" });
    }
  });

  app.delete("/api/templates/:id", authMiddleware("admin"), async (req, res) => {
    await storage.deleteTemplate(Number(req.params.id));
    emitDataChanged("templates", "deleted");
    res.json({ message: "تم حذف القالب" });
  });

  // Clone template
  app.post("/api/templates/:id/clone", authMiddleware("admin"), async (req, res) => {
    try {
      const cloned = await storage.cloneTemplate(Number(req.params.id));
      if (!cloned) return res.status(404).json({ message: "القالب غير موجود" });
      emitDataChanged("templates", "created");
      res.json(cloned);
    } catch (err: any) {
      if (err?.code === "ER_DUP_ENTRY") return res.status(400).json({ message: "اسم القالب المنسوخ موجود مسبقاً" });
      res.status(500).json({ message: "خطأ في نسخ القالب" });
    }
  });

  // Reset usage count
  app.post("/api/templates/:id/reset-usage", authMiddleware("admin"), async (req, res) => {
    await storage.resetTemplateUsage(Number(req.params.id));
    emitDataChanged("templates", "updated");
    res.json({ message: "تم إعادة تعيين عداد الاستخدام" });
  });

  // ======================
  // BLOCKED WORDS ROUTES
  // ======================
  app.get(api.blockedWords.list.path, authMiddleware(), async (_req, res) => {
    res.json(await storage.getBlockedWords());
  });

  app.post(api.blockedWords.create.path, authMiddleware("admin"), async (req, res) => {
    try {
      const data = insertBlockedWordSchema.parse(req.body);
      const w = await storage.createBlockedWord(data);
      await storage.createAuditLog({ userId: (req as any).user.userId, action: "create_blocked_word", details: `كلمة محظورة: ${w.word}` });
      emitDataChanged("blocked-words", "created");
      res.json(w);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في إضافة الكلمة" });
    }
  });

  app.patch("/api/blocked-words/:id", authMiddleware("admin"), async (req, res) => {
    try {
      const data = updateBlockedWordSchema.parse(req.body);
      const w = await storage.updateBlockedWord(Number(req.params.id), data);
      if (!w) return res.status(404).json({ message: "الكلمة غير موجودة" });
      emitDataChanged("blocked-words", "updated");
      res.json(w);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في تحديث الكلمة" });
    }
  });

  app.delete("/api/blocked-words/:id", authMiddleware("admin"), async (req, res) => {
    await storage.deleteBlockedWord(Number(req.params.id));
    emitDataChanged("blocked-words", "deleted");
    res.json({ message: "تم حذف الكلمة المحظورة" });
  });

  // ======================
  // VIOLATIONS ROUTES
  // ======================
  app.get(api.violations.list.path, authMiddleware(), async (_req, res) => {
    res.json(await storage.getViolations());
  });

  app.delete("/api/violations/:id", authMiddleware("admin"), async (req, res) => {
    await storage.deleteViolation(Number(req.params.id));
    emitDataChanged("violations", "deleted");
    res.json({ message: "تم حذف المخالفة" });
  });

  app.delete("/api/violations", authMiddleware("admin"), async (_req, res) => {
    await storage.clearViolations();
    emitDataChanged("violations", "deleted");
    res.json({ message: "تم مسح جميع المخالفات" });
  });

  app.delete("/api/violations/phone/:phone", authMiddleware("admin"), async (req, res) => {
    await storage.deleteViolationsByPhone(String(req.params.phone));
    emitDataChanged("violations", "deleted");
    res.json({ message: "تم حذف مخالفات هذا الرقم" });
  });

  // ======================
  // SETTINGS ROUTES
  // ======================
  app.get(api.settings.aiConfig.path, authMiddleware(), async (_req, res) => {
    const config = await storage.getAiConfig();
    // Return masked API key for security
    const safe = { ...config, apiKey: config.apiKey ? "•".repeat(8) + config.apiKey.slice(-4) : null };
    res.json(safe);
  });

  app.patch(api.settings.updateAiConfig.path, authMiddleware("admin"), async (req, res) => {
    try {
      const data = updateAiConfigSchema.parse(req.body);
      const config = await storage.updateAiConfig(data);
      // Rebuild global AI client with new config
      if (data.apiKey || data.baseUrl || data.provider) {
        try {
          const cfg = await storage.getAiConfig();
          if (cfg.apiKey) {
            const baseURL = cfg.baseUrl || PROVIDER_URLS[cfg.provider] || PROVIDER_URLS.openai;
            ai = new OpenAI({ apiKey: cfg.apiKey, baseURL });
          }
        } catch {}
      }
      await storage.createAuditLog({ userId: (req as any).user.userId, action: "update_ai_config", details: JSON.stringify({ ...data, apiKey: data.apiKey ? "***" : undefined }) });
      emitDataChanged("ai-config", "updated");
      // Return config without exposing full API key
      const safe = { ...config, apiKey: config.apiKey ? "•".repeat(8) + config.apiKey.slice(-4) : null };
      res.json(safe);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في تحديث إعدادات الذكاء" });
    }
  });

  // ======================
  // AI ROUTES — test, models, Copilot auth
  // ======================
  app.post("/api/ai/test", authMiddleware("admin"), async (req, res) => {
    try {
      const { provider, apiKey, baseUrl, model } = req.body;
      if (!apiKey) return res.status(400).json({ message: "مفتاح API مطلوب" });

      const url = baseUrl || PROVIDER_URLS[provider] || PROVIDER_URLS.openai;
      const client = new OpenAI({ apiKey, baseURL: url });

      const completion = await client.chat.completions.create({
        model: model || "gpt-4o-mini",
        messages: [{ role: "user", content: "Say hello in one word" }],
        max_tokens: 10,
      });

      const text = completion.choices[0]?.message?.content;
      res.json({ success: true, response: text, model: completion.model });
    } catch (err: any) {
      console.error("[AI Test]", err.message);
      res.status(400).json({ success: false, message: err.message || "فشل الاتصال" });
    }
  });

  app.post("/api/ai/models", authMiddleware("admin"), async (req, res) => {
    try {
      const { provider, apiKey, baseUrl } = req.body;
      if (!apiKey) return res.status(400).json({ message: "مفتاح API مطلوب" });

      const url = baseUrl || PROVIDER_URLS[provider] || PROVIDER_URLS.openai;

      // Google Gemini uses a different models endpoint
      if (provider === "google") {
        try {
          const resp = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
          if (!resp.ok) throw new Error("فشل جلب نماذج Google");
          const data = await resp.json() as any;
          const models = (data.models || [])
            .filter((m: any) => m.name?.includes("gemini"))
            .map((m: any) => ({
              id: m.name?.replace("models/", "") || m.name,
              name: m.displayName || m.name,
              owned_by: "google",
            }));
          return res.json({ models });
        } catch (err: any) {
          return res.status(400).json({ message: err.message });
        }
      }

      // Anthropic — no models list API, return known models
      if (provider === "anthropic") {
        return res.json({
          models: [
            { id: "claude-sonnet-4-20250514", name: "Claude Sonnet 4", owned_by: "anthropic" },
            { id: "claude-3-7-sonnet-20250219", name: "Claude 3.7 Sonnet", owned_by: "anthropic" },
            { id: "claude-3-5-sonnet-20241022", name: "Claude 3.5 Sonnet", owned_by: "anthropic" },
            { id: "claude-3-5-haiku-20241022", name: "Claude 3.5 Haiku", owned_by: "anthropic" },
            { id: "claude-3-opus-20240229", name: "Claude 3 Opus", owned_by: "anthropic" },
            { id: "claude-3-haiku-20240307", name: "Claude 3 Haiku", owned_by: "anthropic" },
          ]
        });
      }

      // OpenAI-compatible providers (OpenAI, Groq, Together, OpenRouter, xAI, DeepSeek, Custom)
      const client = new OpenAI({ apiKey, baseURL: url });
      const list = await client.models.list();
      const models: any[] = [];
      for await (const m of list) {
        models.push({ id: m.id, name: m.id, owned_by: m.owned_by || provider });
      }
      // Sort by name
      models.sort((a, b) => a.id.localeCompare(b.id));
      res.json({ models });
    } catch (err: any) {
      console.error("[AI Models]", err.message);
      res.status(400).json({ message: err.message || "فشل جلب النماذج" });
    }
  });

  // Copilot Device Flow — Step 1: request device code
  app.post("/api/ai/copilot/device-code", authMiddleware("admin"), async (_req, res) => {
    try {
      const clientId = "Iv1.b507a08c87ecfe98"; // GitHub Copilot CLI client ID (public)
      const resp = await fetch("https://github.com/login/device/code", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json", "User-Agent": "WMNBot/1.0" },
        body: JSON.stringify({ client_id: clientId, scope: "copilot" }),
      });
      if (!resp.ok) {
        const text = await resp.text();
        console.log("[Copilot] Device code failed:", resp.status, text.substring(0, 200));
        throw new Error("فشل بدء مصادقة GitHub");
      }
      const data = await resp.json() as any;
      console.log("[Copilot] Device code obtained:", data.user_code);
      res.json(data);
    } catch (err: any) {
      res.status(400).json({ message: err.message });
    }
  });

  // Copilot Device Flow — Step 2: poll for token
  app.post("/api/ai/copilot/poll-token", authMiddleware("admin"), async (req, res) => {
    try {
      const { device_code } = req.body;
      if (!device_code) return res.status(400).json({ message: "device_code مطلوب" });
      const clientId = "Iv1.b507a08c87ecfe98";
      const resp = await fetch("https://github.com/login/oauth/access_token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          "User-Agent": "NexusFlow/1.0",
        },
        body: JSON.stringify({
          client_id: clientId,
          device_code,
          grant_type: "urn:ietf:params:oauth:grant-type:device_code",
        }),
      });

      let data: any;
      const respText = await resp.text();
      try { data = JSON.parse(respText); } catch {
        console.log("[Copilot Poll] Non-JSON response from GitHub:", respText.substring(0, 200));
        return res.json({ status: "authorization_pending" });
      }

      console.log("[Copilot Poll] GitHub response:", JSON.stringify({ error: data.error, has_token: !!data.access_token }));

      if (data.access_token) {
        // Save the GitHub access token — try to get Copilot internal token
        let copilotToken = data.access_token;
        try {
          const copilotResp = await fetch("https://api.github.com/copilot_internal/v2/token", {
            headers: {
              Authorization: `token ${data.access_token}`,
              Accept: "application/json",
              "User-Agent": "WMNBot/1.0",
            },
          });
          if (copilotResp.ok) {
            const copilotData = await copilotResp.json() as any;
            if (copilotData.token) {
              copilotToken = copilotData.token;
              console.log("[Copilot] Got internal Copilot token (expires_at:", copilotData.expires_at, ")");
            }
          } else {
            console.log("[Copilot] Internal token endpoint returned:", copilotResp.status, "- using GitHub token as fallback");
          }
        } catch (e: any) {
          console.log("[Copilot] Internal token fetch failed:", e.message, "- using GitHub token as fallback");
        }

        // Auto-save the config
        try {
          await storage.updateAiConfig({
            provider: "copilot",
            apiKey: data.access_token, // Always save the long-lived GitHub token
            baseUrl: "https://api.githubcopilot.com",
          });
          // Rebuild AI client
          const cfg = await storage.getAiConfig();
          if (cfg && cfg.apiKey) {
            const baseURL = cfg.baseUrl || PROVIDER_URLS["copilot"];
            ai = new OpenAI({ apiKey: copilotToken, baseURL });
          }
          console.log("[Copilot] Config saved & AI client rebuilt");
        } catch (e: any) {
          console.log("[Copilot] Failed to auto-save config:", e.message);
        }

        return res.json({ status: "ready" });
      }

      // Still waiting
      if (data.error === "authorization_pending") {
        return res.json({ status: "authorization_pending" });
      }

      // GitHub says slow down — tell client to increase interval
      if (data.error === "slow_down") {
        return res.json({ status: "slow_down" });
      }

      // Expired or denied
      res.json({ status: data.error || "error", error_description: data.error_description || "حدث خطأ في المصادقة" });
    } catch (err: any) {
      console.error("[Copilot Poll] Error:", err.message);
      res.json({ status: "authorization_pending" }); // Don't send 400 — let client keep polling
    }
  });

  app.get(api.settings.antiSpam.path, authMiddleware(), async (_req, res) => {
    res.json(await storage.getAntiSpamConfig());
  });

  app.patch(api.settings.updateAntiSpam.path, authMiddleware("admin"), async (req, res) => {
    try {
      const data = updateAntiSpamSchema.parse(req.body);
      const config = await storage.updateAntiSpamConfig(data);
      emitDataChanged("anti-spam-config", "updated");
      res.json(config);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في تحديث إعدادات مكافحة السبام" });
    }
  });

  app.get(api.settings.autoReply.path, authMiddleware(), async (_req, res) => {
    res.json(await storage.getAutoReplySchedule());
  });

  app.patch(api.settings.updateAutoReply.path, authMiddleware("admin"), async (req, res) => {
    try {
      const data = updateAutoReplySchema.parse(req.body);
      const config = await storage.updateAutoReplySchedule(data);
      emitDataChanged("auto-reply-schedule", "updated");
      res.json(config);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في تحديث إعدادات الرد التلقائي" });
    }
  });

  app.get(api.settings.telegram.path, authMiddleware("admin"), async (_req, res) => {
    const config = await storage.getTelegramConfig();
    if (!config) return res.json(null);
    const token = config.botToken || "";
    const masked =
      token.length > 8 ? `${"•".repeat(Math.min(token.length - 4, 24))}${token.slice(-4)}` : token ? "••••" : "";
    res.json({ ...config, botToken: masked, botTokenSet: !!token });
  });

  app.patch(api.settings.updateTelegram.path, authMiddleware("admin"), async (req, res) => {
    try {
      const data = updateTelegramConfigSchema.parse(req.body);
      // Ignore masked placeholder tokens from the UI — keep the real secret in DB
      if (typeof data.botToken === "string" && (data.botToken.includes("•") || data.botToken === "••••")) {
        delete (data as any).botToken;
      }
      const config = await storage.updateTelegramConfig(data);
      await telegramBot.reloadConfig();
      const token = config?.botToken || "";
      const masked =
        token.length > 8 ? `${"•".repeat(Math.min(token.length - 4, 24))}${token.slice(-4)}` : token ? "••••" : "";
      res.json({ ...config, botToken: masked, botTokenSet: !!token });
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في تحديث إعدادات تيليجرام" });
    }
  });

  // Test telegram connection
  app.post(api.settings.testTelegram.path, authMiddleware("admin"), async (req, res) => {
    try {
      const result = await telegramBot.testConnection();
      if (result.success) {
        // Send test message if admin chat ID is configured
        const config = await storage.getTelegramConfig();
        if (config.adminChatId) {
          await telegramBot.sendMessage(config.adminChatId, "✅ تم الاتصال بنجاح!\n\nهذه رسالة اختبار من نظام الإدارة.");
          res.json({ success: true, message: "Bot connected and test message sent", botInfo: result.botInfo });
        } else {
          res.json({ success: true, message: "Bot connected but no admin chat ID configured", botInfo: result.botInfo });
        }
      } else {
        res.json({ success: false, error: result.error });
      }
    } catch (error: any) {
      res.status(500).json({ success: false, error: error.message });
    }
  });

  // Get telegram forward logs
  app.get(api.settings.telegramLogs.path, authMiddleware("admin"), async (_req, res) => {
    try {
      const logs = await storage.getTelegramForwardLogs();
      res.json(logs);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  });

  // Get telegram bot stats
  app.get("/api/settings/telegram/stats", authMiddleware("admin"), async (_req, res) => {
    try {
      const stats = await storage.getMessageStats();
      res.json({
        messagesToday: stats.today || 0,
        messagesTotal: stats.total || 0,
        commandsUsed: 0,
        lastActive: null,
        successRate: stats.total ? Math.round((stats.success / stats.total) * 100) : 0,
      });
    } catch (error: any) {
      res.status(500).json({ 
        messagesToday: 0, 
        messagesTotal: 0, 
        commandsUsed: 0, 
        lastActive: null 
      });
    }
  });

  app.get(api.settings.whatsapp.path, authMiddleware("admin"), async (_req, res) => {
    res.json(await storage.getWhatsAppSessions());
  });

  // Bot Settings
  app.get(api.settings.botSettings.path, authMiddleware(), async (_req, res) => {
    res.json(await storage.getBotSettings());
  });

  app.patch(api.settings.updateBotSettings.path, authMiddleware("admin"), async (req, res) => {
    try {
      const data = updateBotSettingsSchema.parse(req.body);
      const settings = await storage.updateBotSettings(data);
      await storage.createAuditLog({ userId: (req as any).user.userId, action: "update_bot_settings", details: JSON.stringify(data) });
      res.json(settings);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في تحديث إعدادات البوت" });
    }
  });

  // ======================
  // AUDIT LOG ROUTES
  // ======================
  app.get(api.audit.list.path, authMiddleware("admin"), async (_req, res) => {
    res.json(await storage.getAuditLogs());
  });

  // ======================
  // EXPORT ROUTES
  // ======================
  app.get(api.export.messages.path, authMiddleware("admin"), async (req, res) => {
    const { startDate, endDate, platform } = req.query;
    const data = await storage.exportMessages({
      startDate: startDate as string,
      endDate: endDate as string,
      platform: platform as string,
    });
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename="messages_export_${Date.now()}.json"`);
    res.json({
      exportedAt: new Date().toISOString(),
      totalMessages: data.length,
      filters: { startDate, endDate, platform },
      messages: data,
    });
  });

  app.get(api.export.conversations.path, authMiddleware("admin"), async (req, res) => {
    const { startDate, endDate, platform } = req.query;
    const data = await storage.exportMessages({
      startDate: startDate as string,
      endDate: endDate as string,
      platform: platform as string,
    });

    // Group messages by conversationId or senderPhone
    const conversations: Record<string, any[]> = {};
    for (const msg of data) {
      const key = msg.conversationId || msg.senderPhone || msg.senderName || "unknown";
      if (!conversations[key]) conversations[key] = [];
      conversations[key].push(msg);
    }

    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename="conversations_export_${Date.now()}.json"`);
    res.json({
      exportedAt: new Date().toISOString(),
      totalConversations: Object.keys(conversations).length,
      conversations: Object.entries(conversations).map(([id, msgs]) => ({
        conversationId: id,
        messageCount: msgs.length,
        messages: msgs,
      })),
    });
  });

  app.get(api.export.training.path, authMiddleware("admin"), async (req, res) => {
    const { startDate, endDate, platform } = req.query;
    const data = await storage.exportMessages({
      startDate: startDate as string,
      endDate: endDate as string,
      platform: platform as string,
    });

    // Format for AI training (OpenAI fine-tuning format)
    const trainingData = data
      .filter((msg) => msg.status === "success" && msg.aiResponse)
      .map((msg) => ({
        messages: [
          { role: "system", content: "You are a helpful customer support assistant." },
          { role: "user", content: msg.content },
          { role: "assistant", content: msg.aiResponse },
        ],
      }));

    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", `attachment; filename="training_data_${Date.now()}.jsonl"`);
    // JSONL format for fine-tuning
    const jsonl = trainingData.map((d) => JSON.stringify(d)).join("\n");
    res.type("text/plain").send(jsonl);
  });

  // ======================
  // QUEUE / SCHEDULED MESSAGES ROUTES
  // ======================
  const { messageQueue } = await import("./queue");
  
  // Get queue stats
  app.get("/api/queue/stats", authMiddleware(), async (req, res) => {
    try {
      const stats = await messageQueue.getStats();
      res.json(stats);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Get all pending jobs
  app.get("/api/queue/jobs", authMiddleware(), async (req, res) => {
    try {
      const jobs = messageQueue.getPendingJobs();
      res.json(jobs);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Get job history (completed/failed/cancelled)
  app.get("/api/queue/history", authMiddleware(), async (req, res) => {
    try {
      const limit = parseInt(req.query.limit as string) || 100;
      const statusFilter = req.query.status as string | undefined;
      const history = await messageQueue.getHistory(limit, statusFilter);
      res.json(history);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Schedule a single message
  app.post("/api/queue/schedule-message", authMiddleware("moderator"), async (req, res) => {
    try {
      const data = scheduleMessageSchema.parse(req.body);
      
      if (!data.contactId && !data.phone && !data.groupId) {
        return res.status(400).json({ message: "contactId, phone, or groupId is required" });
      }
      
      const jobId = await messageQueue.addJob({
        type: "scheduled_message",
        payload: { contactId: data.contactId, phone: data.phone, groupId: data.groupId, content: data.content },
        scheduledAt: new Date(data.scheduledAt),
        priority: data.priority,
        maxRetries: 3,
        label: data.label,
        recurringPattern: data.recurringPattern || undefined,
        recurringEnd: data.recurringEnd ? new Date(data.recurringEnd) : undefined,
      });
      
      res.json({ success: true, jobId });
    } catch (error: any) {
      if (error instanceof z.ZodError) return res.status(400).json({ message: error.errors[0].message });
      res.status(500).json({ message: error.message });
    }
  });

  // Schedule a broadcast
  app.post("/api/queue/schedule-broadcast", authMiddleware("moderator"), async (req, res) => {
    try {
      const data = scheduleBroadcastSchema.parse(req.body);
      
      if ((!data.contactIds || data.contactIds.length === 0) && (!data.groupIds || data.groupIds.length === 0)) {
        return res.status(400).json({ message: "contactIds or groupIds are required" });
      }
      
      const jobId = await messageQueue.addJob({
        type: "broadcast",
        payload: { 
          contactIds: data.contactIds, 
          groupIds: data.groupIds, 
          content: data.content,
          delayBetweenMessages: data.delayBetweenMessages,
        },
        scheduledAt: new Date(data.scheduledAt),
        priority: data.priority,
        maxRetries: 2,
        label: data.label,
        recurringPattern: data.recurringPattern || undefined,
        recurringEnd: data.recurringEnd ? new Date(data.recurringEnd) : undefined,
      });
      
      res.json({ success: true, jobId });
    } catch (error: any) {
      if (error instanceof z.ZodError) return res.status(400).json({ message: error.errors[0].message });
      res.status(500).json({ message: error.message });
    }
  });

  // Edit a pending job
  app.patch("/api/queue/jobs/:jobId", authMiddleware("moderator"), async (req, res) => {
    try {
      const jobId = Array.isArray(req.params.jobId) ? req.params.jobId[0] : req.params.jobId;
      const data = editJobSchema.parse(req.body);
      
      const updates: any = {};
      if (data.content !== undefined) updates.content = data.content;
      if (data.scheduledAt) updates.scheduledAt = new Date(data.scheduledAt);
      if (data.priority !== undefined) updates.priority = data.priority;
      if (data.label !== undefined) updates.label = data.label;
      if (data.recurringPattern !== undefined) updates.recurringPattern = data.recurringPattern;
      if (data.recurringEnd) updates.recurringEnd = new Date(data.recurringEnd);
      
      const success = await messageQueue.editJob(jobId, updates);
      if (!success) return res.status(404).json({ message: "Job not found or not editable" });
      
      res.json({ success: true });
    } catch (error: any) {
      if (error instanceof z.ZodError) return res.status(400).json({ message: error.errors[0].message });
      res.status(500).json({ message: error.message });
    }
  });

  // Cancel a job
  app.delete("/api/queue/jobs/:jobId", authMiddleware("moderator"), async (req, res) => {
    try {
      const jobId = Array.isArray(req.params.jobId) ? req.params.jobId[0] : req.params.jobId;
      const success = await messageQueue.cancelJob(jobId);
      
      if (!success) {
        return res.status(404).json({ message: "Job not found" });
      }
      
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Bulk cancel jobs
  app.post("/api/queue/bulk-cancel", authMiddleware("moderator"), async (req, res) => {
    try {
      const { jobIds } = req.body;
      if (!Array.isArray(jobIds) || jobIds.length === 0) {
        return res.status(400).json({ message: "jobIds array is required" });
      }
      const cancelled = await messageQueue.bulkCancelJobs(jobIds);
      res.json({ success: true, cancelled });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Retry a failed job
  app.post("/api/queue/retry/:dbId", authMiddleware("moderator"), async (req, res) => {
    try {
      const dbId = parseInt(req.params.dbId as string);
      if (isNaN(dbId)) return res.status(400).json({ message: "Invalid job ID" });
      
      const success = await messageQueue.retryJob(dbId);
      if (!success) return res.status(404).json({ message: "Job not found or not in failed state" });
      
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Pause/Resume queue
  app.post("/api/queue/pause", authMiddleware("moderator"), async (req, res) => {
    messageQueue.pauseQueue();
    res.json({ success: true, paused: true });
  });

  app.post("/api/queue/resume", authMiddleware("moderator"), async (req, res) => {
    messageQueue.resumeQueue();
    res.json({ success: true, paused: false });
  });

  // ======================
  // WORKFLOW ROUTES
  // ======================
  const { workflowEngine } = await import("./workflow-engine");

  // Get all workflows
  app.get("/api/workflows", authMiddleware(), async (req, res) => {
    try {
      const wfs = await storage.getWorkflows();
      // Attach steps for each workflow
      const result = await Promise.all(wfs.map(async (wf: any) => {
        const steps = await storage.getWorkflowSteps(wf.id);
        return { ...wf, steps, stepsCount: steps.length };
      }));
      res.json(result);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Get single workflow with steps
  app.get("/api/workflows/:id", authMiddleware(), async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      const wf = await storage.getWorkflow(id);
      if (!wf) return res.status(404).json({ message: "Workflow not found" });
      const steps = await storage.getWorkflowSteps(id);
      res.json({ ...wf, steps });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Create workflow
  app.post("/api/workflows", authMiddleware("admin"), async (req, res) => {
    try {
      const { steps, ...workflowData } = req.body;
      const wf = await storage.createWorkflow(workflowData);
      if (!wf) return res.status(500).json({ message: "Failed to create workflow" });
      
      // Create steps if provided
      if (steps && Array.isArray(steps)) {
        for (const step of steps) {
          await storage.createWorkflowStep({
            workflowId: wf.id,
            stepOrder: step.stepOrder || step.order || 0,
            type: step.type,
            label: step.label,
            config: typeof step.config === "string" ? step.config : JSON.stringify(step.config || {}),
            enabled: step.enabled !== false,
          });
        }
      }
      
      const result = await storage.getWorkflow(wf.id);
      const resultSteps = await storage.getWorkflowSteps(wf.id);
      res.json({ ...result, steps: resultSteps });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Update workflow
  app.patch("/api/workflows/:id", authMiddleware("admin"), async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      const { steps, ...updates } = req.body;
      
      await storage.updateWorkflow(id, updates);
      
      // Replace steps if provided
      if (steps && Array.isArray(steps)) {
        await storage.replaceWorkflowSteps(id, steps.map((s: any, idx: number) => ({
          workflowId: id,
          stepOrder: s.stepOrder ?? s.order ?? idx,
          type: s.type,
          label: s.label || null,
          config: typeof s.config === "string" ? s.config : JSON.stringify(s.config || {}),
          enabled: s.enabled !== false,
        })));
      }
      
      const result = await storage.getWorkflow(id);
      const resultSteps = await storage.getWorkflowSteps(id);
      res.json({ ...result, steps: resultSteps });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Delete workflow
  app.delete("/api/workflows/:id", authMiddleware("admin"), async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      await storage.deleteWorkflow(id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Toggle workflow active state
  app.post("/api/workflows/:id/toggle", authMiddleware("admin"), async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      const wf = await storage.getWorkflow(id);
      if (!wf) return res.status(404).json({ message: "Workflow not found" });
      await storage.updateWorkflow(id, { isActive: !wf.isActive });
      res.json({ success: true, isActive: !wf.isActive });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Get workflow sessions
  app.get("/api/workflow-sessions", authMiddleware(), async (req, res) => {
    try {
      const filters: any = {};
      if (req.query.workflowId) filters.workflowId = parseInt(req.query.workflowId as string);
      if (req.query.phone) filters.phone = req.query.phone as string;
      if (req.query.status) filters.status = req.query.status as string;
      const sessions = await storage.getWorkflowSessions(filters);
      res.json(sessions);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Cancel a workflow session
  app.delete("/api/workflow-sessions/:id", authMiddleware("moderator"), async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      await storage.updateWorkflowSession(id, { status: "cancelled", completedAt: new Date() });
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // ======================
  // WORKFLOW STEP ROUTES
  // ======================
  // Add a step to a workflow
  app.post("/api/workflows/:id/steps", authMiddleware("admin"), async (req, res) => {
    try {
      const workflowId = parseInt(req.params.id as string);
      const existingSteps = await storage.getWorkflowSteps(workflowId);
      const maxOrder = existingSteps.reduce((m, s) => Math.max(m, s.stepOrder ?? 0), 0);
      const step = await storage.createWorkflowStep({
        workflowId,
        // 1-based stepOrder so UI numbers match engine jumps
        stepOrder: req.body.stepOrder ?? (maxOrder > 0 ? maxOrder + 1 : existingSteps.length + 1),
        type: req.body.type,
        label: req.body.label || null,
        config: typeof req.body.config === "string" ? req.body.config : JSON.stringify(req.body.config || {}),
        enabled: req.body.enabled !== false,
      });
      res.json(step);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Update a single step
  app.patch("/api/workflows/:id/steps/:stepId", authMiddleware("admin"), async (req, res) => {
    try {
      const stepId = parseInt(req.params.stepId as string);
      const updates: any = {};
      if (req.body.type !== undefined) updates.type = req.body.type;
      if (req.body.label !== undefined) updates.label = req.body.label;
      if (req.body.config !== undefined) updates.config = typeof req.body.config === "string" ? req.body.config : JSON.stringify(req.body.config);
      if (req.body.enabled !== undefined) updates.enabled = req.body.enabled;
      if (req.body.stepOrder !== undefined) updates.stepOrder = req.body.stepOrder;
      await storage.updateWorkflowStep(stepId, updates);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Delete a step
  app.delete("/api/workflows/:id/steps/:stepId", authMiddleware("admin"), async (req, res) => {
    try {
      const stepId = parseInt(req.params.stepId as string);
      await storage.deleteWorkflowStep(stepId);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // ======================
  // PRODUCT ROUTES
  // ======================
  app.get("/api/products", authMiddleware(), async (req, res) => {
    try {
      const filters: any = {};
      if (req.query.category) filters.category = req.query.category as string;
      if (req.query.active) filters.isActive = req.query.active === "true";
      const prods = await storage.getProducts(filters);
      res.json(prods);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/products/:id", authMiddleware(), async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      const p = await storage.getProduct(id);
      if (!p) return res.status(404).json({ message: "Product not found" });
      res.json(p);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.post("/api/products", authMiddleware("admin"), async (req, res) => {
    try {
      const p = await storage.createProduct(req.body);
      res.json(p);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.patch("/api/products/:id", authMiddleware("admin"), async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      const p = await storage.updateProduct(id, req.body);
      res.json(p);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.delete("/api/products/:id", authMiddleware("admin"), async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      await storage.deleteProduct(id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // ======================
  // ORDER ROUTES
  // ======================
  app.get("/api/orders", authMiddleware(), async (req, res) => {
    try {
      const filters: any = {};
      if (req.query.phone) filters.phone = req.query.phone as string;
      if (req.query.status) filters.status = req.query.status as string;
      const ords = await storage.getOrders(filters);
      res.json(ords);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/orders/stats", authMiddleware(), async (req, res) => {
    try {
      const stats = await storage.getOrderStats();
      res.json(stats);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.get("/api/orders/:id", authMiddleware(), async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      const o = await storage.getOrder(id);
      if (!o) return res.status(404).json({ message: "Order not found" });
      res.json(o);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.patch("/api/orders/:id", authMiddleware("moderator"), async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      const o = await storage.updateOrder(id, req.body);
      res.json(o);
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // Approve/reject an order (also handles workflow session resumption)
  app.post("/api/orders/:id/action", authMiddleware("moderator"), async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      const { action, adminNotes } = req.body;
      
      if (!["approve", "reject"].includes(action)) {
        return res.status(400).json({ message: "Action must be approve or reject" });
      }
      
      const order = await storage.getOrder(id);
      if (!order) return res.status(404).json({ message: "Order not found" });
      
      const result = await workflowEngine.handleAdminAction(order.orderNumber, action, adminNotes);
      res.json({ success: true, message: result });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  app.delete("/api/orders/:id", authMiddleware("admin"), async (req, res) => {
    try {
      const id = parseInt(req.params.id as string);
      await storage.deleteOrder(id);
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ message: error.message });
    }
  });

  // ======================
  // INTEGRATION ROUTES (WhatsApp & Telegram)
  // ======================
  try {
    const { default: whatsappRouter, setupWhatsAppHandler } = await import("./integrations/whatsapp-routes");
    const telegramRouter = (await import("./integrations/telegram-routes")).default;
    app.use("/api/whatsapp", authMiddleware(), whatsappRouter);
    app.use("/api/telegram", authMiddleware("moderator"), telegramRouter);
    
    // Setup WhatsApp message handler to process incoming messages
    setupWhatsAppHandler(async (msg) => {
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
                metadata: msg.mediaUrl ? {
                  hasMedia: true,
                  mediaType: msg.mediaType,
                  mediaUrl: msg.mediaUrl,
                  mediaPath: msg.mediaPath,
                  mediaFilename: msg.mediaFilename,
                  mediaMimetype: msg.mediaMimetype,
                  isThumbnail: !!(msg as any).isThumbnail,
                } : undefined,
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
                metadata: msg.mediaUrl ? {
                  hasMedia: true,
                  mediaType: msg.mediaType,
                  mediaUrl: msg.mediaUrl,
                  mediaPath: msg.mediaPath,
                  mediaFilename: msg.mediaFilename,
                  mediaMimetype: msg.mediaMimetype,
                  isThumbnail: !!(msg as any).isThumbnail,
                } : undefined,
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
              // Get anti-spam config for dynamic thresholds
              const spamConfig = await storage.getAntiSpamConfig();
              const warningsThreshold = spamConfig.warningsBeforeBlock || 3;
              const blockDurationSec = spamConfig.blockDuration || 3600;
              
              console.log(`[WhatsApp] 🚫 Blocked word detected: "${blockedCheck.word}" from ${senderPhone} (severity: ${blockedCheck.severity}, action: ${blockedCheck.action})`);
              
              // Increment warnings on contact and auto-block if needed
              const blockDelay = ((spamConfig as any).blockDelaySeconds ?? 5) * 1000;
              const shouldNotify = (spamConfig as any).sendBlockNotification !== false;
              const customBlockMsg = (spamConfig as any).blockNotificationMessage || null;
              const customWarningMsg = (spamConfig as any).warningMessage || null;
              let wasBlocked = false;
              if (contact) {
                const newWarnings = (contact.warnings || 0) + 1;
                await storage.updateContact(contact.id, { warnings: newWarnings } as any);
                if (blockedCheck.severity === "high" || newWarnings >= warningsThreshold) {
                  wasBlocked = true;
                  await storage.blockContact(contact.id, `كلمة محظورة: ${blockedCheck.word}`, blockDurationSec);
                  // Delayed real block: send notification first, wait configured delay, then block
                  const blockPhone = senderPhone;
                  const blockDur = blockDurationSec;
                  const durationText = blockDur === 0 ? "دائم" : blockDur >= 86400 ? `${Math.floor(blockDur / 86400)} يوم` : blockDur >= 3600 ? `${Math.floor(blockDur / 3600)} ساعة` : `${Math.ceil(blockDur / 60)} دقيقة`;
                  if (shouldNotify) {
                    try {
                      const notifMsg = customBlockMsg
                        ? customBlockMsg.replace('{duration}', durationText).replace('{reason}', `كلمة محظورة (${blockedCheck.word})`)
                        : `🚫 تم حظرك لمدة ${durationText} بسبب مخالفة السياسة.\nالسبب: كلمة محظورة (${blockedCheck.word})\n\nسيتم رفع الحظر تلقائياً بعد انتهاء المدة.`;
                      await whatsappService.sendMessage({ to: blockPhone, message: notifMsg });
                    } catch (e) { /* silent */ }
                  }
                  setTimeout(async () => {
                    try {
                      console.log(`[WhatsApp] ⏰ Delayed block timer fired for ${blockPhone}, applying real block now...`);
                      const blockResult = await whatsappService.blockContact(blockPhone);
                      console.log(`[WhatsApp] 🔒 Delayed block ${blockResult ? 'SUCCESS' : 'FAILED'} for ${blockPhone} (warnings: ${newWarnings}/${warningsThreshold}, duration: ${blockDur}s)`);
                      if (blockDur > 0) {
                        whatsappService.scheduleAutoUnblock(blockPhone, blockDur, async (phone: string) => {
                          const c = await storage.getContactByPhone(phone);
                          if (c) await storage.unblockContact(c.id);
                          emitDataChanged("contacts", "updated");
                        });
                      }
                    } catch (e) { console.error(`[WhatsApp] Delayed block error:`, e); }
                  }, blockDelay);
                  console.log(`[WhatsApp] ⏳ Block notification sent to ${blockPhone}, real block in ${blockDelay/1000}s`);
                }
              }
              
              // Log violation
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
              
              // Save message as blocked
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
              
              // Emit blocked message event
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
              
              // Update stats
              try { const s = await storage.getMessageStats(); emitStatsUpdate(s); } catch(e) {}
              
              // Notify via Telegram
              try {
                await telegramBot.forwardMessage({
                  messageId: msg.id,
                  senderPhone,
                  senderName: msg.senderName || "Unknown",
                  messageContent: `🚫 [كلمة محظورة: ${blockedCheck.word}] (${blockedCheck.severity})\n\n${msg.body}`,
                  isGroup: msg.isGroup,
                  groupName: msg.groupName,
                });
              } catch (e) { /* silent */ }
              
              // Handle action type
              if (blockedCheck.action === "warn") {
                // If block was already applied (threshold reached), don't send warning too
                if (wasBlocked) return null;
                const warnCount = contact ? (contact.warnings || 0) + 1 : 1;
                const maxWarns = warningsThreshold;
                const warnMsg = customWarningMsg
                  ? customWarningMsg.replace('{count}', String(warnCount)).replace('{max}', String(maxWarns)).replace('{word}', blockedCheck.word || '')
                  : `⚠️ تحذير (${warnCount}/${maxWarns}): رسالتك تحتوي على محتوى غير مسموح به. عند تجاوز الحد سيتم حظرك تلقائياً.`;
                return warnMsg;
              }
              
              if (blockedCheck.action === "block") {
                // Delayed block: send notification first, wait configured delay, then real block
                if (contact) {
                  const dur = blockDurationSec;
                  await storage.blockContact(contact.id, `كلمة محظورة (حظر فوري): ${blockedCheck.word}`, dur);
                  const blockPhone = senderPhone;
                  const durationText = dur === 0 ? "دائم" : dur >= 86400 ? `${Math.floor(dur / 86400)} يوم` : dur >= 3600 ? `${Math.floor(dur / 3600)} ساعة` : `${Math.ceil(dur / 60)} دقيقة`;
                  // Send block notification first (if enabled)
                  if (shouldNotify) {
                    try {
                      const notifMsg = customBlockMsg
                        ? customBlockMsg.replace('{duration}', durationText).replace('{reason}', `كلمة محظورة (${blockedCheck.word})`)
                        : `🚫 تم حظرك لمدة ${durationText} بسبب مخالفة السياسة.\nالسبب: كلمة محظورة (${blockedCheck.word})\n\nسيتم رفع الحظر تلقائياً بعد انتهاء المدة.`;
                      await whatsappService.sendMessage({ to: blockPhone, message: notifMsg });
                    } catch (e) { /* silent */ }
                  }
                  // Delay then apply real WhatsApp block
                  setTimeout(async () => {
                    try {
                      console.log(`[WhatsApp] ⏰ Delayed immediate-block timer fired for ${blockPhone}, applying real block...`);
                      const blockResult = await whatsappService.blockContact(blockPhone);
                      console.log(`[WhatsApp] 🔒 Delayed immediate-block ${blockResult ? 'SUCCESS' : 'FAILED'} for ${blockPhone}`);
                      if (dur > 0) {
                        whatsappService.scheduleAutoUnblock(blockPhone, dur, async (phone: string) => {
                          const c = await storage.getContactByPhone(phone);
                          if (c) await storage.unblockContact(c.id);
                          emitDataChanged("contacts", "updated");
                        });
                      }
                    } catch (e) { console.error(`[WhatsApp] Delayed block error:`, e); }
                  }, blockDelay);
                }
                // Return null — notification already sent directly via sendMessage
                return null;
              }
              
              // For "delete" action
              return null;
            }
          } catch (blockedError) {
            console.error("[WhatsApp] Blocked words check error:", (blockedError as Error).message);
          }
        }
        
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
        
        // ===== Process workflow engine FIRST (active sessions & triggers) =====
        let response: string | null = null;
        let responseMethod = shouldRespond ? "keyword" : skipReason;
        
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
          console.log(`[WhatsApp] ✓ Rule: ${keywordResult.rule?.name}`);
          if (keywordResult.action === "ignore") {
            responseMethod = "ignore";
          } else if (keywordResult.action === "block") {
            responseMethod = "block";
            // Actually block the contact (DB + real WhatsApp) with configurable settings
            if (contact) {
              const spamCfg = await storage.getAntiSpamConfig();
              const dur = spamCfg.blockDuration || 3600;
              const kwBlockDelay = ((spamCfg as any).blockDelaySeconds ?? 5) * 1000;
              const kwShouldNotify = (spamCfg as any).sendBlockNotification !== false;
              const kwCustomBlockMsg = (spamCfg as any).blockNotificationMessage || null;
              await storage.blockContact(contact.id, `قاعدة: ${keywordResult.rule?.name || 'auto'}`, dur);
              const durationText = dur === 0 ? "دائم" : dur >= 86400 ? `${Math.floor(dur / 86400)} يوم` : dur >= 3600 ? `${Math.floor(dur / 3600)} ساعة` : `${Math.ceil(dur / 60)} دقيقة`;
              if (kwShouldNotify) {
                try {
                  const notifMsg = kwCustomBlockMsg
                    ? kwCustomBlockMsg.replace('{duration}', durationText).replace('{reason}', `قاعدة: ${keywordResult.rule?.name || 'auto'}`)
                    : `🚫 تم حظرك لمدة ${durationText} بسبب مخالفة القواعد.\nسيتم رفع الحظر تلقائياً بعد انتهاء المدة.`;
                  await whatsappService.sendMessage({ to: senderPhone, message: notifMsg });
                } catch (e) { /* silent */ }
              }
              setTimeout(async () => {
                try {
                  console.log(`[WhatsApp] ⏰ Delayed keyword-rule block timer fired for ${senderPhone}, applying real block...`);
                  const blockResult = await whatsappService.blockContact(senderPhone);
                  console.log(`[WhatsApp] 🔒 Keyword-rule block ${blockResult ? 'SUCCESS' : 'FAILED'} for ${senderPhone} (rule: ${keywordResult.rule?.name})`);
                  if (dur > 0) {
                    whatsappService.scheduleAutoUnblock(senderPhone, dur, async (phone: string) => {
                      const c = await storage.getContactByPhone(phone);
                      if (c) await storage.unblockContact(c.id);
                      emitDataChanged("contacts", "updated");
                    });
                  }
                } catch (e) { console.error(`[WhatsApp] Delayed block error:`, e); }
              }, kwBlockDelay);
              response = null; // notification already sent directly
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
            } catch (e) { /* silent */ }
          } else if (keywordResult.response) {
            response = keywordResult.response;
          } else if (keywordResult.action === "forward_ai") {
            // Forward to AI
            try {
              const aiConfig = await storage.getAiConfig();
              if (aiConfig.isActive) {
                const aiClient = await getAiClient();
                const completion = await aiClient.chat.completions.create({
                  model: aiConfig.model,
                  messages: [
                    { role: "system", content: aiConfig.systemPrompt },
                    { role: "user", content: msg.body },
                  ],
                  temperature: parseFloat(aiConfig.temperature),
                  max_tokens: aiConfig.maxTokens,
                });
                response = completion.choices[0]?.message?.content || aiConfig.fallbackResponse;
                responseMethod = "ai";
              }
            } catch (err) {
              console.error("[WhatsApp] AI error:", (err as Error).message);
              const aiConfig = await storage.getAiConfig();
              response = aiConfig.fallbackResponse;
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
        
        // ALWAYS save message to database (regardless of response)
        if (botSettings.saveConversations) {
          const savedMsg = await storage.createMessage({
            messageId: msg.id,
            webhookId: "whatsapp-live",
            senderName: msg.senderName,
            senderPhone,
            senderPlatform: "whatsapp",
            content: msg.body,
            messageType: msg.mediaType || "text",
            status: response ? "success" : "no_response",
            aiResponse: response || undefined,
            isGroup: msg.isGroup,
            groupName: msg.groupName,
            responseMethod,
            matchedRuleId: keywordResult.rule?.id,
            conversationId,
            metadata: msg.mediaUrl ? {
              hasMedia: true,
              mediaType: msg.mediaType,
              mediaUrl: msg.mediaUrl,
              mediaPath: msg.mediaPath,
              mediaFilename: msg.mediaFilename,
              mediaMimetype: msg.mediaMimetype,
              isThumbnail: !!(msg as any).isThumbnail,
            } : undefined,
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
            status: response ? "success" : "no_response",
            responseMethod,
            direction: "inbound",
            conversationId,
            createdAt: new Date().toISOString(),
            metadata: msg.mediaUrl ? {
              hasMedia: true,
              mediaType: msg.mediaType,
              mediaUrl: msg.mediaUrl,
              mediaPath: msg.mediaPath,
              mediaFilename: msg.mediaFilename,
              mediaMimetype: msg.mediaMimetype,
              isThumbnail: !!(msg as any).isThumbnail,
            } : undefined,
          });
          emitDataChanged("whatsapp-chats", "updated");
          
          // Also emit stats update
          try {
            const stats = await storage.getMessageStats();
            emitStatsUpdate(stats);
          } catch (e) { /* ignore stats error */ }
        }
        
        // Replace template variables ({{name}}, {{phone}}, etc.) before sending
        if (response) {
          const contactName = msg.senderName || contact?.name || senderPhone;
          response = response
            .replace(/\{\{name\}\}/gi, contactName)
            .replace(/\{\{phone\}\}/gi, senderPhone)
            .replace(/\{\{platform\}\}/gi, "whatsapp")
            .replace(/\{\{group\}\}/gi, msg.groupName || "")
            .replace(/\{\{date\}\}/gi, new Date().toLocaleDateString("ar-SA"))
            .replace(/\{\{time\}\}/gi, new Date().toLocaleTimeString("ar-SA"));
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
    });
    
    console.log("✅ Integration routes loaded (WhatsApp, Telegram)");
    console.log("✅ WhatsApp message handler connected to keyword engine");
  } catch (error) {
    console.log("⚠️ Integration routes not loaded:", (error as Error).message);
  }

  // ═══ Auto-clear expired warnings every 6 hours ═══
  setInterval(async () => {
    try {
      const spamConfig = await storage.getAntiSpamConfig();
      const expiryDays = (spamConfig as any).warningExpiryDays ?? 7;
      if (expiryDays <= 0) return;
      const cutoffDate = new Date(Date.now() - expiryDays * 24 * 60 * 60 * 1000);
      const result = await db.update(contacts)
        .set({ warnings: 0, updatedAt: new Date() })
        .where(and(
          gt(contacts.warnings, 0),
          eq(contacts.isBlocked, false),
          lt(contacts.updatedAt, cutoffDate)
        ));
      const cleared = (result as any)[0]?.affectedRows || 0;
      if (cleared > 0) {
        console.log(`[AutoClean] 🧹 Cleared expired warnings for ${cleared} contacts (expiry: ${expiryDays} days)`);
        emitDataChanged("contacts", "updated");
      }
    } catch (e) {
      console.error("[AutoClean] Warning cleanup error:", (e as Error).message);
    }
  }, 6 * 60 * 60 * 1000); // Every 6 hours
  log("✅ Auto-clear expired warnings scheduled (every 6 hours)");

  // Initialize Telegram Bot on startup (if configured)
  log("[Telegram Bot] 🔍 Preparing to initialize...");
  (async () => {
    try {
      const [telegramConfig] = await db.select().from(telegramConfigTable).limit(1);
      
      if (telegramConfig && telegramConfig.isActive && telegramConfig.botToken) {
        log("[Telegram Bot] 🤖 Initializing bot...");
        await telegramBot.initialize({
          token: telegramConfig.botToken,
          adminChatId: telegramConfig.adminChatId || "",
          isActive: telegramConfig.isActive,
          adminChatIds: telegramConfig.adminChatIds,
          enableInlineKeyboards: telegramConfig.enableInlineKeyboards,
          allowSendToWhatsapp: telegramConfig.allowSendToWhatsapp,
          allowContactManagement: telegramConfig.allowContactManagement,
          allowBroadcast: telegramConfig.allowBroadcast,
          forwardEnabled: telegramConfig.forwardEnabled,
          forwardKeywords: telegramConfig.forwardKeywords,
          forwardAllMessages: telegramConfig.forwardAllMessages,
          includeContactInfo: telegramConfig.includeContactInfo,
        });
        log("[Telegram Bot] ✅ Bot initialized successfully!");
      } else {
        log("[Telegram Bot] ⚠️ Bot not configured or inactive");
      }
    } catch (error) {
      console.error("[Telegram Bot] ❌ Failed to initialize:", (error as Error).message);
    }
  })();

  return httpServer;
}
