/**
 * SaaS Platform Schema — Multi-tenant layer on top of NexusFlow core
 * Tables are additive; existing engine tables keep working via legacy tenant.
 */

import { mysqlTable, varchar, timestamp, boolean, int, text, index, uniqueIndex, decimal } from "drizzle-orm/mysql-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { users } from "./schema";

export const LEGACY_TENANT_ID = 1;

/** Workspace / customer account boundary */
export const tenants = mysqlTable("tenants", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 150 }).notNull(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  ownerUserId: int("owner_user_id").references(() => users.id),
  status: varchar("status", { length: 30 }).notNull().default("active"), // active | suspended | deleted
  whatsappSessionPath: varchar("whatsapp_session_path", { length: 255 }),
  /** web = whatsapp-web.js (QR) | cloud = Meta Cloud API */
  whatsappProvider: varchar("whatsapp_provider", { length: 20 }).notNull().default("web"),
  metadata: text("metadata"), // JSON
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [
  index("idx_tenants_owner").on(t.ownerUserId),
  index("idx_tenants_status").on(t.status),
]);

export const plans = mysqlTable("plans", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  slug: varchar("slug", { length: 80 }).notNull().unique(),
  description: text("description"),
  price: decimal("price", { precision: 12, scale: 2 }).notNull().default("0.00"),
  currency: varchar("currency", { length: 10 }).notNull().default("USD"),
  durationDays: int("duration_days").notNull().default(30),
  features: text("features"), // JSON string[]
  limits: text("limits"), // JSON { whatsappSessions, messagesPerMonth, apiRequests, contacts, workflows, ... }
  sortOrder: int("sort_order").notNull().default(0),
  isPublic: boolean("is_public").notNull().default(true),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const subscriptions = mysqlTable("subscriptions", {
  id: int("id").autoincrement().primaryKey(),
  tenantId: int("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  userId: int("user_id").notNull().references(() => users.id),
  planId: int("plan_id").notNull().references(() => plans.id),
  status: varchar("status", { length: 30 }).notNull().default("active"), // active | pending | expired | cancelled | suspended
  startDate: timestamp("start_date").notNull(),
  endDate: timestamp("end_date"),
  autoRenew: boolean("auto_renew").notNull().default(true),
  paymentStatus: varchar("payment_status", { length: 30 }).notNull().default("paid"), // paid | pending | failed | none
  cancelledAt: timestamp("cancelled_at"),
  metadata: text("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [
  index("idx_sub_tenant").on(t.tenantId),
  index("idx_sub_user").on(t.userId),
  index("idx_sub_status").on(t.status),
]);

export const payments = mysqlTable("payments", {
  id: int("id").autoincrement().primaryKey(),
  paymentNumber: varchar("payment_number", { length: 40 }).notNull().unique(),
  userId: int("user_id").notNull().references(() => users.id),
  tenantId: int("tenant_id").notNull().references(() => tenants.id),
  subscriptionId: int("subscription_id").references(() => subscriptions.id),
  planId: int("plan_id").references(() => plans.id),
  amount: decimal("amount", { precision: 12, scale: 2 }).notNull(),
  currency: varchar("currency", { length: 10 }).notNull().default("USD"),
  provider: varchar("provider", { length: 40 }).notNull().default("manual"),
  status: varchar("status", { length: 30 }).notNull().default("pending"), // pending | paid | failed | refunded | cancelled
  transactionRef: varchar("transaction_ref", { length: 120 }),
  notes: text("notes"),
  paidAt: timestamp("paid_at"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [
  index("idx_pay_tenant").on(t.tenantId),
  index("idx_pay_user").on(t.userId),
  index("idx_pay_status").on(t.status),
]);

export const usageCounters = mysqlTable("usage_counters", {
  id: int("id").autoincrement().primaryKey(),
  tenantId: int("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  metric: varchar("metric", { length: 60 }).notNull(), // messages | api_requests | whatsapp_sessions | contacts | workflows
  periodKey: varchar("period_key", { length: 20 }).notNull(), // YYYY-MM
  used: int("used").notNull().default(0),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [
  uniqueIndex("uq_usage_tenant_metric_period").on(t.tenantId, t.metric, t.periodKey),
  index("idx_usage_tenant").on(t.tenantId),
]);

export const notifications = mysqlTable("notifications", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tenantId: int("tenant_id").references(() => tenants.id),
  type: varchar("type", { length: 50 }).notNull().default("info"),
  title: varchar("title", { length: 200 }).notNull(),
  body: text("body"),
  link: varchar("link", { length: 255 }),
  isRead: boolean("is_read").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => [
  index("idx_notif_user").on(t.userId),
  index("idx_notif_read").on(t.isRead),
]);

export const announcements = mysqlTable("announcements", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 200 }).notNull(),
  body: text("body").notNull(),
  type: varchar("type", { length: 40 }).notNull().default("announcement"), // announcement | update | maintenance | feature
  isActive: boolean("is_active").notNull().default(true),
  startsAt: timestamp("starts_at"),
  endsAt: timestamp("ends_at"),
  createdBy: int("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const systemSettings = mysqlTable("system_settings", {
  id: int("id").autoincrement().primaryKey(),
  key: varchar("key", { length: 100 }).notNull().unique(),
  value: text("value"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const passwordResetTokens = mysqlTable("password_reset_tokens", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => [
  index("idx_reset_user").on(t.userId),
]);

export const activityLogs = mysqlTable("activity_logs", {
  id: int("id").autoincrement().primaryKey(),
  tenantId: int("tenant_id"),
  userId: int("user_id"),
  category: varchar("category", { length: 50 }).notNull().default("system"),
  action: varchar("action", { length: 100 }).notNull(),
  target: varchar("target", { length: 255 }),
  details: text("details"),
  ipAddress: varchar("ip_address", { length: 45 }),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => [
  index("idx_act_tenant").on(t.tenantId),
  index("idx_act_user").on(t.userId),
  index("idx_act_category").on(t.category),
  index("idx_act_created").on(t.createdAt),
]);

export const tenantResources = mysqlTable("tenant_resources", {
  id: int("id").autoincrement().primaryKey(),
  tenantId: int("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  resourceType: varchar("resource_type", { length: 40 }).notNull(), // whatsapp | telegram | service
  resourceKey: varchar("resource_key", { length: 100 }).notNull(),
  status: varchar("status", { length: 30 }).notNull().default("active"),
  config: text("config"), // JSON
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [
  uniqueIndex("uq_tenant_resource").on(t.tenantId, t.resourceType, t.resourceKey),
  index("idx_tres_tenant").on(t.tenantId),
]);

/** DB-backed auth sessions */
export const authSessions = mysqlTable("auth_sessions", {
  id: int("id").autoincrement().primaryKey(),
  tokenHash: varchar("token_hash", { length: 128 }).notNull().unique(),
  userId: int("user_id").notNull(),
  role: varchar("role", { length: 30 }).notNull(),
  username: varchar("username", { length: 100 }).notNull(),
  tenantId: int("tenant_id"),
  expiresAt: timestamp("expires_at").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => [
  index("idx_sess_user").on(t.userId),
  index("idx_sess_expires").on(t.expiresAt),
]);

/** Customer REST API keys */
export const apiKeys = mysqlTable("api_keys", {
  id: int("id").autoincrement().primaryKey(),
  tenantId: int("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  userId: int("user_id").notNull().references(() => users.id),
  name: varchar("name", { length: 100 }).notNull(),
  keyPrefix: varchar("key_prefix", { length: 16 }).notNull(),
  keyHash: varchar("key_hash", { length: 128 }).notNull().unique(),
  scopes: text("scopes"),
  lastUsedAt: timestamp("last_used_at"),
  expiresAt: timestamp("expires_at"),
  isActive: boolean("is_active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => [
  index("idx_apikey_tenant").on(t.tenantId),
  index("idx_apikey_prefix").on(t.keyPrefix),
]);

/** Team members per workspace */
export const tenantMembers = mysqlTable("tenant_members", {
  id: int("id").autoincrement().primaryKey(),
  tenantId: int("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" }),
  userId: int("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  role: varchar("role", { length: 30 }).notNull().default("member"), // owner | admin | member
  invitedBy: int("invited_by"),
  joinedAt: timestamp("joined_at").defaultNow(),
}, (t) => [
  uniqueIndex("uq_tenant_member").on(t.tenantId, t.userId),
  index("idx_tm_tenant").on(t.tenantId),
  index("idx_tm_user").on(t.userId),
]);

/** Onboarding wizard progress */
export const tenantOnboarding = mysqlTable("tenant_onboarding", {
  id: int("id").autoincrement().primaryKey(),
  tenantId: int("tenant_id").notNull().unique().references(() => tenants.id, { onDelete: "cascade" }),
  step: varchar("step", { length: 50 }).notNull().default("welcome"),
  completedSteps: text("completed_steps"),
  metadata: text("metadata"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Zod
export const registerSchema = z.object({
  username: z.string().min(3).max(100).regex(/^[a-zA-Z0-9._-]+$/, "اسم المستخدم غير صالح"),
  email: z.string().email().max(150),
  password: z.string().min(8).max(255),
  displayName: z.string().min(1).max(100),
  tenantName: z.string().min(1).max(150).optional(),
}).strict();

export const forgotPasswordSchema = z.object({
  email: z.string().email(),
}).strict();

export const resetPasswordSchema = z.object({
  token: z.string().min(20),
  password: z.string().min(8).max(255),
}).strict();

export const createPlanSchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().min(1).max(80).optional(),
  description: z.string().optional().nullable(),
  price: z.union([z.string(), z.number()]),
  currency: z.string().max(10).optional(),
  durationDays: z.number().int().min(1).max(3650).optional(),
  features: z.array(z.string()).optional(),
  limits: z.record(z.number()).optional(),
  sortOrder: z.number().int().optional(),
  isPublic: z.boolean().optional(),
  isActive: z.boolean().optional(),
}).strict();

export const DEFAULT_PLAN_LIMITS = {
  whatsappSessions: 1,
  messagesPerMonth: 1000,
  apiRequests: 10000,
  contacts: 500,
  workflows: 5,
  broadcastsPerMonth: 2,
  teamMembers: 1,
} as const;

export type Tenant = typeof tenants.$inferSelect;
export type Plan = typeof plans.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;
export type Payment = typeof payments.$inferSelect;
export type UsageCounter = typeof usageCounters.$inferSelect;
export type Notification = typeof notifications.$inferSelect;
export type Announcement = typeof announcements.$inferSelect;
export type SystemSetting = typeof systemSettings.$inferSelect;
export type ActivityLog = typeof activityLogs.$inferSelect;
export type TenantResource = typeof tenantResources.$inferSelect;
export type AuthSessionRow = typeof authSessions.$inferSelect;
export type ApiKey = typeof apiKeys.$inferSelect;
export type TenantMember = typeof tenantMembers.$inferSelect;
export type TenantOnboarding = typeof tenantOnboarding.$inferSelect;

export type WhatsAppProviderType = "web" | "cloud";

export const whatsappCloudConfigSchema = z.object({
  phoneNumberId: z.string().min(1),
  accessToken: z.string().min(1),
  verifyToken: z.string().min(1).optional(),
  businessAccountId: z.string().optional(),
  webhookSecret: z.string().optional(),
}).strict();

export const insertPlanSchema = createInsertSchema(plans).omit({ id: true, createdAt: true, updatedAt: true });
export const insertTenantSchema = createInsertSchema(tenants).omit({ id: true, createdAt: true, updatedAt: true });
