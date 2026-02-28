import { pgTable, text, serial, timestamp, boolean, integer, jsonb } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { sql } from "drizzle-orm";

// ========================
// USERS & AUTH
// ========================
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
  displayName: text("display_name").notNull(),
  role: text("role").notNull().default("viewer"), // super_admin, admin, moderator, viewer
  isActive: boolean("is_active").notNull().default(true),
  lastLogin: timestamp("last_login"),
  loginAttempts: integer("login_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id),
  action: text("action").notNull(),
  target: text("target"),
  details: text("details"),
  ipAddress: text("ip_address"),
  createdAt: timestamp("created_at").defaultNow(),
});

// ========================
// MESSAGES (enhanced)
// ========================
export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  messageId: text("message_id").notNull().unique(),
  webhookId: text("webhook_id").notNull(),
  senderName: text("sender_name"),
  senderPhone: text("sender_phone"),
  senderPlatform: text("sender_platform").notNull(),
  content: text("content").notNull(),
  messageType: text("message_type").notNull().default("text"),
  status: text("status").notNull().default("processing"),
  aiResponse: text("ai_response"),
  responseMethod: text("response_method"),
  matchedRuleId: integer("matched_rule_id"),
  conversationId: text("conversation_id"),
  isGroup: boolean("is_group").notNull().default(false),
  groupName: text("group_name"),
  metadata: jsonb("metadata"),
  createdAt: timestamp("created_at").defaultNow(),
});

