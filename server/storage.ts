import { db } from "./db";
import {
  users, messages, contacts, groups, keywordRules, templates,
  blockedWords, violations, auditLog, aiConfig, antiSpamConfig,
  whatsappSessions, telegramConfig, telegramForwardLog, scheduledMessages, autoReplySchedule, botSettings,
  workflows, workflowSteps, workflowSessions, products, orders,
  type InsertMessage, type InsertUser, type InsertContact, type InsertGroup,
  type InsertKeywordRule, type InsertTemplate, type InsertBlockedWord,
  type InsertViolation, type InsertWorkflow, type InsertWorkflowStep,
  type InsertProduct, type InsertOrder
} from "@shared/schema";
import { eq, desc, asc, and, or, sql, count, gte, lte, like } from "drizzle-orm";
import crypto from "crypto";

// ========================
// HELPER: Clean updates object (remove id, createdAt, updatedAt)
// ========================
function cleanUpdates<T extends Record<string, any>>(updates: T): Omit<T, 'id' | 'createdAt' | 'updatedAt'> {
  const { id, createdAt, updatedAt, ...clean } = updates;
  return clean;
}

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
  const verify = crypto.scryptSync(password, salt, 64);
  const hashBuf = Buffer.from(hash, "hex");
  if (hashBuf.length !== verify.length) return false;
  return crypto.timingSafeEqual(hashBuf, verify);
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

  async getUserByEmail(email: string) {
    const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
    return user;
  }

  async createUser(data: InsertUser) {
    const hashed = hashPassword(data.password);
    const result = await db.insert(users).values({ ...data, password: hashed });
    const insertId = (result as any)[0]?.insertId;
    return this.getUser(insertId);
  }

  async updateUser(id: number, updates: Partial<InsertUser>) {
    const clean = cleanUpdates(updates);
    if (clean.password) clean.password = hashPassword(clean.password);
    await db.update(users).set({ ...clean, updatedAt: new Date() }).where(eq(users.id, id));
    return this.getUser(id);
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
  async getMessages(filters?: {
    platform?: string;
    status?: string;
    search?: string;
    conversationId?: string;
    tenantId?: number | null;
    limit?: number;
    offset?: number;
  }) {
    const conditions: any[] = [];
    if (filters?.tenantId != null) conditions.push(eq(messages.tenantId, filters.tenantId));
    if (filters?.platform) conditions.push(eq(messages.senderPlatform, filters.platform));
    if (filters?.status) conditions.push(eq(messages.status, filters.status));
    if (filters?.conversationId) conditions.push(eq(messages.conversationId, filters.conversationId));
    if (filters?.search) conditions.push(or(
      like(messages.content, `%${filters.search}%`),
      like(messages.senderName, `%${filters.search}%`)
    ));

    let query = db.select().from(messages);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    return query.orderBy(desc(messages.createdAt)).limit(Math.min(filters?.limit || 100, 500)).offset(filters?.offset || 0);
  }

  async getMessage(id: number) {
    const [message] = await db.select().from(messages).where(eq(messages.id, id));
    return message;
  }

  async getMessageByMessageId(messageId: string) {
    const [message] = await db.select().from(messages).where(eq(messages.messageId, messageId));
    return message;
  }

  async createMessage(data: InsertMessage) {
    const result = await db.insert(messages).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getMessage(insertId);
  }

  async updateMessage(id: number, updates: Partial<InsertMessage>) {
    await db.update(messages).set(updates).where(eq(messages.id, id));
    return this.getMessage(id);
  }

  async deleteMessage(id: number) {
    await db.delete(messages).where(eq(messages.id, id));
  }

  async getMessageStats() {
    const [result] = await db.select({
      total: count(),
      success: sql<number>`SUM(CASE WHEN ${messages.status} = 'success' THEN 1 ELSE 0 END)`,
      error: sql<number>`SUM(CASE WHEN ${messages.status} = 'error' THEN 1 ELSE 0 END)`,
      processing: sql<number>`SUM(CASE WHEN ${messages.status} = 'processing' THEN 1 ELSE 0 END)`,
      today: sql<number>`SUM(CASE WHEN ${messages.createdAt} >= CURDATE() THEN 1 ELSE 0 END)`,
    }).from(messages);
    return {
      total: result?.total || 0,
      success: Number(result?.success) || 0,
      error: Number(result?.error) || 0,
      processing: Number(result?.processing) || 0,
      today: Number(result?.today) || 0,
    };
  }

  // ========================
  // ANALYTICS
  // ========================
  private getDateCondition(period: string) {
    switch (period) {
      case "today": return sql`${messages.createdAt} >= CURDATE()`;
      case "7d": return sql`${messages.createdAt} >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)`;
      case "30d": return sql`${messages.createdAt} >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)`;
      default: return sql`1=1`;
    }
  }

  async getAnalyticsOverview(period: string = "7d") {
    const dateCondition = this.getDateCondition(period);
    
    // Main stats
    const [stats] = await db.select({
      total: count(),
      inbound: sql<number>`SUM(CASE WHEN ${messages.direction} = 'inbound' THEN 1 ELSE 0 END)`,
      outbound: sql<number>`SUM(CASE WHEN ${messages.direction} = 'outbound' THEN 1 ELSE 0 END)`,
      groupMsgs: sql<number>`SUM(CASE WHEN ${messages.isGroup} = true THEN 1 ELSE 0 END)`,
      privateMsgs: sql<number>`SUM(CASE WHEN ${messages.isGroup} = false THEN 1 ELSE 0 END)`,
      aiResponded: sql<number>`SUM(CASE WHEN ${messages.aiResponse} IS NOT NULL AND ${messages.aiResponse} != '' THEN 1 ELSE 0 END)`,
      success: sql<number>`SUM(CASE WHEN ${messages.status} = 'success' THEN 1 ELSE 0 END)`,
      error: sql<number>`SUM(CASE WHEN ${messages.status} = 'error' THEN 1 ELSE 0 END)`,
      processing: sql<number>`SUM(CASE WHEN ${messages.status} = 'processing' THEN 1 ELSE 0 END)`,
      whatsapp: sql<number>`SUM(CASE WHEN ${messages.senderPlatform} = 'whatsapp' THEN 1 ELSE 0 END)`,
      telegram: sql<number>`SUM(CASE WHEN ${messages.senderPlatform} = 'telegram' THEN 1 ELSE 0 END)`,
    }).from(messages).where(dateCondition);

    return {
      total: stats?.total || 0,
      inbound: Number(stats?.inbound) || 0,
      outbound: Number(stats?.outbound) || 0,
      groupMsgs: Number(stats?.groupMsgs) || 0,
      privateMsgs: Number(stats?.privateMsgs) || 0,
      aiResponded: Number(stats?.aiResponded) || 0,
      success: Number(stats?.success) || 0,
      error: Number(stats?.error) || 0,
      processing: Number(stats?.processing) || 0,
      whatsapp: Number(stats?.whatsapp) || 0,
      telegram: Number(stats?.telegram) || 0,
    };
  }

  async getAnalyticsTimeline(period: string = "7d") {
    const dateCondition = this.getDateCondition(period);
    
    if (period === "today") {
      // Hourly breakdown for today
      const rows = await db.select({
        hour: sql<number>`HOUR(${messages.createdAt})`,
        count: count(),
      }).from(messages).where(dateCondition)
        .groupBy(sql`HOUR(${messages.createdAt})`)
        .orderBy(sql`HOUR(${messages.createdAt})`);
      
      // Fill all 24 hours
      const hourly = Array.from({ length: 24 }, (_, i) => ({
        label: `${i}:00`,
        value: Number(rows.find((r: any) => Number(r.hour) === i)?.count) || 0,
      }));
      return hourly;
    } else {
      // Daily breakdown
      const days = period === "7d" ? 7 : 30;
      const rows = await db.select({
        day: sql<string>`DATE(${messages.createdAt})`,
        count: count(),
      }).from(messages).where(dateCondition)
        .groupBy(sql`DATE(${messages.createdAt})`)
        .orderBy(sql`DATE(${messages.createdAt})`);
      
      // Fill all days
      const daily = [];
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split("T")[0];
        const found = rows.find((r: any) => String(r.day).startsWith(dateStr));
        daily.push({
          label: `${d.getDate()}/${d.getMonth() + 1}`,
          value: Number(found?.count) || 0,
        });
      }
      return daily;
    }
  }

  async getAnalyticsHourlyHeatmap(period: string = "7d") {
    const dateCondition = this.getDateCondition(period);
    const rows = await db.select({
      hour: sql<number>`HOUR(${messages.createdAt})`,
      count: count(),
    }).from(messages).where(dateCondition)
      .groupBy(sql`HOUR(${messages.createdAt})`)
      .orderBy(sql`HOUR(${messages.createdAt})`);
    
    return Array.from({ length: 24 }, (_, i) => ({
      hour: i,
      count: Number(rows.find((r: any) => Number(r.hour) === i)?.count) || 0,
    }));
  }

  // Previous period date condition for comparisons
  private getPreviousDateCondition(period: string) {
    switch (period) {
      case "today": return {
        from: sql`${messages.createdAt} >= DATE_SUB(CURDATE(), INTERVAL 1 DAY) AND ${messages.createdAt} < CURDATE()`,
      };
      case "7d": return {
        from: sql`${messages.createdAt} >= DATE_SUB(CURDATE(), INTERVAL 14 DAY) AND ${messages.createdAt} < DATE_SUB(CURDATE(), INTERVAL 7 DAY)`,
      };
      case "30d": return {
        from: sql`${messages.createdAt} >= DATE_SUB(CURDATE(), INTERVAL 60 DAY) AND ${messages.createdAt} < DATE_SUB(CURDATE(), INTERVAL 30 DAY)`,
      };
      default: return { from: sql`1=0` };
    }
  }

  async getAnalyticsPreviousPeriod(period: string = "7d") {
    const { from: dateCondition } = this.getPreviousDateCondition(period);

    const [stats] = await db.select({
      total: count(),
      inbound: sql<number>`SUM(CASE WHEN ${messages.direction} = 'inbound' THEN 1 ELSE 0 END)`,
      outbound: sql<number>`SUM(CASE WHEN ${messages.direction} = 'outbound' THEN 1 ELSE 0 END)`,
      aiResponded: sql<number>`SUM(CASE WHEN ${messages.aiResponse} IS NOT NULL AND ${messages.aiResponse} != '' THEN 1 ELSE 0 END)`,
    }).from(messages).where(dateCondition);

    return {
      total: stats?.total || 0,
      inbound: Number(stats?.inbound) || 0,
      outbound: Number(stats?.outbound) || 0,
      aiResponded: Number(stats?.aiResponded) || 0,
    };
  }

  async getAnalyticsMediaStats(period: string = "7d") {
    const dateCondition = this.getDateCondition(period);

    const rows = await db.select({
      type: messages.messageType,
      count: count(),
    }).from(messages)
      .where(dateCondition)
      .groupBy(messages.messageType)
      .orderBy(desc(count()));

    return rows.map((r: any) => ({
      type: r.type || "text",
      count: Number(r.count),
    }));
  }

  async getAnalyticsTopContacts(period: string = "7d", limit: number = 10) {
    const dateCondition = this.getDateCondition(period);
    const rows = await db.select({
      phone: messages.senderPhone,
      name: messages.senderName,
      count: count(),
    }).from(messages)
      .where(and(dateCondition, sql`${messages.isGroup} = false`, sql`${messages.direction} = 'inbound'`))
      .groupBy(messages.senderPhone, messages.senderName)
      .orderBy(desc(count()))
      .limit(limit);
    
    return rows.map((r: any) => ({
      phone: r.phone || "غير معروف",
      name: r.name || r.phone || "غير معروف",
      count: Number(r.count),
    }));
  }

  async getAnalyticsExport(period: string = "7d") {
    const dateCondition = this.getDateCondition(period);
    return db.select({
      id: messages.id,
      senderName: messages.senderName,
      senderPhone: messages.senderPhone,
      platform: messages.senderPlatform,
      content: messages.content,
      direction: messages.direction,
      isGroup: messages.isGroup,
      groupName: messages.groupName,
      status: messages.status,
      aiResponse: messages.aiResponse,
      createdAt: messages.createdAt,
    }).from(messages).where(dateCondition).orderBy(desc(messages.createdAt));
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
  async getContacts(filters?: { search?: string; category?: string; isBlocked?: boolean; tenantId?: number | null }) {
    const conditions: any[] = [];
    if (filters?.tenantId != null) conditions.push(eq(contacts.tenantId, filters.tenantId));
    if (filters?.search) conditions.push(or(
      like(contacts.name, `%${filters.search}%`),
      like(contacts.phone, `%${filters.search}%`)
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

  async getContactByPhone(phone: string, tenantId?: number | null) {
    const conditions = [eq(contacts.phone, phone)];
    if (tenantId != null) conditions.push(eq(contacts.tenantId, tenantId));
    const [c] = await db.select().from(contacts).where(and(...conditions)).limit(1);
    return c;
  }

  async createContact(data: InsertContact) {
    const result = await db.insert(contacts).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getContact(insertId);
  }

  async updateContact(id: number, updates: Partial<InsertContact>) {
    const clean = cleanUpdates(updates);
    await db.update(contacts).set({ ...clean, updatedAt: new Date() }).where(eq(contacts.id, id));
    return this.getContact(id);
  }

  // Atomic increment for totalMessages + update lastMessageAt (prevents race conditions)
  async incrementContactMessages(id: number, extras?: { name?: string | null }) {
    const sets: any = {
      totalMessages: sql`${contacts.totalMessages} + 1`,
      lastMessageAt: new Date(),
      updatedAt: new Date(),
    };
    if (extras?.name) sets.name = extras.name;
    await db.update(contacts).set(sets).where(eq(contacts.id, id));
  }

  async deleteContact(id: number) {
    await db.delete(contacts).where(eq(contacts.id, id));
  }

  async blockContact(id: number, reason?: string, duration?: number) {
    const expiresAt = duration ? new Date(Date.now() + duration * 1000) : null;
    await db.update(contacts).set({
      isBlocked: true,
      blockReason: reason || "Manual block",
      blockedAt: new Date(),
      blockExpiresAt: expiresAt,
      updatedAt: new Date()
    }).where(eq(contacts.id, id));
    return this.getContact(id);
  }

  async unblockContact(id: number) {
    await db.update(contacts).set({
      isBlocked: false,
      blockReason: null,
      blockedAt: null,
      blockExpiresAt: null,
      updatedAt: new Date()
    }).where(eq(contacts.id, id));
    return this.getContact(id);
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
    const result = await db.insert(groups).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getGroup(insertId);
  }

  async updateGroup(id: number, updates: Partial<InsertGroup>) {
    const clean = cleanUpdates(updates);
    await db.update(groups).set({ ...clean, updatedAt: new Date() }).where(eq(groups.id, id));
    return this.getGroup(id);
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
    const result = await db.insert(keywordRules).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getKeywordRule(insertId);
  }

  async updateKeywordRule(id: number, updates: Partial<InsertKeywordRule>) {
    const clean = cleanUpdates(updates);
    await db.update(keywordRules).set({ ...clean, updatedAt: new Date() }).where(eq(keywordRules.id, id));
    return this.getKeywordRule(id);
  }

  async deleteKeywordRule(id: number) {
    await db.delete(keywordRules).where(eq(keywordRules.id, id));
  }

  async incrementRuleHitCount(id: number) {
    await db.update(keywordRules).set({ hitCount: sql`${keywordRules.hitCount} + 1` }).where(eq(keywordRules.id, id));
  }

  async resetRuleHitCount(id: number) {
    await db.update(keywordRules).set({ hitCount: 0 }).where(eq(keywordRules.id, id));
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
    const result = await db.insert(templates).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getTemplate(insertId);
  }

  async updateTemplate(id: number, updates: Partial<InsertTemplate>) {
    const clean = cleanUpdates(updates);
    await db.update(templates).set({ ...clean, updatedAt: new Date() }).where(eq(templates.id, id));
    return this.getTemplate(id);
  }

  async deleteTemplate(id: number) {
    await db.delete(templates).where(eq(templates.id, id));
  }

  async incrementTemplateUsage(id: number) {
    await db.update(templates).set({ usageCount: sql`${templates.usageCount} + 1` }).where(eq(templates.id, id));
  }

  async resetTemplateUsage(id: number) {
    await db.update(templates).set({ usageCount: 0 }).where(eq(templates.id, id));
  }

  async cloneTemplate(id: number) {
    const original = await this.getTemplate(id);
    if (!original) return null;
    const { id: _, createdAt, updatedAt, usageCount, name, ...rest } = original as any;
    const cloneName = `${name} (نسخة)`;
    return this.createTemplate({ ...rest, name: cloneName, usageCount: 0 });
  }

  async bulkUpdateTemplates(ids: number[], updates: { isActive?: boolean; category?: string }) {
    for (const id of ids) {
      await db.update(templates).set({ ...updates, updatedAt: new Date() }).where(eq(templates.id, id));
    }
  }

  async bulkDeleteTemplates(ids: number[]) {
    for (const id of ids) {
      await db.delete(templates).where(eq(templates.id, id));
    }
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
    const result = await db.insert(blockedWords).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getBlockedWord(insertId);
  }

  async updateBlockedWord(id: number, updates: Partial<InsertBlockedWord>) {
    await db.update(blockedWords).set(updates).where(eq(blockedWords.id, id));
    return this.getBlockedWord(id);
  }

  async deleteBlockedWord(id: number) {
    await db.delete(blockedWords).where(eq(blockedWords.id, id));
  }

  async incrementBlockedWordHitCount(id: number) {
    await db.update(blockedWords).set({ hitCount: sql`${blockedWords.hitCount} + 1` }).where(eq(blockedWords.id, id));
  }

  // --- VIOLATIONS ---
  async getViolations(limit = 500) {
    return db.select().from(violations).orderBy(desc(violations.createdAt)).limit(limit);
  }

  async createViolation(data: InsertViolation) {
    const result = await db.insert(violations).values(data);
    const insertId = (result as any)[0]?.insertId;
    const [v] = await db.select().from(violations).where(eq(violations.id, insertId));
    return v;
  }

  async deleteViolation(id: number) {
    await db.delete(violations).where(eq(violations.id, id));
  }

  async clearViolations() {
    await db.delete(violations);
  }

  async deleteViolationsByPhone(phone: string) {
    await db.delete(violations).where(eq(violations.contactPhone, phone));
  }

  // --- AUDIT LOG ---
  async getAuditLogs(limit = 200) {
    return db.select().from(auditLog).orderBy(desc(auditLog.createdAt)).limit(limit);
  }

  async createAuditLog(data: { userId?: number; action: string; target?: string; details?: string; ipAddress?: string }) {
    const result = await db.insert(auditLog).values(data);
    const insertId = (result as any)[0]?.insertId;
    const [l] = await db.select().from(auditLog).where(eq(auditLog.id, insertId));
    return l;
  }

  // --- AI CONFIG ---
  async getAiConfig() {
    const configs = await db.select().from(aiConfig).limit(1);
    if (configs.length === 0) {
      await db.insert(aiConfig).values({
        systemPrompt: "أنت مساعد ذكي وودود. أجب على الأسئلة بوضوح وباللغة العربية.",
        fallbackResponse: "عذراً، لم أتمكن من معالجة طلبك حالياً. يرجى المحاولة لاحقاً.",
      });
      const [c] = await db.select().from(aiConfig).limit(1);
      return c;
    }
    return configs[0];
  }

  async updateAiConfig(updates: Partial<typeof aiConfig.$inferInsert>) {
    const config = await this.getAiConfig();
    const clean = cleanUpdates(updates);
    await db.update(aiConfig).set({ ...clean, updatedAt: new Date() }).where(eq(aiConfig.id, config.id));
    return this.getAiConfig();
  }

  // --- ANTI-SPAM CONFIG ---
  async getAntiSpamConfig() {
    const configs = await db.select().from(antiSpamConfig).limit(1);
    if (configs.length === 0) {
      await db.insert(antiSpamConfig).values({});
      const [c] = await db.select().from(antiSpamConfig).limit(1);
      return c;
    }
    return configs[0];
  }

  async updateAntiSpamConfig(updates: Partial<typeof antiSpamConfig.$inferInsert>) {
    const config = await this.getAntiSpamConfig();
    const clean = cleanUpdates(updates);
    await db.update(antiSpamConfig).set({ ...clean, updatedAt: new Date() }).where(eq(antiSpamConfig.id, config.id));
    return this.getAntiSpamConfig();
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
    const result = await db.insert(whatsappSessions).values(data as any);
    const insertId = (result as any)[0]?.insertId;
    return this.getWhatsAppSession(insertId);
  }

  async updateWhatsAppSession(id: number, updates: Partial<typeof whatsappSessions.$inferInsert>) {
    await db.update(whatsappSessions).set(updates).where(eq(whatsappSessions.id, id));
    return this.getWhatsAppSession(id);
  }

  async deleteWhatsAppSession(id: number) {
    await db.delete(whatsappSessions).where(eq(whatsappSessions.id, id));
  }

  // --- TELEGRAM CONFIG ---
  async getTelegramConfig() {
    const configs = await db.select().from(telegramConfig).limit(1);
    if (configs.length === 0) {
      await db.insert(telegramConfig).values({});
      const [c] = await db.select().from(telegramConfig).limit(1);
      return c;
    }
    return configs[0];
  }

  async updateTelegramConfig(updates: Partial<typeof telegramConfig.$inferInsert>) {
    const config = await this.getTelegramConfig();
    const clean = cleanUpdates(updates);
    await db.update(telegramConfig).set({ ...clean, updatedAt: new Date() }).where(eq(telegramConfig.id, config.id));
    return this.getTelegramConfig();
  }

  // --- AUTO-REPLY SCHEDULE ---
  async getAutoReplySchedule() {
    const schedules = await db.select().from(autoReplySchedule).limit(1);
    if (schedules.length === 0) {
      await db.insert(autoReplySchedule).values({
        outsideHoursMessage: "شكراً لتواصلك. نحن متاحون من 9 صباحاً حتى 5 مساءً. سنرد عليك في أقرب وقت.",
        holidayMessage: "شكراً لتواصلك. نحن في إجازة حالياً وسنعود قريباً.",
      });
      const [s] = await db.select().from(autoReplySchedule).limit(1);
      return s;
    }
    return schedules[0];
  }

  async updateAutoReplySchedule(updates: Partial<typeof autoReplySchedule.$inferInsert>) {
    const schedule = await this.getAutoReplySchedule();
    const clean = cleanUpdates(updates);
    await db.update(autoReplySchedule).set({ ...clean, updatedAt: new Date() }).where(eq(autoReplySchedule.id, schedule.id));
    return this.getAutoReplySchedule();
  }

  // --- SCHEDULED MESSAGES ---
  async getScheduledMessages() {
    return db.select().from(scheduledMessages).orderBy(desc(scheduledMessages.createdAt));
  }

  async createScheduledMessage(data: any) {
    const result = await db.insert(scheduledMessages).values(data);
    const insertId = (result as any)[0]?.insertId;
    const [m] = await db.select().from(scheduledMessages).where(eq(scheduledMessages.id, insertId));
    return m;
  }

  async updateScheduledMessage(id: number, updates: any) {
    await db.update(scheduledMessages).set(updates).where(eq(scheduledMessages.id, id));
    const [m] = await db.select().from(scheduledMessages).where(eq(scheduledMessages.id, id));
    return m;
  }

  async deleteScheduledMessage(id: number) {
    await db.delete(scheduledMessages).where(eq(scheduledMessages.id, id));
  }

  // --- BOT SETTINGS ---
  async getBotSettings() {
    const [settings] = await db.select().from(botSettings).limit(1);
    if (!settings) {
      await db.insert(botSettings).values({});
      const [s] = await db.select().from(botSettings).limit(1);
      return s;
    }
    return settings;
  }

  async updateBotSettings(updates: Partial<typeof botSettings.$inferInsert>) {
    const settings = await this.getBotSettings();
    const clean = cleanUpdates(updates);
    await db.update(botSettings).set({ ...clean, updatedAt: new Date() }).where(eq(botSettings.id, settings.id));
    return this.getBotSettings();
  }

  // --- TELEGRAM FORWARD LOGS ---
  async getTelegramForwardLogs(limit = 100) {
    return db.select().from(telegramForwardLog).orderBy(desc(telegramForwardLog.createdAt)).limit(limit);
  }

  // ========================
  // WORKFLOWS
  // ========================
  async getWorkflows(tenantId?: number | null) {
    if (tenantId != null) {
      return db.select().from(workflows).where(eq(workflows.tenantId, tenantId)).orderBy(desc(workflows.createdAt));
    }
    return db.select().from(workflows).orderBy(desc(workflows.createdAt));
  }

  async getActiveWorkflows(tenantId?: number | null) {
    const base = eq(workflows.isActive, true);
    if (tenantId != null) {
      return db.select().from(workflows).where(and(base, eq(workflows.tenantId, tenantId)));
    }
    return db.select().from(workflows).where(base);
  }

  async getWorkflow(id: number) {
    const [w] = await db.select().from(workflows).where(eq(workflows.id, id));
    return w;
  }

  async createWorkflow(data: InsertWorkflow) {
    const result = await db.insert(workflows).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getWorkflow(insertId);
  }

  async updateWorkflow(id: number, updates: any) {
    const clean = cleanUpdates(updates);
    await db.update(workflows).set({ ...clean, updatedAt: new Date() }).where(eq(workflows.id, id));
    return this.getWorkflow(id);
  }

  async deleteWorkflow(id: number) {
    // Delete related sessions first (FK has no CASCADE)
    await db.delete(workflowSessions).where(eq(workflowSessions.workflowId, id));
    // Steps have ON DELETE CASCADE, but delete explicitly for safety
    await db.delete(workflowSteps).where(eq(workflowSteps.workflowId, id));
    await db.delete(workflows).where(eq(workflows.id, id));
  }

  async incrementWorkflowRunCount(id: number) {
    await db.update(workflows).set({
      runCount: sql`${workflows.runCount} + 1`,
      lastRunAt: new Date(),
    }).where(eq(workflows.id, id));
  }

  // --- WORKFLOW STEPS ---
  async getWorkflowSteps(workflowId: number) {
    return db.select().from(workflowSteps)
      .where(eq(workflowSteps.workflowId, workflowId))
      .orderBy(asc(workflowSteps.stepOrder));
  }

  async getWorkflowStep(id: number) {
    const [s] = await db.select().from(workflowSteps).where(eq(workflowSteps.id, id));
    return s;
  }

  async createWorkflowStep(data: InsertWorkflowStep) {
    const result = await db.insert(workflowSteps).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getWorkflowStep(insertId);
  }

  async updateWorkflowStep(id: number, updates: any) {
    await db.update(workflowSteps).set(updates).where(eq(workflowSteps.id, id));
    return this.getWorkflowStep(id);
  }

  async deleteWorkflowStep(id: number) {
    await db.delete(workflowSteps).where(eq(workflowSteps.id, id));
  }

  async replaceWorkflowSteps(workflowId: number, steps: InsertWorkflowStep[]) {
    // Delete all existing steps and insert new ones
    await db.delete(workflowSteps).where(eq(workflowSteps.workflowId, workflowId));
    for (const step of steps) {
      await db.insert(workflowSteps).values({ ...step, workflowId });
    }
    return this.getWorkflowSteps(workflowId);
  }

  // --- WORKFLOW SESSIONS ---
  async getWorkflowSessions(filters?: { workflowId?: number; phone?: string; status?: string }) {
    const conditions: any[] = [];
    if (filters?.workflowId) conditions.push(eq(workflowSessions.workflowId, filters.workflowId));
    if (filters?.phone) conditions.push(eq(workflowSessions.phone, filters.phone));
    if (filters?.status) conditions.push(eq(workflowSessions.status, filters.status));
    let query = db.select().from(workflowSessions);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    return query.orderBy(desc(workflowSessions.startedAt)).limit(200);
  }

  async getActiveSessionForPhone(phone: string) {
    const [s] = await db.select().from(workflowSessions)
      .where(and(
        eq(workflowSessions.phone, phone),
        or(
          eq(workflowSessions.status, "active"),
          eq(workflowSessions.status, "waiting_reply"),
          eq(workflowSessions.status, "waiting_approval"),
        )
      ))
      .orderBy(desc(workflowSessions.startedAt))
      .limit(1);
    return s;
  }

  async cancelActiveSessionsForPhone(phone: string) {
    await db.update(workflowSessions)
      .set({ status: "cancelled", completedAt: new Date(), lastActivityAt: new Date() })
      .where(and(
        eq(workflowSessions.phone, phone),
        or(
          eq(workflowSessions.status, "active"),
          eq(workflowSessions.status, "waiting_reply"),
          eq(workflowSessions.status, "waiting_approval"),
        )
      ));
  }

  async getWorkflowSession(id: number) {
    const [s] = await db.select().from(workflowSessions).where(eq(workflowSessions.id, id));
    return s;
  }

  async createWorkflowSession(data: any) {
    const result = await db.insert(workflowSessions).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getWorkflowSession(insertId);
  }

  async updateWorkflowSession(id: number, updates: any) {
    await db.update(workflowSessions).set({ ...updates, lastActivityAt: new Date() }).where(eq(workflowSessions.id, id));
    return this.getWorkflowSession(id);
  }

  async deleteWorkflowSession(id: number) {
    await db.delete(workflowSessions).where(eq(workflowSessions.id, id));
  }

  // ========================
  // PRODUCTS
  // ========================
  async getProducts(filters?: { category?: string; isActive?: boolean }) {
    const conditions: any[] = [];
    if (filters?.category) conditions.push(eq(products.category, filters.category));
    if (filters?.isActive !== undefined) conditions.push(eq(products.isActive, filters.isActive));
    let query = db.select().from(products);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    return query.orderBy(desc(products.createdAt));
  }

  async getProduct(id: number) {
    const [p] = await db.select().from(products).where(eq(products.id, id));
    return p;
  }

  async createProduct(data: InsertProduct) {
    const result = await db.insert(products).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getProduct(insertId);
  }

  async updateProduct(id: number, updates: any) {
    const clean = cleanUpdates(updates);
    await db.update(products).set({ ...clean, updatedAt: new Date() }).where(eq(products.id, id));
    return this.getProduct(id);
  }

  async deleteProduct(id: number) {
    await db.delete(products).where(eq(products.id, id));
  }

  // ========================
  // ORDERS
  // ========================
  async getOrders(filters?: { phone?: string; status?: string; limit?: number }) {
    const conditions: any[] = [];
    if (filters?.phone) conditions.push(eq(orders.phone, filters.phone));
    if (filters?.status) conditions.push(eq(orders.status, filters.status));
    let query = db.select().from(orders);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    return query.orderBy(desc(orders.createdAt)).limit(filters?.limit || 200);
  }

  async getOrder(id: number) {
    const [o] = await db.select().from(orders).where(eq(orders.id, id));
    return o;
  }

  async getOrderByNumber(orderNumber: string) {
    const [o] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber));
    return o;
  }

  async createOrder(data: InsertOrder) {
    const result = await db.insert(orders).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getOrder(insertId);
  }

  async updateOrder(id: number, updates: any) {
    const clean = cleanUpdates(updates);
    await db.update(orders).set({ ...clean, updatedAt: new Date() }).where(eq(orders.id, id));
    return this.getOrder(id);
  }

  async deleteOrder(id: number) {
    await db.delete(orders).where(eq(orders.id, id));
  }

  async getOrderStats() {
    const [result] = await db.select({
      total: count(),
      pending: sql<number>`SUM(CASE WHEN ${orders.status} IN ('pending', 'awaiting_payment') THEN 1 ELSE 0 END)`,
      approved: sql<number>`SUM(CASE WHEN ${orders.status} = 'approved' THEN 1 ELSE 0 END)`,
      completed: sql<number>`SUM(CASE WHEN ${orders.status} = 'completed' THEN 1 ELSE 0 END)`,
      rejected: sql<number>`SUM(CASE WHEN ${orders.status} = 'rejected' THEN 1 ELSE 0 END)`,
    }).from(orders);
    return {
      total: result?.total || 0,
      pending: Number(result?.pending) || 0,
      approved: Number(result?.approved) || 0,
      completed: Number(result?.completed) || 0,
      rejected: Number(result?.rejected) || 0,
    };
  }

  // --- SEED ADMIN ---
  async seedAdmin() {
    // Never auto-seed default credentials — use scripts/bootstrap-admin.ts (or ALLOW_DEFAULT_ADMIN_SEED + DEFAULT_ADMIN_PASSWORD)
    if (process.env.ALLOW_DEFAULT_ADMIN_SEED !== "true") {
      return;
    }
    const existing = await this.getUserByUsername("admin");
    if (!existing) {
      const defaultPassword = process.env.DEFAULT_ADMIN_PASSWORD;
      if (!defaultPassword || defaultPassword === "admin123" || defaultPassword.length < 8) {
        console.error("❌ Refusing to seed admin: set a strong DEFAULT_ADMIN_PASSWORD (≥8, not admin123)");
        return;
      }
      await this.createUser({
        username: "admin",
        password: defaultPassword,
        displayName: "المدير العام",
        role: "super_admin",
        isActive: true,
      });
      console.log("✅ Default admin created from DEFAULT_ADMIN_PASSWORD");
    }
  }

  // --- SEED DEFAULTS ---
  async seedDefaults() {
    await this.seedAdmin();
    await this.getAiConfig();
    await this.getAntiSpamConfig();
    await this.getAutoReplySchedule();
    await this.getTelegramConfig();
    await this.getBotSettings();
    await this.seedRulesAndTemplates();
    try {
      const { saasService } = await import("./saas/service");
      await saasService.ensureSeeded();
    } catch (e) {
      console.error("[Storage] SaaS seed skipped:", e);
    }
  }

  /**
   * Seed sample keyword rules and templates if tables are empty
   */
  async seedRulesAndTemplates() {
    // Seed templates first (rules may reference them)
    const existingTemplates = await db.select({ id: templates.id }).from(templates).limit(1);
    if (existingTemplates.length === 0) {
      const sampleTemplates: InsertTemplate[] = [
        {
          name: "ترحيب",
          content: "أهلاً وسهلاً بك! 👋\nكيف يمكنني مساعدتك اليوم?",
          category: "welcome",
          isActive: true,
        },
        {
          name: "أوقات العمل",
          content: "🕐 أوقات العمل:\nالسبت - الخميس: 9 صباحاً - 6 مساءً\nالجمعة: عطلة رسمية\n\nسنرد على رسالتك في أقرب وقت!",
          category: "info",
          isActive: true,
        },
        {
          name: "شكراً",
          content: "شكراً لتواصلك معنا! 🙏\nنتمنى أن نكون قد ساعدناك.",
          category: "general",
          isActive: true,
        },
        {
          name: "الأسعار",
          content: "📋 للاطلاع على الأسعار والعروض الحالية:\nيرجى زيارة موقعنا أو التواصل مع فريق المبيعات.\n\nهل تريد أن نتواصل معك؟",
          category: "sales",
          isActive: true,
        },
        {
          name: "خارج الدوام",
          content: "⏰ عذراً، نحن حالياً خارج أوقات الدوام.\nسنرد على رسالتك عند عودتنا.\nشكراً لصبرك!",
          category: "auto_reply",
          isActive: true,
        },
        {
          name: "طلب الموقع",
          content: "📍 موقعنا:\nhttps://maps.google.com\n\nنتطلع لزيارتكم!",
          category: "info",
          isActive: true,
        },
      ];
      for (const t of sampleTemplates) {
        await db.insert(templates).values(t);
      }
      console.log(`✅ Seeded ${sampleTemplates.length} sample templates`);
    }

    // Seed keyword rules
    const existingRules = await db.select({ id: keywordRules.id }).from(keywordRules).limit(1);
    if (existingRules.length === 0) {
      const sampleRules: InsertKeywordRule[] = [
        {
          name: "تحية / سلام",
          matchType: "contains",
          matchValue: "السلام عليكم,سلام,مرحبا,هلا,أهلا,هاي,hi,hello,hey",
          action: "reply_text",
          responseText: "وعليكم السلام! 👋\nأهلاً بك، كيف يمكنني مساعدتك؟",
          priority: 1,
          isActive: true,
          applyToGroups: true,
          applyToPrivate: true,
        },
        {
          name: "أوقات العمل",
          matchType: "contains",
          matchValue: "وقت العمل,ساعات العمل,أوقات الدوام,متى تفتحون,الدوام,وقت الدوام",
          action: "reply_text",
          responseText: "🕐 أوقات العمل:\nالسبت - الخميس: 9 صباحاً - 6 مساءً\nالجمعة: عطلة رسمية",
          priority: 2,
          isActive: true,
          applyToGroups: true,
          applyToPrivate: true,
        },
        {
          name: "الأسعار والعروض",
          matchType: "contains",
          matchValue: "سعر,أسعار,كم السعر,بكم,عرض,خصم,تخفيض,price",
          action: "reply_text",
          responseText: "📋 شكراً لاهتمامك!\nللاطلاع على أحدث الأسعار والعروض، يرجى التواصل مع فريق المبيعات.\n\nهل تريد أن نرسل لك قائمة الأسعار؟",
          priority: 3,
          isActive: true,
          applyToGroups: false,
          applyToPrivate: true,
        },
        {
          name: "الموقع / العنوان",
          matchType: "contains",
          matchValue: "العنوان,الموقع,وين مكانكم,فين,الفرع,كيف أوصلكم,location,address",
          action: "reply_text",
          responseText: "📍 موقعنا سهل الوصول!\nالعنوان: [عنوان المكان]\n\nرابط الخريطة: https://maps.google.com",
          priority: 4,
          isActive: true,
          applyToGroups: true,
          applyToPrivate: true,
        },
        {
          name: "شكر",
          matchType: "contains",
          matchValue: "شكراً,شكرا,مشكور,يعطيك العافية,thanks,thank you",
          action: "reply_text",
          responseText: "العفو! 🙏\nسعيدين بخدمتك. لا تتردد بالتواصل في أي وقت.",
          priority: 5,
          isActive: true,
          applyToGroups: true,
          applyToPrivate: true,
        },
        {
          name: "طلب مساعدة",
          matchType: "contains",
          matchValue: "مساعدة,help,محتاج,أحتاج,ساعدني,ساعدوني,مشكلة,عندي مشكلة",
          action: "reply_text",
          responseText: "بالتأكيد! 💪\nاشرح لنا مشكلتك وسنحاول مساعدتك بأسرع وقت.\nأو يمكنك الاتصال بنا مباشرة.",
          priority: 6,
          isActive: true,
          applyToGroups: false,
          applyToPrivate: true,
        },
        {
          name: "رابط مشبوه",
          matchType: "contains_link",
          matchValue: "http",
          action: "ignore",
          responseText: null,
          priority: 0,
          isActive: true,
          applyToGroups: true,
          applyToPrivate: false,
        },
        {
          name: "وداع",
          matchType: "contains",
          matchValue: "مع السلامة,باي,bye,سلام,الله يسلمك,في أمان الله",
          action: "reply_text",
          responseText: "مع السلامة! 👋\nسعدنا بتواصلك معنا. نتمنى لك يوماً سعيداً!",
          priority: 10,
          isActive: true,
          applyToGroups: true,
          applyToPrivate: true,
        },
      ];
      for (const r of sampleRules) {
        await db.insert(keywordRules).values(r);
      }
      console.log(`✅ Seeded ${sampleRules.length} sample keyword rules`);
    }
  }
}

export const storage = new DatabaseStorage();