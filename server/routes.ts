import type { Express, Request, Response, NextFunction } from "express";
import { type Server } from "http";
import { storage, verifyPassword } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import OpenAI from "openai";
import { processKeywordRules, checkBlockedWords, testMessage } from "./keyword-engine";

// ========================
// AI CLIENT
// ========================
const ai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

// ========================
// SESSION AUTH (simple token-based)
// ========================
const sessions = new Map<string, { userId: number; role: string; username: string; expiresAt: number }>();

function generateToken(): string {
  return crypto.randomUUID() + "-" + Date.now().toString(36);
}

function authMiddleware(requiredRole?: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = req.headers.authorization?.replace("Bearer ", "") || req.cookies?.token;
    if (!token) return res.status(401).json({ message: "غير مصرح - يرجى تسجيل الدخول" });

    const session = sessions.get(token);
    if (!session || session.expiresAt < Date.now()) {
      sessions.delete(token);
      return res.status(401).json({ message: "انتهت الجلسة - يرجى تسجيل الدخول مجدداً" });
    }

    if (requiredRole) {
      const roleHierarchy: Record<string, number> = { super_admin: 4, admin: 3, moderator: 2, viewer: 1 };
      if ((roleHierarchy[session.role] || 0) < (roleHierarchy[requiredRole] || 0)) {
        return res.status(403).json({ message: "لا تملك صلاحية لهذا الإجراء" });
      }
    }

    (req as any).user = session;
    next();
  };
}

import crypto from "crypto";
import cookieParser from "cookie-parser";

