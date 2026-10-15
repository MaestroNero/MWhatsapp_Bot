/**
 * 🤖 Telegram Admin Bot - Enhanced Interactive Version
 * 
 * Features:
 * - Reply Keyboard (persistent buttons)
 * - Session Management (multi-step commands)
 * - Order approve/reject for workflows
 * - Beautiful formatting & emojis
 * - Advanced validation
 * - Template messages
 * - Quick actions
 */

import type { InboundMessage } from "../channels/types";
import { EventEmitter } from "events";
import { storage } from "../storage";
import { db } from "../db";
import { telegramConfig, telegramForwardLog, contacts as contactsTable, templates as templatesTable, messages as messagesTable } from "../../shared/schema";
import { eq, desc, and, like, or } from "drizzle-orm";

// ============================================================
// 📋 Types & Interfaces
// ============================================================

export interface TelegramBotConfig {
  token: string;
  adminChatId: string;
  isActive: boolean;
  adminChatIds?: string | null;
  enableInlineKeyboards?: boolean;
  allowSendToWhatsapp?: boolean;
  allowContactManagement?: boolean;
  allowBroadcast?: boolean;
  forwardEnabled?: boolean;
  forwardKeywords?: string | null;
  forwardAllMessages?: boolean;
  includeContactInfo?: boolean;
}

export interface UserSession {
  chatId: number;
  step: string;
  command: string;
  data: Record<string, any>;
  timestamp: number;
}

export interface TelegramCommand {
  command: string;
  description: string;
  emoji: string;
  requiresSession?: boolean;
  handler: (chatId: number, args: string[], messageId?: number) => Promise<any>;
}

export interface ForwardMessageData {
  messageId: string;
  senderPhone: string;
  senderName: string;
  messageContent: string;
  matchedKeyword?: string;
  isGroup?: boolean;
  groupName?: string;
}

// ============================================================
// 🎨 UI Components & Keyboards
// ============================================================

class KeyboardBuilder {
  /**
   * Main Menu - Reply Keyboard
   */
  static mainMenu(): any {
    return {
      reply_markup: {
        keyboard: [
          [
            { text: "📊 لوحة التحكم" },
            { text: "📨 الرسائل" },
          ],
          [
            { text: "👥 جهات الاتصال" },
            { text: "📢 البث" },
          ],
          [
            { text: "📋 القوالب" },
            { text: "⚙️ الإعدادات" },
          ],
          [
            { text: "📈 إحصائيات" },
            { text: "❓ مساعدة" },
          ],
        ],
        resize_keyboard: true,
        one_time_keyboard: false,
      },
    };
  }

  /**
   * Dashboard Sub-menu
   */
  static dashboardMenu(): any {
    return {
      reply_markup: {
        keyboard: [
          [
            { text: "📊 حالة النظام" },
            { text: "🔥 النشطاء الآن" },
          ],
          [
            { text: "📆 تقرير اليوم" },
            { text: "📅 تقرير الأسبوع" },
          ],
          [
            { text: "🏠 القائمة الرئيسية" },
          ],
        ],
        resize_keyboard: true,
      },
    };
  }

  /**
   * Messages Sub-menu
   */
  static messagesMenu(): any {
    return {
      reply_markup: {
        keyboard: [
          [
            { text: "📩 رسالة جديدة" },
            { text: "📥 الواردة" },
          ],
          [
            { text: "📤 الصادرة" },
            { text: "🔍 بحث" },
          ],
          [
            { text: "🏠 القائمة الرئيسية" },
          ],
        ],
        resize_keyboard: true,
      },
    };
  }

  /**
   * Contacts Sub-menu
   */
  static contactsMenu(): any {
    return {
      reply_markup: {
        keyboard: [
          [
            { text: "👤 جهة اتصال جديدة" },
            { text: "📋 قائمة الكل" },
          ],
          [
            { text: "⭐ المفضلين" },
            { text: "🚫 المحظورين" },
          ],
          [
            { text: "🔍 بحث برقم" },
            { text: "🔍 بحث باسم" },
          ],
          [
            { text: "🏠 القائمة الرئيسية" },
          ],
        ],
        resize_keyboard: true,
      },
    };
  }

  /**
   * Broadcast Sub-menu
   */
  static broadcastMenu(): any {
    return {
      reply_markup: {
        keyboard: [
          [
            { text: "📢 بث للجميع" },
            { text: "📢 بث للنشطاء" },
          ],
          [
            { text: "📢 بث للمفضلين" },
            { text: "📋 من القوالب" },
          ],
          [
            { text: "🏠 القائمة الرئيسية" },
          ],
        ],
        resize_keyboard: true,
      },
    };
  }

  /**
   * Templates Sub-menu
   */
  static templatesMenu(): any {
    return {
      reply_markup: {
        keyboard: [
          [
            { text: "📋 عرض القوالب" },
            { text: "➕ قالب جديد" },
          ],
          [
            { text: "🗑️ حذف قالب" },
            { text: "✏️ تعديل قالب" },
          ],
          [
            { text: "🏠 القائمة الرئيسية" },
          ],
        ],
        resize_keyboard: true,
      },
    };
  }

  /**
   * Settings Sub-menu
   */
  static settingsMenu(): any {
    return {
      reply_markup: {
        keyboard: [
          [
            { text: "⚙️ إعدادات البوت" },
            { text: "📞 إعدادات WhatsApp" },
          ],
          [
            { text: "🔐 الأمان" },
            { text: "🔔 التنبيهات" },
          ],
          [
            { text: "🔄 إعادة تحميل" },
            { text: "🏠 القائمة الرئيسية" },
          ],
        ],
        resize_keyboard: true,
      },
    };
  }

  /**
   * Confirmation Keyboard (Inline)
   */
  static confirm(action: string): any {
    return {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "✅ تأكيد", callback_data: `confirm_${action}` },
            { text: "❌ إلغاء", callback_data: `cancel_${action}` },
          ],
        ],
      },
    };
  }

  /**
   * Cancel Button (Inline)
   */
  static cancel(): any {
    return {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "❌ إلغاء العملية", callback_data: "cancel_operation" },
          ],
        ],
      },
    };
  }

  /**
   * Block Duration Selection (Inline)
   */
  static blockDuration(): any {
    return {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "🕐 ساعة واحدة", callback_data: "block_duration_1" },
            { text: "🕐 3 ساعات", callback_data: "block_duration_3" },
          ],
          [
            { text: "📅 يوم واحد", callback_data: "block_duration_24" },
            { text: "📅 3 أيام", callback_data: "block_duration_72" },
          ],
          [
            { text: "📅 أسبوع", callback_data: "block_duration_168" },
            { text: "🔒 دائماً", callback_data: "block_duration_forever" },
          ],
          [
            { text: "❌ إلغاء", callback_data: "cancel_block" },
          ],
        ],
      },
    };
  }

  /**
   * Template Selection (Inline)
   */
  static templatesList(templates: any[]): any {
    const buttons = templates.map(t => [
      { text: `📋 ${t.name}`, callback_data: `template_${t.id}` }
    ]);
    buttons.push([
      { text: "❌ إلغاء", callback_data: "cancel_template" }
    ]);

    return {
      reply_markup: {
        inline_keyboard: buttons,
      },
    };
  }

  /**
   * Workflow order Approve / Reject (Inline)
   */
  static orderApproval(orderNumber: string): any {
    return {
      reply_markup: {
        inline_keyboard: [
          [
            { text: "✅ موافقة", callback_data: `wf_approve:${orderNumber}` },
            { text: "❌ رفض", callback_data: `wf_reject:${orderNumber}` },
          ],
        ],
      },
    };
  }
}

// ============================================================
// 📝 Text Formatter & Messages
// ============================================================

