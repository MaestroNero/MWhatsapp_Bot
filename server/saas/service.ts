/**
 * SaaS Core Service — tenants, plans, subscriptions, usage, payments, notifications
 */
import crypto from "crypto";
import { db } from "../db";
import { users } from "@shared/schema";
import {
  tenants,
  plans,
  subscriptions,
  payments,
  usageCounters,
  notifications,
  announcements,
  systemSettings,
  passwordResetTokens,
  activityLogs,
  tenantResources,
  authSessions,
  apiKeys,
  tenantMembers,
  tenantOnboarding,
  LEGACY_TENANT_ID,
  DEFAULT_PLAN_LIMITS,
  type Plan,
} from "@shared/saas-schema";
import { eq, desc, and, sql, count, gte, like, or, asc } from "drizzle-orm";
import { hashPassword, storage } from "../storage";

function periodKey(d = new Date()): string {
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\u0600-\u06FF]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || `t-${Date.now().toString(36)}`;
}

function parseJSON<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function parsePlanLimits(plan: Plan | null | undefined): Record<string, number> {
  const base = { ...DEFAULT_PLAN_LIMITS };
  if (!plan?.limits) return base;
  const parsed = parseJSON<Record<string, number>>(plan.limits, {});
  return { ...base, ...parsed };
}

export class SaasService {
  // ---------- Settings ----------
  async getSetting(key: string, fallback = ""): Promise<string> {
    const [row] = await db.select().from(systemSettings).where(eq(systemSettings.key, key)).limit(1);
    return row?.value ?? fallback;
  }

  async setSetting(key: string, value: string) {
    const [existing] = await db.select().from(systemSettings).where(eq(systemSettings.key, key)).limit(1);
    if (existing) {
      await db.update(systemSettings).set({ value, updatedAt: new Date() }).where(eq(systemSettings.key, key));
    } else {
      await db.insert(systemSettings).values({ key, value });
    }
  }

  async getPublicSettings() {
    const keys = ["site_name", "site_tagline", "registration_enabled", "maintenance_mode", "contact_email"];
    const rows = await db.select().from(systemSettings);
    const map: Record<string, string> = {};
    for (const r of rows) {
      if (keys.includes(r.key) || r.key.startsWith("public_")) map[r.key] = r.value || "";
    }
    return map;
  }

  async getAllSettings() {
    const rows = await db.select().from(systemSettings);
    const map: Record<string, string> = {};
    for (const r of rows) map[r.key] = r.value || "";
    return map;
  }

  // ---------- Seed ----------
  async ensureSeeded() {
    const [legacy] = await db.select().from(tenants).where(eq(tenants.id, LEGACY_TENANT_ID)).limit(1);
    if (!legacy) {
      await db.insert(tenants).values({
        id: LEGACY_TENANT_ID,
        name: "Primary Workspace",
        slug: "primary",
        status: "active",
        whatsappSessionPath: process.env.WHATSAPP_SESSION_PATH || "./data/whatsapp-sessions",
      });
    }

    const existingPlans = await db.select({ id: plans.id }).from(plans).limit(1);
    if (existingPlans.length === 0) {
      await db.insert(plans).values([
        {
          name: "Free",
          slug: "free",
          description: "للتجربة والبدء السريع",
          price: "0.00",
          currency: "USD",
          durationDays: 30,
          features: JSON.stringify(["جلسة واتساب واحدة", "ردود تلقائية أساسية", "لوحة تحكم"]),
          limits: JSON.stringify({ ...DEFAULT_PLAN_LIMITS, messagesPerMonth: 500, contacts: 100, workflows: 2 }),
          sortOrder: 1,
          isPublic: true,
          isActive: true,
        },
        {
          name: "Basic",
          slug: "basic",
          description: "للأعمال الصغيرة",
          price: "19.00",
          currency: "USD",
          durationDays: 30,
          features: JSON.stringify(["حتى 2 جلسات واتساب", "عمليات تفاعلية", "بث جماعي محدود"]),
          limits: JSON.stringify({ whatsappSessions: 2, messagesPerMonth: 5000, apiRequests: 20000, contacts: 2000, workflows: 10, broadcastsPerMonth: 10, teamMembers: 3 }),
          sortOrder: 2,
          isPublic: true,
          isActive: true,
        },
        {
          name: "Pro",
          slug: "pro",
          description: "للنمو والأتمتة المتقدمة",
          price: "49.00",
          currency: "USD",
          durationDays: 30,
          features: JSON.stringify(["حتى 5 جلسات", "AI متقدم", "أولوية دعم", "تحليلات"]),
          limits: JSON.stringify({ whatsappSessions: 5, messagesPerMonth: 25000, apiRequests: 100000, contacts: 10000, workflows: 50, broadcastsPerMonth: 50, teamMembers: 10 }),
          sortOrder: 3,
          isPublic: true,
          isActive: true,
        },
        {
          name: "Enterprise",
          slug: "enterprise",
          description: "حدود مخصصة وخدمات خاصة",
          price: "199.00",
          currency: "USD",
          durationDays: 30,
          features: JSON.stringify(["حدود مخصصة", "مدير حساب", "SLA", "تكاملات خاصة"]),
          limits: JSON.stringify({ whatsappSessions: 20, messagesPerMonth: 200000, apiRequests: 1000000, contacts: 100000, workflows: 200, broadcastsPerMonth: 500, teamMembers: 50 }),
          sortOrder: 4,
          isPublic: true,
          isActive: true,
        },
      ]);
    }

    const defaults: Record<string, string> = {
      site_name: "NexusFlow",
      site_tagline: "Multi-tenant WhatsApp automation platform",
      registration_enabled: "true",
      maintenance_mode: "false",
      contact_email: "support@example.com",
      default_plan_slug: "free",
    };
    for (const [key, value] of Object.entries(defaults)) {
      const [ex] = await db.select().from(systemSettings).where(eq(systemSettings.key, key)).limit(1);
      if (!ex) await db.insert(systemSettings).values({ key, value });
    }
  }

