import type { Express, Request, Response, NextFunction } from "express";
import { type Server } from "http";
import { storage, verifyPassword } from "./storage";
import { authMiddleware, createSession, deleteSession, saveSessions } from "./auth";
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
} from "@shared/schema";
import OpenAI from "openai";
import { processKeywordRules, checkBlockedWords, testMessage } from "./keyword-engine";
import { telegramBot } from "./telegram-bot";
import { emitNewMessage, emitMessageStatus, emitStatsUpdate, emitNotification, emitDataChanged } from "./websocket";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";

// ========================
// AI CLIENT
// ========================
const ai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
  baseURL: process.env.OPENAI_BASE_URL,
});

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

  // Apply general API rate limit
  app.use("/api/", apiLimiter);

  // Seed defaults on startup
  storage.seedDefaults().catch(console.error);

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
      res.json({ user: safeUser, token });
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
    const { platform, status, search, limit, offset } = req.query;
    const msgs = await storage.getMessages({
      platform: platform as string,
      status: status as string,
      search: search as string,
      limit: limit ? Number(limit) : undefined,
      offset: offset ? Number(offset) : undefined,
    });
    res.json(msgs);
  });

  app.get("/api/messages/:id", authMiddleware(), async (req, res) => {
    const msg = await storage.getMessage(Number(req.params.id));
    if (!msg) return res.status(404).json({ message: "الرسالة غير موجودة" });
    res.json(msg);
  });

  app.delete("/api/messages/:id", authMiddleware("admin"), async (req, res) => {
    await storage.deleteMessage(Number(req.params.id));
    res.json({ message: "تم حذف الرسالة" });
  });

  // ======================
  // WEBHOOK (public endpoint - rate limited)
  // ======================
  app.post(api.webhook.receive.path, webhookLimiter, async (req, res) => {
    try {
      const input = api.webhook.receive.input.parse(req.body);
      const senderPhone = input.sender.phone || input.sender.id;

      // 1. Check if sender is blocked
      const contact = await storage.getContactByPhone(senderPhone);
      if (contact?.isBlocked) {
        // Check if block expired
        if (contact.blockExpiresAt && contact.blockExpiresAt < new Date()) {
          await storage.unblockContact(contact.id);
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
        // Auto-create or update contact, log violation
        const existingContact = contact || await storage.getContactByPhone(senderPhone);
        if (existingContact) {
          const newWarnings = (existingContact.warnings || 0) + 1;
          await storage.updateContact(existingContact.id, { warnings: newWarnings } as any);
          // Auto block after 3 warnings for high severity
          if (blockedCheck.severity === "high" || newWarnings >= 3) {
            await storage.blockContact(existingContact.id, `كلمة محظورة: ${blockedCheck.word}`, 3600);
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
          if (existingContact) await storage.blockContact(existingContact.id, "Auto-blocked by rule");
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

          const response = await ai.chat.completions.create({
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
      const c = await storage.updateContact(Number(req.params.id), data);
      if (!c) return res.status(404).json({ message: "جهة الاتصال غير موجودة" });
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
    await storage.createAuditLog({ userId: (req as any).user.userId, action: "unblock_contact", target: `contact:${req.params.id}` });
    emitDataChanged("contacts", "updated");
    res.json(c);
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

  // Export templates as JSON
  app.get("/api/templates/export", authMiddleware("admin"), async (_req, res) => {
    const all = await storage.getTemplates();
    const exportData = all.map(({ id, usageCount, createdAt, updatedAt, ...rest }: any) => rest);
    res.setHeader("Content-Disposition", "attachment; filename=templates-export.json");
    res.json(exportData);
  });

  // Import templates from JSON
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

  // Bulk operations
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

  // ======================
  // SETTINGS ROUTES
  // ======================
  app.get(api.settings.aiConfig.path, authMiddleware(), async (_req, res) => {
    res.json(await storage.getAiConfig());
  });

  app.patch(api.settings.updateAiConfig.path, authMiddleware("admin"), async (req, res) => {
    try {
      const data = updateAiConfigSchema.parse(req.body);
      const config = await storage.updateAiConfig(data);
      await storage.createAuditLog({ userId: (req as any).user.userId, action: "update_ai_config", details: JSON.stringify(data) });
      emitDataChanged("ai-config", "updated");
      res.json(config);
    } catch (err: any) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(500).json({ message: "خطأ في تحديث إعدادات الذكاء" });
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
    res.json(await storage.getTelegramConfig());
  });

  app.patch(api.settings.updateTelegram.path, authMiddleware("admin"), async (req, res) => {
    try {
      const data = updateTelegramConfigSchema.parse(req.body);
      const config = await storage.updateTelegramConfig(data);
      // Reload telegram bot config after update
      await telegramBot.reloadConfig();
      res.json(config);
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
  app.post("/api/queue/schedule-message", authMiddleware(), async (req, res) => {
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
  app.post("/api/queue/schedule-broadcast", authMiddleware(), async (req, res) => {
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
  app.patch("/api/queue/jobs/:jobId", authMiddleware(), async (req, res) => {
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
  app.delete("/api/queue/jobs/:jobId", authMiddleware(), async (req, res) => {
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
  app.post("/api/queue/bulk-cancel", authMiddleware(), async (req, res) => {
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
  app.post("/api/queue/retry/:dbId", authMiddleware(), async (req, res) => {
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
  app.post("/api/queue/pause", authMiddleware(), async (req, res) => {
    messageQueue.pauseQueue();
    res.json({ success: true, paused: true });
  });

  app.post("/api/queue/resume", authMiddleware(), async (req, res) => {
    messageQueue.resumeQueue();
    res.json({ success: true, paused: false });
  });

  // ======================
  // INTEGRATION ROUTES (WhatsApp & Telegram)
  // ======================
  try {
    const { default: whatsappRouter, setupWhatsAppHandler } = await import("./integrations/whatsapp-routes");
    const telegramRouter = (await import("./integrations/telegram-routes")).default;
    app.use("/api/whatsapp", authMiddleware(), whatsappRouter);
    app.use("/api/telegram", authMiddleware(), telegramRouter);
    
    // Setup WhatsApp message handler to process incoming messages
    setupWhatsAppHandler(async (msg) => {
      try {
        console.log(`[WhatsApp] 📩 ${msg.senderName} (${msg.from}): "${msg.body.substring(0, 80)}"${msg.isGroup ? ` [Group: ${msg.groupName}]` : ""}`);
        
        // Skip status@broadcast and @lid messages (extra safety)
        const senderPhone = msg.from.replace(/@(c\.us|g\.us|s\.whatsapp\.net)$/i, "");
        if (senderPhone === "status@broadcast" || senderPhone.includes("@broadcast") || senderPhone.includes("@lid")) {
          console.log(`[WhatsApp] ⏭️ Skipping status/lid message from: ${senderPhone}`);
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
          }
        }
        
        // Check blocked
        if (shouldRespond && botSettings.ignoreBlockedContacts && contact?.isBlocked) {
          shouldRespond = false;
          skipReason = "blocked";
        }
        
        // Check new contacts only
        if (shouldRespond && botSettings.replyToNewContactsOnly && !isNewContact) {
          shouldRespond = false;
          skipReason = "existing_contact";
        }
        
        // ===== Process keyword engine =====
        let response: string | null = null;
        let responseMethod = shouldRespond ? "keyword" : skipReason;
        
        const keywordResult = shouldRespond ? await processKeywordRules(msg.body, msg.isGroup, "whatsapp", senderPhone, msg.mediaType || "text", msg.groupId) : { matched: false };
        
        if (keywordResult.matched) {
          console.log(`[WhatsApp] ✓ Rule: ${keywordResult.rule?.name}`);
          if (keywordResult.action === "ignore" || keywordResult.action === "block") {
            responseMethod = keywordResult.action;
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
                const completion = await ai.chat.completions.create({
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
        } else if (shouldRespond && isNewContact && botSettings.welcomeEnabled && botSettings.welcomeMessage) {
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
            status: response ? "success" : "no_response",
            aiResponse: response || undefined,
            isGroup: msg.isGroup,
            groupName: msg.groupName,
            responseMethod,
            matchedRuleId: keywordResult.rule?.id,
            conversationId: senderPhone,
          });
          
          // Emit real-time event to all connected clients
          emitNewMessage({
            id: savedMsg?.id || msg.id,
            messageId: msg.id,
            senderName: msg.senderName,
            senderPhone,
            content: msg.body,
            platform: "whatsapp",
            isGroup: msg.isGroup,
            groupName: msg.groupName,
            aiResponse: response,
            status: response ? "success" : "no_response",
            responseMethod,
            createdAt: new Date().toISOString(),
          });
          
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

  return httpServer;
}