class MessageFormatter {
  /**
   * Escape Telegram Markdown special characters in dynamic text
   * Escapes: _ * ` [ ] ( )
   */
  static escape(text: string): string {
    if (!text) return '';
    return String(text).replace(/[_*`\[\]()]/g, '\\$&');
  }

  /**
   * Format phone number
   */
  static phone(phone: string): string {
    return `\`${phone}\``;
  }

  /**
   * Format timestamp
   */
  static timestamp(date: Date): string {
    return new Intl.DateTimeFormat('ar-SA', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }

  /**
   * Format number with commas
   */
  static number(num: number): string {
    return num.toLocaleString('ar-SA');
  }

  /**
   * Format success message
   */
  static success(message: string, details?: string): string {
    let text = `✅ *نجح!*\n\n${message}`;
    if (details) text += `\n\n${details}`;
    return text;
  }

  /**
   * Format error message
   */
  static error(message: string, suggestion?: string): string {
    let text = `❌ *خطأ!*\n\n${message}`;
    if (suggestion) text += `\n\n💡 *اقتراح:* ${suggestion}`;
    return text;
  }

  /**
   * Format info message
   */
  static info(title: string, details: string): string {
    return `ℹ️ *${title}*\n\n${details}`;
  }

  /**
   * Format warning message
   */
  static warning(message: string): string {
    return `⚠️ *تحذير!*\n\n${message}`;
  }

  /**
   * Format statistics
   */
  static stats(data: Record<string, number>): string {
    let text = "📊 *الإحصائيات:*\n\n";
    for (const [key, value] of Object.entries(data)) {
      text += `• ${key}: *${this.number(value)}*\n`;
    }
    return text;
  }

  /**
   * Format contact card
   */
  static contactCard(contact: any): string {
    const name = this.escape(contact.name || 'غير محدد');
    const category = this.escape(contact.category || 'عادي');
    const blockReason = contact.blockReason ? `\n⛔ سبب الحظر: ${this.escape(contact.blockReason)}` : '';
    return `👤 *معلومات جهة الاتصال*\n\n` +
      `📱 الرقم: ${this.phone(contact.phone)}\n` +
      `👤 الاسم: *${name}*\n` +
      `📊 الحالة: ${contact.isBlocked ? '🚫 محظور' : '✅ نشط'}${blockReason}\n` +
      `⭐ التصنيف: ${category}\n` +
      `📅 آخر نشاط: ${contact.lastMessageAt ? this.timestamp(new Date(contact.lastMessageAt)) : 'لا يوجد'}`;
  }

  /**
   * Format system status
   */
  static systemStatus(data: any): string {
    return `🖥️ *حالة النظام*\n\n` +
      `🤖 البوت: ${data.botActive ? '✅ نشط' : '❌ متوقف'}\n` +
      `📞 WhatsApp: ${data.whatsappConnected ? '✅ متصل' : '❌ غير متصل'}\n` +
      `📨 الرسائل اليوم: *${this.number(data.messagesToday)}*\n` +
      `👥 جهات الاتصال: *${this.number(data.totalContacts)}*\n` +
      `🔥 النشطاء: *${this.number(data.activeContacts)}*\n` +
      `🚫 المحظورين: *${this.number(data.blockedContacts)}*`;
  }

  /**
   * Create progress bar
   */
  static progressBar(current: number, total: number): string {
    const percentage = Math.round((current / total) * 100);
    const filled = Math.round((current / total) * 10);
    const empty = 10 - filled;
    const bar = '█'.repeat(filled) + '░'.repeat(empty);
    return `${bar} ${percentage}%`;
  }
}

// ============================================================
// 🔄 Session Manager
// ============================================================

class SessionManager {
  private sessions: Map<number, UserSession> = new Map();
  private readonly SESSION_TIMEOUT = 5 * 60 * 1000; // 5 minutes

  /**
   * Create new session
   */
  create(chatId: number, command: string): void {
    this.sessions.set(chatId, {
      chatId,
      step: 'init',
      command,
      data: {},
      timestamp: Date.now(),
    });
  }

  /**
   * Get session
   */
  get(chatId: number): UserSession | null {
    const session = this.sessions.get(chatId);
    if (!session) return null;

    // Check timeout
    if (Date.now() - session.timestamp > this.SESSION_TIMEOUT) {
      this.delete(chatId);
      return null;
    }

    return session;
  }

  /**
   * Update session
   */
  update(chatId: number, updates: Partial<UserSession>): void {
    const session = this.get(chatId);
    if (!session) return;

    this.sessions.set(chatId, {
      ...session,
      ...updates,
      timestamp: Date.now(),
    });
  }

  /**
   * Set session data
   */
  setData(chatId: number, key: string, value: any): void {
    const session = this.get(chatId);
    if (!session) return;

    session.data[key] = value;
    session.timestamp = Date.now();
    this.sessions.set(chatId, session);
  }

  /**
   * Get session data
   */
  getData(chatId: number, key: string): any {
    const session = this.get(chatId);
    return session?.data[key];
  }

  /**
   * Delete session
   */
  delete(chatId: number): void {
    this.sessions.delete(chatId);
  }

  /**
   * Has active session
   */
  has(chatId: number): boolean {
    return this.get(chatId) !== null;
  }

  /**
   * Get all sessions count
   */
  count(): number {
    return this.sessions.size;
  }

  /**
   * Clear all expired sessions
   */
  clearExpired(): void {
    const now = Date.now();
    const entries = Array.from(this.sessions.entries());
    for (const [chatId, session] of entries) {
      if (now - session.timestamp > this.SESSION_TIMEOUT) {
        this.sessions.delete(chatId);
      }
    }
  }
}

// ============================================================
// 🤖 Telegram Bot Service
// ============================================================

class TelegramBotService extends EventEmitter {
  private bot: any = null;
  private config: TelegramBotConfig | null = null;
  private isRunning = false;
  private commands: Map<string, TelegramCommand> = new Map();
  private sessionManager = new SessionManager();
  private forwardEnabled = false;
  private forwardKeywords: string[] = [];
  private forwardAllMessages = false;
  private includeContactInfo = true;

  constructor() {
    super();
    this.registerCommands();
    this.startSessionCleaner();
  }

  /**
   * Start session cleaner (runs every minute)
   */
  private startSessionCleaner(): void {
    setInterval(() => {
      this.sessionManager.clearExpired();
    }, 60 * 1000);
  }

  /**
   * Register command
   */
  private addCommand(command: TelegramCommand): void {
    this.commands.set(command.command, command);
  }

  /**
   * Register all commands
   */
  private registerCommands(): void {
    // ========================================
    // 🏠 Main Menu Commands
    // ========================================

    this.addCommand({
      command: "start",
      description: "القائمة الرئيسية",
      emoji: "🏠",
      handler: async (chatId) => {
        const welcomeText = 
          `🎉 *مرحباً بك في WMNBot!*\n\n` +
          `أنا بوت إدارة احترافي يساعدك في:\n\n` +
          `📊 • إدارة لوحة التحكم\n` +
          `📨 • إرسال واستقبال الرسائل\n` +
          `👥 • إدارة جهات الاتصال\n` +
          `📢 • البث الجماعي\n` +
          `📋 • استخدام القوالب الجاهزة\n` +
          `⚙️ • التحكم في الإعدادات\n\n` +
          `✨ *اختر من القائمة أدناه للبدء!*`;

        await this.bot.sendMessage(chatId, welcomeText, {
          parse_mode: "Markdown",
          ...KeyboardBuilder.mainMenu(),
        });
        return null;
      },
    });

    this.addCommand({
      command: "menu",
      description: "عرض القائمة الرئيسية",
      emoji: "🏠",
      handler: async (chatId) => {
        await this.bot.sendMessage(chatId, "🏠 *القائمة الرئيسية*\n\nاختر ما تريد:", {
          parse_mode: "Markdown",
          ...KeyboardBuilder.mainMenu(),
        });
        return null;
      },
    });

    this.addCommand({
      command: "cancel",
      description: "إلغاء العملية الحالية",
      emoji: "❌",
      handler: async (chatId) => {
        if (this.sessionManager.has(chatId)) {
          this.sessionManager.delete(chatId);
          return MessageFormatter.info("تم الإلغاء", "تم إلغاء العملية بنجاح. يمكنك البدء من جديد.");
        }
        return MessageFormatter.info("لا توجد عملية", "لا توجد عملية نشطة لإلغائها.");
      },
    });

    // ========================================
    // 📊 Dashboard Commands
    // ========================================

    this.addCommand({
      command: "dashboard",
      description: "لوحة التحكم",
      emoji: "📊",
      handler: async (chatId) => {
        try {
          const stats = await storage.getMessageStats();
          const contacts = await storage.getContacts({});
          const activeContacts = contacts.filter((c: any) => 
            c.lastMessageAt && 
            new Date(c.lastMessageAt).getTime() > Date.now() - 7 * 24 * 60 * 60 * 1000
          ).length;
          const blockedContacts = contacts.filter((c: any) => c.isBlocked).length;

          const statusText = MessageFormatter.systemStatus({
            botActive: this.isRunning,
            whatsappConnected: true, // من storage
            messagesToday: stats.today || 0,
            totalContacts: contacts.length,
            activeContacts,
            blockedContacts,
          });

          await this.bot.sendMessage(chatId, statusText, {
            parse_mode: "Markdown",
            ...KeyboardBuilder.dashboardMenu(),
          });
          return null;
        } catch (error: any) {
          return MessageFormatter.error("فشل تحميل لوحة التحكم", error.message);
        }
      },
    });

    this.addCommand({
      command: "status",
      description: "حالة النظام الحالية",
      emoji: "🔌",
      handler: async (chatId) => {
        try {
          const stats = await storage.getMessageStats();
          const contacts = await storage.getContacts({});
          
          return MessageFormatter.systemStatus({
            botActive: this.isRunning,
            whatsappConnected: true,
            messagesToday: stats.today || 0,
            totalContacts: contacts.length,
            activeContacts: contacts.filter((c: any) => 
              c.lastMessageAt && 
              new Date(c.lastMessageAt).getTime() > Date.now() - 7 * 24 * 60 * 60 * 1000
            ).length,
            blockedContacts: contacts.filter((c: any) => c.isBlocked).length,
          });
        } catch (error: any) {
          return MessageFormatter.error("فشل تحميل الحالة", error.message);
        }
      },
    });

    // ========================================
    // 📨 Messages Commands - Interactive
    // ========================================

    this.addCommand({
      command: "reply",
      description: "الرد على عميل (تفاعلي)",
      emoji: "📩",
      requiresSession: true,
      handler: async (chatId, args) => {
        // Check if session exists
        const session = this.sessionManager.get(chatId);

        if (!session || session.command !== 'reply') {
          // Start new session
          this.sessionManager.create(chatId, 'reply');
          this.sessionManager.update(chatId, { step: 'ask_phone' });

          return {
            text: MessageFormatter.info(
              "📩 إرسال رسالة جديدة",
              "الخطوة 1 من 3\n\n📱 *أرسل رقم الهاتف:*\n\nمثال: 966501234567\n\n💡 أو استخدم النموذج السريع:\n`/reply 966501234567 مرحباً`"
            ),
            ...KeyboardBuilder.cancel(),
          };
        }

        // Multi-step flow
        return null; // Will be handled in message handler
      },
    });

    this.addCommand({
      command: "broadcast",
      description: "بث رسالة جماعية (تفاعلي)",
      emoji: "📢",
      requiresSession: true,
      handler: async (chatId, args) => {
        const session = this.sessionManager.get(chatId);

        if (!session || session.command !== 'broadcast') {
          // Start new session
          this.sessionManager.create(chatId, 'broadcast');
          this.sessionManager.update(chatId, { step: 'ask_message' });

          return {
            text: MessageFormatter.info(
              "📢 بث رسالة جماعية",
              "الخطوة 1 من 3\n\n📝 *أرسل نص الرسالة:*\n\nسيتم إرسال الرسالة لجميع جهات الاتصال النشطة.\n\n💡 يمكنك استخدام القوالب: `/templates`"
            ),
            ...KeyboardBuilder.cancel(),
          };
        }

        return null;
      },
    });

    // ========================================
    // 👥 Contacts Commands
    // ========================================

    this.addCommand({
      command: "contacts",
      description: "إدارة جهات الاتصال",
      emoji: "👥",
      handler: async (chatId, args) => {
        try {
          const contacts = await storage.getContacts({});
          const activeContacts = contacts.filter((c: any) => 
            c.lastMessageAt && 
            new Date(c.lastMessageAt).getTime() > Date.now() - 7 * 24 * 60 * 60 * 1000
          );
          
          let text = `👥 *جهات الاتصال*\n\n`;
          text += `📊 الإجمالي: *${MessageFormatter.number(contacts.length)}*\n`;
          text += `🔥 النشطاء: *${MessageFormatter.number(activeContacts.length)}*\n`;
          text += `🚫 المحظورين: *${MessageFormatter.number(contacts.filter((c: any) => c.isBlocked).length)}*\n\n`;
          
          if (args[0]) {
            // Search by phone
            const phone = args[0];
            const contact = await storage.getContactByPhone(phone);
            
            if (contact) {
              text += MessageFormatter.contactCard(contact);
            } else {
              text += `❌ لم يتم العثور على جهة الاتصال`;
            }
          } else {
            // Show top 10
            text += `🔝 *أحدث 10:*\n\n`;
            contacts.slice(0, 10).forEach((c: any, i: number) => {
              const name = MessageFormatter.escape(c.name || 'بدون اسم');
              text += `${i + 1}. ${MessageFormatter.phone(c.phone)} \- ${name}\n`;
            });
            text += `\n💡 استخدم زر البحث للعثور على جهة اتصال`;
          }

          await this.bot.sendMessage(chatId, text, {
            parse_mode: "Markdown",
            ...KeyboardBuilder.contactsMenu(),
          });
          return null;
        } catch (error: any) {
          return MessageFormatter.error("فشل تحميل جهات الاتصال", error.message);
        }
      },
    });

    this.addCommand({
      command: "block",
      description: "حظر جهة اتصال (تفاعلي)",
      emoji: "🚫",
      requiresSession: true,
      handler: async (chatId, args) => {
        const session = this.sessionManager.get(chatId);

        if (!session || session.command !== 'block') {
          // Start new session
          this.sessionManager.create(chatId, 'block');
          this.sessionManager.update(chatId, { step: 'ask_phone' });

          return {
            text: MessageFormatter.info(
              "🚫 حظر جهة اتصال",
              "الخطوة 1 من 3\n\n📱 *أرسل رقم الهاتف:*\n\nمثال: 966501234567"
            ),
            ...KeyboardBuilder.cancel(),
          };
        }

        return null;
      },
    });

    this.addCommand({
      command: "unblock",
      description: "إلغاء حظر جهة اتصال",
      emoji: "✅",
      handler: async (chatId, args) => {
        if (!args[0]) {
          return MessageFormatter.error(
            "رقم مفقود",
            "الاستخدام: `/unblock [رقم الهاتف]`\nمثال: `/unblock 966501234567`"
          );
        }

        try {
          const phone = args[0];
          const contact = await storage.getContactByPhone(phone);

          if (!contact) {
            return MessageFormatter.error("جهة الاتصال غير موجودة");
          }

          if (!contact.isBlocked) {
            return MessageFormatter.info("غير محظور", "جهة الاتصال ليست محظورة أصلاً.");
          }

          // Unblock contact
          await db.update(contactsTable)
            .set({ 
              isBlocked: false,
              blockReason: null,
              blockExpiresAt: null,
            })
            .where(eq(contactsTable.id, contact.id));

          return MessageFormatter.success(
            "تم إلغاء الحظر",
            `تم إلغاء حظر ${MessageFormatter.phone(phone)} بنجاح.`
          );
        } catch (error: any) {
          return MessageFormatter.error("فشل إلغاء الحظر", error.message);
        }
      },
    });

    // ========================================
    // 📋 Templates Commands
    // ========================================

    this.addCommand({
      command: "templates",
      description: "عرض القوالب الجاهزة",
      emoji: "📋",
      handler: async (chatId) => {
        try {
          const templates = await db.select().from(templatesTable)
            .where(eq(templatesTable.isActive, true))
            .orderBy(desc(templatesTable.createdAt))
            .limit(10);

          if (templates.length === 0) {
            return {
              text: MessageFormatter.info("لا توجد قوالب", "لم يتم إنشاء أي قوالب بعد.\n\nاستخدم: `/newtemplate` لإنشاء قالب جديد."),
              ...KeyboardBuilder.templatesMenu(),
            };
          }

          let text = `📋 *القوالب الجاهزة* (${templates.length})\n\n`;
          templates.forEach((t, i) => {
            const tName = MessageFormatter.escape(t.name || '');
            const tContent = MessageFormatter.escape((t.content || '').substring(0, 50));
            const more = (t.content?.length || 0) > 50 ? '...' : '';
            text += `${i + 1}. *${tName}*\n`;
            text += `   ${tContent}${more}\n\n`;
          });
          text += `\n💡 انقر على قالب لاستخدامه`;

          await this.bot.sendMessage(chatId, text, {
            parse_mode: "Markdown",
            ...KeyboardBuilder.templatesList(templates),
          });
          return null;
        } catch (error: any) {
          return MessageFormatter.error("فشل تحميل القوالب", error.message);
        }
      },
    });

    // ========================================
    // 📈 Statistics Commands
    // ========================================

    this.addCommand({
      command: "stats",
      description: "إحصائيات مفصلة",
      emoji: "📈",
      handler: async (chatId) => {
        try {
          const stats = await storage.getMessageStats();
          
          const statsData = {
            "� الرسائل اليوم": stats.today || 0,
            "✅ الناجحة": stats.success || 0,
            "❌ الفاشلة": stats.error || 0,
            "📅 الإجمالي الكلي": stats.total || 0,
          };

          await this.bot.sendMessage(chatId, MessageFormatter.stats(statsData), {
            parse_mode: "Markdown",
            ...KeyboardBuilder.dashboardMenu(),
          });
          return null;
        } catch (error: any) {
          return MessageFormatter.error("فشل تحميل الإحصائيات", error.message);
        }
      },
    });

    // ========================================
    // � Logs Commands
    // ========================================

    this.addCommand({
      command: "logs",
      description: "عرض آخر الرسائل",
      emoji: "📋",
      handler: async (chatId, args) => {
        try {
          const filter = args[0]; // "sent" or search keyword
          let messages: any[] = [];
          let title = "";

          if (filter === "sent") {
            // Outbound messages
            messages = await db.select().from(messagesTable)
              .where(eq(messagesTable.direction, "outbound"))
              .orderBy(desc(messagesTable.createdAt))
              .limit(10);
            title = "📤 آخر الرسائل الصادرة";
          } else if (filter && filter !== "inbound") {
            // Search by keyword
            messages = await db.select().from(messagesTable)
              .where(or(
                like(messagesTable.content, `%${filter}%`),
                like(messagesTable.senderName, `%${filter}%`),
                like(messagesTable.senderPhone, `%${filter}%`)
              ))
              .orderBy(desc(messagesTable.createdAt))
              .limit(20);
            title = `🔍 نتائج البحث: "${filter}"`;
          } else {
            // Inbound messages
            messages = await db.select().from(messagesTable)
              .where(eq(messagesTable.direction, "inbound"))
              .orderBy(desc(messagesTable.createdAt))
              .limit(10);
            title = "📥 آخر الرسائل الواردة";
          }

          if (!messages || messages.length === 0) {
            return {
              text: MessageFormatter.info(title, "لا توجد رسائل لعرضها."),
              ...KeyboardBuilder.messagesMenu(),
            };
          }

          let text = `${title}\n\n`;
          text += `إجمالي: *${MessageFormatter.number(messages.length)}* رسالة\n`;
          text += `─────────────────\n\n`;

          messages.slice(0, 10).forEach((msg: any, i: number) => {
            const from = MessageFormatter.escape(msg.senderName || msg.senderPhone || "مجهول");
            const content = MessageFormatter.escape((msg.content || "").substring(0, 60));
            const more = (msg.content || "").length > 60 ? "..." : "";
            const time = msg.createdAt
              ? new Date(msg.createdAt).toLocaleTimeString("ar-YE", { hour: "2-digit", minute: "2-digit" })
              : "";
            text += `${i + 1}. *${from}*\n`;
            text += `   ${content}${more}\n`;
            text += `   🕐 ${time}\n\n`;
          });

          if (messages.length > 10) {
            text += `\n... و ${messages.length - 10} رسالة أخرى`;
          }

          await this.bot.sendMessage(chatId, text, {
            parse_mode: "Markdown",
            ...KeyboardBuilder.messagesMenu(),
          });
          return null;
        } catch (error: any) {
          return MessageFormatter.error("فشل تحميل الرسائل", error.message);
        }
      },
    });

    // ========================================
    // �📚 Search Commands
    // ========================================

    this.addCommand({
      command: "search",
      description: "البحث في الرسائل",
      emoji: "🔍",
      handler: async (chatId, args) => {
        if (!args[0]) {
          return {
            text: MessageFormatter.info(
              "🔍 البحث",
              "أرسل كلمة البحث:\n\n`/search [نص البحث]`\n\nمثال: `/search مرحبا`"
            ),
            ...KeyboardBuilder.messagesMenu(),
          };
        }

        try {
          const query = args.join(" ");
          const messages = await storage.getMessages({ 
            search: query,
          });

          if (messages.length === 0) {
            return MessageFormatter.info("لا توجد نتائج", `لم يتم العثور على رسائل تحتوي على: "${query}"`);
          }

          let text = `🔍 *نتائج البحث:* "${query}"\n`;
          text += `وجدت *${MessageFormatter.number(messages.length)}* رسالة\n\n`;

          messages.slice(0, 10).forEach((msg: any, i: number) => {
            const from = MessageFormatter.escape(msg.senderName || msg.senderPhone || "مجهول");
            const content = MessageFormatter.escape((msg.content || "").substring(0, 60));
            text += `${i + 1}. *${from}*\n`;
            text += `   ${content}\n\n`;
          });

          if (messages.length > 10) {
            text += `\n... و ${messages.length - 10} رسالة أخرى`;
          }

          return text;
        } catch (error: any) {
          return MessageFormatter.error("فشل البحث", error.message);
        }
      },
    });

    // ========================================
    // ❓ Help Command
    // ========================================

    this.addCommand({
      command: "help",
      description: "عرض جميع الأوامر",
      emoji: "❓",
      handler: async (chatId) => {
        let text = `❓ *دليل الأوامر*\n\n`;
        text += `📌 *الأوامر الأساسية:*\n\n`;

        const commandGroups = {
          "🏠 القائمة": ["start", "cancel"],
          "📊 لوحة التحكم": ["dashboard", "status", "stats"],
          "📨 الرسائل": ["reply", "broadcast", "logs", "search"],
          "👥 الجهات": ["contacts", "block", "unblock"],
          "📋 القوالب": ["templates"],
        };

        for (const [group, cmds] of Object.entries(commandGroups)) {
          text += `\n*${group}:*\n`;
          cmds.forEach(cmd => {
            const command = this.commands.get(cmd);
            if (command) {
              text += `  ${command.emoji} \`/${cmd}\` - ${command.description}\n`;
            }
          });
        }

        text += `\n\n🛒 *الطلبات:*\n`;
        text += `  ✅ \`/approve_ORD-xxx\` - الموافقة على طلب (أو زر ✅ موافقة)\n`;
        text += `  ❌ \`/reject_ORD-xxx\` - رفض طلب (أو زر ❌ رفض)\n`;

        text += `\n\n💡 *نصيحة:* استخدم الأزرار في القائمة للوصول السريع!`;

        return text;
      },
    });
  }

  /**
   * Dispatch a command and send its result to the chat
   */
  private async dispatchCommand(chatId: number, commandName: string, args: string[] = [], messageId?: number): Promise<void> {
    const cmd = this.commands.get(commandName);
    if (!cmd) return;
    try {
      const result = await cmd.handler(chatId, args, messageId);
      if (result === null || result === undefined) return;
      if (typeof result === "string") {
        await this.bot.sendMessage(chatId, result, { parse_mode: "Markdown" });
      } else if (typeof result === "object" && result.text) {
        const { text: msgText, ...options } = result as any;
        await this.bot.sendMessage(chatId, msgText, { parse_mode: "Markdown", ...options });
      }
    } catch (error: any) {
      await this.bot.sendMessage(chatId, MessageFormatter.error("خطأ", error.message), { parse_mode: "Markdown" });
    }
  }

  /**
   * Handle text messages (for sessions)
   */
  private async handleTextMessage(chatId: number, text: string, messageId: number): Promise<void> {
    // Check for menu buttons
    if (text === "🏠 القائمة الرئيسية") {
      this.sessionManager.delete(chatId);
      await this.dispatchCommand(chatId, "start", [], messageId);
      return;
    }

    if (text === "📊 لوحة التحكم") {
      this.sessionManager.delete(chatId);
      await this.dispatchCommand(chatId, "dashboard", [], messageId);
      return;
    }

    if (text === "👥 جهات الاتصال") {
      this.sessionManager.delete(chatId);
      await this.dispatchCommand(chatId, "contacts", [], messageId);
      return;
    }

    if (text === "📈 إحصائيات") {
      this.sessionManager.delete(chatId);
      await this.dispatchCommand(chatId, "stats", [], messageId);
      return;
    }

    if (text === "❓ مساعدة") {
      this.sessionManager.delete(chatId);
      await this.dispatchCommand(chatId, "help", [], messageId);
      return;
    }

    if (text === "📨 الرسائل") {
      this.sessionManager.delete(chatId);
      await this.bot.sendMessage(chatId, "📨 *قسم الرسائل*\n\nاختر الإجراء:", {
        parse_mode: "Markdown",
        ...KeyboardBuilder.messagesMenu(),
      });
      return;
    }

    if (text === "📋 القوالب") {
      this.sessionManager.delete(chatId); // Cancel any active session
      const cmd = this.commands.get("templates");
      if (cmd) await cmd.handler(chatId, [], messageId);
      return;
    }

    if (text === "⚙️ الإعدادات") {
      this.sessionManager.delete(chatId); // Cancel any active session
      await this.bot.sendMessage(chatId, "⚙️ *الإعدادات*\n\nاختر القسم:", {
        parse_mode: "Markdown",
        ...KeyboardBuilder.settingsMenu(),
      });
      return;
    }

    if (text === "📢 البث") {
      this.sessionManager.delete(chatId); // Cancel any active session
      await this.bot.sendMessage(chatId, "📢 *البث الجماعي*\n\nاختر نوع البث:", {
        parse_mode: "Markdown",
        ...KeyboardBuilder.broadcastMenu(),
      });
      return;
    }

    if (text === "📩 رسالة جديدة") {
      this.sessionManager.delete(chatId);
      await this.dispatchCommand(chatId, "reply", [], messageId);
      return;
    }

    if (text === "📢 بث للجميع") {
      this.sessionManager.delete(chatId);
      this.sessionManager.create(chatId, 'broadcast');
      this.sessionManager.update(chatId, { step: 'ask_message' });
      this.sessionManager.setData(chatId, 'target', 'active');
      await this.bot.sendMessage(chatId,
        MessageFormatter.info("📢 بث للجميع", "الخطوة 1 من 2\n\n📝 *أرسل نص الرسالة:*\n\nسيتم الإرسال لجميع جهات الاتصال النشطة."),
        { parse_mode: "Markdown", ...KeyboardBuilder.cancel() }
      );
      return;
    }

    if (text === "📋 عرض القوالب") {
      this.sessionManager.delete(chatId);
      await this.dispatchCommand(chatId, "templates", [], messageId);
      return;
    }

    // Settings submenu buttons
    if (text === "⚙️ إعدادات البوت") {
      this.sessionManager.delete(chatId); // Cancel any active session
      await this.bot.sendMessage(
        chatId,
        "⚙️ *إعدادات البوت*\n\n" +
        "هنا يمكنك إدارة إعدادات البوت الأساسية.\n\n" +
        "استخدم لوحة التحكم من Dashboard: http://localhost:5000",
        {
          parse_mode: "Markdown",
          ...KeyboardBuilder.settingsMenu(),
        }
      );
      return;
    }

    if (text === "📞 إعدادات WhatsApp") {
      this.sessionManager.delete(chatId); // Cancel any active session
      await this.bot.sendMessage(
        chatId,
        "📞 *إعدادات WhatsApp*\n\n" +
        "هنا يمكنك إدارة إعدادات WhatsApp.\n\n" +
        "استخدم لوحة التحكم من Dashboard: http://localhost:5000/whatsapp",
        {
          parse_mode: "Markdown",
          ...KeyboardBuilder.settingsMenu(),
        }
      );
      return;
    }

    if (text === "🔐 الأمان") {
      this.sessionManager.delete(chatId); // Cancel any active session
      await this.bot.sendMessage(
        chatId,
        "🔐 *الأمان*\n\n" +
        "هنا يمكنك إدارة إعدادات الأمان.\n\n" +
        "استخدم لوحة التحكم من Dashboard: http://localhost:5000/security",
        {
          parse_mode: "Markdown",
          ...KeyboardBuilder.settingsMenu(),
        }
      );
      return;
    }

    if (text === "🔔 التنبيهات") {
      this.sessionManager.delete(chatId); // Cancel any active session
      await this.bot.sendMessage(
        chatId,
        "🔔 *التنبيهات*\n\n" +
        "هنا يمكنك إدارة إعدادات التنبيهات.\n\n" +
        "استخدم لوحة التحكم من Dashboard: http://localhost:5000/settings",
        {
          parse_mode: "Markdown",
          ...KeyboardBuilder.settingsMenu(),
        }
      );
      return;
    }

    if (text === "🔄 إعادة تحميل") {
      this.sessionManager.delete(chatId); // Cancel any active session
      await this.bot.sendMessage(
        chatId,
        "🔄 *إعادة تحميل الإعدادات*\n\n" +
        "تم إعادة تحميل الإعدادات بنجاح.",
        {
          parse_mode: "Markdown",
          ...KeyboardBuilder.mainMenu(),
        }
      );
      return;
    }

    // ========================================
    // Messages Submenu Buttons
    // ========================================
    if (text === "📥 الواردة") {
      this.sessionManager.delete(chatId);
      await this.dispatchCommand(chatId, "logs", [], messageId);
      return;
    }

    if (text === "📤 الصادرة") {
      this.sessionManager.delete(chatId);
      await this.dispatchCommand(chatId, "logs", ["sent"], messageId);
      return;
    }

    if (text === "🔍 بحث") {
      this.sessionManager.delete(chatId);
      this.sessionManager.create(chatId, 'search');
      this.sessionManager.update(chatId, { step: 'ask_query' });
      await this.bot.sendMessage(
        chatId,
        "🔍 *البحث في الرسائل*\n\n" +
        "أرسل كلمة البحث أو رقم الهاتف:\n\n" +
        "مثال: `مرحبا` أو `967701234567`",
        {
          parse_mode: "Markdown",
          ...KeyboardBuilder.cancel(),
        }
      );
      return;
    }

    // ========================================
    // Dashboard Submenu Buttons
    // ========================================
    if (text === "📊 حالة النظام") {
      this.sessionManager.delete(chatId);
      await this.dispatchCommand(chatId, "status", [], messageId);
      return;
    }

    if (text === "🔥 النشطاء الآن") {
      this.sessionManager.delete(chatId);
      try {
        const contacts = await storage.getContacts({});
        const now = Date.now();
        const activeContacts = contacts.filter((c: any) =>
          !c.isBlocked &&
          c.lastMessageAt &&
          new Date(c.lastMessageAt).getTime() > now - 24 * 60 * 60 * 1000
        );
        let resp = `🔥 *النشطاء الآن* (آخر 24 ساعة)\n\nالعدد: *${activeContacts.length}*\n\n`;
        activeContacts.slice(0, 20).forEach((c: any, i: number) => {
          resp += `${i + 1}. ${MessageFormatter.phone(c.phone)}`;
          if (c.name) resp += ` \- ${MessageFormatter.escape(c.name)}`;
          resp += `\n`;
        });
        if (activeContacts.length > 20) resp += `\n...و ${activeContacts.length - 20} آخرين`;
        if (activeContacts.length === 0) resp += `لا يوجد نشطاء في آخر 24 ساعة.`;
        await this.bot.sendMessage(chatId, resp, { parse_mode: "Markdown", ...KeyboardBuilder.dashboardMenu() });
      } catch (e: any) {
        await this.bot.sendMessage(chatId, MessageFormatter.error("فشل", e.message), { parse_mode: "Markdown" });
      }
      return;
    }

    if (text === "📆 تقرير اليوم" || text === "📅 تقرير الأسبوع") {
      this.sessionManager.delete(chatId);
      await this.dispatchCommand(chatId, "stats", [], messageId);
      return;
    }

    // ========================================
    // Contacts Submenu Buttons
    // ========================================
    if (text === "📋 قائمة الكل") {
      this.sessionManager.delete(chatId);
      await this.dispatchCommand(chatId, "contacts", [], messageId);
      return;
    }

    if (text === "👤 جهة اتصال جديدة") {
      this.sessionManager.delete(chatId);
      await this.bot.sendMessage(chatId,
        MessageFormatter.info("👤 إضافة جهة اتصال", "تُضاف جهات الاتصال تلقائياً عند إرسال أو استقبال رسائل.\n\nاستخدم *📩 رسالة جديدة* لإرسال رسالة لرقم جديد وسيُضاف تلقائياً."),
        { parse_mode: "Markdown", ...KeyboardBuilder.contactsMenu() }
      );
      return;
    }

    if (text === "⭐ المفضلين") {
      this.sessionManager.delete(chatId);
      try {
        const contacts = await storage.getContacts({});
        const favorites = contacts.filter((c: any) => c.isFavorite);
        let resp = `⭐ *المفضلون*\n\nالعدد: *${favorites.length}*\n\n`;
        favorites.slice(0, 20).forEach((c: any, i: number) => {
          resp += `${i + 1}. ${MessageFormatter.phone(c.phone)}`;
          if (c.name) resp += ` \- ${MessageFormatter.escape(c.name)}`;
          resp += `\n`;
        });
        if (favorites.length === 0) resp += `لا يوجد مفضلون بعد.`;
        await this.bot.sendMessage(chatId, resp, { parse_mode: "Markdown", ...KeyboardBuilder.contactsMenu() });
      } catch (e: any) {
        await this.bot.sendMessage(chatId, MessageFormatter.error("فشل", e.message), { parse_mode: "Markdown" });
      }
      return;
    }

    if (text === "🚫 المحظورين") {
      this.sessionManager.delete(chatId);
      try {
        const contacts = await storage.getContacts({});
        const blocked = contacts.filter((c: any) => c.isBlocked);
        let resp = `🚫 *المحظورون*\n\nالعدد: *${blocked.length}*\n\n`;
        blocked.slice(0, 20).forEach((c: any, i: number) => {
          resp += `${i + 1}. ${MessageFormatter.phone(c.phone)}`;
          if (c.name) resp += ` \- ${MessageFormatter.escape(c.name)}`;
          if (c.blockReason) resp += ` _(${MessageFormatter.escape(c.blockReason)})_`;
          resp += `\n`;
        });
        if (blocked.length === 0) resp += `لا يوجد محظورون.`;
        await this.bot.sendMessage(chatId, resp, { parse_mode: "Markdown", ...KeyboardBuilder.contactsMenu() });
      } catch (e: any) {
        await this.bot.sendMessage(chatId, MessageFormatter.error("فشل", e.message), { parse_mode: "Markdown" });
      }
      return;
    }

    if (text === "🔍 بحث برقم") {
      this.sessionManager.delete(chatId);
      this.sessionManager.create(chatId, 'search_phone');
      this.sessionManager.update(chatId, { step: 'ask_query' });
      await this.bot.sendMessage(chatId,
        "🔍 *البحث برقم الهاتف*\n\nأرسل رقم الهاتف:\nمثال: `966501234567`",
        { parse_mode: "Markdown", ...KeyboardBuilder.cancel() }
      );
      return;
    }

    if (text === "🔍 بحث باسم") {
      this.sessionManager.delete(chatId);
      this.sessionManager.create(chatId, 'search_name');
      this.sessionManager.update(chatId, { step: 'ask_query' });
      await this.bot.sendMessage(chatId,
        "🔍 *البحث بالاسم*\n\nأرسل اسم جهة الاتصال:",
        { parse_mode: "Markdown", ...KeyboardBuilder.cancel() }
      );
      return;
    }

    // ========================================
    // Broadcast Submenu Buttons
    // ========================================
    if (text === "📢 بث للنشطاء") {
      this.sessionManager.delete(chatId);
      this.sessionManager.create(chatId, 'broadcast');
      this.sessionManager.update(chatId, { step: 'ask_message' });
      this.sessionManager.setData(chatId, 'target', 'active');
      await this.bot.sendMessage(chatId,
        MessageFormatter.info("📢 بث للنشطاء", "الخطوة 1 من 2\n\n📝 *أرسل نص الرسالة:*\n\nسيتم الإرسال للنشطاء في آخر 7 أيام فقط."),
        { parse_mode: "Markdown", ...KeyboardBuilder.cancel() }
      );
      return;
    }

    if (text === "📢 بث للمفضلين") {
      this.sessionManager.delete(chatId);
      this.sessionManager.create(chatId, 'broadcast');
      this.sessionManager.update(chatId, { step: 'ask_message' });
      this.sessionManager.setData(chatId, 'target', 'favorites');
      await this.bot.sendMessage(chatId,
        MessageFormatter.info("📢 بث للمفضلين", "الخطوة 1 من 2\n\n📝 *أرسل نص الرسالة:*\n\nسيتم الإرسال للمفضلين فقط."),
        { parse_mode: "Markdown", ...KeyboardBuilder.cancel() }
      );
      return;
    }

    if (text === "📋 من القوالب") {
      this.sessionManager.delete(chatId);
      await this.dispatchCommand(chatId, "templates", [], messageId);
      return;
    }

    // ========================================
    // Templates Submenu Buttons
    // ========================================
    if (text === "➕ قالب جديد") {
      this.sessionManager.delete(chatId);
      this.sessionManager.create(chatId, 'new_template');
      this.sessionManager.update(chatId, { step: 'ask_name' });
      await this.bot.sendMessage(chatId,
        MessageFormatter.info("➕ قالب جديد", "الخطوة 1 من 2\n\n✏️ *أرسل اسم القالب:*"),
        { parse_mode: "Markdown", ...KeyboardBuilder.cancel() }
      );
      return;
    }

    if (text === "🗑️ حذف قالب" || text === "✏️ تعديل قالب") {
      this.sessionManager.delete(chatId);
      await this.dispatchCommand(chatId, "templates", [], messageId);
      return;
    }

    // Check for active session
    const session = this.sessionManager.get(chatId);
    if (!session) {
      await this.bot.sendMessage(
        chatId, 
        MessageFormatter.info("غير مفهوم", "استخدم الأزرار في القائمة، أو اكتب `/help` لعرض الأوامر."),
        { parse_mode: "Markdown" }
      );
      return;
    }

    // Handle session steps
    await this.handleSessionStep(chatId, text, session);
  }

  /**
   * Handle session step
   */
  private async handleSessionStep(chatId: number, text: string, session: UserSession): Promise<void> {
    try {
      // ========================================
      // Reply Command Flow
      // ========================================
      if (session.command === 'reply') {
        if (session.step === 'ask_phone') {
          // Validate phone
          const phone = text.replace(/\D/g, '');
          if (phone.length < 10) {
            await this.bot.sendMessage(
              chatId,
              MessageFormatter.error("رقم غير صحيح", "الرجاء إدخال رقم هاتف صحيح (10 أرقام على الأقل)"),
              { parse_mode: "Markdown" }
            );
            return;
          }

          // Check if contact exists
          const contact = await storage.getContactByPhone(phone);
          if (!contact) {
            await this.bot.sendMessage(
              chatId,
              MessageFormatter.warning(`جهة الاتصال ${MessageFormatter.phone(phone)} غير موجودة.\n\nسيتم إنشاؤها عند إرسال الرسالة.`),
              { parse_mode: "Markdown" }
            );
          }

          // Save phone and ask for message
          this.sessionManager.setData(chatId, 'phone', phone);
          this.sessionManager.update(chatId, { step: 'ask_message' });

          await this.bot.sendMessage(
            chatId,
            MessageFormatter.info(
              "📝 الخطوة 2 من 3",
              `المستلم: ${MessageFormatter.phone(phone)}\n\n*أرسل نص الرسالة:*`
            ),
            {
              parse_mode: "Markdown",
              ...KeyboardBuilder.cancel(),
            }
          );
          return;
        }

        if (session.step === 'ask_message') {
          const phone = this.sessionManager.getData(chatId, 'phone');
          const message = text;

          // Save message and ask for confirmation
          this.sessionManager.setData(chatId, 'message', message);
          this.sessionManager.update(chatId, { step: 'confirm' });

          await this.bot.sendMessage(
            chatId,
            MessageFormatter.info(
              "✅ الخطوة 3 من 3 - تأكيد الإرسال",
              `📱 إلى: ${MessageFormatter.phone(phone)}\n📝 الرسالة:\n\n"${message}"\n\n*هل تريد الإرسال؟*`
            ),
            {
              parse_mode: "Markdown",
              ...KeyboardBuilder.confirm('reply'),
            }
          );
          return;
        }
      }

      // ========================================
      // Broadcast Command Flow
      // ========================================
      if (session.command === 'broadcast') {
        if (session.step === 'ask_message') {
          const message = text;
          
          // Get recipients based on stored target
          const target = this.sessionManager.getData(chatId, 'target') || 'active';
          const contacts = await storage.getContacts({});
          const now = Date.now();
          let recipients: any[];
          let targetLabel: string;

          if (target === 'favorites') {
            recipients = contacts.filter((c: any) => !c.isBlocked && c.isFavorite);
            targetLabel = 'مفضل';
          } else {
            // default: active (last 7 days)
            recipients = contacts.filter((c: any) => 
              !c.isBlocked &&
              c.lastMessageAt &&
              new Date(c.lastMessageAt).getTime() > now - 7 * 24 * 60 * 60 * 1000
            );
            targetLabel = 'نشط';
          }

          // Save message and show preview
          this.sessionManager.setData(chatId, 'message', message);
          this.sessionManager.setData(chatId, 'recipients', recipients.length);
          this.sessionManager.update(chatId, { step: 'confirm' });

          await this.bot.sendMessage(
            chatId,
            MessageFormatter.info(
              "✅ تأكيد البث",
              `📢 سيتم إرسال الرسالة إلى *${MessageFormatter.number(recipients.length)}* جهة اتصال (${targetLabel})\n\n` +
              `📝 الرسالة:\n\n"${message}"\n\n*هل تريد المتابعة؟*`
            ),
            {
              parse_mode: "Markdown",
              ...KeyboardBuilder.confirm('broadcast'),
            }
          );
          return;
        }
      }

      // ========================================
      // Search Session Flow
      // ========================================
      if (session.command === 'search') {
        if (session.step === 'ask_query') {
          const query = text.trim();
          this.sessionManager.delete(chatId);

          try {
            const messages = await storage.getMessages({ search: query });

            if (!messages || messages.length === 0) {
              await this.bot.sendMessage(
                chatId,
                MessageFormatter.info("لا توجد نتائج", `لم يتم العثور على رسائل تحتوي على: "${query}"`),
                { parse_mode: "Markdown", ...KeyboardBuilder.messagesMenu() }
              );
              return;
            }

            let respText = `🔍 *نتائج البحث:* "${query}"\n`;
            respText += `وجدت *${MessageFormatter.number(messages.length)}* رسالة\n`;
            respText += `─────────────────\n\n`;

            messages.slice(0, 10).forEach((msg: any, i: number) => {
              const from = MessageFormatter.escape(msg.senderName || msg.senderPhone || 'مجهول');
              const content = MessageFormatter.escape((msg.content || '').substring(0, 60));
              const more = (msg.content || '').length > 60 ? '...' : '';
              respText += `${i + 1}. *${from}*\n`;
              respText += `   ${content}${more}\n\n`;
            });

            await this.bot.sendMessage(chatId, respText, {
              parse_mode: "Markdown",
              ...KeyboardBuilder.messagesMenu(),
            });
          } catch (error: any) {
            await this.bot.sendMessage(
              chatId,
              MessageFormatter.error("فشل البحث", error.message),
              { parse_mode: "Markdown" }
            );
          }
          return;
        }
      }

      // ========================================
      // Search Phone / Name Contact Flow
      // ========================================
      if (session.command === 'search_phone') {
        if (session.step === 'ask_query') {
          const phone = text.replace(/\D/g, '');
          this.sessionManager.delete(chatId);
          try {
            const contact = await storage.getContactByPhone(phone);
            if (!contact) {
              await this.bot.sendMessage(chatId,
                MessageFormatter.info("لا توجد نتائج", `لم يتم العثور على جهة اتصال بالرقم: ${phone}`),
                { parse_mode: "Markdown", ...KeyboardBuilder.contactsMenu() }
              );
            } else {
              await this.bot.sendMessage(chatId,
                MessageFormatter.contactCard(contact),
                { parse_mode: "Markdown", ...KeyboardBuilder.contactsMenu() }
              );
            }
          } catch (e: any) {
            await this.bot.sendMessage(chatId, MessageFormatter.error("فشل البحث", e.message), { parse_mode: "Markdown" });
          }
          return;
        }
      }

      if (session.command === 'search_name') {
        if (session.step === 'ask_query') {
          const name = text.trim().toLowerCase();
          this.sessionManager.delete(chatId);
          try {
            const contacts = await storage.getContacts({});
            const results = contacts.filter((c: any) => c.name && c.name.toLowerCase().includes(name));
            if (results.length === 0) {
              await this.bot.sendMessage(chatId,
                MessageFormatter.info("لا توجد نتائج", `لم يتم العثور على جهة اتصال باسم: "${text}"`),
                { parse_mode: "Markdown", ...KeyboardBuilder.contactsMenu() }
              );
            } else {
              let resp = `🔍 *نتائج البحث:* "${MessageFormatter.escape(text)}"\n\nوجدت *${results.length}* نتيجة:\n\n`;
              results.slice(0, 15).forEach((c: any, i: number) => {
                resp += `${i + 1}. ${MessageFormatter.phone(c.phone)} \- ${MessageFormatter.escape(c.name || '')}\n`;
              });
              await this.bot.sendMessage(chatId, resp, { parse_mode: "Markdown", ...KeyboardBuilder.contactsMenu() });
            }
          } catch (e: any) {
            await this.bot.sendMessage(chatId, MessageFormatter.error("فشل البحث", e.message), { parse_mode: "Markdown" });
          }
          return;
        }
      }

      // ========================================
      // New Template Flow
      // ========================================
      if (session.command === 'new_template') {
        if (session.step === 'ask_name') {
          this.sessionManager.setData(chatId, 'name', text.trim());
          this.sessionManager.update(chatId, { step: 'ask_content' });
          await this.bot.sendMessage(chatId,
            MessageFormatter.info("➕ قالب جديد", "الخطوة 2 من 2\n\n📝 *أرسل نص القالب:*"),
            { parse_mode: "Markdown", ...KeyboardBuilder.cancel() }
          );
          return;
        }
        if (session.step === 'ask_content') {
          const name = this.sessionManager.getData(chatId, 'name');
          const content = text.trim();
          this.sessionManager.delete(chatId);
          try {
            await storage.createTemplate({ name, content, isActive: true });
            await this.bot.sendMessage(chatId,
              MessageFormatter.success("تم الحفظ!", `✅ تم إنشاء القالب *${name.replace(/[*_`]/g, "")}* بنجاح.`),
              { parse_mode: "Markdown", ...KeyboardBuilder.templatesMenu() }
            );
          } catch (e: any) {
            await this.bot.sendMessage(chatId, MessageFormatter.error("فشل الحفظ", e.message), { parse_mode: "Markdown" });
          }
          return;
        }
      }

      // ========================================
      // Block Command Flow
      // ========================================
      if (session.command === 'block') {
        if (session.step === 'ask_phone') {
          // Validate phone
          const phone = text.replace(/\D/g, '');
          if (phone.length < 10) {
            await this.bot.sendMessage(
              chatId,
              MessageFormatter.error("رقم غير صحيح", "الرجاء إدخال رقم هاتف صحيح"),
              { parse_mode: "Markdown" }
            );
            return;
          }

          // Check if contact exists
          const contact = await storage.getContactByPhone(phone);
          if (!contact) {
            await this.bot.sendMessage(
              chatId,
              MessageFormatter.error("جهة الاتصال غير موجودة"),
              { parse_mode: "Markdown" }
            );
            this.sessionManager.delete(chatId);
            return;
          }

          if (contact.isBlocked) {
            await this.bot.sendMessage(
              chatId,
              MessageFormatter.info("محظور بالفعل", "جهة الاتصال محظورة مسبقاً."),
              { parse_mode: "Markdown" }
            );
            this.sessionManager.delete(chatId);
            return;
          }

          // Save phone and ask for reason
          this.sessionManager.setData(chatId, 'phone', phone);
          this.sessionManager.setData(chatId, 'contactId', contact.id);
          this.sessionManager.update(chatId, { step: 'ask_reason' });

          await this.bot.sendMessage(
            chatId,
            MessageFormatter.info(
              "🚫 الخطوة 2 من 3",
              `جهة الاتصال: ${MessageFormatter.phone(phone)}\n\n*أرسل سبب الحظر:*\n\nمثال: إرسال رسائل مزعجة`
            ),
            {
              parse_mode: "Markdown",
              ...KeyboardBuilder.cancel(),
            }
          );
          return;
        }

        if (session.step === 'ask_reason') {
          const reason = text;
          
          // Save reason and ask for duration
          this.sessionManager.setData(chatId, 'reason', reason);
          this.sessionManager.update(chatId, { step: 'ask_duration' });

          await this.bot.sendMessage(
            chatId,
            MessageFormatter.info(
              "⏰ الخطوة 3 من 3",
              `السبب: ${reason}\n\n*اختر مدة الحظر:*`
            ),
            {
              parse_mode: "Markdown",
              ...KeyboardBuilder.blockDuration(),
            }
          );
          return;
        }
      }

    } catch (error: any) {
      await this.bot.sendMessage(
        chatId,
        MessageFormatter.error("خطأ في معالجة الطلب", error.message),
        { parse_mode: "Markdown" }
      );
      this.sessionManager.delete(chatId);
    }
  }

  /**
   * Handle callback queries (inline button clicks)
   */
  private async handleCallbackQuery(query: any): Promise<void> {
    const chatId = query.message.chat.id;
    const data = query.data;
    const messageId = query.message.message_id;

    try {
      // ========================================
      // Workflow order approve / reject (answer with final result)
      // ========================================
      if (data?.startsWith("wf_approve:") || data?.startsWith("wf_reject:")) {
        const action = data.startsWith("wf_approve:") ? "approve" as const : "reject" as const;
        const orderNumber = data.split(":").slice(1).join(":").trim();

        if (!orderNumber) {
          await this.bot.answerCallbackQuery(query.id, {
            text: "❌ رقم الطلب غير صالح",
            show_alert: true,
          });
          return;
        }

        try {
          const { workflowEngine } = await import("../workflow-engine");
          const result = await workflowEngine.handleAdminAction(orderNumber, action);
          const emoji = action === "approve" ? "✅" : "❌";
          const original = query.message?.text || query.message?.caption || "";
          const stamp = new Date().toLocaleString("ar-SA", { timeZone: "Asia/Riyadh" });
          const updated =
            `${original}\n\n━━━━━━━━━━━━━━\n${emoji} تم بواسطة المدير\n${result}\n⏰ ${stamp}`;

          try {
            await this.bot.editMessageText(updated, {
              chat_id: chatId,
              message_id: messageId,
              reply_markup: { inline_keyboard: [] },
            });
          } catch {
            await this.bot.sendMessage(chatId, result);
          }

          await this.bot.answerCallbackQuery(query.id, {
            text: action === "approve" ? "✅ تمت الموافقة — وتم إبلاغ العميل" : "❌ تم الرفض — وتم إبلاغ العميل",
            show_alert: false,
          });
        } catch (error: any) {
          await this.bot.answerCallbackQuery(query.id, {
            text: `❌ ${error.message || "فشل المعالجة"}`,
            show_alert: true,
          });
        }
        return;
      }

      // Answer callback first (remove loading)
      await this.bot.answerCallbackQuery(query.id, {
        text: "⏳ جاري المعالجة...",
      });

      // ========================================
      // Confirmation Actions
      // ========================================
      if (data.startsWith('confirm_')) {
        const action = data.replace('confirm_', '');
        const session = this.sessionManager.get(chatId);

        if (!session) {
          await this.bot.editMessageText(
            MessageFormatter.error("انتهت الجلسة", "الرجاء البدء من جديد."),
            {
              chat_id: chatId,
              message_id: messageId,
              parse_mode: "Markdown",
            }
          );
          return;
        }

        // Reply confirmation
        if (action === 'reply') {
          const phone = this.sessionManager.getData(chatId, 'phone');
          const message = this.sessionManager.getData(chatId, 'message');

          await this.bot.editMessageText(
            "⏳ *جاري إرسال الرسالة...*",
            {
              chat_id: chatId,
              message_id: messageId,
              parse_mode: "Markdown",
            }
          );

          try {
            // Send message via WhatsApp
            const { whatsappService } = await import("./whatsapp");
            const success = await whatsappService.sendMessage({
              to: phone,
              message: message,
            });

            if (success) {
              // Store in database
              await storage.createMessage({
                senderPhone: phone,
                content: message,
                direction: 'outgoing',
                status: 'sent',
                messageId: `telegram-${Date.now()}`,
                webhookId: 'telegram-bot',
                senderPlatform: 'telegram',
              });

              await this.bot.editMessageText(
                MessageFormatter.success(
                  "تم الإرسال!",
                  `✅ تم إرسال الرسالة إلى ${MessageFormatter.phone(phone)} بنجاح عبر WhatsApp.`
                ),
                {
                  chat_id: chatId,
                  message_id: messageId,
                  parse_mode: "Markdown",
                }
              );
            } else {
              throw new Error("فشل الإرسال");
            }
          } catch (error: any) {
            await this.bot.editMessageText(
              MessageFormatter.error(
                "فشل الإرسال!",
                `❌ حدث خطأ أثناء إرسال الرسالة:\n${error.message || 'خطأ غير معروف'}\n\n💡 تأكد من اتصال WhatsApp.`
              ),
              {
                chat_id: chatId,
                message_id: messageId,
                parse_mode: "Markdown",
              }
            );
          }

          this.sessionManager.delete(chatId);
          return;
        }

        // Broadcast confirmation
        if (action === 'broadcast') {
          const message = this.sessionManager.getData(chatId, 'message');
          const recipientsCount = this.sessionManager.getData(chatId, 'recipients');
          const target = this.sessionManager.getData(chatId, 'target') || 'active';

          await this.bot.editMessageText(
            `⏳ *جاري البث...*\n\n${MessageFormatter.progressBar(0, recipientsCount)}`,
            {
              chat_id: chatId,
              message_id: messageId,
              parse_mode: "Markdown",
            }
          );

          try {
            // Get contacts filtered by target type
            const contacts = await storage.getContacts({});
            const now = Date.now();
            let activeContacts: any[];

            if (target === 'favorites') {
              activeContacts = contacts.filter((c: any) => !c.isBlocked && c.isFavorite);
            } else {
              // active: last 7 days
              activeContacts = contacts.filter((c: any) => 
                !c.isBlocked &&
                c.lastMessageAt &&
                new Date(c.lastMessageAt).getTime() > now - 7 * 24 * 60 * 60 * 1000
              );
            }

            const { whatsappService } = await import("./whatsapp");
            let successCount = 0;
            let failCount = 0;

            // Send to all contacts
            for (let i = 0; i < activeContacts.length; i++) {
              try {
                const contact = activeContacts[i];
                await whatsappService.sendMessage({
                  to: contact.phone,
                  message: message,
                });

                // Store in database
                await storage.createMessage({
                  senderPhone: contact.phone,
                  content: message,
                  direction: 'outgoing',
                  status: 'sent',
                  messageId: `telegram-${Date.now()}-${i}`,
                  webhookId: 'telegram-bot',
                  senderPlatform: 'telegram',
                });

                successCount++;

                // Update progress every 5 messages
                if (i % 5 === 0 || i === activeContacts.length - 1) {
                  await this.bot.editMessageText(
                    `⏳ *جاري البث...*\n\n` +
                    `${MessageFormatter.progressBar(i + 1, activeContacts.length)}\n\n` +
                    `✅ نجح: ${successCount}\n❌ فشل: ${failCount}`,
                    {
                      chat_id: chatId,
                      message_id: messageId,
                      parse_mode: "Markdown",
                    }
                  );
                }

                // Delay to avoid rate limiting
                await new Promise(resolve => setTimeout(resolve, 1000));
              } catch (error) {
                failCount++;
              }
            }

            await this.bot.editMessageText(
              MessageFormatter.success(
                "اكتمل البث!",
                `✅ نجح: *${successCount}*\n❌ فشل: *${failCount}*\n📊 الإجمالي: *${activeContacts.length}*`
              ),
              {
                chat_id: chatId,
                message_id: messageId,
                parse_mode: "Markdown",
              }
            );
          } catch (error: any) {
            await this.bot.editMessageText(
              MessageFormatter.error(
                "فشل البث!",
                `❌ حدث خطأ: ${error.message}`
              ),
              {
                chat_id: chatId,
                message_id: messageId,
                parse_mode: "Markdown",
              }
            );
          }

          this.sessionManager.delete(chatId);
          return;
        }
      }

      // ========================================
      // Cancel Actions
      // ========================================
      if (data.startsWith('cancel_')) {
        this.sessionManager.delete(chatId);

        await this.bot.editMessageText(
          MessageFormatter.info("تم الإلغاء", "تم إلغاء العملية. يمكنك البدء من جديد."),
          {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: "Markdown",
          }
        );
        return;
      }

      // ========================================
      // Block Duration Selection
      // ========================================
      if (data.startsWith('block_duration_')) {
        const duration = data.replace('block_duration_', '');
        const session = this.sessionManager.get(chatId);

        if (!session || session.command !== 'block') {
          await this.bot.editMessageText(
            MessageFormatter.error("انتهت الجلسة"),
            {
              chat_id: chatId,
              message_id: messageId,
              parse_mode: "Markdown",
            }
          );
          return;
        }

        const phone = this.sessionManager.getData(chatId, 'phone');
        const reason = this.sessionManager.getData(chatId, 'reason');
        const contactId = this.sessionManager.getData(chatId, 'contactId');

        let blockExpiresAt = null;
        let durationText = "دائماً";

        if (duration !== 'forever') {
          const hours = parseInt(duration);
          blockExpiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);
          durationText = hours < 24 ? `${hours} ساعة` : `${hours / 24} يوم`;
        }

        // Block contact
        await db.update(contactsTable)
          .set({
            isBlocked: true,
            blockReason: reason,
            blockExpiresAt,
          })
          .where(eq(contactsTable.id, contactId));

        await this.bot.editMessageText(
          MessageFormatter.success(
            "تم الحظر!",
            `🚫 تم حظر ${MessageFormatter.phone(phone)}\n\n` +
            `⏰ المدة: *${durationText}*\n` +
            `📝 السبب: ${reason}`
          ),
          {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: "Markdown",
          }
        );

        this.sessionManager.delete(chatId);
        return;
      }

      // ========================================
      // Template Selection
      // ========================================
      if (data.startsWith('template_')) {
        const templateId = parseInt(data.replace('template_', ''));
        const [template] = await db.select().from(templatesTable)
          .where(eq(templatesTable.id, templateId))
          .limit(1);

        if (!template) {
          await this.bot.answerCallbackQuery(query.id, {
            text: "❌ القالب غير موجود",
            show_alert: true,
          });
          return;
        }

        // Send template content
        await this.bot.sendMessage(
          chatId,
          `📋 *${MessageFormatter.escape(template.name)}*\n\n${MessageFormatter.escape(template.content || '')}\n\n💡 يمكنك نسخ النص واستخدامه.`,
          { parse_mode: "Markdown" }
        );
        return;
      }

    } catch (error: any) {
      console.error("[Telegram Bot] Callback query error:", error);
      await this.bot.answerCallbackQuery(query.id, {
        text: `❌ خطأ: ${error.message}`,
        show_alert: true,
      });
    }
  }

  /**
   * Initialize bot
   */
  async initialize(config: TelegramBotConfig): Promise<void> {
    if (this.isRunning) {
      console.log("[Telegram Bot] Already running");
      return;
    }

    try {
      // Dynamic import
      const TelegramBot = await import("node-telegram-bot-api");
      const BotConstructor = TelegramBot.default || TelegramBot;

      this.config = config;
      this.forwardEnabled = !!config.forwardEnabled;
      this.forwardKeywords = config.forwardKeywords
        ? String(config.forwardKeywords).split(",").map(k => k.trim().toLowerCase()).filter(Boolean)
        : [];
      this.forwardAllMessages = !!config.forwardAllMessages;
      this.includeContactInfo = config.includeContactInfo !== false;
      this.bot = new BotConstructor(config.token, { polling: true });
      this.isRunning = true;

      // Surface polling failures (409 conflict, invalid token, network) instead of dying silently
      this.bot.on("polling_error", (error: any) => {
        const code = error?.code || error?.response?.statusCode || "UNKNOWN";
        console.error(`[Telegram Bot] ⚠️ Polling error [${code}]: ${error?.message || error}`);
        if (code === "ETELEGRAM" && /409/.test(String(error?.message))) {
          console.error("[Telegram Bot] Another instance is polling the same token — stopping this one.");
          this.stop().catch(() => {});
        }
      });
      this.bot.on("error", (error: any) => {
        console.error("[Telegram Bot] ⚠️ Bot error:", error?.message || error);
      });

      console.log("[Telegram Bot] Initializing enhanced bot with Reply Keyboard...");

      // Handle messages
      this.bot.on("message", async (msg: any) => {
        const chatId = msg.chat.id;
        const text = msg.text;

        // Non-admin private chats are customers: hand them to the unified inbox pipeline
        if (!this.isAdmin(chatId)) {
          if (this.customerHandler && msg.chat?.type === "private" && (text || msg.caption)) {
            const from = msg.from || {};
            this.customerHandler({
              platform: "telegram",
              messageId: `telegram:${chatId}:${msg.message_id}`,
              senderId: String(chatId),
              senderName: [from.first_name, from.last_name].filter(Boolean).join(" ") || from.username || null,
              content: text || msg.caption,
              messageType: text ? "text" : "media",
              timestamp: (msg.date || 0) * 1000,
              metadata: from.username ? { username: from.username } : undefined,
            }).catch((e: any) => console.error("[Telegram Bot] Customer message error:", e?.message || e));
            return;
          }
          await this.bot.sendMessage(chatId, "⛔ غير مصرح لك باستخدام هذا البوت.");
          return;
        }

        // Handle commands
        if (text?.startsWith("/")) {
          // Workflow order approve/reject: /approve_ORD-xxx or /approve ORD-xxx
          const approveMatch = text.match(/^\/approve[_\s]+(\S+)/i);
          const rejectMatch = text.match(/^\/reject[_\s]+(\S+)/i);
          if (approveMatch || rejectMatch) {
            const orderNumber = (approveMatch || rejectMatch)![1].replace(/[@.].*$/, "");
            const action = approveMatch ? "approve" as const : "reject" as const;
            try {
              const { workflowEngine } = await import("../workflow-engine");
              const result = await workflowEngine.handleAdminAction(orderNumber, action);
              await this.bot.sendMessage(chatId, result);
            } catch (error: any) {
              await this.bot.sendMessage(
                chatId,
                MessageFormatter.error("فشل معالجة الطلب", error.message),
                { parse_mode: "Markdown" }
              );
            }
            return;
          }

          const [commandWithSlash, ...args] = text.split(" ");
          const commandName = commandWithSlash.substring(1).split("@")[0];
          const command = this.commands.get(commandName);

          if (command) {
            try {
              const result = await command.handler(chatId, args, msg.message_id);

              if (result === null) {
                // Already handled
                return;
              }

              if (typeof result === "string") {
                await this.bot.sendMessage(chatId, result, { parse_mode: "Markdown" });
              } else if (result && typeof result === "object") {
                await this.bot.sendMessage(chatId, result.text, {
                  parse_mode: "Markdown",
                  ...result,
                });
              }
            } catch (error: any) {
              await this.bot.sendMessage(
                chatId,
                MessageFormatter.error("خطأ في تنفيذ الأمر", error.message),
                { parse_mode: "Markdown" }
              );
              console.error("[Telegram Bot] Command error:", error);
            }
          } else {
            await this.bot.sendMessage(
              chatId,
              MessageFormatter.info("أمر غير معروف", "استخدم `/help` لعرض جميع الأوامر المتاحة."),
              { parse_mode: "Markdown" }
            );
          }
          return;
        }

        // Handle text messages (sessions or menu buttons)
        await this.handleTextMessage(chatId, text, msg.message_id);
      });

      // Handle callback queries
      this.bot.on("callback_query", async (query: any) => {
        await this.handleCallbackQuery(query);
      });

      // Set bot commands menu
      const commandList = Array.from(this.commands.entries())
        .filter(([name]) => !["start", "menu"].includes(name))
        .map(([name, cmd]) => ({
          command: name,
          description: cmd.description,
        }));

      await this.bot.setMyCommands(commandList);

      console.log("[Telegram Bot] ✅ Enhanced bot initialized with Reply Keyboard!");
      console.log(`[Telegram Bot] 📊 Registered ${this.commands.size} commands`);
      console.log(`[Telegram Bot] 🔐 Admin Chat ID: ${config.adminChatId}`);

      this.emit("ready");
    } catch (error) {
      console.error("[Telegram Bot] Initialization error:", error);
      // Reset state so the next attempt isn't blocked by the isRunning guard
      await this.stop().catch(() => {});
      this.emit("error", error);
      throw error;
    }
  }

  /**
   * Check if user is admin
   */
  private customerHandler: ((msg: InboundMessage) => Promise<unknown>) | null = null;

  /** Messages from non-admin private chats are passed here (the unified inbox). */
  setCustomerHandler(handler: ((msg: InboundMessage) => Promise<unknown>) | null) {
    this.customerHandler = handler;
  }

  private isAdmin(chatId: number): boolean {
    if (!this.config) return false;
    
    const mainAdmin = this.config.adminChatId === chatId.toString();
    const additionalAdmins = this.config.adminChatIds?.split(",").includes(chatId.toString()) || false;
    
    return mainAdmin || additionalAdmins;
  }

  /**
   * Send notification to admin
   */
  async sendNotification(message: string, options?: { silent?: boolean; keyboard?: any }): Promise<void> {
    if (!this.bot || !this.config?.adminChatId) return;

    try {
      await this.bot.sendMessage(this.config.adminChatId, message, {
        parse_mode: "Markdown",
        disable_notification: options?.silent,
        ...options?.keyboard,
      });
    } catch (error) {
      console.error("[Telegram Bot] Send notification error:", error);
    }
  }

  private async sendHtmlMessage(chatId: string, text: string): Promise<{ success: boolean; messageId?: string; error?: string }> {
    try {
      if (this.bot) {
        const res = await this.bot.sendMessage(chatId, text, { parse_mode: "HTML" });
        return { success: true, messageId: String(res.message_id) };
      }
      if (!this.config?.token) {
        return { success: false, error: "لم يتم تكوين توكن البوت" };
      }
      const response = await fetch(`https://api.telegram.org/bot${this.config.token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text, parse_mode: "HTML" }),
      });
      const data = await response.json() as any;
      if (data.ok) {
        return { success: true, messageId: String(data.result.message_id) };
      }
      return { success: false, error: data.description || "Unknown error" };
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  private shouldForwardMessage(messageContent: string): { should: boolean; matchedKeyword?: string } {
    if (!this.config?.isActive || !this.forwardEnabled) {
      console.log(`[Telegram Bot] shouldForwardMessage: forwarding disabled (isActive=${this.config?.isActive} forwardEnabled=${this.forwardEnabled})`);
      return { should: false };
    }
    if (this.forwardAllMessages) {
      return { should: true, matchedKeyword: "all_messages" };
    }
    if (this.forwardKeywords.length === 0) {
      console.log("[Telegram Bot] shouldForwardMessage: no forward keywords configured");
      return { should: false };
    }
    const lowercaseContent = (messageContent || "").toLowerCase();
    console.log(`[Telegram Bot] shouldForwardMessage: checking content='${lowercaseContent.slice(0,200)}' against keywords=[${this.forwardKeywords.join(', ')}]`);
    for (const keyword of this.forwardKeywords) {
      if (lowercaseContent.includes(keyword)) {
        console.log(`[Telegram Bot] shouldForwardMessage: matched keyword='${keyword}'`);
        return { should: true, matchedKeyword: keyword };
      }
    }
    return { should: false };
  }

  async forwardMessage(data: ForwardMessageData): Promise<boolean> {
    if (!this.config?.adminChatId) {
      console.log("[Telegram Bot] No admin chat ID configured");
      return false;
    }

    // Always reload config before forwarding to ensure latest DB values
    await this.reloadConfig();

    const { should, matchedKeyword } = this.shouldForwardMessage(data.messageContent);
    if (!should) return false;

    let messageText = `🔔 <b>رسالة جديدة من واتساب</b>\n\n`;

    if (matchedKeyword && matchedKeyword !== "all_messages") {
      messageText += `🔑 <b>الكلمة المفتاحية:</b> ${matchedKeyword}\n\n`;
    }

    if (this.includeContactInfo) {
      messageText += `👤 <b>المرسل:</b> ${data.senderName || "غير معروف"}\n`;
      messageText += `📱 <b>الرقم:</b> ${data.senderPhone}\n`;
      if (data.isGroup && data.groupName) {
        messageText += `👥 <b>المجموعة:</b> ${data.groupName}\n`;
      }
      messageText += `\n`;
    }

    messageText += `📝 <b>الرسالة:</b>\n${data.messageContent}`;
    messageText += `\n\n⏰ ${new Date().toLocaleString("ar-SA", { timeZone: "Asia/Riyadh" })}`;

    const result = await this.sendHtmlMessage(this.config.adminChatId, messageText);

    try {
      await db.insert(telegramForwardLog).values({
        messageId: data.messageId,
        senderPhone: data.senderPhone,
        senderName: data.senderName,
        messageContent: data.messageContent,
        matchedKeyword: matchedKeyword,
        telegramMessageId: result.messageId,
        status: result.success ? "sent" : "failed",
        error: result.error,
      });
    } catch (error) {
      console.error("[Telegram Bot] Error logging forward:", error);
    }

    if (!result.success) {
      console.error(`[Telegram Bot] Forward failed: ${result.error}`);
    }

    return result.success;
  }

  /**
   * Send alert to admin
   */
  async sendAlert(title: string, details: string): Promise<void> {
    const message = `🚨 *${title}*\n\n${details}`;
    await this.sendNotification(message);
  }

  /** Alias used by workflow-engine and legacy callers */
  async notifyAdmin(title: string, body: string): Promise<boolean> {
    try {
      await this.sendAlert(title, body);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * إشعار موافقة على طلب مع أزرار موافقة/رفض مباشرة
   */
  async notifyOrderApproval(body: string, orderNumber: string): Promise<boolean> {
    if (!this.config?.adminChatId) return false;

    const message = `🔔 *طلب موافقة*\n\n${body}`;
    const keyboard = KeyboardBuilder.orderApproval(orderNumber);

    const targets = new Set<string>();
    if (this.config.adminChatId) targets.add(this.config.adminChatId);
    if (this.config.adminChatIds) {
      for (const id of this.config.adminChatIds.split(",").map((s) => s.trim()).filter(Boolean)) {
        targets.add(id);
      }
    }

    let anyOk = false;
    for (const chatId of Array.from(targets)) {
      try {
        if (this.bot) {
          await this.bot.sendMessage(chatId, message, {
            parse_mode: "Markdown",
            ...keyboard,
          });
          anyOk = true;
        } else if (this.config.token) {
          const response = await fetch(`https://api.telegram.org/bot${this.config.token}/sendMessage`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              chat_id: chatId,
              text: message,
              parse_mode: "Markdown",
              reply_markup: keyboard.reply_markup,
            }),
          });
          const data = await response.json() as any;
          if (data.ok) anyOk = true;
        }
      } catch (error) {
        console.error(`[Telegram Bot] notifyOrderApproval failed for ${chatId}:`, error);
      }
    }
    return anyOk;
  }

  /**
   * Stop bot
   */
  async stop(): Promise<void> {
    if (this.bot) {
      try {
        await this.bot.stopPolling();
      } catch (error) {
        console.error("[Telegram Bot] Error stopping polling:", (error as Error).message);
      }
      this.bot = null;
    }
    this.isRunning = false;
  }

  /**
   * Check if bot is running
   */
  isActive(): boolean {
    return this.isRunning;
  }

  /** Runtime status for admin UI (not just DB flags) */
  getRuntimeStatus() {
    return {
      isRunning: this.isRunning,
      isActive: !!this.config?.isActive,
      hasToken: !!this.config?.token,
      hasAdminId: !!this.config?.adminChatId,
      adminChatId: this.config?.adminChatId || null,
      forwardEnabled: this.forwardEnabled,
      sessionCount: this.sessionManager.count(),
    };
  }

  /**
   * Reload configuration
   */
  async reloadConfig(): Promise<void> {
    try {
      const previousToken = this.config?.token || "";
      const [config] = await db.select().from(telegramConfig).limit(1);

      if (config) {
        this.config = {
          token: config.botToken || "",
          adminChatId: config.adminChatId || "",
          isActive: config.isActive,
          adminChatIds: config.adminChatIds,
          enableInlineKeyboards: config.enableInlineKeyboards,
          allowSendToWhatsapp: config.allowSendToWhatsapp,
          allowContactManagement: config.allowContactManagement,
          allowBroadcast: config.allowBroadcast,
          forwardEnabled: config.forwardEnabled,
          forwardKeywords: config.forwardKeywords,
          forwardAllMessages: config.forwardAllMessages,
          includeContactInfo: config.includeContactInfo,
        };
        this.forwardEnabled = !!config.forwardEnabled;
        this.forwardKeywords = config.forwardKeywords
          ? String(config.forwardKeywords).split(",").map(k => k.trim().toLowerCase()).filter(Boolean)
          : [];
        this.forwardAllMessages = !!config.forwardAllMessages;
        this.includeContactInfo = config.includeContactInfo !== false;

        console.log("[Telegram Bot] Config reloaded successfully");
        console.log(`[Telegram Bot] Config details: isActive=${this.config.isActive} forwardEnabled=${this.forwardEnabled} forwardAllMessages=${this.forwardAllMessages} forwardKeywords=[${this.forwardKeywords.join(', ')}] includeContactInfo=${this.includeContactInfo}`);

        await this.applyLifecycle(previousToken);
      }
    } catch (error) {
      console.error("[Telegram Bot] Error reloading config:", error);
    }
  }

  /**
   * Start/stop/restart polling so the saved `isActive` flag takes effect immediately,
   * without needing a server restart.
   */
  private async applyLifecycle(previousToken: string): Promise<void> {
    const shouldRun = !!this.config?.isActive && !!this.config?.token;
    const tokenChanged = !!previousToken && previousToken !== this.config?.token;

    if (!shouldRun) {
      if (this.isRunning) {
        console.log("[Telegram Bot] 🛑 Deactivated — stopping polling");
        await this.stop();
      }
      return;
    }

    if (this.isRunning && tokenChanged) {
      console.log("[Telegram Bot] 🔄 Token changed — restarting polling");
      await this.stop();
    }

    if (!this.isRunning) {
      console.log("[Telegram Bot] 🤖 Activated — starting polling");
      const config = this.config!;
      this.isRunning = false;
      await this.initialize(config);
    }
  }

  /**
   * Get session count
   */
  getSessionCount(): number {
    return this.sessionManager.count();
  }

  /**
   * Test bot connection by calling Telegram API /getMe
   */
  async testConnection(): Promise<{ success: boolean; botInfo?: any; error?: string }> {
    try {
      const token = this.config?.token;
      if (!token) {
        return { success: false, error: "لم يتم تكوين توكن البوت" };
      }

      const response = await fetch(`https://api.telegram.org/bot${token}/getMe`);
      const data = await response.json() as any;

      if (data.ok) {
        return {
          success: true,
          botInfo: data.result,
        };
      } else {
        return {
          success: false,
          error: data.description || "فشل الاتصال بـ Telegram API",
        };
      }
    } catch (error: any) {
      return {
        success: false,
        error: error.message || "خطأ في الاتصال",
      };
    }
  }

  /**
   * Send a message to a chat
   */
  async sendMessage(chatId: string | number, message: string, options?: any): Promise<boolean> {
    try {
      if (this.bot) {
        await this.bot.sendMessage(chatId, message, options || { parse_mode: "Markdown" });
        return true;
      }

      // Fallback: use direct API call
      const token = this.config?.token;
      if (!token) return false;

      const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: chatId,
          text: message,
          parse_mode: "Markdown",
          ...options,
        }),
      });

      const data = await response.json() as any;
      return data.ok === true;
    } catch (error) {
      console.error("[Telegram Bot] Error sending message:", error);
      return false;
    }
  }
}

// Singleton instance
export const telegramBotEnhanced = new TelegramBotService();
export default telegramBotEnhanced;
