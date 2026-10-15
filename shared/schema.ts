/**
 * NexusFlow - Database Schema (Drizzle ORM + MySQL)
 * ===================================================
 * الإصدار: 2.1.0
 * عدد الجداول: 22
 *
 * قائمة الجداول:
 *  1.  users                - المستخدمون والصلاحيات
 *  2.  audit_log            - سجل الأحداث والمراجعة
 *  3.  messages             - الرسائل الواردة والصادرة
 *  4.  contacts             - جهات الاتصال
 *  5.  groups_table         - مجموعات WhatsApp
 *  6.  keyword_rules        - قواعد الكلمات المفتاحية
 *  7.  templates            - قوالب الردود
 *  8.  blocked_words        - الكلمات المحظورة
 *  9.  violations           - سجل المخالفات
 *  10. ai_config            - إعدادات الذكاء الاصطناعي
 *  11. anti_spam_config     - إعدادات مكافحة الإسبام
 *  12. whatsapp_sessions    - جلسات WhatsApp
 *  13. telegram_config      - إعدادات بوت Telegram (25 حقل)
 *  14. telegram_forward_log - سجل تحويلات Telegram
 *  15. scheduled_messages   - الرسائل المجدولة
 *  16. auto_reply_schedule  - جدولة الردود التلقائية
 *  17. bot_settings         - إعدادات البوت العامة
 *  18. workflows            - تدفقات المحادثة
 *  19. workflow_steps       - خطوات التدفق
 *  20. workflow_sessions    - جلسات التدفق النشطة
 *  21. products             - المنتجات
 *  22. orders               - الطلبات
 */

import { mysqlTable, varchar, timestamp, boolean, int, json, text, index, uniqueIndex } from "drizzle-orm/mysql-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { sql } from "drizzle-orm";

// ========================
// USERS & AUTH
// ========================
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  username: varchar("username", { length: 100 }).notNull().unique(),
  password: varchar("password", { length: 255 }).notNull(),
  displayName: varchar("display_name", { length: 100 }).notNull(),
  email: varchar("email", { length: 150 }),
  // Roles: super_admin | admin | moderator | viewer | customer
  role: varchar("role", { length: 30 }).notNull().default("viewer"),
  // SaaS tenant boundary (null = platform staff without tenant / legacy)
  tenantId: int("tenant_id"),
  isActive: boolean("is_active").notNull().default(true),
  emailVerifiedAt: timestamp("email_verified_at"),
  lastLogin: timestamp("last_login"),
  loginAttempts: int("login_attempts").notNull().default(0),
  lockedUntil: timestamp("locked_until"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [
  index("idx_users_email").on(t.email),
  index("idx_users_tenant").on(t.tenantId),
]);

export const auditLog = mysqlTable("audit_log", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("user_id").references(() => users.id),
  action: varchar("action", { length: 100 }).notNull(),
  target: varchar("target", { length: 255 }),
  details: text("details"),
  ipAddress: varchar("ip_address", { length: 45 }),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => [
  index("idx_audit_user").on(t.userId),
]);