  // ---------- Activity ----------
  async logActivity(data: {
    tenantId?: number | null;
    userId?: number | null;
    category?: string;
    action: string;
    target?: string;
    details?: string;
    ipAddress?: string;
  }) {
    await db.insert(activityLogs).values({
      tenantId: data.tenantId ?? null,
      userId: data.userId ?? null,
      category: data.category || "system",
      action: data.action,
      target: data.target,
      details: data.details,
      ipAddress: data.ipAddress,
    });
  }

  // ---------- Auth / Register ----------
  async getUserByEmail(email: string) {
    const [u] = await db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1);
    return u;
  }

  async registerCustomer(input: {
    username: string;
    email: string;
    password: string;
    displayName: string;
    tenantName?: string;
    ipAddress?: string;
  }) {
    const regEnabled = await this.getSetting("registration_enabled", "true");
    if (regEnabled !== "true") {
      throw Object.assign(new Error("التسجيل مغلق حالياً"), { status: 403 });
    }
    const maintenance = await this.getSetting("maintenance_mode", "false");
    if (maintenance === "true") {
      throw Object.assign(new Error("النظام في وضع الصيانة"), { status: 503 });
    }

    const existingUser = await storage.getUserByUsername(input.username);
    if (existingUser) throw Object.assign(new Error("اسم المستخدم مستخدم مسبقاً"), { status: 409 });
    const existingEmail = await this.getUserByEmail(input.email);
    if (existingEmail) throw Object.assign(new Error("البريد الإلكتروني مستخدم مسبقاً"), { status: 409 });

    const planSlug = await this.getSetting("default_plan_slug", "free");
    const [plan] = await db.select().from(plans).where(eq(plans.slug, planSlug)).limit(1);
    if (!plan) throw Object.assign(new Error("خطة البداية غير متوفرة"), { status: 500 });

    const hashed = hashPassword(input.password);
    const userResult = await db.insert(users).values({
      username: input.username,
      email: input.email.toLowerCase(),
      password: hashed,
      displayName: input.displayName,
      role: "customer",
      isActive: true,
    });
    const userId = (userResult as any)[0]?.insertId as number;
    const user = await storage.getUser(userId);
    if (!user) throw new Error("فشل إنشاء المستخدم");

    let slug = slugify(input.tenantName || input.username);
    const [slugClash] = await db.select().from(tenants).where(eq(tenants.slug, slug)).limit(1);
    if (slugClash) slug = `${slug}-${userId}`;

    const sessionPath = `./data/whatsapp-sessions/tenant-${userId}`;
    const tenantResult = await db.insert(tenants).values({
      name: input.tenantName || `مساحة ${input.displayName}`,
      slug,
      ownerUserId: userId,
      status: "active",
      whatsappSessionPath: sessionPath,
    });
    const tenantId = (tenantResult as any)[0]?.insertId as number;

    await db.update(users).set({ tenantId, updatedAt: new Date() }).where(eq(users.id, userId));

    const start = new Date();
    const end = new Date(start.getTime() + (plan.durationDays || 30) * 86400000);
    await db.insert(subscriptions).values({
      tenantId,
      userId,
      planId: plan.id,
      status: "active",
      startDate: start,
      endDate: end,
      autoRenew: true,
      paymentStatus: Number(plan.price) > 0 ? "pending" : "paid",
    });

    await db.insert(tenantResources).values({
      tenantId,
      resourceType: "whatsapp",
      resourceKey: "primary",
      status: "inactive",
      config: JSON.stringify({ sessionPath }),
    });

    await db.insert(tenantMembers).values({
      tenantId,
      userId,
      role: "owner",
      invitedBy: userId,
    });

    await db.insert(tenantOnboarding).values({
      tenantId,
      step: "welcome",
      completedSteps: JSON.stringify([]),
    });

    await this.notify(userId, tenantId, "welcome", "مرحباً بك في NexusFlow", "تم إنشاء حسابك ومساحتك بنجاح. ابدأ بربط واتساب من لوحة التحكم.", "/dashboard/whatsapp");
    await this.logActivity({
      tenantId,
      userId,
      category: "auth",
      action: "register",
      target: `user:${userId}`,
      details: `تسجيل عميل جديد: ${input.username}`,
      ipAddress: input.ipAddress,
    });

    const refreshed = await storage.getUser(userId);
    return { user: refreshed!, tenantId, plan };
  }

  // ---------- Password reset ----------
  async createPasswordResetToken(email: string): Promise<{ token?: string; ok: boolean }> {
    const user = await this.getUserByEmail(email);
    // Always return ok to avoid email enumeration
    if (!user || !user.isActive) return { ok: true };
    const token = crypto.randomBytes(32).toString("hex");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    await db.insert(passwordResetTokens).values({
      userId: user.id,
      tokenHash,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
    });
    await this.notify(user.id, user.tenantId, "security", "طلب إعادة تعيين كلمة المرور", "إذا لم تطلب ذلك تجاهل الرسالة. استخدم الرابط خلال ساعة.");
    const resetPath = `/reset-password?token=${token}`;
    if (user.email) {
      const { sendPasswordResetEmail } = await import("./email");
      await sendPasswordResetEmail(user.email, resetPath);
    }
    if (process.env.ALLOW_RETURN_RESET_TOKEN === "true") {
      return { ok: true, token };
    }
    return { ok: true };
  }

  async resetPassword(token: string, newPassword: string) {
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const [row] = await db.select().from(passwordResetTokens).where(eq(passwordResetTokens.tokenHash, tokenHash)).limit(1);
    if (!row || row.usedAt || row.expiresAt < new Date()) {
      throw Object.assign(new Error("رابط إعادة التعيين غير صالح أو منتهي"), { status: 400 });
    }
    await storage.updateUser(row.userId, { password: newPassword } as any);
    await db.update(passwordResetTokens).set({ usedAt: new Date() }).where(eq(passwordResetTokens.id, row.id));
    await this.notify(row.userId, null, "security", "تم تغيير كلمة المرور", "تم تحديث كلمة المرور بنجاح.");
    await this.logActivity({ userId: row.userId, category: "auth", action: "password_reset", target: `user:${row.userId}` });
  }

  // ---------- Plans ----------
  async listPlans(opts?: { publicOnly?: boolean; includeInactive?: boolean }) {
    const rows = await db.select().from(plans).orderBy(asc(plans.sortOrder), asc(plans.id));
    return rows.filter((p) => {
      if (opts?.publicOnly && !p.isPublic) return false;
      if (!opts?.includeInactive && !p.isActive) return false;
      return true;
    });
  }

  async getPlan(id: number) {
    const [p] = await db.select().from(plans).where(eq(plans.id, id)).limit(1);
    return p;
  }

  async getPlanBySlug(slug: string) {
    const [p] = await db.select().from(plans).where(eq(plans.slug, slug)).limit(1);
    return p;
  }

  async createPlan(data: {
    name: string;
    slug?: string;
    description?: string | null;
    price: string | number;
    currency?: string;
    durationDays?: number;
    features?: string[];
    limits?: Record<string, number>;
    sortOrder?: number;
    isPublic?: boolean;
    isActive?: boolean;
  }) {
    const slug = data.slug || slugify(data.name);
    const result = await db.insert(plans).values({
      name: data.name,
      slug,
      description: data.description ?? null,
      price: String(data.price),
      currency: data.currency || "USD",
      durationDays: data.durationDays ?? 30,
      features: JSON.stringify(data.features || []),
      limits: JSON.stringify({ ...DEFAULT_PLAN_LIMITS, ...(data.limits || {}) }),
      sortOrder: data.sortOrder ?? 0,
      isPublic: data.isPublic ?? true,
      isActive: data.isActive ?? true,
    });
    const id = (result as any)[0]?.insertId;
    return this.getPlan(id);
  }

  async updatePlan(id: number, data: Record<string, unknown>) {
    const updates: any = { updatedAt: new Date() };
    if (data.name !== undefined) updates.name = data.name;
    if (data.slug !== undefined) updates.slug = data.slug;
    if (data.description !== undefined) updates.description = data.description;
    if (data.price !== undefined) updates.price = String(data.price);
    if (data.currency !== undefined) updates.currency = data.currency;
    if (data.durationDays !== undefined) updates.durationDays = data.durationDays;
    if (data.features !== undefined) updates.features = JSON.stringify(data.features);
    if (data.limits !== undefined) updates.limits = JSON.stringify(data.limits);
    if (data.sortOrder !== undefined) updates.sortOrder = data.sortOrder;
    if (data.isPublic !== undefined) updates.isPublic = data.isPublic;
    if (data.isActive !== undefined) updates.isActive = data.isActive;
    await db.update(plans).set(updates).where(eq(plans.id, id));
    return this.getPlan(id);
  }

  async deletePlan(id: number) {
    const [activeSub] = await db.select({ id: subscriptions.id }).from(subscriptions)
      .where(and(eq(subscriptions.planId, id), eq(subscriptions.status, "active"))).limit(1);
    if (activeSub) throw Object.assign(new Error("لا يمكن حذف خطة لها اشتراكات نشطة"), { status: 400 });
    await db.delete(plans).where(eq(plans.id, id));
  }

  // ---------- Subscriptions ----------
  async getActiveSubscription(tenantId: number) {
    const [sub] = await db.select().from(subscriptions)
      .where(and(eq(subscriptions.tenantId, tenantId), eq(subscriptions.status, "active")))
      .orderBy(desc(subscriptions.id))
      .limit(1);
    return sub;
  }

  async getSubscriptionWithPlan(tenantId: number) {
    const sub = await this.getActiveSubscription(tenantId);
    if (!sub) return { subscription: null, plan: null, limits: { ...DEFAULT_PLAN_LIMITS } };
    const plan = await this.getPlan(sub.planId);
    return { subscription: sub, plan, limits: parsePlanLimits(plan) };
  }

  async listSubscriptions(filters?: { status?: string; search?: string; limit?: number }) {
    const rows = await db.select().from(subscriptions).orderBy(desc(subscriptions.createdAt)).limit(filters?.limit || 200);
    if (filters?.status) return rows.filter((r) => r.status === filters.status);
    return rows;
  }

  async changeSubscription(tenantId: number, userId: number, planId: number, opts?: { paymentPending?: boolean }) {
    const plan = await this.getPlan(planId);
    if (!plan || !plan.isActive) throw Object.assign(new Error("الخطة غير متاحة"), { status: 400 });

    const current = await this.getActiveSubscription(tenantId);
    if (current) {
      await db.update(subscriptions).set({
        status: "cancelled",
        cancelledAt: new Date(),
        updatedAt: new Date(),
      }).where(eq(subscriptions.id, current.id));
    }

    const start = new Date();
    const end = new Date(start.getTime() + (plan.durationDays || 30) * 86400000);
    const pending = opts?.paymentPending ?? Number(plan.price) > 0;
    const result = await db.insert(subscriptions).values({
      tenantId,
      userId,
      planId: plan.id,
      status: pending ? "pending" : "active",
      startDate: start,
      endDate: end,
      autoRenew: true,
      paymentStatus: pending ? "pending" : "paid",
    });
    const id = (result as any)[0]?.insertId;
    const [sub] = await db.select().from(subscriptions).where(eq(subscriptions.id, id)).limit(1);
    await this.notify(userId, tenantId, "subscription", "تحديث الاشتراك", `تم ${pending ? "طلب" : "تفعيل"} خطة ${plan.name}.`);
    return sub;
  }

  async expireDueSubscriptions() {
    const now = new Date();
    const actives = await db.select().from(subscriptions).where(eq(subscriptions.status, "active"));
    let n = 0;
    for (const s of actives) {
      if (s.endDate && s.endDate < now) {
        await db.update(subscriptions).set({ status: "expired", updatedAt: now }).where(eq(subscriptions.id, s.id));
        await this.notify(s.userId, s.tenantId, "subscription", "انتهى الاشتراك", "انتهت صلاحية اشتراكك. جدّد الخطة للمتابعة.");
        n++;
      }
    }
    return n;
  }

  async assertSubscriptionActive(tenantId: number) {
    const { subscription, plan, limits } = await this.getSubscriptionWithPlan(tenantId);
    if (!subscription) throw Object.assign(new Error("لا يوجد اشتراك نشط"), { status: 402, code: "NO_SUBSCRIPTION" });
    if (subscription.status !== "active") throw Object.assign(new Error("الاشتراك غير نشط"), { status: 402, code: "SUBSCRIPTION_INACTIVE" });
    if (subscription.endDate && subscription.endDate < new Date()) {
      await db.update(subscriptions).set({ status: "expired", updatedAt: new Date() }).where(eq(subscriptions.id, subscription.id));
      throw Object.assign(new Error("انتهى الاشتراك"), { status: 402, code: "SUBSCRIPTION_EXPIRED" });
    }
    return { subscription, plan, limits };
  }

  // ---------- Usage ----------
  async getUsage(tenantId: number, metric?: string) {
    const pk = periodKey();
    const rows = await db.select().from(usageCounters).where(and(eq(usageCounters.tenantId, tenantId), eq(usageCounters.periodKey, pk)));
    if (metric) return rows.find((r) => r.metric === metric) || { metric, used: 0, periodKey: pk, tenantId };
    return rows;
  }

  async incrementUsage(tenantId: number, metric: string, by = 1) {
    const pk = periodKey();
    const [row] = await db.select().from(usageCounters)
      .where(and(eq(usageCounters.tenantId, tenantId), eq(usageCounters.metric, metric), eq(usageCounters.periodKey, pk)))
      .limit(1);
    if (row) {
      await db.update(usageCounters).set({ used: row.used + by, updatedAt: new Date() }).where(eq(usageCounters.id, row.id));
      return row.used + by;
    }
    await db.insert(usageCounters).values({ tenantId, metric, periodKey: pk, used: by });
    return by;
  }

  async checkLimit(tenantId: number, metric: string, limitKey?: string): Promise<{ ok: boolean; used: number; limit: number }> {
    const { limits } = await this.getSubscriptionWithPlan(tenantId);
    const lim = limits as Record<string, number>;
    const key = limitKey || metric;
    const limit = Number(lim[key] ?? lim[metric] ?? 0);
    const usage = await this.getUsage(tenantId, metric) as any;
    const used = Number(usage?.used || 0);
    if (limit <= 0) return { ok: true, used, limit };
    return { ok: used < limit, used, limit };
  }

  async getUsageOverview(tenantId: number) {
    const { subscription, plan, limits } = await this.getSubscriptionWithPlan(tenantId);
    const rows = await this.getUsage(tenantId);
    const map: Record<string, number> = {};
    for (const r of rows as any[]) map[r.metric] = r.used;
    return {
      subscription,
      plan: plan
        ? {
            id: plan.id,
            name: plan.name,
            slug: plan.slug,
            price: plan.price,
            currency: plan.currency,
            features: parseJSON(plan.features, [] as string[]),
          }
        : null,
      limits,
      usage: {
        messages: map.messages || 0,
        api_requests: map.api_requests || 0,
        whatsapp_sessions: map.whatsapp_sessions || 0,
        contacts: map.contacts || 0,
        workflows: map.workflows || 0,
        broadcasts: map.broadcasts || 0,
      },
      period: periodKey(),
    };
  }

  // ---------- Payments ----------
  async createManualPayment(data: {
    userId: number;
    tenantId: number;
    planId: number;
    amount?: string | number;
    notes?: string;
    subscriptionId?: number;
  }) {
    const plan = await this.getPlan(data.planId);
    if (!plan) throw Object.assign(new Error("الخطة غير موجودة"), { status: 404 });
    const paymentNumber = `PAY-${Date.now().toString(36).toUpperCase()}`;
    const result = await db.insert(payments).values({
      paymentNumber,
      userId: data.userId,
      tenantId: data.tenantId,
      subscriptionId: data.subscriptionId ?? null,
      planId: plan.id,
      amount: String(data.amount ?? plan.price),
      currency: plan.currency,
      provider: "manual",
      status: "pending",
      notes: data.notes,
    });
    const id = (result as any)[0]?.insertId;
    const [p] = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
    await this.notify(data.userId, data.tenantId, "payment", "طلب دفع جديد", `رقم الدفع ${paymentNumber} بانتظار التأكيد.`);
    return p;
  }

  async markPayment(id: number, status: "paid" | "failed" | "refunded" | "cancelled", adminNote?: string) {
    const [p] = await db.select().from(payments).where(eq(payments.id, id)).limit(1);
    if (!p) throw Object.assign(new Error("الدفع غير موجود"), { status: 404 });
    const updates: any = { status, updatedAt: new Date(), notes: adminNote || p.notes };
    if (status === "paid") updates.paidAt = new Date();
    await db.update(payments).set(updates).where(eq(payments.id, id));

    if (status === "paid" && p.planId) {
      await this.changeSubscription(p.tenantId, p.userId, p.planId, { paymentPending: false });
      // Activate the pending subscription created above — changeSubscription already activates when not pending
      await db.update(payments).set({
        subscriptionId: (await this.getActiveSubscription(p.tenantId))?.id ?? p.subscriptionId,
      }).where(eq(payments.id, id));
    }
    await this.notify(p.userId, p.tenantId, "payment", `حالة الدفع: ${status}`, `الدفع ${p.paymentNumber} أصبح ${status}`);
    return (await db.select().from(payments).where(eq(payments.id, id)).limit(1))[0];
  }

  async listPayments(filters?: { status?: string; tenantId?: number; limit?: number }) {
    let rows = await db.select().from(payments).orderBy(desc(payments.createdAt)).limit(filters?.limit || 200);
    if (filters?.status) rows = rows.filter((r) => r.status === filters.status);
    if (filters?.tenantId) rows = rows.filter((r) => r.tenantId === filters.tenantId);
    return rows;
  }

  // ---------- Notifications / Announcements ----------
  async notify(userId: number, tenantId: number | null | undefined, type: string, title: string, body?: string, link?: string) {
    await db.insert(notifications).values({
      userId,
      tenantId: tenantId ?? null,
      type,
      title,
      body,
      link,
    });
  }

  async listNotifications(userId: number, unreadOnly = false) {
    const rows = await db.select().from(notifications).where(eq(notifications.userId, userId)).orderBy(desc(notifications.createdAt)).limit(100);
    return unreadOnly ? rows.filter((n) => !n.isRead) : rows;
  }

  async markNotificationRead(id: number, userId: number) {
    await db.update(notifications).set({ isRead: true }).where(and(eq(notifications.id, id), eq(notifications.userId, userId)));
  }

  async markAllNotificationsRead(userId: number) {
    await db.update(notifications).set({ isRead: true }).where(eq(notifications.userId, userId));
  }

  async listAnnouncements(activeOnly = true) {
    const rows = await db.select().from(announcements).orderBy(desc(announcements.createdAt)).limit(100);
    if (!activeOnly) return rows;
    const now = new Date();
    return rows.filter((a) => {
      if (!a.isActive) return false;
      if (a.startsAt && a.startsAt > now) return false;
      if (a.endsAt && a.endsAt < now) return false;
      return true;
    });
  }

  async createAnnouncement(data: { title: string; body: string; type?: string; createdBy?: number; isActive?: boolean }) {
    const result = await db.insert(announcements).values({
      title: data.title,
      body: data.body,
      type: data.type || "announcement",
      isActive: data.isActive ?? true,
      createdBy: data.createdBy,
    });
    const id = (result as any)[0]?.insertId;
    return (await db.select().from(announcements).where(eq(announcements.id, id)).limit(1))[0];
  }

  async updateAnnouncement(id: number, data: Partial<{ title: string; body: string; type: string; isActive: boolean }>) {
    await db.update(announcements).set({ ...data, updatedAt: new Date() }).where(eq(announcements.id, id));
    return (await db.select().from(announcements).where(eq(announcements.id, id)).limit(1))[0];
  }

  async deleteAnnouncement(id: number) {
    await db.delete(announcements).where(eq(announcements.id, id));
  }

  // ---------- Tenants / Admin ----------
  async getTenant(id: number) {
    const [t] = await db.select().from(tenants).where(eq(tenants.id, id)).limit(1);
    return t;
  }

  async listTenants(limit = 200) {
    return db.select().from(tenants).orderBy(desc(tenants.createdAt)).limit(limit);
  }

  async setTenantStatus(id: number, status: string) {
    await db.update(tenants).set({ status, updatedAt: new Date() }).where(eq(tenants.id, id));
    return this.getTenant(id);
  }

  async updateTenant(id: number, data: Partial<{ name: string; whatsappProvider: string; whatsappSessionPath: string; metadata: string }>) {
    await db.update(tenants).set({ ...data, updatedAt: new Date() }).where(eq(tenants.id, id));
    return this.getTenant(id);
  }

  async getTenantResource(tenantId: number, resourceType: string, resourceKey: string) {
    const [row] = await db.select().from(tenantResources)
      .where(and(eq(tenantResources.tenantId, tenantId), eq(tenantResources.resourceType, resourceType), eq(tenantResources.resourceKey, resourceKey)))
      .limit(1);
    return row;
  }

  async upsertTenantResource(tenantId: number, resourceType: string, resourceKey: string, config: unknown) {
    const existing = await this.getTenantResource(tenantId, resourceType, resourceKey);
    const cfg = JSON.stringify(config);
    if (existing) {
      await db.update(tenantResources).set({ config: cfg, status: "active", updatedAt: new Date() }).where(eq(tenantResources.id, existing.id));
      return existing.id;
    }
    const r = await db.insert(tenantResources).values({ tenantId, resourceType, resourceKey, config: cfg, status: "active" });
    return (r as any)[0]?.insertId;
  }

  // ---------- API Keys ----------
  async listApiKeys(tenantId: number) {
    return db.select({
      id: apiKeys.id,
      name: apiKeys.name,
      keyPrefix: apiKeys.keyPrefix,
      lastUsedAt: apiKeys.lastUsedAt,
      expiresAt: apiKeys.expiresAt,
      isActive: apiKeys.isActive,
      createdAt: apiKeys.createdAt,
    }).from(apiKeys).where(eq(apiKeys.tenantId, tenantId)).orderBy(desc(apiKeys.createdAt));
  }

  async createApiKey(tenantId: number, userId: number, name: string) {
    const raw = `nx_${crypto.randomBytes(24).toString("hex")}`;
    const keyHash = crypto.createHash("sha256").update(raw).digest("hex");
    const keyPrefix = raw.slice(0, 12);
    await db.insert(apiKeys).values({ tenantId, userId, name, keyPrefix, keyHash });
    await this.logActivity({ tenantId, userId, category: "api", action: "create_api_key", target: name });
    return { key: raw, prefix: keyPrefix, message: "احفظ المفتاح الآن — لن يُعرض مرة أخرى" };
  }

  async revokeApiKey(id: number, tenantId: number) {
    await db.update(apiKeys).set({ isActive: false }).where(and(eq(apiKeys.id, id), eq(apiKeys.tenantId, tenantId)));
  }

  // ---------- Team ----------
  async listTeamMembers(tenantId: number) {
    const rows = await db.select().from(tenantMembers).where(eq(tenantMembers.tenantId, tenantId));
    return Promise.all(rows.map(async (m) => {
      const u = await storage.getUser(m.userId);
      const { password: _, ...safe } = u || { id: m.userId, username: "?", displayName: "?" };
      return { ...m, user: safe };
    }));
  }

  async inviteTeamMember(tenantId: number, email: string, role: string, invitedBy: number) {
    const existing = await this.getUserByEmail(email);
    if (existing?.tenantId === tenantId) {
      throw Object.assign(new Error("المستخدم عضو بالفعل"), { status: 400 });
    }
    const { limits } = await this.getSubscriptionWithPlan(tenantId);
    const members = await this.listTeamMembers(tenantId);
    const maxMembers = limits.teamMembers || DEFAULT_PLAN_LIMITS.teamMembers;
    if (members.length >= maxMembers) {
      throw Object.assign(new Error("وصلت لحد أعضاء الفريق في خطتك"), { status: 402 });
    }
    if (existing) {
      await db.insert(tenantMembers).values({ tenantId, userId: existing.id, role, invitedBy });
      await db.update(users).set({ tenantId, updatedAt: new Date() }).where(eq(users.id, existing.id));
      await this.notify(existing.id, tenantId, "team", "دعوة فريق", "تمت إضافتك لمساحة عمل جديدة.", "/dashboard");
      return { userId: existing.id, existing: true };
    }
    const { sendTeamInviteEmail } = await import("./email");
    const tenant = await this.getTenant(tenantId);
    await sendTeamInviteEmail(email, tenant?.name || "NexusFlow", `/register?invite=${tenantId}&email=${encodeURIComponent(email)}`);
    await this.logActivity({ tenantId, userId: invitedBy, category: "team", action: "invite", target: email });
    return { invited: true, email };
  }

  async removeTeamMember(tenantId: number, userId: number) {
    await db.delete(tenantMembers).where(and(eq(tenantMembers.tenantId, tenantId), eq(tenantMembers.userId, userId)));
    await db.update(users).set({ tenantId: null, updatedAt: new Date() }).where(and(eq(users.id, userId), eq(users.tenantId, tenantId)));
  }

  // ---------- Onboarding ----------
  async getOnboarding(tenantId: number) {
    const [row] = await db.select().from(tenantOnboarding).where(eq(tenantOnboarding.tenantId, tenantId)).limit(1);
    if (!row) {
      await db.insert(tenantOnboarding).values({ tenantId, step: "welcome", completedSteps: JSON.stringify([]) });
      return { tenantId, step: "welcome", completedSteps: [] as string[] };
    }
    return {
      ...row,
      completedSteps: parseJSON<string[]>(row.completedSteps, []),
    };
  }

  async advanceOnboarding(tenantId: number, step: string, completed?: string[]) {
    const current = await this.getOnboarding(tenantId);
    const steps = completed || [...current.completedSteps, step];
    await db.update(tenantOnboarding).set({
      step,
      completedSteps: JSON.stringify(steps),
      updatedAt: new Date(),
    }).where(eq(tenantOnboarding.tenantId, tenantId));
    return { step, completedSteps: steps };
  }

  async adminOverview() {
    const [userCount] = await db.select({ c: count() }).from(users);
    const [tenantCount] = await db.select({ c: count() }).from(tenants);
    const [activeSubs] = await db.select({ c: count() }).from(subscriptions).where(eq(subscriptions.status, "active"));
    const [expiredSubs] = await db.select({ c: count() }).from(subscriptions).where(eq(subscriptions.status, "expired"));
    const [pendingPay] = await db.select({ c: count() }).from(payments).where(eq(payments.status, "pending"));
    const [paidPay] = await db.select({ c: count() }).from(payments).where(eq(payments.status, "paid"));
    const revenueRows = await db.select({ amount: payments.amount }).from(payments).where(eq(payments.status, "paid"));
    const revenue = revenueRows.reduce((s, r) => s + Number(r.amount || 0), 0);
    const weekAgo = new Date(Date.now() - 7 * 86400000);
    const [newUsers] = await db.select({ c: count() }).from(users).where(gte(users.createdAt, weekAgo));

    return {
      totalUsers: Number(userCount?.c || 0),
      totalTenants: Number(tenantCount?.c || 0),
      newUsers7d: Number(newUsers?.c || 0),
      activeSubscriptions: Number(activeSubs?.c || 0),
      expiredSubscriptions: Number(expiredSubs?.c || 0),
      pendingPayments: Number(pendingPay?.c || 0),
      paidPayments: Number(paidPay?.c || 0),
      revenue,
      systemStatus: (await this.getSetting("maintenance_mode", "false")) === "true" ? "maintenance" : "ok",
    };
  }

  async listCustomers(opts?: { search?: string; limit?: number; offset?: number }) {
    const all = await db.select().from(users).where(eq(users.role, "customer")).orderBy(desc(users.createdAt)).limit(opts?.limit || 100);
    let rows = all;
    if (opts?.search) {
      const q = opts.search.toLowerCase();
      rows = all.filter((u) =>
        u.username.toLowerCase().includes(q) ||
        (u.email || "").toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q)
      );
    }
    const enriched = await Promise.all(rows.map(async (u) => {
      const { password: _, ...safe } = u;
      const sub = u.tenantId ? await this.getActiveSubscription(u.tenantId) : null;
      const plan = sub ? await this.getPlan(sub.planId) : null;
      return {
        ...safe,
        planName: plan?.name || null,
        subscriptionStatus: sub?.status || null,
        subscriptionEnd: sub?.endDate || null,
      };
    }));
    return enriched;
  }

  async listActivity(filters?: { category?: string; tenantId?: number; limit?: number }) {
    let rows = await db.select().from(activityLogs).orderBy(desc(activityLogs.createdAt)).limit(filters?.limit || 200);
    if (filters?.category) rows = rows.filter((r) => r.category === filters.category);
    if (filters?.tenantId) rows = rows.filter((r) => r.tenantId === filters.tenantId);
    return rows;
  }

  async dashboardForUser(userId: number, tenantId: number | null) {
    if (!tenantId) {
      return { mode: "staff", usage: null, subscription: null, plan: null, announcements: await this.listAnnouncements(true) };
    }
    const overview = await this.getUsageOverview(tenantId);
    const tenant = await this.getTenant(tenantId);
    const notifs = await this.listNotifications(userId, true);
    const ann = await this.listAnnouncements(true);
    return {
      mode: "customer",
      tenant,
      ...overview,
      unreadNotifications: notifs.length,
      announcements: ann.slice(0, 5),
    };
  }
}

export const saasService = new SaasService();
export default saasService;