// ========================
// REGISTER ALL ROUTES
// ========================
export async function registerRoutes(httpServer: Server, app: Express): Promise<Server> {
  // Cookie parser for auth tokens
  app.use(cookieParser());

  // Seed defaults on startup
  storage.seedDefaults().catch(console.error);

  // ======================
  // AUTH ROUTES
  // ======================
  app.post(api.auth.login.path, async (req, res) => {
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
      const token = generateToken();
      sessions.set(token, {
        userId: user.id,
        role: user.role,
        username: user.username,
        expiresAt: Date.now() + 24 * 60 * 60 * 1000, // 24 hours
      });

      await storage.createAuditLog({
        userId: user.id,
        action: "login",
        target: "auth",
        details: `تسجيل دخول: ${user.username}`,
        ipAddress: req.ip,
      });

      res.cookie("token", token, { httpOnly: true, maxAge: 24 * 60 * 60 * 1000, sameSite: "lax" });
      const { password: _, ...safeUser } = user;
      res.json({ user: safeUser, token });
    } catch (err) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      return res.status(500).json({ message: "خطأ في الخادم" });
    }
  });

  app.post(api.auth.logout.path, (req, res) => {
    const token = req.headers.authorization?.replace("Bearer ", "") || req.cookies?.token;
    if (token) sessions.delete(token);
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
      const user = await storage.createUser(req.body);
      const { password: _, ...safe } = user;
      await storage.createAuditLog({ userId: (req as any).user.userId, action: "create_user", target: `user:${user.id}`, details: `إنشاء مستخدم: ${user.username}` });
      res.json(safe);
    } catch (err: any) {
      if (err?.code === "23505") return res.status(400).json({ message: "اسم المستخدم موجود مسبقاً" });
      res.status(500).json({ message: "خطأ في إنشاء المستخدم" });
    }
  });

  app.patch("/api/users/:id", authMiddleware("super_admin"), async (req, res) => {
    const user = await storage.updateUser(Number(req.params.id), req.body);
    if (!user) return res.status(404).json({ message: "المستخدم غير موجود" });
    const { password: _, ...safe } = user;
    res.json(safe);
  });

  app.delete("/api/users/:id", authMiddleware("super_admin"), async (req, res) => {
    await storage.deleteUser(Number(req.params.id));
    res.json({ message: "تم حذف المستخدم" });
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
  // WEBHOOK (public endpoint - no auth)
  // ======================
  app.post(api.webhook.receive.path, async (req, res) => {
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
        await storage.createMessage({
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

        return res.status(200).json({ status: "blocked_word", data: { message_id: input.message.id } });
      }

      // 4. Auto-create/update contact
      if (!contact) {
        await storage.createContact({
          phone: senderPhone,
          name: input.sender.name || null,
          platform: input.sender.platform,
          totalMessages: 1,
          lastMessageAt: new Date() as any,
        });
      } else {
        await storage.updateContact(contact.id, {
          totalMessages: (contact.totalMessages || 0) + 1,
          lastMessageAt: new Date(),
          name: input.sender.name || contact.name,
        } as any);
      }

      // 5. Process keyword rules
      const keywordResult = await processKeywordRules(input.message.content, isGroup, input.sender.platform);

      if (keywordResult.matched) {
        if (keywordResult.action === "ignore") {
          await storage.createMessage({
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
          return res.status(200).json({ status: "ignored" });
        }

        if (keywordResult.action === "block") {
          const existingContact = await storage.getContactByPhone(senderPhone);
          if (existingContact) await storage.blockContact(existingContact.id, "Auto-blocked by rule");
          return res.status(200).json({ status: "blocked" });
        }

        if (keywordResult.response && keywordResult.action !== "forward_ai") {
          // Template or text reply
          const msg = await storage.createMessage({
            messageId: input.message.id,
            webhookId: input.webhook_id,
            senderName: input.sender.name,
            senderPhone,
            senderPlatform: input.sender.platform,
            content: input.message.content,
            status: "success",
            aiResponse: keywordResult.response,
            isGroup,
            groupName: input.group?.name,
            responseMethod: keywordResult.action === "reply_template" ? "template" : "keyword",
            matchedRuleId: keywordResult.rule?.id,
          });

          return res.status(200).json({
            status: "success",
            data: { message_id: msg.messageId, response: { content: keywordResult.response } },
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
        } catch (error) {
          console.error("AI processing error:", error);
          const aiCfg = await storage.getAiConfig();
          await storage.updateMessage(msg.id, { status: "error", aiResponse: aiCfg.fallbackResponse });
        }
      })();
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message, field: err.errors[0].path.join(".") });
      }
      if ((err as any).code === "23505") {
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
      const c = await storage.createContact(req.body);
      res.json(c);
    } catch (err: any) {
      if (err?.code === "23505") return res.status(400).json({ message: "رقم الهاتف موجود مسبقاً" });
      res.status(500).json({ message: "خطأ في إنشاء جهة الاتصال" });
    }
  });

  app.patch("/api/contacts/:id", authMiddleware("moderator"), async (req, res) => {
    const c = await storage.updateContact(Number(req.params.id), req.body);
    if (!c) return res.status(404).json({ message: "جهة الاتصال غير موجودة" });
    res.json(c);
  });

  app.delete("/api/contacts/:id", authMiddleware("admin"), async (req, res) => {
    await storage.deleteContact(Number(req.params.id));
    await storage.createAuditLog({ userId: (req as any).user.userId, action: "delete_contact", target: `contact:${req.params.id}` });
    res.json({ message: "تم حذف جهة الاتصال" });
  });

  app.post("/api/contacts/:id/block", authMiddleware("moderator"), async (req, res) => {
    const { reason, duration } = req.body;
    const c = await storage.blockContact(Number(req.params.id), reason, duration);
    if (!c) return res.status(404).json({ message: "جهة الاتصال غير موجودة" });
    await storage.createAuditLog({ userId: (req as any).user.userId, action: "block_contact", target: `contact:${req.params.id}`, details: reason });
    res.json(c);
  });

  app.post("/api/contacts/:id/unblock", authMiddleware("moderator"), async (req, res) => {
    const c = await storage.unblockContact(Number(req.params.id));
    if (!c) return res.status(404).json({ message: "جهة الاتصال غير موجودة" });
    await storage.createAuditLog({ userId: (req as any).user.userId, action: "unblock_contact", target: `contact:${req.params.id}` });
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
      const g = await storage.createGroup(req.body);
      res.json(g);
    } catch (err: any) {
      if (err?.code === "23505") return res.status(400).json({ message: "المجموعة موجودة مسبقاً" });
      res.status(500).json({ message: "خطأ في إنشاء المجموعة" });
    }
  });

  app.patch("/api/groups/:id", authMiddleware("admin"), async (req, res) => {
    const g = await storage.updateGroup(Number(req.params.id), req.body);
    if (!g) return res.status(404).json({ message: "المجموعة غير موجودة" });
    res.json(g);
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
    const r = await storage.createKeywordRule(req.body);
    await storage.createAuditLog({ userId: (req as any).user.userId, action: "create_rule", target: `rule:${r.id}`, details: `قاعدة جديدة: ${r.name}` });
    res.json(r);
  });

  app.patch("/api/rules/:id", authMiddleware("admin"), async (req, res) => {
    const r = await storage.updateKeywordRule(Number(req.params.id), req.body);
    if (!r) return res.status(404).json({ message: "القاعدة غير موجودة" });
    res.json(r);
  });

  app.delete("/api/rules/:id", authMiddleware("admin"), async (req, res) => {
    await storage.deleteKeywordRule(Number(req.params.id));
    await storage.createAuditLog({ userId: (req as any).user.userId, action: "delete_rule", target: `rule:${req.params.id}` });
    res.json({ message: "تم حذف القاعدة" });
  });

  app.post(api.rules.test.path, authMiddleware(), async (req, res) => {
    const { content, isGroup, platform } = req.body;
    const result = await testMessage(content, isGroup || false, platform || "whatsapp");
    res.json(result);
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
      const t = await storage.createTemplate(req.body);
      res.json(t);
    } catch (err: any) {
      if (err?.code === "23505") return res.status(400).json({ message: "اسم القالب موجود مسبقاً" });
      res.status(500).json({ message: "خطأ في إنشاء القالب" });
    }
  });

  app.patch("/api/templates/:id", authMiddleware("admin"), async (req, res) => {
    const t = await storage.updateTemplate(Number(req.params.id), req.body);
    if (!t) return res.status(404).json({ message: "القالب غير موجود" });
    res.json(t);
  });

  app.delete("/api/templates/:id", authMiddleware("admin"), async (req, res) => {
    await storage.deleteTemplate(Number(req.params.id));
    res.json({ message: "تم حذف القالب" });
  });

  // ======================
  // BLOCKED WORDS ROUTES
  // ======================
  app.get(api.blockedWords.list.path, authMiddleware(), async (_req, res) => {
    res.json(await storage.getBlockedWords());
  });

  app.post(api.blockedWords.create.path, authMiddleware("admin"), async (req, res) => {
    const w = await storage.createBlockedWord(req.body);
    await storage.createAuditLog({ userId: (req as any).user.userId, action: "create_blocked_word", details: `كلمة محظورة: ${w.word}` });
    res.json(w);
  });

  app.patch("/api/blocked-words/:id", authMiddleware("admin"), async (req, res) => {
    const w = await storage.updateBlockedWord(Number(req.params.id), req.body);
    if (!w) return res.status(404).json({ message: "الكلمة غير موجودة" });
    res.json(w);
  });

  app.delete("/api/blocked-words/:id", authMiddleware("admin"), async (req, res) => {
    await storage.deleteBlockedWord(Number(req.params.id));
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
    const config = await storage.updateAiConfig(req.body);
    await storage.createAuditLog({ userId: (req as any).user.userId, action: "update_ai_config", details: JSON.stringify(req.body) });
    res.json(config);
  });

  app.get(api.settings.antiSpam.path, authMiddleware(), async (_req, res) => {
    res.json(await storage.getAntiSpamConfig());
  });

  app.patch(api.settings.updateAntiSpam.path, authMiddleware("admin"), async (req, res) => {
    const config = await storage.updateAntiSpamConfig(req.body);
    res.json(config);
  });

  app.get(api.settings.autoReply.path, authMiddleware(), async (_req, res) => {
    res.json(await storage.getAutoReplySchedule());
  });

  app.patch(api.settings.updateAutoReply.path, authMiddleware("admin"), async (req, res) => {
    const config = await storage.updateAutoReplySchedule(req.body);
    res.json(config);
  });

  app.get(api.settings.telegram.path, authMiddleware("admin"), async (_req, res) => {
    res.json(await storage.getTelegramConfig());
  });

  app.patch(api.settings.updateTelegram.path, authMiddleware("admin"), async (req, res) => {
    const config = await storage.updateTelegramConfig(req.body);
    res.json(config);
  });

  app.get(api.settings.whatsapp.path, authMiddleware("admin"), async (_req, res) => {
    res.json(await storage.getWhatsAppSessions());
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
  // INTEGRATION ROUTES (WhatsApp & Telegram)
  // ======================
  try {
    const whatsappRouter = (await import("./integrations/whatsapp-routes")).default;
    const telegramRouter = (await import("./integrations/telegram-routes")).default;
    app.use("/api/whatsapp", authMiddleware(), whatsappRouter);
    app.use("/api/telegram", authMiddleware(), telegramRouter);
    console.log("✅ Integration routes loaded (WhatsApp, Telegram)");
  } catch (error) {
    console.log("⚠️ Integration routes not loaded:", (error as Error).message);
  }

  return httpServer;
}