// ========================
// CONTACTS
// ========================
export const contacts = pgTable("contacts", {
  id: serial("id").primaryKey(),
  phone: text("phone").notNull().unique(),
  name: text("name"),
  platform: text("platform").notNull().default("whatsapp"),
  category: text("category").notNull().default("normal"),
  tags: text("tags"),
  notes: text("notes"),
  totalMessages: integer("total_messages").notNull().default(0),
  lastMessageAt: timestamp("last_message_at"),
  isBlocked: boolean("is_blocked").notNull().default(false),
  blockReason: text("block_reason"),
  blockedAt: timestamp("blocked_at"),
  blockExpiresAt: timestamp("block_expires_at"),
  warnings: integer("warnings").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// GROUPS
// ========================
export const groups = pgTable("groups", {
  id: serial("id").primaryKey(),
  groupId: text("group_id").notNull().unique(),
  name: text("name").notNull(),
  platform: text("platform").notNull().default("whatsapp"),
  isActive: boolean("is_active").notNull().default(true),
  replyMode: text("reply_mode").notNull().default("all"),
  customPrompt: text("custom_prompt"),
  totalMessages: integer("total_messages").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// KEYWORD RULES
// ========================
export const keywordRules = pgTable("keyword_rules", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  isActive: boolean("is_active").notNull().default(true),
  priority: integer("priority").notNull().default(0),
  matchType: text("match_type").notNull().default("contains"),
  matchValue: text("match_value").notNull(),
  caseSensitive: boolean("case_sensitive").notNull().default(false),
  action: text("action").notNull().default("reply_text"),
  responseText: text("response_text"),
  templateId: integer("template_id"),
  platform: text("platform"),
  applyToGroups: boolean("apply_to_groups").notNull().default(true),
  applyToPrivate: boolean("apply_to_private").notNull().default(true),
  hitCount: integer("hit_count").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// TEMPLATES
// ========================
export const templates = pgTable("templates", {
  id: serial("id").primaryKey(),
  name: text("name").notNull().unique(),
  content: text("content").notNull(),
  category: text("category").notNull().default("general"),
  variables: text("variables"),
  isActive: boolean("is_active").notNull().default(true),
  usageCount: integer("usage_count").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// BLOCKED WORDS
// ========================
export const blockedWords = pgTable("blocked_words", {
  id: serial("id").primaryKey(),
  word: text("word").notNull(),
  matchType: text("match_type").notNull().default("contains"),
  severity: text("severity").notNull().default("medium"),
  action: text("action").notNull().default("warn"),
  isActive: boolean("is_active").notNull().default(true),
  hitCount: integer("hit_count").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

// ========================
// VIOLATIONS LOG
// ========================
export const violations = pgTable("violations", {
  id: serial("id").primaryKey(),
  contactPhone: text("contact_phone"),
  contactName: text("contact_name"),
  platform: text("platform"),
  messageContent: text("message_content"),
  violationType: text("violation_type").notNull(),
  matchedWord: text("matched_word"),
  severity: text("severity").notNull().default("medium"),
  actionTaken: text("action_taken").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

// ========================
// AI CONFIG
// ========================
export const aiConfig = pgTable("ai_config", {
  id: serial("id").primaryKey(),
  provider: text("provider").notNull().default("openai"),
  model: text("model").notNull().default("gpt-4o-mini"),
  systemPrompt: text("system_prompt").notNull().default("You are a helpful, professional customer support AI. Respond concisely."),
  temperature: text("temperature").notNull().default("0.7"),
  maxTokens: integer("max_tokens").notNull().default(500),
  isActive: boolean("is_active").notNull().default(true),
  fallbackResponse: text("fallback_response").notNull().default("عذراً، لا أستطيع معالجة طلبك حالياً. سيتم تحويلك لأحد المختصين."),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// ANTI-SPAM CONFIG
// ========================
export const antiSpamConfig = pgTable("anti_spam_config", {
  id: serial("id").primaryKey(),
  isActive: boolean("is_active").notNull().default(true),
  maxMessagesPerMinute: integer("max_messages_per_minute").notNull().default(10),
  maxMessagesPerHour: integer("max_messages_per_hour").notNull().default(100),
  duplicateMessageWindow: integer("duplicate_message_window").notNull().default(60),
  maxMessageLength: integer("max_message_length").notNull().default(5000),
  blockDuration: integer("block_duration").notNull().default(3600),
  warningsBeforeBlock: integer("warnings_before_block").notNull().default(3),
  blockLinksFromUnknown: boolean("block_links_from_unknown").notNull().default(false),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// WHATSAPP SESSIONS
// ========================
export const whatsappSessions = pgTable("whatsapp_sessions", {
  id: serial("id").primaryKey(),
  sessionName: text("session_name").notNull().unique(),
  phoneNumber: text("phone_number"),
  status: text("status").notNull().default("disconnected"),
  qrCode: text("qr_code"),
  sessionData: text("session_data"),
  isDefault: boolean("is_default").notNull().default(false),
  lastConnected: timestamp("last_connected"),
  createdAt: timestamp("created_at").defaultNow(),
});

// ========================
// TELEGRAM BOT CONFIG
// ========================
export const telegramConfig = pgTable("telegram_config", {
  id: serial("id").primaryKey(),
  botToken: text("bot_token"),
  adminChatIds: text("admin_chat_ids"),
  isActive: boolean("is_active").notNull().default(false),
  notifyOnNewMessage: boolean("notify_on_new_message").notNull().default(true),
  notifyOnError: boolean("notify_on_error").notNull().default(true),
  notifyOnBlock: boolean("notify_on_block").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// SCHEDULED MESSAGES
// ========================
export const scheduledMessages = pgTable("scheduled_messages", {
  id: serial("id").primaryKey(),
  recipientPhone: text("recipient_phone"),
  recipientGroup: text("recipient_group"),
  platform: text("platform").notNull().default("whatsapp"),
  content: text("content").notNull(),
  scheduledAt: timestamp("scheduled_at").notNull(),
  status: text("status").notNull().default("pending"),
  sentAt: timestamp("sent_at"),
  error: text("error"),
  createdBy: integer("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
});

// ========================
// AUTO-REPLY SCHEDULE
// ========================
export const autoReplySchedule = pgTable("auto_reply_schedule", {
  id: serial("id").primaryKey(),
  isActive: boolean("is_active").notNull().default(false),
  timezone: text("timezone").notNull().default("Asia/Riyadh"),
  workStartHour: integer("work_start_hour").notNull().default(9),
  workEndHour: integer("work_end_hour").notNull().default(17),
  workDays: text("work_days").notNull().default("0,1,2,3,4"),
  outsideHoursMessage: text("outside_hours_message").notNull().default("شكراً لتواصلك. ساعات العمل من 9 صباحاً إلى 5 مساءً. سنرد عليك في أقرب وقت."),
  holidayMessage: text("holiday_message").notNull().default("نحن حالياً في إجازة. سنعود قريباً."),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// ZOD SCHEMAS
// ========================
export const insertUserSchema = createInsertSchema(users).omit({ id: true, createdAt: true, updatedAt: true, lastLogin: true, loginAttempts: true, lockedUntil: true });
export const insertMessageSchema = createInsertSchema(messages).omit({ id: true, createdAt: true });
export const insertContactSchema = createInsertSchema(contacts).omit({ id: true, createdAt: true, updatedAt: true });
export const insertGroupSchema = createInsertSchema(groups).omit({ id: true, createdAt: true, updatedAt: true });
export const insertKeywordRuleSchema = createInsertSchema(keywordRules).omit({ id: true, createdAt: true, updatedAt: true, hitCount: true });
export const insertTemplateSchema = createInsertSchema(templates).omit({ id: true, createdAt: true, updatedAt: true, usageCount: true });
export const insertBlockedWordSchema = createInsertSchema(blockedWords).omit({ id: true, createdAt: true, hitCount: true });
export const insertViolationSchema = createInsertSchema(violations).omit({ id: true, createdAt: true });
export const insertAuditLogSchema = createInsertSchema(auditLog).omit({ id: true, createdAt: true });
export const insertScheduledMessageSchema = createInsertSchema(scheduledMessages).omit({ id: true, createdAt: true, sentAt: true, error: true });

// ========================
// TYPES
// ========================
export type User = typeof users.$inferSelect;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type Message = typeof messages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;
export type Contact = typeof contacts.$inferSelect;
export type InsertContact = z.infer<typeof insertContactSchema>;
export type Group = typeof groups.$inferSelect;
export type InsertGroup = z.infer<typeof insertGroupSchema>;
export type KeywordRule = typeof keywordRules.$inferSelect;
export type InsertKeywordRule = z.infer<typeof insertKeywordRuleSchema>;
export type Template = typeof templates.$inferSelect;
export type InsertTemplate = z.infer<typeof insertTemplateSchema>;
export type BlockedWord = typeof blockedWords.$inferSelect;
export type InsertBlockedWord = z.infer<typeof insertBlockedWordSchema>;
export type Violation = typeof violations.$inferSelect;
export type InsertViolation = z.infer<typeof insertViolationSchema>;
export type AuditLogEntry = typeof auditLog.$inferSelect;
export type AiConfigType = typeof aiConfig.$inferSelect;
export type AntiSpamConfigType = typeof antiSpamConfig.$inferSelect;
export type WhatsAppSession = typeof whatsappSessions.$inferSelect;
export type TelegramConfigType = typeof telegramConfig.$inferSelect;
export type ScheduledMessage = typeof scheduledMessages.$inferSelect;
export type AutoReplyScheduleType = typeof autoReplySchedule.$inferSelect;

export type WebhookRequest = {
  webhook_id: string;
  timestamp: string;
  sender: {
    id: string;
    name?: string;
    phone?: string;
    platform: string;
  };
  message: {
    id: string;
    content: string;
    type: string;
  };
  group?: {
    id: string;
    name: string;
  };
};
