import { db } from "./db";
import {
  users, messages, contacts, groups, keywordRules, templates,
  blockedWords, violations, auditLog, aiConfig, antiSpamConfig,
  whatsappSessions, telegramConfig, scheduledMessages, autoReplySchedule,
  type InsertMessage, type InsertUser, type InsertContact, type InsertGroup,
  type InsertKeywordRule, type InsertTemplate, type InsertBlockedWord,
  type InsertViolation
} from "@shared/schema";
import { eq, desc, asc, and, or, sql, count, gte, lte, ilike } from "drizzle-orm";
import crypto from "crypto";

// ========================
// PASSWORD UTILS
// ========================
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const verify = crypto.scryptSync(password, salt, 64).toString("hex");
  return hash === verify;
}

// ========================
// DATABASE STORAGE
// ========================
export class DatabaseStorage {
  // --- USERS ---
  async getUsers() {
    return db.select().from(users).orderBy(desc(users.createdAt));
  }

  async getUser(id: number) {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string) {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(data: InsertUser) {
    const hashed = hashPassword(data.password);
    const [user] = await db.insert(users).values({ ...data, password: hashed }).returning();
    return user;
  }

  async updateUser(id: number, updates: Partial<InsertUser>) {
    if (updates.password) {
      updates.password = hashPassword(updates.password);
    }
    const [user] = await db.update(users).set({ ...updates, updatedAt: new Date() }).where(eq(users.id, id)).returning();
    return user;
  }

  async deleteUser(id: number) {
    await db.delete(users).where(eq(users.id, id));
  }

  async recordLogin(id: number) {
    await db.update(users).set({ lastLogin: new Date(), loginAttempts: 0, lockedUntil: null }).where(eq(users.id, id));
  }

  async recordFailedLogin(id: number) {
    const user = await this.getUser(id);
    if (!user) return;
    const attempts = (user.loginAttempts || 0) + 1;
    const lockedUntil = attempts >= 5 ? new Date(Date.now() + 30 * 60 * 1000) : null;
    await db.update(users).set({ loginAttempts: attempts, lockedUntil }).where(eq(users.id, id));
  }

  // --- MESSAGES ---
  async getMessages(filters?: { platform?: string; status?: string; search?: string; limit?: number; offset?: number }) {
    const conditions: any[] = [];
    if (filters?.platform) conditions.push(eq(messages.senderPlatform, filters.platform));
    if (filters?.status) conditions.push(eq(messages.status, filters.status));
    if (filters?.search) conditions.push(or(
      ilike(messages.content, `%${filters.search}%`),
      ilike(messages.senderName, `%${filters.search}%`)
    ));

    let query = db.select().from(messages);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    return query.orderBy(desc(messages.createdAt)).limit(filters?.limit || 100).offset(filters?.offset || 0);
  }

  async getMessage(id: number) {
    const [message] = await db.select().from(messages).where(eq(messages.id, id));
    return message;
  }

  async createMessage(data: InsertMessage) {
    const [message] = await db.insert(messages).values(data).returning();
    return message;
  }

  async updateMessage(id: number, updates: Partial<InsertMessage>) {
    const [message] = await db.update(messages).set(updates).where(eq(messages.id, id)).returning();
    return message;
  }

  async deleteMessage(id: number) {
    await db.delete(messages).where(eq(messages.id, id));
  }

  async getMessageStats() {
    const total = await db.select({ count: count() }).from(messages);
    const success = await db.select({ count: count() }).from(messages).where(eq(messages.status, "success"));
    const errored = await db.select({ count: count() }).from(messages).where(eq(messages.status, "error"));
    const processing = await db.select({ count: count() }).from(messages).where(eq(messages.status, "processing"));
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const todayCount = await db.select({ count: count() }).from(messages).where(gte(messages.createdAt, today));
    return {
      total: total[0]?.count || 0,
      success: success[0]?.count || 0,
      error: errored[0]?.count || 0,
      processing: processing[0]?.count || 0,
      today: todayCount[0]?.count || 0,
    };
  }

  async exportMessages(filters?: { startDate?: string; endDate?: string; platform?: string }) {
    const conditions: any[] = [];
    if (filters?.platform) conditions.push(eq(messages.senderPlatform, filters.platform));
    if (filters?.startDate) conditions.push(gte(messages.createdAt, new Date(filters.startDate)));
    if (filters?.endDate) conditions.push(lte(messages.createdAt, new Date(filters.endDate)));
    let query = db.select().from(messages);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    return query.orderBy(asc(messages.createdAt));
  }

  // --- CONTACTS ---
  async getContacts(filters?: { search?: string; category?: string; isBlocked?: boolean }) {
    const conditions: any[] = [];
    if (filters?.search) conditions.push(or(
      ilike(contacts.name, `%${filters.search}%`),
      ilike(contacts.phone, `%${filters.search}%`)
    ));
    if (filters?.category) conditions.push(eq(contacts.category, filters.category));
    if (filters?.isBlocked !== undefined) conditions.push(eq(contacts.isBlocked, filters.isBlocked));
    let query = db.select().from(contacts);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    return query.orderBy(desc(contacts.createdAt));
  }

  async getContact(id: number) {
    const [c] = await db.select().from(contacts).where(eq(contacts.id, id));
    return c;
  }

  async getContactByPhone(phone: string) {
    const [c] = await db.select().from(contacts).where(eq(contacts.phone, phone));
    return c;
  }

  async createContact(data: InsertContact) {
    const [c] = await db.insert(contacts).values(data).returning();
    return c;
  }

  async updateContact(id: number, updates: Partial<InsertContact>) {
    const [c] = await db.update(contacts).set({ ...updates, updatedAt: new Date() }).where(eq(contacts.id, id)).returning();
    return c;
  }

  async deleteContact(id: number) {
    await db.delete(contacts).where(eq(contacts.id, id));
  }

  async blockContact(id: number, reason?: string, duration?: number) {
    const expiresAt = duration ? new Date(Date.now() + duration * 1000) : null;
    const [c] = await db.update(contacts).set({
      isBlocked: true,
      blockReason: reason || "Manual block",
      blockedAt: new Date(),
      blockExpiresAt: expiresAt,
      updatedAt: new Date()
    }).where(eq(contacts.id, id)).returning();
    return c;
  }

  async unblockContact(id: number) {
    const [c] = await db.update(contacts).set({
      isBlocked: false,
      blockReason: null,
      blockedAt: null,
      blockExpiresAt: null,
      updatedAt: new Date()
    }).where(eq(contacts.id, id)).returning();
    return c;
  }

  // --- GROUPS ---
  async getGroups() {
    return db.select().from(groups).orderBy(desc(groups.createdAt));
  }

  async getGroup(id: number) {
    const [g] = await db.select().from(groups).where(eq(groups.id, id));
    return g;
  }

  async getGroupByGroupId(groupId: string) {
    const [g] = await db.select().from(groups).where(eq(groups.groupId, groupId));
    return g;
  }

  async createGroup(data: InsertGroup) {
    const [g] = await db.insert(groups).values(data).returning();
    return g;
  }

  async updateGroup(id: number, updates: Partial<InsertGroup>) {
    const [g] = await db.update(groups).set({ ...updates, updatedAt: new Date() }).where(eq(groups.id, id)).returning();
    return g;
  }

  async deleteGroup(id: number) {
    await db.delete(groups).where(eq(groups.id, id));
  }

  // --- KEYWORD RULES ---
  async getKeywordRules() {
    return db.select().from(keywordRules).orderBy(asc(keywordRules.priority), desc(keywordRules.createdAt));
  }

  async getActiveKeywordRules() {
    return db.select().from(keywordRules).where(eq(keywordRules.isActive, true)).orderBy(asc(keywordRules.priority));
  }

  async getKeywordRule(id: number) {
    const [r] = await db.select().from(keywordRules).where(eq(keywordRules.id, id));
    return r;
  }

  async createKeywordRule(data: InsertKeywordRule) {
    const [r] = await db.insert(keywordRules).values(data).returning();
    return r;
  }

  async updateKeywordRule(id: number, updates: Partial<InsertKeywordRule>) {
    const [r] = await db.update(keywordRules).set({ ...updates, updatedAt: new Date() }).where(eq(keywordRules.id, id)).returning();
    return r;
  }

  async deleteKeywordRule(id: number) {
    await db.delete(keywordRules).where(eq(keywordRules.id, id));
  }

  async incrementRuleHitCount(id: number) {
    await db.update(keywordRules).set({ hitCount: sql`${keywordRules.hitCount} + 1` }).where(eq(keywordRules.id, id));
  }

  // --- TEMPLATES ---
  async getTemplates() {
    return db.select().from(templates).orderBy(desc(templates.createdAt));
  }

  async getTemplate(id: number) {
    const [t] = await db.select().from(templates).where(eq(templates.id, id));
    return t;
  }

  async createTemplate(data: InsertTemplate) {
    const [t] = await db.insert(templates).values(data).returning();
    return t;
  }

  async updateTemplate(id: number, updates: Partial<InsertTemplate>) {
    const [t] = await db.update(templates).set({ ...updates, updatedAt: new Date() }).where(eq(templates.id, id)).returning();
    return t;
  }

  async deleteTemplate(id: number) {
    await db.delete(templates).where(eq(templates.id, id));
  }

  async incrementTemplateUsage(id: number) {
    await db.update(templates).set({ usageCount: sql`${templates.usageCount} + 1` }).where(eq(templates.id, id));
  }

  // --- BLOCKED WORDS ---
  async getBlockedWords() {
    return db.select().from(blockedWords).orderBy(desc(blockedWords.createdAt));
  }

  async getActiveBlockedWords() {
    return db.select().from(blockedWords).where(eq(blockedWords.isActive, true));
  }

  async getBlockedWord(id: number) {
    const [w] = await db.select().from(blockedWords).where(eq(blockedWords.id, id));
    return w;
  }

  async createBlockedWord(data: InsertBlockedWord) {
    const [w] = await db.insert(blockedWords).values(data).returning();
    return w;
  }

  async updateBlockedWord(id: number, updates: Partial<InsertBlockedWord>) {
    const [w] = await db.update(blockedWords).set(updates).where(eq(blockedWords.id, id)).returning();
    return w;
  }

  async deleteBlockedWord(id: number) {
    await db.delete(blockedWords).where(eq(blockedWords.id, id));
  }

  async incrementBlockedWordHitCount(id: number) {
    await db.update(blockedWords).set({ hitCount: sql`${blockedWords.hitCount} + 1` }).where(eq(blockedWords.id, id));
  }

  // --- VIOLATIONS ---
  async getViolations(limit = 100) {
    return db.select().from(violations).orderBy(desc(violations.createdAt)).limit(limit);
  }

  async createViolation(data: InsertViolation) {
    const [v] = await db.insert(violations).values(data).returning();
    return v;
  }

  // --- AUDIT LOG ---
  async getAuditLogs(limit = 200) {
    return db.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(limit);
  }

  async createAuditLog(data: { userId?: number; action: string; target?: string; details?: string; ipAddress?: string }) {
    const [l] = await db.insert(auditLog).values(data).returning();
    return l;
  }

  // --- AI CONFIG ---
  async getAiConfig() {
    const configs = await db.select().from(aiConfig).limit(1);
    if (configs.length === 0) {
      const [c] = await db.insert(aiConfig).values({}).returning();
      return c;
    }
    return configs[0];
  }

  async updateAiConfig(updates: Partial<typeof aiConfig.$inferInsert>) {
    const config = await this.getAiConfig();
    const [updated] = await db.update(aiConfig).set({ ...updates, updatedAt: new Date() }).where(eq(aiConfig.id, config.id)).returning();
    return updated;
  }

  // --- ANTI-SPAM CONFIG ---
  async getAntiSpamConfig() {
    const configs = await db.select().from(antiSpamConfig).limit(1);
    if (configs.length === 0) {
      const [c] = await db.insert(antiSpamConfig).values({}).returning();
      return c;
    }
    return configs[0];
  }

  async updateAntiSpamConfig(updates: Partial<typeof antiSpamConfig.$inferInsert>) {
    const config = await this.getAntiSpamConfig();
    const [updated] = await db.update(antiSpamConfig).set({ ...updates, updatedAt: new Date() }).where(eq(antiSpamConfig.id, config.id)).returning();
    return updated;
  }

  // --- WHATSAPP SESSIONS ---
  async getWhatsAppSessions() {
    return db.select().from(whatsappSessions).orderBy(desc(whatsappSessions.createdAt));
  }

  async getWhatsAppSession(id: number) {
    const [s] = await db.select().from(whatsappSessions).where(eq(whatsappSessions.id, id));
    return s;
  }

  async createWhatsAppSession(data: Partial<typeof whatsappSessions.$inferInsert>) {
    const [s] = await db.insert(whatsappSessions).values(data as any).returning();
    return s;
  }

  async updateWhatsAppSession(id: number, updates: Partial<typeof whatsappSessions.$inferInsert>) {
    const [s] = await db.update(whatsappSessions).set(updates).where(eq(whatsappSessions.id, id)).returning();
    return s;
  }

  async deleteWhatsAppSession(id: number) {
    await db.delete(whatsappSessions).where(eq(whatsappSessions.id, id));
  }

  // --- TELEGRAM CONFIG ---
  async getTelegramConfig() {
    const configs = await db.select().from(telegramConfig).limit(1);
    if (configs.length === 0) {
      const [c] = await db.insert(telegramConfig).values({}).returning();
      return c;
    }
    return configs[0];
  }

  async updateTelegramConfig(updates: Partial<typeof telegramConfig.$inferInsert>) {
    const config = await this.getTelegramConfig();
    const [updated] = await db.update(telegramConfig).set({ ...updates, updatedAt: new Date() }).where(eq(telegramConfig.id, config.id)).returning();
    return updated;
  }

  // --- AUTO-REPLY SCHEDULE ---
  async getAutoReplySchedule() {
    const schedules = await db.select().from(autoReplySchedule).limit(1);
    if (schedules.length === 0) {
      const [s] = await db.insert(autoReplySchedule).values({}).returning();
      return s;
    }
    return schedules[0];
  }

  async updateAutoReplySchedule(updates: Partial<typeof autoReplySchedule.$inferInsert>) {
    const schedule = await this.getAutoReplySchedule();
    const [updated] = await db.update(autoReplySchedule).set({ ...updates, updatedAt: new Date() }).where(eq(autoReplySchedule.id, schedule.id)).returning();
    return updated;
  }

  // --- SCHEDULED MESSAGES ---
  async getScheduledMessages() {
    return db.select().from(scheduledMessages).orderBy(desc(scheduledMessages.createdAt));
  }

  async createScheduledMessage(data: any) {
    const [m] = await db.insert(scheduledMessages).values(data).returning();
    return m;
  }

  async updateScheduledMessage(id: number, updates: any) {
    const [m] = await db.update(scheduledMessages).set(updates).where(eq(scheduledMessages.id, id)).returning();
    return m;
  }

  async deleteScheduledMessage(id: number) {
    await db.delete(scheduledMessages).where(eq(scheduledMessages.id, id));
  }

  // --- SEED ADMIN ---
  async seedAdmin() {
    const existing = await this.getUserByUsername("admin");
    if (!existing) {
      await this.createUser({
        username: "admin",
        password: "admin123",
        displayName: "المدير العام",
        role: "super_admin",
        isActive: true,
      });
      console.log("✅ Default admin created (admin / admin123)");
    }
  }

  // --- SEED DEFAULTS ---
  async seedDefaults() {
    await this.seedAdmin();
    await this.getAiConfig();
    await this.getAntiSpamConfig();
    await this.getAutoReplySchedule();
    await this.getTelegramConfig();
  }
}

export const storage = new DatabaseStorage();