// ========================
// MESSAGES
// ========================
export const messages = mysqlTable("messages", {
  id: int("id").autoincrement().primaryKey(),
  messageId: varchar("message_id", { length: 100 }).notNull().unique(),
  webhookId: varchar("webhook_id", { length: 100 }).notNull(),
  senderName: varchar("sender_name", { length: 100 }),
  senderPhone: varchar("sender_phone", { length: 30 }),
  senderPlatform: varchar("sender_platform", { length: 30 }).notNull(),
  content: text("content").notNull(),
  messageType: varchar("message_type", { length: 30 }).notNull().default("text"),
  status: varchar("status", { length: 30 }).notNull().default("processing"),
  aiResponse: text("ai_response"),
  responseMethod: varchar("response_method", { length: 50 }),
  matchedRuleId: int("matched_rule_id"),
  conversationId: varchar("conversation_id", { length: 100 }),
  isGroup: boolean("is_group").notNull().default(false),
  groupName: varchar("group_name", { length: 255 }),
  direction: varchar("direction", { length: 10 }).notNull().default("inbound"),
  metadata: json("metadata"),
  /** SaaS workspace — null = legacy/shared primary */
  tenantId: int("tenant_id"),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => [
  index("idx_msg_phone").on(t.senderPhone),
  index("idx_msg_status").on(t.status),
  index("idx_msg_created").on(t.createdAt),
  index("idx_msg_platform").on(t.senderPlatform),
  index("idx_msg_conversation").on(t.conversationId),
  index("idx_msg_conversation_created").on(t.conversationId, t.createdAt),
  index("idx_msg_tenant").on(t.tenantId),
]);

// ========================
// CONTACTS
// ========================
export const contacts = mysqlTable("contacts", {
  id: int("id").autoincrement().primaryKey(),
  phone: varchar("phone", { length: 30 }).notNull(),
  name: varchar("name", { length: 100 }),
  platform: varchar("platform", { length: 30 }).notNull().default("whatsapp"),
  category: varchar("category", { length: 30 }).notNull().default("normal"),
  tags: text("tags"),
  notes: text("notes"),
  totalMessages: int("total_messages").notNull().default(0),
  lastMessageAt: timestamp("last_message_at"),
  isBlocked: boolean("is_blocked").notNull().default(false),
  blockReason: text("block_reason"),
  blockedAt: timestamp("blocked_at"),
  blockExpiresAt: timestamp("block_expires_at"),
  warnings: int("warnings").notNull().default(0),
  tenantId: int("tenant_id"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [
  uniqueIndex("uq_contact_phone_tenant").on(t.phone, t.tenantId),
  index("idx_contact_phone").on(t.phone),
  index("idx_contact_blocked").on(t.isBlocked),
  index("idx_contact_tenant").on(t.tenantId),
]);

// ========================
// GROUPS (table name "groups_table" to avoid MySQL reserved word)
// ========================
export const groups = mysqlTable("groups_table", {
  id: int("id").autoincrement().primaryKey(),
  groupId: varchar("group_id", { length: 100 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
  platform: varchar("platform", { length: 30 }).notNull().default("whatsapp"),
  isActive: boolean("is_active").notNull().default(true),
  replyMode: varchar("reply_mode", { length: 30 }).notNull().default("all"),
  customPrompt: text("custom_prompt"),
  totalMessages: int("total_messages").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// KEYWORD RULES
// ========================
export const keywordRules = mysqlTable("keyword_rules", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 100 }).notNull(),
  isActive: boolean("is_active").notNull().default(true),
  priority: int("priority").notNull().default(0),
  matchType: varchar("match_type", { length: 30 }).notNull().default("contains"),
  matchValue: text("match_value").notNull(),
  caseSensitive: boolean("case_sensitive").notNull().default(false),
  action: varchar("action", { length: 30 }).notNull().default("reply_text"),
  responseText: text("response_text"),
  templateId: int("template_id"),
  platform: varchar("platform", { length: 30 }),
  applyToGroups: boolean("apply_to_groups").notNull().default(true),
  applyToPrivate: boolean("apply_to_private").notNull().default(true),
  // Cooldown: minimum seconds between triggering for same sender
  cooldownSeconds: int("cooldown_seconds").notNull().default(0),
  // Schedule: time-based activation (HH:MM format)
  scheduleStart: varchar("schedule_start", { length: 5 }),
  scheduleEnd: varchar("schedule_end", { length: 5 }),
  scheduleDays: varchar("schedule_days", { length: 30 }),
  // Reply delay in ms before sending response
  replyDelay: int("reply_delay").notNull().default(0),
  // Target specific contacts or groups (comma-separated phones/group IDs)
  targetContacts: text("target_contacts"),
  targetGroups: text("target_groups"),
  // Random responses: multiple responses separated by ||| — picks one randomly
  randomResponses: boolean("random_responses").notNull().default(false),
  // Message type filter: text, image, video, audio, document, sticker (comma-separated)
  messageTypeFilter: varchar("message_type_filter", { length: 100 }),
  hitCount: int("hit_count").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [
  index("idx_rules_active").on(t.isActive),
]);

// ========================
// TEMPLATES
// ========================
export const templates = mysqlTable("templates", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 100 }).notNull().unique(),
  content: text("content").notNull(),
  category: varchar("category", { length: 50 }).notNull().default("general"),
  variables: text("variables"),
  tags: varchar("tags", { length: 255 }),
  language: varchar("language", { length: 10 }).default("ar"),
  shortcut: varchar("shortcut", { length: 50 }),
  isActive: boolean("is_active").notNull().default(true),
  usageCount: int("usage_count").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// BLOCKED WORDS
// ========================
export const blockedWords = mysqlTable("blocked_words", {
  id: int("id").autoincrement().primaryKey(),
  word: varchar("word", { length: 255 }).notNull(),
  matchType: varchar("match_type", { length: 30 }).notNull().default("contains"),
  severity: varchar("severity", { length: 20 }).notNull().default("medium"),
  action: varchar("action", { length: 30 }).notNull().default("warn"),
  isActive: boolean("is_active").notNull().default(true),
  hitCount: int("hit_count").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
});

// ========================
// VIOLATIONS LOG
// ========================
export const violations = mysqlTable("violations", {
  id: int("id").autoincrement().primaryKey(),
  contactPhone: varchar("contact_phone", { length: 30 }),
  contactName: varchar("contact_name", { length: 100 }),
  platform: varchar("platform", { length: 30 }),
  messageContent: text("message_content"),
  violationType: varchar("violation_type", { length: 50 }).notNull(),
  matchedWord: varchar("matched_word", { length: 255 }),
  severity: varchar("severity", { length: 20 }).notNull().default("medium"),
  actionTaken: varchar("action_taken", { length: 50 }).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => [
  index("idx_violation_phone").on(t.contactPhone),
  index("idx_violation_created").on(t.createdAt),
]);

// ========================
// AI CONFIG
// ========================
export const aiConfig = mysqlTable("ai_config", {
  id: int("id").autoincrement().primaryKey(),
  provider: varchar("provider", { length: 30 }).notNull().default("openai"),
  apiKey: text("api_key"),
  baseUrl: varchar("base_url", { length: 255 }),
  model: varchar("model", { length: 50 }).notNull().default("gpt-4o-mini"),
  systemPrompt: text("system_prompt").notNull(),
  temperature: varchar("temperature", { length: 10 }).notNull().default("0.7"),
  maxTokens: int("max_tokens").notNull().default(500),
  isActive: boolean("is_active").notNull().default(true),
  fallbackResponse: text("fallback_response").notNull(),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// ANTI-SPAM CONFIG
// ========================
export const antiSpamConfig = mysqlTable("anti_spam_config", {
  id: int("id").autoincrement().primaryKey(),
  isActive: boolean("is_active").notNull().default(true),
  maxMessagesPerMinute: int("max_messages_per_minute").notNull().default(10),
  maxMessagesPerHour: int("max_messages_per_hour").notNull().default(100),
  duplicateMessageWindow: int("duplicate_message_window").notNull().default(60),
  maxMessageLength: int("max_message_length").notNull().default(5000),
  blockDuration: int("block_duration").notNull().default(3600),
  warningsBeforeBlock: int("warnings_before_block").notNull().default(3),
  blockLinksFromUnknown: boolean("block_links_from_unknown").notNull().default(false),
  blockDelaySeconds: int("block_delay_seconds").notNull().default(5),
  sendBlockNotification: boolean("send_block_notification").notNull().default(true),
  blockNotificationMessage: text("block_notification_message"),
  warningMessage: text("warning_message"),
  warningExpiryDays: int("warning_expiry_days").notNull().default(7),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// WHATSAPP SESSIONS
// ========================
export const whatsappSessions = mysqlTable("whatsapp_sessions", {
  id: int("id").autoincrement().primaryKey(),
  sessionName: varchar("session_name", { length: 100 }).notNull().unique(),
  phoneNumber: varchar("phone_number", { length: 30 }),
  status: varchar("status", { length: 30 }).notNull().default("disconnected"),
  qrCode: text("qr_code"),
  sessionData: text("session_data"),
  isDefault: boolean("is_default").notNull().default(false),
  lastConnected: timestamp("last_connected"),
  createdAt: timestamp("created_at").defaultNow(),
});

// ========================
// TELEGRAM BOT CONFIG
// ========================
export const telegramConfig = mysqlTable("telegram_config", {
  id: int("id").autoincrement().primaryKey(),
  botToken: varchar("bot_token", { length: 255 }),
  adminChatId: varchar("admin_chat_id", { length: 50 }),
  adminChatIds: text("admin_chat_ids"),
  isActive: boolean("is_active").notNull().default(false),
  notifyOnNewMessage: boolean("notify_on_new_message").notNull().default(true),
  notifyOnError: boolean("notify_on_error").notNull().default(true),
  notifyOnBlock: boolean("notify_on_block").notNull().default(true),
  forwardEnabled: boolean("forward_enabled").notNull().default(false),
  forwardKeywords: text("forward_keywords"),
  forwardAllMessages: boolean("forward_all_messages").notNull().default(false),
  includeContactInfo: boolean("include_contact_info").notNull().default(true),
  
  // Advanced Features
  customWelcomeMessage: text("custom_welcome_message"),
  dailyReportEnabled: boolean("daily_report_enabled").notNull().default(false),
  dailyReportTime: varchar("daily_report_time", { length: 10 }).default("09:00"),
  weeklyReportEnabled: boolean("weekly_report_enabled").notNull().default(false),
  enableInlineKeyboards: boolean("enable_inline_keyboards").notNull().default(true),
  allowSendToWhatsapp: boolean("allow_send_to_whatsapp").notNull().default(true),
  allowContactManagement: boolean("allow_contact_management").notNull().default(true),
  allowBroadcast: boolean("allow_broadcast").notNull().default(true),
  replySignature: varchar("reply_signature", { length: 100 }),
  enableQuickReplies: boolean("enable_quick_replies").notNull().default(true),
  enableAnalytics: boolean("enable_analytics").notNull().default(true),
  
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// TELEGRAM FORWARD LOG
// ========================
export const telegramForwardLog = mysqlTable("telegram_forward_log", {
  id: int("id").autoincrement().primaryKey(),
  messageId: varchar("message_id", { length: 100 }).notNull(),
  senderPhone: varchar("sender_phone", { length: 30 }),
  senderName: varchar("sender_name", { length: 100 }),
  messageContent: text("message_content").notNull(),
  matchedKeyword: varchar("matched_keyword", { length: 255 }),
  telegramMessageId: varchar("telegram_message_id", { length: 100 }),
  status: varchar("status", { length: 20 }).notNull().default("pending"),
  error: text("error"),
  createdAt: timestamp("created_at").defaultNow(),
});

// ========================
// SCHEDULED MESSAGES
// ========================
export const scheduledMessages = mysqlTable("scheduled_messages", {
  id: int("id").autoincrement().primaryKey(),
  jobId: varchar("job_id", { length: 60 }),
  type: varchar("type", { length: 30 }).notNull().default("scheduled_message"),
  label: varchar("label", { length: 150 }),
  recipientPhone: varchar("recipient_phone", { length: 30 }),
  recipientGroup: varchar("recipient_group", { length: 100 }),
  platform: varchar("platform", { length: 30 }).notNull().default("whatsapp"),
  content: text("content").notNull(),
  priority: int("priority").notNull().default(0),
  payload: text("payload"),
  retries: int("retries").notNull().default(0),
  maxRetries: int("max_retries").notNull().default(3),
  scheduledAt: timestamp("scheduled_at").notNull(),
  status: varchar("status", { length: 20 }).notNull().default("pending"),
  sentAt: timestamp("sent_at"),
  completedAt: timestamp("completed_at"),
  error: text("error"),
  recurringPattern: varchar("recurring_pattern", { length: 30 }),
  recurringEnd: timestamp("recurring_end"),
  createdBy: int("created_by").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => [
  index("idx_sched_at_status").on(t.scheduledAt, t.status),
  index("idx_sched_status").on(t.status),
]);
export const autoReplySchedule = mysqlTable("auto_reply_schedule", {
  id: int("id").autoincrement().primaryKey(),
  isActive: boolean("is_active").notNull().default(false),
  timezone: varchar("timezone", { length: 50 }).notNull().default("Asia/Riyadh"),
  workStartHour: int("work_start_hour").notNull().default(9),
  workEndHour: int("work_end_hour").notNull().default(17),
  workDays: varchar("work_days", { length: 30 }).notNull().default("0,1,2,3,4"),
  outsideHoursMessage: text("outside_hours_message").notNull(),
  holidayMessage: text("holiday_message").notNull(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// BOT SETTINGS
// ========================
export const botSettings = mysqlTable("bot_settings", {
  id: int("id").autoincrement().primaryKey(),
  isActive: boolean("is_active").notNull().default(true),
  replyToGroups: boolean("reply_to_groups").notNull().default(true),
  allowedGroups: text("allowed_groups"),
  replyToPrivate: boolean("reply_to_private").notNull().default(true),
  replyToNewContactsOnly: boolean("reply_to_new_contacts_only").notNull().default(false),
  ignoreBlockedContacts: boolean("ignore_blocked_contacts").notNull().default(true),
  replyToOldMessages: boolean("reply_to_old_messages").notNull().default(false),
  maxMessageAge: int("max_message_age").notNull().default(300),
  welcomeMessage: text("welcome_message"),
  welcomeEnabled: boolean("welcome_enabled").notNull().default(false),
  replyDelay: int("reply_delay").notNull().default(1000),
  showTypingIndicator: boolean("show_typing_indicator").notNull().default(true),
  saveConversations: boolean("save_conversations").notNull().default(true),
  
  // Working Hours & Scheduling
  workingHoursEnabled: boolean("working_hours_enabled").notNull().default(false),
  workingHours: text("working_hours"), // JSON: {start: "09:00", end: "18:00", days: [1,2,3,4,5]}
  timezone: varchar("timezone", { length: 50 }).notNull().default("Asia/Riyadh"),
  outOfOfficeMessage: text("out_of_office_message"),
  
  // Rate Limiting
  rateLimitEnabled: boolean("rate_limit_enabled").notNull().default(false),
  maxRepliesPerHour: int("max_replies_per_hour").notNull().default(20),
  maxRepliesPerDay: int("max_replies_per_day").notNull().default(100),
  cooldownPeriod: int("cooldown_period").notNull().default(60), // seconds
  
  // VIP & Exclusions
  vipNumbers: text("vip_numbers"), // JSON array of phone numbers
  excludedNumbers: text("excluded_numbers"), // JSON array
  bannedKeywords: text("banned_keywords"), // JSON array
  
  // Auto Messages
  byeMessageEnabled: boolean("bye_message_enabled").notNull().default(false),
  byeMessage: text("bye_message"),
  waitingMessageEnabled: boolean("waiting_message_enabled").notNull().default(false),
  waitingMessage: text("waiting_message"),
  thankYouMessageEnabled: boolean("thank_you_message_enabled").notNull().default(false),
  thankYouMessage: text("thank_you_message"),
  
  // Context & AI Settings
  contextTracking: boolean("context_tracking").notNull().default(true),
  conversationMemoryDays: int("conversation_memory_days").notNull().default(7),
  usePersonalizedReplies: boolean("use_personalized_replies").notNull().default(true),
  maxContextMessages: int("max_context_messages").notNull().default(10),
  
  // Admin Notifications
  notifyOnKeywords: text("notify_on_keywords"), // JSON array
  notifyEmail: varchar("notify_email", { length: 255 }),
  notifyTelegram: varchar("notify_telegram", { length: 100 }),
  dailyReportEnabled: boolean("daily_report_enabled").notNull().default(false),
  dailyReportTime: varchar("daily_report_time", { length: 10 }).notNull().default("18:00"),
  
  updatedAt: timestamp("updated_at").defaultNow(),
});

// ========================
// WORKFLOWS
// ========================
export const workflows = mysqlTable("workflows", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 150 }).notNull(),
  description: text("description"),
  trigger: varchar("trigger_type", { length: 30 }).notNull().default("keyword"),
  triggerConfig: text("trigger_config"), // JSON: { keywords, matchType, platform, ... }
  isActive: boolean("is_active").notNull().default(false),
  runCount: int("run_count").notNull().default(0),
  lastRunAt: timestamp("last_run_at"),
  tenantId: int("tenant_id"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [
  index("idx_wf_tenant").on(t.tenantId),
]);

export const workflowSteps = mysqlTable("workflow_steps", {
  id: int("id").autoincrement().primaryKey(),
  workflowId: int("workflow_id").notNull().references(() => workflows.id, { onDelete: "cascade" }),
  stepOrder: int("step_order").notNull().default(0),
  type: varchar("type", { length: 40 }).notNull(),
  // Types: send_message, send_image, wait_for_reply, condition, collect_input,
  //        admin_approval, send_payment, set_variable, delay, telegram_alert,
  //        api_call, goto_step, list_products, create_order, end_flow
  label: varchar("label", { length: 150 }),
  config: text("config"), // JSON with step-specific configuration
  enabled: boolean("enabled").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow(),
}, (t) => [
  index("idx_wfstep_workflow").on(t.workflowId),
]);

export const workflowSessions = mysqlTable("workflow_sessions", {
  id: int("id").autoincrement().primaryKey(),
  workflowId: int("workflow_id").notNull().references(() => workflows.id, { onDelete: "cascade" }),
  phone: varchar("phone", { length: 30 }).notNull(),
  currentStepId: int("current_step_id"),
  status: varchar("status", { length: 20 }).notNull().default("active"),
  // Status: active, waiting_reply, waiting_approval, completed, cancelled, expired
  variables: text("variables"), // JSON key-value store for session variables
  startedAt: timestamp("started_at").defaultNow(),
  lastActivityAt: timestamp("last_activity_at").defaultNow(),
  completedAt: timestamp("completed_at"),
  expiresAt: timestamp("expires_at"),
}, (t) => [
  index("idx_wfsess_phone").on(t.phone),
  index("idx_wfsess_workflow").on(t.workflowId),
  index("idx_wfsess_status").on(t.status),
]);

export const products = mysqlTable("products", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 200 }).notNull(),
  description: text("description"),
  price: varchar("price", { length: 30 }),
  category: varchar("category", { length: 50 }),
  imageUrl: text("image_url"),
  isActive: boolean("is_active").notNull().default(true),
  metadata: text("metadata"), // JSON extra data
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const orders = mysqlTable("orders", {
  id: int("id").autoincrement().primaryKey(),
  orderNumber: varchar("order_number", { length: 30 }).notNull().unique(),
  phone: varchar("phone", { length: 30 }).notNull(),
  customerName: varchar("customer_name", { length: 100 }),
  productId: int("product_id").references(() => products.id),
  productName: varchar("product_name", { length: 200 }),
  quantity: int("quantity").notNull().default(1),
  totalPrice: varchar("total_price", { length: 30 }),
  status: varchar("status", { length: 30 }).notNull().default("pending"),
  // Status: pending, awaiting_payment, payment_received, admin_review, approved, rejected, completed, cancelled
  paymentMethod: varchar("payment_method", { length: 50 }),
  paymentProof: text("payment_proof"),
  adminNotes: text("admin_notes"),
  workflowSessionId: int("workflow_session_id"),
  approvedBy: int("approved_by").references(() => users.id),
  approvedAt: timestamp("approved_at"),
  metadata: text("metadata"), // JSON
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (t) => [
  index("idx_order_phone").on(t.phone),
  index("idx_order_status").on(t.status),
]);

// ========================
// ZOD SCHEMAS — INSERT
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
export const insertWorkflowSchema = createInsertSchema(workflows).omit({ id: true, createdAt: true, updatedAt: true, runCount: true, lastRunAt: true });
export const insertWorkflowStepSchema = createInsertSchema(workflowSteps).omit({ id: true, createdAt: true });
export const insertProductSchema = createInsertSchema(products).omit({ id: true, createdAt: true, updatedAt: true });
export const insertOrderSchema = createInsertSchema(orders).omit({ id: true, createdAt: true, updatedAt: true });

// ========================
// ZOD SCHEMAS — UPDATE (whitelisted fields only)
// ========================
export const updateUserSchema = z.object({
  displayName: z.string().min(1).max(100).optional(),
  email: z.string().email().max(150).nullable().optional(),
  role: z.enum(["super_admin", "admin", "moderator", "viewer", "customer"]).optional(),
  tenantId: z.number().int().nullable().optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).max(255).optional(),
}).strict();

export const updateContactSchema = z.object({
  name: z.string().max(100).nullable().optional(),
  category: z.string().max(30).optional(),
  tags: z.string().nullable().optional(),
  notes: z.string().nullable().optional(),
  platform: z.string().max(30).optional(),
  warnings: z.number().int().min(0).optional(),
}).strict();

export const blockContactSchema = z.object({
  reason: z.string().max(500).optional(),
  duration: z.number().int().min(0).max(86400 * 365).optional(),
}).strict();

export const updateGroupSchema = z.object({
  name: z.string().min(1).max(255).optional(),
  isActive: z.boolean().optional(),
  replyMode: z.enum(["all", "keywords", "ai", "none"]).optional(),
  customPrompt: z.string().nullable().optional(),
}).strict();

export const updateKeywordRuleSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  isActive: z.boolean().optional(),
  priority: z.number().int().min(0).max(1000).optional(),
  matchType: z.enum(["contains", "exact", "starts_with", "ends_with", "regex", "contains_number", "contains_link", "contains_phone", "contains_email"]).optional(),
  matchValue: z.string().optional(),
  caseSensitive: z.boolean().optional(),
  action: z.enum(["reply_text", "reply_template", "forward_ai", "ignore", "block", "escalate", "notify_admin"]).optional(),
  responseText: z.string().nullable().optional(),
  templateId: z.number().int().nullable().optional(),
  platform: z.string().max(30).nullable().optional(),
  applyToGroups: z.boolean().optional(),
  applyToPrivate: z.boolean().optional(),
  cooldownSeconds: z.number().int().min(0).max(86400).optional(),
  scheduleStart: z.string().max(5).nullable().optional(),
  scheduleEnd: z.string().max(5).nullable().optional(),
  scheduleDays: z.string().max(30).nullable().optional(),
  replyDelay: z.number().int().min(0).max(30000).optional(),
  targetContacts: z.string().nullable().optional(),
  targetGroups: z.string().nullable().optional(),
  randomResponses: z.boolean().optional(),
  messageTypeFilter: z.string().max(100).nullable().optional(),
}).strict();

export const updateTemplateSchema = z.object({
  name: z.string().min(1).max(100).optional(),
  content: z.string().min(1).optional(),
  category: z.string().max(50).optional(),
  variables: z.string().nullable().optional(),
  tags: z.string().max(255).nullable().optional(),
  language: z.string().max(10).optional(),
  shortcut: z.string().max(50).nullable().optional(),
  isActive: z.boolean().optional(),
}).strict();

export const updateBlockedWordSchema = z.object({
  word: z.string().min(1).max(255).optional(),
  matchType: z.enum(["contains", "exact", "regex"]).optional(),
  severity: z.enum(["low", "medium", "high"]).optional(),
  action: z.enum(["warn", "block", "delete"]).optional(),
  isActive: z.boolean().optional(),
}).strict();

export const updateAiConfigSchema = z.object({
  provider: z.string().max(30).optional(),
  apiKey: z.string().optional().nullable(),
  baseUrl: z.string().max(255).optional().nullable(),
  model: z.string().max(50).optional(),
  systemPrompt: z.string().min(1).optional(),
  temperature: z.string().max(10).optional(),
  maxTokens: z.number().int().min(50).max(16384).optional(),
  isActive: z.boolean().optional(),
  fallbackResponse: z.string().min(1).optional(),
}).strict();

export const updateAntiSpamSchema = z.object({
  isActive: z.boolean().optional(),
  maxMessagesPerMinute: z.number().int().min(1).max(1000).optional(),
  maxMessagesPerHour: z.number().int().min(1).max(10000).optional(),
  duplicateMessageWindow: z.number().int().min(0).max(3600).optional(),
  maxMessageLength: z.number().int().min(100).max(50000).optional(),
  blockDuration: z.number().int().min(0).max(86400 * 30).optional(),
  warningsBeforeBlock: z.number().int().min(1).max(100).optional(),
  blockLinksFromUnknown: z.boolean().optional(),
  blockDelaySeconds: z.number().int().min(0).max(30).optional(),
  sendBlockNotification: z.boolean().optional(),
  blockNotificationMessage: z.string().max(1000).optional().nullable(),
  warningMessage: z.string().max(1000).optional().nullable(),
  warningExpiryDays: z.number().int().min(0).max(365).optional(),
}).strict();

export const updateAutoReplySchema = z.object({
  isActive: z.boolean().optional(),
  timezone: z.string().max(50).optional(),
  workStartHour: z.number().int().min(0).max(23).optional(),
  workEndHour: z.number().int().min(0).max(23).optional(),
  workDays: z.string().max(30).optional(),
  outsideHoursMessage: z.string().min(1).optional(),
  holidayMessage: z.string().min(1).optional(),
}).strict();

export const updateTelegramConfigSchema = z.object({
  botToken: z.string().max(255).nullable().optional(),
  adminChatId: z.string().max(50).nullable().optional(),
  adminChatIds: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  notifyOnNewMessage: z.boolean().optional(),
  notifyOnError: z.boolean().optional(),
  notifyOnBlock: z.boolean().optional(),
  forwardEnabled: z.boolean().optional(),
  forwardKeywords: z.string().nullable().optional(),
  forwardAllMessages: z.boolean().optional(),
  includeContactInfo: z.boolean().optional(),
  customWelcomeMessage: z.string().nullable().optional(),
  dailyReportEnabled: z.boolean().optional(),
  dailyReportTime: z.string().max(10).nullable().optional(),
  weeklyReportEnabled: z.boolean().optional(),
  enableInlineKeyboards: z.boolean().optional(),
  allowSendToWhatsapp: z.boolean().optional(),
  allowContactManagement: z.boolean().optional(),
  allowBroadcast: z.boolean().optional(),
  replySignature: z.string().max(100).nullable().optional(),
  enableQuickReplies: z.boolean().optional(),
  enableAnalytics: z.boolean().optional(),
}).strict();

export const updateBotSettingsSchema = z.object({
  isActive: z.boolean().optional(),
  replyToGroups: z.boolean().optional(),
  allowedGroups: z.string().nullable().optional(),
  replyToPrivate: z.boolean().optional(),
  replyToNewContactsOnly: z.boolean().optional(),
  ignoreBlockedContacts: z.boolean().optional(),
  replyToOldMessages: z.boolean().optional(),
  maxMessageAge: z.number().int().min(10).max(86400).optional(),
  welcomeMessage: z.string().nullable().optional(),
  welcomeEnabled: z.boolean().optional(),
  replyDelay: z.number().int().min(0).max(30000).optional(),
  showTypingIndicator: z.boolean().optional(),
  saveConversations: z.boolean().optional(),
  
  // Working Hours
  workingHoursEnabled: z.boolean().optional(),
  workingHours: z.string().nullable().optional(),
  timezone: z.string().optional(),
  outOfOfficeMessage: z.string().nullable().optional(),
  
  // Rate Limiting
  rateLimitEnabled: z.boolean().optional(),
  maxRepliesPerHour: z.number().int().min(1).max(1000).optional(),
  maxRepliesPerDay: z.number().int().min(1).max(10000).optional(),
  cooldownPeriod: z.number().int().min(0).max(3600).optional(),
  
  // VIP & Exclusions
  vipNumbers: z.string().nullable().optional(),
  excludedNumbers: z.string().nullable().optional(),
  bannedKeywords: z.string().nullable().optional(),
  
  // Auto Messages
  byeMessageEnabled: z.boolean().optional(),
  byeMessage: z.string().nullable().optional(),
  waitingMessageEnabled: z.boolean().optional(),
  waitingMessage: z.string().nullable().optional(),
  thankYouMessageEnabled: z.boolean().optional(),
  thankYouMessage: z.string().nullable().optional(),
  
  // Context & AI
  contextTracking: z.boolean().optional(),
  conversationMemoryDays: z.number().int().min(1).max(365).optional(),
  usePersonalizedReplies: z.boolean().optional(),
  maxContextMessages: z.number().int().min(1).max(50).optional(),
  
  // Notifications
  notifyOnKeywords: z.string().nullable().optional(),
  notifyEmail: z.string().nullable().optional(),
  notifyTelegram: z.string().nullable().optional(),
  dailyReportEnabled: z.boolean().optional(),
  dailyReportTime: z.string().optional(),
}).strict();

export const testRuleSchema = z.object({
  content: z.string().min(1).max(5000),
  isGroup: z.boolean().optional().default(false),
  platform: z.string().max(30).optional().default("whatsapp"),
}).strict();

export const scheduleMessageSchema = z.object({
  contactId: z.preprocess((v) => (typeof v === "string" && v ? Number(v) : v), z.number().int().optional()),
  phone: z.string().max(30).optional(),
  groupId: z.preprocess((v) => (typeof v === "number" ? String(v) : v), z.string().max(100).optional()),
  content: z.string().min(1).max(10000),
  scheduledAt: z.string().datetime({ offset: true }).refine(v => Date.parse(v) > Date.now(), "اختر وقتاً في المستقبل"),
  priority: z.preprocess((v) => (typeof v === "string" ? Number(v) : v), z.number().int().min(0).max(10).optional().default(0)),
  label: z.string().max(150).optional(),
  recurringPattern: z.enum(["none", "daily", "weekly", "monthly"]).optional(),
  recurringEnd: z.string().optional(),
  templateId: z.number().int().optional(),
}).strict();

export const scheduleBroadcastSchema = z.object({
  contactIds: z.array(z.preprocess((v) => (typeof v === "string" ? Number(v) : v), z.number().int())).optional(),
  groupIds: z.array(z.preprocess((v) => (typeof v === "number" ? String(v) : v), z.string())).optional(),
  content: z.string().trim().min(1).max(10000),
  mediaUrl: z.string().url().max(2048).refine(v => /^https?:\/\//.test(v), "رابط HTTP أو HTTPS مطلوب").optional(),
  scheduledAt: z.string().datetime({ offset: true }).refine(v => Date.parse(v) > Date.now(), "اختر وقتاً في المستقبل"),
  priority: z.preprocess((v) => (typeof v === "string" ? Number(v) : v), z.number().int().min(0).max(10).optional().default(0)),
  delayBetweenMessages: z.number().int().min(500).max(60000).optional().default(3000),
  label: z.string().max(150).optional(),
  recurringPattern: z.enum(["none", "daily", "weekly", "monthly"]).optional(),
  recurringEnd: z.string().optional(),
}).strict();

export const editJobSchema = z.object({
  content: z.string().min(1).max(10000).optional(),
  scheduledAt: z.string().datetime({ offset: true }).refine(v => Date.parse(v) > Date.now(), "اختر وقتاً في المستقبل").optional(),
  priority: z.preprocess((v) => (typeof v === "string" ? Number(v) : v), z.number().int().min(0).max(10).optional()),
  label: z.string().max(150).optional(),
  recurringPattern: z.enum(["none", "daily", "weekly", "monthly"]).optional(),
  recurringEnd: z.string().optional(),
}).strict();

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
export type BotSettingsType = typeof botSettings.$inferSelect;
export type TelegramForwardLogType = typeof telegramForwardLog.$inferSelect;
export type WorkflowType = typeof workflows.$inferSelect;
export type WorkflowStepType = typeof workflowSteps.$inferSelect;
export type WorkflowSessionType = typeof workflowSessions.$inferSelect;
export type ProductType = typeof products.$inferSelect;
export type OrderType = typeof orders.$inferSelect;
export type InsertWorkflow = z.infer<typeof insertWorkflowSchema>;
export type InsertWorkflowStep = z.infer<typeof insertWorkflowStepSchema>;
export type InsertProduct = z.infer<typeof insertProductSchema>;
export type InsertOrder = z.infer<typeof insertOrderSchema>;

export const updateWorkflowSchema = z.object({
  name: z.string().min(1).max(150).optional(),
  description: z.string().nullable().optional(),
  trigger: z.string().max(30).optional(),
  triggerConfig: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
}).strict();

export const updateProductSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  description: z.string().nullable().optional(),
  price: z.string().max(30).nullable().optional(),
  category: z.string().max(50).nullable().optional(),
  imageUrl: z.string().nullable().optional(),
  isActive: z.boolean().optional(),
  metadata: z.string().nullable().optional(),
}).strict();

export const updateOrderSchema = z.object({
  status: z.string().max(30).optional(),
  paymentMethod: z.string().max(50).nullable().optional(),
  paymentProof: z.string().nullable().optional(),
  adminNotes: z.string().nullable().optional(),
  approvedBy: z.number().int().nullable().optional(),
}).strict();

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

// Shared operational state, independent from WhatsApp message history.
export const conversationState = mysqlTable("conversation_state", {
  conversationId: varchar("conversation_id", { length: 100 }).primaryKey(),
  status: varchar("status", { length: 20 }).notNull().default("new"),
  assignedTo: int("assigned_to"),
  botPaused: boolean("bot_paused").notNull().default(false),
  pinned: boolean("pinned").notNull().default(false),
  archived: boolean("archived").notNull().default(false),
  notes: text("notes"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const campaigns = mysqlTable("campaigns", {
  id: varchar("id", { length: 100 }).primaryKey(),
  content: text("content").notNull(),
  mediaUrl: text("media_url"),
  status: varchar("status", { length: 30 }).notNull().default("sending"),
  recipients: json("recipients").notNull(),
  createdBy: int("created_by"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Per-platform connection settings (Meta page tokens, etc.). One row per platform.
export const channelConnections = mysqlTable("channel_connections", {
  platform: varchar("platform", { length: 30 }).primaryKey(),
  config: json("config").notNull(),
  isActive: boolean("is_active").notNull().default(false),
  updatedAt: timestamp("updated_at").defaultNow(),
});
export type ChannelConnection = typeof channelConnections.$inferSelect;
