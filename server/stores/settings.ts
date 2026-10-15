// Storage layer: audit log and configuration tables (AI, anti-spam, Telegram, bot, schedules).
import { db } from "../db";
import { auditLog, aiConfig, antiSpamConfig, whatsappSessions, telegramConfig, telegramForwardLog, scheduledMessages, autoReplySchedule, botSettings } from "@shared/schema";
import { eq, desc } from "drizzle-orm";
import { cleanUpdates } from "./helpers";
import { AutomationStore } from "./automation";

export class SettingsStore extends AutomationStore {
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
}
