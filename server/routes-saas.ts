/**
 * SaaS API routes — public site, customer dashboard, super admin
 */
import type { Express, Request, Response } from "express";
import { z } from "zod";
import { authMiddleware, createSession } from "./auth";
import { storage, verifyPassword } from "./storage";
import { saasService } from "./saas/service";
import {
  registerSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  createPlanSchema,
  whatsappCloudConfigSchema,
  LEGACY_TENANT_ID,
} from "@shared/saas-schema";
import {
  resolveTenantId,
  requirePlatformAdmin,
  isCustomerRole,
  isPlatformAdmin,
  isStaffRole,
  tenantGuard,
} from "./tenant-context";
import { whatsappTenantRegistry } from "./integrations/whatsapp-tenant";
import rateLimit from "express-rate-limit";

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: { message: "محاولات تسجيل كثيرة — حاول لاحقاً" },
});

function sessionUser(req: Request) {
  return (req as any).user as { userId: number; role: string; username: string; tenantId?: number | null };
}

function safeError(res: Response, err: unknown, fallback = "خطأ في الخادم") {
  const e = err as any;
  const status = e?.status || 500;
  return res.status(status).json({ message: e?.message || fallback, code: e?.code });
}

export function registerSaasRoutes(app: Express) {
  // Seed on boot (non-blocking)
  saasService.ensureSeeded().catch((e) => console.error("[SaaS] seed error", e));
  setInterval(() => {
    saasService.expireDueSubscriptions().catch(console.error);
  }, 60 * 60 * 1000);

  // ========================
  // PUBLIC
  // ========================
  app.get("/api/public/settings", async (_req, res) => {
    try {
      res.json(await saasService.getPublicSettings());
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/public/plans", async (_req, res) => {
    try {
      const list = await saasService.listPlans({ publicOnly: true });
      res.json(list.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        description: p.description,
        price: p.price,
        currency: p.currency,
        durationDays: p.durationDays,
        features: p.features ? JSON.parse(p.features) : [],
        limits: p.limits ? JSON.parse(p.limits) : {},
      })));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/public/announcements", async (_req, res) => {
    try {
      res.json(await saasService.listAnnouncements(true));
    } catch (e) {
      safeError(res, e);
    }
  });

  // ========================
  // AUTH: register / password reset
  // ========================
  app.post("/api/auth/register", registerLimiter, async (req, res) => {
    try {
      const data = registerSchema.parse(req.body);
      const { user, tenantId, plan } = await saasService.registerCustomer({
        ...data,
        ipAddress: req.ip,
      });
      const token = createSession({
        userId: user.id,
        role: user.role,
        username: user.username,
        tenantId,
      });
      res.cookie("token", token, {
        httpOnly: true,
        maxAge: 7 * 24 * 60 * 60 * 1000,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      });
      const { password: _, ...safe } = user;
      res.status(201).json({ user: { ...safe, tenantId }, plan: { id: plan.id, name: plan.name, slug: plan.slug } });
    } catch (err) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      safeError(res, err);
    }
  });

  app.post("/api/auth/forgot-password", registerLimiter, async (req, res) => {
    try {
      const { email } = forgotPasswordSchema.parse(req.body);
      const result = await saasService.createPasswordResetToken(email);
      res.json({
        message: "إن وُجد الحساب ستصلك تعليمات إعادة التعيين",
        ...(result.token ? { resetToken: result.token, devOnly: true } : {}),
      });
    } catch (err) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      safeError(res, err);
    }
  });

  app.post("/api/auth/reset-password", async (req, res) => {
    try {
      const { token, password } = resetPasswordSchema.parse(req.body);
      await saasService.resetPassword(token, password);
      res.json({ message: "تم تحديث كلمة المرور بنجاح" });
    } catch (err) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      safeError(res, err);
    }
  });

  // ========================
  // CUSTOMER / SHARED SaaS
  // ========================
  app.get("/api/saas/me/dashboard", authMiddleware(), tenantGuard, async (req, res) => {
    try {
      const u = sessionUser(req);
      const tenantId = resolveTenantId(req);
      const data = await saasService.dashboardForUser(u.userId, isCustomerRole(u.role) ? (u.tenantId ?? null) : tenantId);
      res.json({
        ...data,
        role: u.role,
        isPlatformAdmin: isPlatformAdmin(u.role),
        isCustomer: isCustomerRole(u.role),
        isStaff: isStaffRole(u.role),
        homePath: isPlatformAdmin(u.role) ? "/admin" : isCustomerRole(u.role) ? "/dashboard" : "/app",
      });
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/saas/me/usage", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      const tenantId = u.tenantId || resolveTenantId(req);
      if (!tenantId) return res.status(400).json({ message: "لا توجد مساحة مرتبطة" });
      res.json(await saasService.getUsageOverview(tenantId));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/saas/me/subscription", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      const tenantId = u.tenantId || resolveTenantId(req);
      if (!tenantId) return res.json({ subscription: null, plan: null });
      res.json(await saasService.getSubscriptionWithPlan(tenantId));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.post("/api/saas/me/subscribe", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      const tenantId = u.tenantId;
      if (!tenantId || !isCustomerRole(u.role)) {
        return res.status(403).json({ message: "متاح لحسابات العملاء فقط" });
      }
      const planId = Number(req.body.planId);
      if (!planId) return res.status(400).json({ message: "planId مطلوب" });
      const plan = await saasService.getPlan(planId);
      if (!plan) return res.status(404).json({ message: "الخطة غير موجودة" });

      if (Number(plan.price) > 0) {
        const payment = await saasService.createManualPayment({
          userId: u.userId,
          tenantId,
          planId,
        });
        const sub = await saasService.changeSubscription(tenantId, u.userId, planId, { paymentPending: true });
        return res.json({ subscription: sub, payment, message: "تم إنشاء طلب الاشتراك — بانتظار تأكيد الدفع" });
      }

      const sub = await saasService.changeSubscription(tenantId, u.userId, planId, { paymentPending: false });
      res.json({ subscription: sub, message: "تم تفعيل الخطة" });
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/saas/me/payments", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      if (!u.tenantId) return res.json([]);
      res.json(await saasService.listPayments({ tenantId: u.tenantId }));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/saas/notifications", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      res.json(await saasService.listNotifications(u.userId, req.query.unread === "true"));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.post("/api/saas/notifications/:id/read", authMiddleware(), async (req, res) => {
    try {
      await saasService.markNotificationRead(Number(req.params.id), sessionUser(req).userId);
      res.json({ success: true });
    } catch (e) {
      safeError(res, e);
    }
  });

  app.post("/api/saas/notifications/read-all", authMiddleware(), async (req, res) => {
    try {
      await saasService.markAllNotificationsRead(sessionUser(req).userId);
      res.json({ success: true });
    } catch (e) {
      safeError(res, e);
    }
  });

  // Tenant WhatsApp status (customer-safe)
  app.get("/api/saas/whatsapp/status", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      const tenantId = u.tenantId || resolveTenantId(req) || LEGACY_TENANT_ID;
      if (isCustomerRole(u.role)) {
        await saasService.assertSubscriptionActive(tenantId);
      }
      const svc = await whatsappTenantRegistry.getForTenantOrLegacy(tenantId);
      const providerType = await whatsappTenantRegistry.getProviderType(tenantId);
      res.json({ tenantId, status: svc.getStatus(), provider: providerType });
    } catch (e) {
      safeError(res, e);
    }
  });

  app.post("/api/saas/whatsapp/connect", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      const tenantId = u.tenantId || resolveTenantId(req) || LEGACY_TENANT_ID;
      if (isCustomerRole(u.role)) {
        await saasService.assertSubscriptionActive(tenantId);
        const limit = await saasService.checkLimit(tenantId, "whatsapp_sessions", "whatsappSessions");
        const active = whatsappTenantRegistry.countActive();
        // soft check — per-tenant instance
        const svcCheck = await whatsappTenantRegistry.getForTenant(tenantId);
        if (!svcCheck.getStatus().isReady && !limit.ok && limit.used >= limit.limit) {
          return res.status(402).json({ message: "وصلت لحد جلسات واتساب في خطتك", ...limit });
        }
      }
      const svc = await whatsappTenantRegistry.getForTenantOrLegacy(tenantId);
      svc.initialize().catch(console.error);
      await saasService.incrementUsage(tenantId, "whatsapp_sessions", 0); // ensure row
      await saasService.logActivity({
        tenantId,
        userId: u.userId,
        category: "whatsapp",
        action: "connect",
        details: "بدء اتصال واتساب",
        ipAddress: req.ip,
      });
      res.json({ success: true, tenantId, status: svc.getStatus() });
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/saas/whatsapp/config", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      const tenantId = u.tenantId || resolveTenantId(req);
      if (!tenantId) return res.status(400).json({ message: "لا توجد مساحة" });
      const tenant = await saasService.getTenant(tenantId);
      const cloud = await saasService.getTenantResource(tenantId, "whatsapp", "cloud_api");
      let cloudConfig: Record<string, string> = {};
      if (cloud?.config) {
        try {
          const parsed = JSON.parse(cloud.config);
          cloudConfig = {
            phoneNumberId: parsed.phoneNumberId || "",
            businessAccountId: parsed.businessAccountId || "",
            verifyToken: parsed.verifyToken ? "••••••" : "",
            accessToken: parsed.accessToken ? "••••••" : "",
          };
        } catch { /* ignore */ }
      }
      res.json({
        provider: tenant?.whatsappProvider || "web",
        webhookUrl: `${process.env.SITE_URL || ""}/api/webhooks/whatsapp/${tenantId}`,
        cloud: cloudConfig,
      });
    } catch (e) {
      safeError(res, e);
    }
  });

  app.put("/api/saas/whatsapp/config", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      const tenantId = u.tenantId || resolveTenantId(req);
      if (!tenantId) return res.status(400).json({ message: "لا توجد مساحة" });
      const provider = req.body.provider === "cloud" ? "cloud" : "web";
      if (provider === "cloud") {
        const cfg = whatsappCloudConfigSchema.parse(req.body.cloud || req.body);
        await whatsappTenantRegistry.setProvider(tenantId, "cloud", cfg);
        const svc = await whatsappTenantRegistry.getForTenant(tenantId);
        await svc.initialize();
      } else {
        await whatsappTenantRegistry.setProvider(tenantId, "web");
      }
      await saasService.advanceOnboarding(tenantId, "whatsapp_configured");
      res.json({ success: true, provider });
    } catch (err) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      safeError(res, err);
    }
  });

  // API Keys
  app.get("/api/saas/api-keys", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      if (!u.tenantId) return res.json([]);
      res.json(await saasService.listApiKeys(u.tenantId));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.post("/api/saas/api-keys", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      if (!u.tenantId) return res.status(400).json({ message: "لا توجد مساحة" });
      const name = String(req.body.name || "Default").slice(0, 100);
      res.status(201).json(await saasService.createApiKey(u.tenantId, u.userId, name));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.delete("/api/saas/api-keys/:id", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      if (!u.tenantId) return res.status(400).json({ message: "لا توجد مساحة" });
      await saasService.revokeApiKey(Number(req.params.id), u.tenantId);
      res.json({ success: true });
    } catch (e) {
      safeError(res, e);
    }
  });

  // Team
  app.get("/api/saas/team", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      if (!u.tenantId) return res.json([]);
      res.json(await saasService.listTeamMembers(u.tenantId));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.post("/api/saas/team/invite", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      if (!u.tenantId) return res.status(400).json({ message: "لا توجد مساحة" });
      const email = String(req.body.email || "").toLowerCase();
      const role = String(req.body.role || "member");
      if (!email.includes("@")) return res.status(400).json({ message: "بريد غير صالح" });
      res.json(await saasService.inviteTeamMember(u.tenantId, email, role, u.userId));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.delete("/api/saas/team/:userId", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      if (!u.tenantId) return res.status(400).json({ message: "لا توجد مساحة" });
      await saasService.removeTeamMember(u.tenantId, Number(req.params.userId));
      res.json({ success: true });
    } catch (e) {
      safeError(res, e);
    }
  });

  // Onboarding
  app.get("/api/saas/onboarding", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      if (!u.tenantId) return res.json({ step: "done", completedSteps: [] });
      res.json(await saasService.getOnboarding(u.tenantId));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.post("/api/saas/onboarding", authMiddleware(), async (req, res) => {
    try {
      const u = sessionUser(req);
      if (!u.tenantId) return res.status(400).json({ message: "لا توجد مساحة" });
      const step = String(req.body.step || "welcome");
      res.json(await saasService.advanceOnboarding(u.tenantId, step, req.body.completedSteps));
    } catch (e) {
      safeError(res, e);
    }
  });

  // ========================
  // SUPER ADMIN
  // ========================
  app.get("/api/admin/overview", authMiddleware(), requirePlatformAdmin(), async (_req, res) => {
    try {
      const overview = await saasService.adminOverview();
      res.json({
        ...overview,
        activeWhatsAppSessions: whatsappTenantRegistry.countActive(),
        whatsappInstances: whatsappTenantRegistry.getStatusSummary(),
      });
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/admin/customers", authMiddleware(), requirePlatformAdmin(), async (req, res) => {
    try {
      res.json(await saasService.listCustomers({ search: req.query.search as string | undefined }));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.patch("/api/admin/customers/:id", authMiddleware(), requirePlatformAdmin(), async (req, res) => {
    try {
      const id = Number(req.params.id);
      const updates: any = {};
      if (typeof req.body.isActive === "boolean") updates.isActive = req.body.isActive;
      if (req.body.displayName) updates.displayName = req.body.displayName;
      if (req.body.email !== undefined) updates.email = req.body.email;
      const user = await storage.updateUser(id, updates);
      if (req.body.tenantStatus && user?.tenantId) {
        await saasService.setTenantStatus(user.tenantId, req.body.tenantStatus);
      }
      const { password: _, ...safe } = user!;
      await saasService.logActivity({
        userId: sessionUser(req).userId,
        category: "admin",
        action: "update_customer",
        target: `user:${id}`,
        details: JSON.stringify(updates),
        ipAddress: req.ip,
      });
      res.json(safe);
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/admin/tenants", authMiddleware(), requirePlatformAdmin(), async (_req, res) => {
    try {
      res.json(await saasService.listTenants());
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/admin/plans", authMiddleware(), requirePlatformAdmin(), async (_req, res) => {
    try {
      res.json(await saasService.listPlans({ includeInactive: true }));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.post("/api/admin/plans", authMiddleware(), requirePlatformAdmin(), async (req, res) => {
    try {
      const data = createPlanSchema.parse(req.body);
      const plan = await saasService.createPlan(data);
      res.status(201).json(plan);
    } catch (err) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      safeError(res, err);
    }
  });

  app.patch("/api/admin/plans/:id", authMiddleware(), requirePlatformAdmin(), async (req, res) => {
    try {
      res.json(await saasService.updatePlan(Number(req.params.id), req.body));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.delete("/api/admin/plans/:id", authMiddleware(), requirePlatformAdmin(), async (req, res) => {
    try {
      await saasService.deletePlan(Number(req.params.id));
      res.json({ success: true });
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/admin/subscriptions", authMiddleware(), requirePlatformAdmin(), async (req, res) => {
    try {
      res.json(await saasService.listSubscriptions({ status: req.query.status as string | undefined }));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/admin/payments", authMiddleware(), requirePlatformAdmin(), async (req, res) => {
    try {
      res.json(await saasService.listPayments({ status: req.query.status as string | undefined }));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.post("/api/admin/payments/:id/status", authMiddleware(), requirePlatformAdmin(), async (req, res) => {
    try {
      const status = req.body.status as "paid" | "failed" | "refunded" | "cancelled";
      if (!["paid", "failed", "refunded", "cancelled"].includes(status)) {
        return res.status(400).json({ message: "حالة غير صالحة" });
      }
      const payment = await saasService.markPayment(Number(req.params.id), status, req.body.notes);
      res.json(payment);
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/admin/announcements", authMiddleware(), requirePlatformAdmin(), async (_req, res) => {
    try {
      res.json(await saasService.listAnnouncements(false));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.post("/api/admin/announcements", authMiddleware(), requirePlatformAdmin(), async (req, res) => {
    try {
      const a = await saasService.createAnnouncement({
        title: req.body.title,
        body: req.body.body,
        type: req.body.type,
        createdBy: sessionUser(req).userId,
        isActive: req.body.isActive,
      });
      res.status(201).json(a);
    } catch (e) {
      safeError(res, e);
    }
  });

  app.patch("/api/admin/announcements/:id", authMiddleware(), requirePlatformAdmin(), async (req, res) => {
    try {
      res.json(await saasService.updateAnnouncement(Number(req.params.id), req.body));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.delete("/api/admin/announcements/:id", authMiddleware(), requirePlatformAdmin(), async (req, res) => {
    try {
      await saasService.deleteAnnouncement(Number(req.params.id));
      res.json({ success: true });
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/admin/settings", authMiddleware(), requirePlatformAdmin(), async (_req, res) => {
    try {
      res.json(await saasService.getAllSettings());
    } catch (e) {
      safeError(res, e);
    }
  });

  app.put("/api/admin/settings", authMiddleware(), requirePlatformAdmin(), async (req, res) => {
    try {
      const body = req.body as Record<string, string>;
      for (const [key, value] of Object.entries(body)) {
        if (typeof value === "string") await saasService.setSetting(key, value);
      }
      res.json(await saasService.getAllSettings());
    } catch (e) {
      safeError(res, e);
    }
  });

  app.get("/api/admin/activity", authMiddleware(), requirePlatformAdmin(), async (req, res) => {
    try {
      res.json(await saasService.listActivity({
        category: req.query.category as string | undefined,
        tenantId: req.query.tenantId ? Number(req.query.tenantId) : undefined,
      }));
    } catch (e) {
      safeError(res, e);
    }
  });

  app.post("/api/admin/impersonate-check/:userId", authMiddleware(), requirePlatformAdmin(), async (req, res) => {
    // Read-only peek for admin support (does not switch session)
    try {
      const user = await storage.getUser(Number(req.params.userId));
      if (!user) return res.status(404).json({ message: "غير موجود" });
      const { password: _, ...safe } = user;
      const dash = user.tenantId ? await saasService.dashboardForUser(user.id, user.tenantId) : null;
      res.json({ user: safe, dashboard: dash });
    } catch (e) {
      safeError(res, e);
    }
  });
}
