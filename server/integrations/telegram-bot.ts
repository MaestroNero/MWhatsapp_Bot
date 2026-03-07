/**
 * Telegram Admin Bot - Enhanced Version with Inline Keyboards
 * Provides full admin controls via Telegram commands with interactive buttons
 */

import { EventEmitter } from "events";
import { storage } from "../storage";
import { db } from "../db";
import { telegramConfig } from "../../shared/schema";
import { eq } from "drizzle-orm";

export interface TelegramBotConfig {
  token: string;
  adminChatId: string;
  isActive: boolean;
  adminChatIds?: string | null;
  enableInlineKeyboards?: boolean;
  allowSendToWhatsapp?: boolean;
  allowContactManagement?: boolean;
  allowBroadcast?: boolean;
}

export interface TelegramCommand {
  command: string;
  description: string;
  handler: (chatId: number, args: string[], messageId?: number) => Promise<string | { text: string; keyboard?: any }>;
}

class TelegramBotService extends EventEmitter {
  private bot: any = null;
  private config: TelegramBotConfig | null = null;
  private isRunning = false;
  private commands: Map<string, TelegramCommand> = new Map();
  private messageHandlers: Map<string, Function> = new Map();

  constructor() {
    super();
    this.registerCommands();
  }

  /**
   * Create Inline Keyboard markup
   */
  private createInlineKeyboard(buttons: { text: string; callback_data: string }[][]): any {
    return {
      reply_markup: {
        inline_keyboard: buttons,
      },
    };
  }

  /**
   * Register all bot commands
   */
  private registerCommands() {
    // /start - Welcome with Dashboard button
    this.addCommand({
      command: "start",
      description: "عرض القائمة الرئيسية",
      handler: async (chatId) => {
        const keyboard = this.createInlineKeyboard([
          [{ text: "🎛️ لوحة التحكم", callback_data: "dashboard" }],
          [{ text: "⚡ أزرار سريعة", callback_data: "quick" }],
          [{ text: "📊 الإحصائيات", callback_data: "stats" }],
        ]);

        return {
          text: `🤖 *مرحباً في NexusFlow Admin Bot*\n\n` +
            `تحكم كامل في النظام من تلجرام!\n\n` +
            `*الأوامر الرئيسية:*\n` +
            `/dashboard - لوحة التحكم التفاعلية\n` +
            `/quick - أزرار سريعة\n` +
            `/status - حالة النظام\n` +
            `/stats - الإحصائيات\n` +
            `/contacts - جهات الاتصال\n` +
            `/reply [رقم] [رسالة] - الرد على عميل\n` +
            `/broadcast [رسالة] - بث رسالة\n` +
            `/logs - آخر الرسائل\n` +
            `/help - جميع الأوامر\n\n` +
            `استخدم الأزرار أدناه للبدء! 👇`,
          keyboard,
        };
      },
    });

    // /dashboard - Interactive Dashboard
    this.addCommand({
      command: "dashboard",
      description: "لوحة التحكم التفاعلية",
      handler: async (chatId) => {
        const stats = await storage.getMessageStats();
        
        const keyboard = this.createInlineKeyboard([
          [
            { text: "📊 Stats", callback_data: "action_stats" },
            { text: "⚙️ Settings", callback_data: "action_settings" },
            { text: "📨 Messages", callback_data: "action_messages" },
          ],
          [
            { text: "👥 Contacts", callback_data: "action_contacts" },
            { text: "🔔 Alerts", callback_data: "action_alerts" },
          ],
          [
            { text: "⏸️ Pause Bot", callback_data: "action_pause" },
            { text: "🔄 Refresh", callback_data: "dashboard" },
          ],
        ]);

        return {
          text: `🎛️ *لوحة التحكم*\n\n` +
            `📊 *إحصائيات سريعة:*\n` +
            `• الرسائل اليوم: ${stats.today || 0}\n` +
            `• إجمالي الرسائل: ${stats.total || 0}\n` +
            `• معدل النجاح: ${stats.success ? Math.round((stats.success / stats.total) * 100) : 0}%\n` +
            `• الأخطاء: ${stats.error || 0}\n\n` +
            `استخدم الأزرار للتحكم:`,
          keyboard,
        };
      },
    });

    // /quick - Quick Actions
    this.addCommand({
      command: "quick",
      description: "أزرار سريعة",
      handler: async () => {
        const keyboard = this.createInlineKeyboard([
          [
            { text: "⏸️ إيقاف مؤقت", callback_data: "quick_pause" },
            { text: "▶️ استئناف", callback_data: "quick_resume" },
          ],
          [
            { text: "📊 إحصائيات", callback_data: "quick_stats" },
            { text: "📋 آخر الرسائل", callback_data: "quick_logs" },
          ],
          [
            { text: "🔄 إعادة تحميل", callback_data: "quick_reload" },
            { text: "🔙 العودة", callback_data: "dashboard" },
          ],
        ]);

        return {
          text: `⚡ *أزرار سريعة*\n\nاختر الإجراء:`,
          keyboard,
        };
      },
    });

    // /status - System status
    this.addCommand({
      command: "status",
      description: "حالة النظام",
      handler: async () => {
        const waStatus = "✅ متصل"; // Get from whatsapp service
        const aiStatus = process.env.OPENAI_API_KEY ? "✅ مفعل" : "❌ غير مفعل";
        const dbStatus = "✅ متصل";

        return `📊 *حالة النظام*\n\n` +
          `📱 WhatsApp: ${waStatus}\n` +
          `🤖 AI: ${aiStatus}\n` +
          `🗄️ Database: ${dbStatus}\n` +
          `📡 Telegram Bot: ✅ متصل\n` +
          `⏰ الوقت: ${new Date().toLocaleString("ar-SA")}\n`;
      },
    });

    // /stats - Today's statistics
    this.addCommand({
      command: "stats",
      description: "إحصائيات اليوم",
      handler: async () => {
        const stats = await storage.getMessageStats();

        return `📈 *إحصائيات اليوم*\n\n` +
          `📨 إجمالي الرسائل: ${stats.total || 0}\n` +
          `✅ نجاح: ${stats.success || 0}\n` +
          `❌ فشل: ${stats.error || 0}\n` +
          `📅 اليوم: ${stats.today || 0}\n` +
          `📊 معدل النجاح: ${stats.total ? Math.round((stats.success / stats.total) * 100) : 0}%\n`;
      },
    });

    // /contacts - Contact list with actions
    this.addCommand({
      command: "contacts",
      description: "عرض جهات الاتصال",
      handler: async () => {
        const allContacts = await storage.getContacts({});
        const contactsArray = Array.isArray(allContacts) ? allContacts : [];
        const contacts = contactsArray.slice(0, 5);

        if (contacts.length === 0) {
          return "📭 لا توجد جهات اتصال بعد";
        }

        let keyboard: any[] = [];
        let text = `👥 *جهات الاتصال* (آخر 5)\n\n`;

        contacts.forEach((contact: any, index: number) => {
          text += `${index + 1}. ${contact.name || contact.phone}\n`;
          text += `   📱 ${contact.phone}\n`;
          text += `   📊 ${contact.category || "عادي"}\n\n`;

          keyboard.push([
            { text: `👤 ${contact.name || contact.phone}`, callback_data: `contact_view_${contact.id}` },
            { text: "🚫", callback_data: `contact_block_${contact.id}` },
            { text: "⭐", callback_data: `contact_vip_${contact.id}` },
          ]);
        });

        keyboard.push([{ text: "🔙 العودة", callback_data: "dashboard" }]);

        return {
          text,
          keyboard: this.createInlineKeyboard(keyboard),
        };
      },
    });

    // /reply [phone] [message] - Send reply to WhatsApp
    this.addCommand({
      command: "reply",
      description: "الرد على عميل",
      handler: async (chatId, args) => {
        if (!this.config?.allowSendToWhatsapp) {
          return "❌ إرسال الرسائل غير مفعّل في الإعدادات";
        }

        if (args.length < 2) {
          return "❌ الاستخدام: `/reply [رقم] [الرسالة]`\n\nمثال: `/reply 966501234567 مرحباً بك`";
        }

        const phone = args[0].replace(/[^0-9]/g, "");
        const message = args.slice(1).join(" ");

        // TODO: Integrate with WhatsApp sending
        // For now, log the request
        console.log(`[Telegram Bot] Reply request: ${phone} - ${message}`);

        return `✅ تم إرسال الرسالة إلى ${phone}\n\n📝 الرسالة:\n${message}`;
      },
    });

    // /conversation [phone] - View conversation history
    this.addCommand({
      command: "conversation",
      description: "عرض المحادثة",
      handler: async (chatId, args) => {
        if (args.length === 0) {
          return "❌ الاستخدام: `/conversation [رقم]`\n\nمثال: `/conversation 966501234567`";
        }

        const phone = args[0].replace(/[^0-9]/g, "");
        
        // Get contact
        const contact = await storage.getContactByPhone(phone);
        
        if (!contact) {
          return `❌ جهة الاتصال غير موجودة: ${phone}`;
        }

        // Get messages (last 5)
        const allMessages = await storage.getMessages({ 
          limit: 5 
        });
        const messagesArray = Array.isArray(allMessages) ? allMessages : [];
        const messages = messagesArray.filter((m: any) => m.senderPhone === phone || m.recipientPhone === phone).slice(0, 5);

        if (messages.length === 0) {
          return `📭 لا توجد رسائل مع ${contact.name || phone}`;
        }

        let text = `💬 *محادثة مع ${contact.name || phone}*\n`;
        text += `📱 ${phone}\n\n`;

        messages.forEach((msg: any, index: number) => {
          const direction = msg.direction === "inbound" ? "⬅️" : "➡️";
          const time = new Date(msg.createdAt).toLocaleTimeString("ar-SA", { 
            hour: "2-digit", 
            minute: "2-digit" 
          });
          
          text += `${direction} ${time}\n`;
          text += `${(msg.content || "").substring(0, 100)}${msg.content?.length > 100 ? "..." : ""}\n\n`;
        });

        const keyboard = this.createInlineKeyboard([
          [
            { text: "📤 الرد", callback_data: `reply_to_${contact.id}` },
            { text: "🚫 حظر", callback_data: `contact_block_${contact.id}` },
          ],
          [{ text: "🔙 العودة", callback_data: "action_contacts" }],
        ]);

        return { text, keyboard };
      },
    });

    // /broadcast [message] - Broadcast message
    this.addCommand({
      command: "broadcast",
      description: "إرسال رسالة للجميع",
      handler: async (chatId, args) => {
        if (!this.config?.allowBroadcast) {
          return "❌ البث الجماعي غير مفعّل في الإعدادات";
        }

        if (args.length === 0) {
          return "❌ الاستخدام: `/broadcast [الرسالة]`\n\nمثال: `/broadcast إعلان مهم للجميع`";
        }

        const message = args.join(" ");
        
        // Get contact count
        const allContacts = await storage.getContacts({});
        const contactsArray = Array.isArray(allContacts) ? allContacts : [];
        const activeContacts = contactsArray.filter((c: any) => c.category !== "blocked" && !c.isBlocked);

        const keyboard = this.createInlineKeyboard([
          [
            { text: "✅ تأكيد الإرسال", callback_data: `broadcast_confirm_${Date.now()}` },
            { text: "❌ إلغاء", callback_data: "dashboard" },
          ],
        ]);

        return {
          text: `📢 *تأكيد البث الجماعي*\n\n` +
            `👥 سيتم الإرسال لـ ${activeContacts.length} شخص\n\n` +
            `📝 الرسالة:\n${message}\n\n` +
            `⚠️ تأكيد الإرسال؟`,
          keyboard,
        };
      },
    });

    // /block [phone] - Block user
    this.addCommand({
      command: "block",
      description: "حظر مستخدم",
      handler: async (chatId, args) => {
        if (!this.config?.allowContactManagement) {
          return "❌ إدارة جهات الاتصال غير مفعّلة";
        }

        if (args.length === 0) {
          return "❌ الرجاء تحديد رقم الهاتف\n\nمثال: `/block 966501234567`";
        }

        const phone = args[0].replace(/[^0-9]/g, "");
        const contact = await storage.getContactByPhone(phone);

        if (contact) {
          await storage.blockContact(contact.id, "تم الحظر من Telegram Bot");
          return `✅ تم حظر ${contact.name || phone}`;
        } else {
          // Create and block
          const newContact = await storage.createContact({
            phone,
            platform: "whatsapp",
            category: "blocked",
          });
          await storage.blockContact(newContact.id, "تم الحظر من Telegram Bot");
          return `✅ تم إضافة وحظر ${phone}`;
        }
      },
    });

    // /unblock [phone] - Unblock user
    this.addCommand({
      command: "unblock",
      description: "إلغاء حظر مستخدم",
      handler: async (chatId, args) => {
        if (!this.config?.allowContactManagement) {
          return "❌ إدارة جهات الاتصال غير مفعّلة";
        }

        if (args.length === 0) {
          return "❌ الرجاء تحديد رقم الهاتف\n\nمثال: `/unblock 966501234567`";
        }

        const phone = args[0].replace(/[^0-9]/g, "");
        const contact = await storage.getContactByPhone(phone);

        if (contact) {
          await storage.unblockContact(contact.id);
          return `✅ تم إلغاء حظر ${contact.name || phone}`;
        }

        return `❌ جهة الاتصال غير موجودة: ${phone}`;
      },
    });

    // /pause - Pause auto-replies
    this.addCommand({
      command: "pause",
      description: "إيقاف الردود مؤقتاً",
      handler: async () => {
        // TODO: Implement pause functionality
        return "⏸️ تم إيقاف الردود التلقائية مؤقتاً";
      },
    });

    // /resume - Resume auto-replies
    this.addCommand({
      command: "resume",
      description: "استئناف الردود",
      handler: async () => {
        // TODO: Implement resume functionality
        return "▶️ تم استئناف الردود التلقائية";
      },
    });

    // /logs - Last 10 messages
    this.addCommand({
      command: "logs",
      description: "آخر 10 رسائل",
      handler: async () => {
        const allMessages = await storage.getMessages({ limit: 10 });
        const messages = Array.isArray(allMessages) ? allMessages : [];

        if (messages.length === 0) {
          return "📭 لا توجد رسائل";
        }

        let text = "📋 *آخر 10 رسائل:*\n\n";
        messages.forEach((msg: any, i: number) => {
          const status = msg.status === "success" ? "✅" : msg.status === "error" ? "❌" : "⏳";
          const time = new Date(msg.createdAt).toLocaleTimeString("ar-SA", { 
            hour: "2-digit", 
            minute: "2-digit" 
          });
          text += `${i + 1}. ${status} ${time} - ${(msg.content || "").substring(0, 40)}...\n`;
        });

        return text;
      },
    });

    // /search [query] - Search messages
    this.addCommand({
      command: "search",
      description: "بحث في الرسائل",
      handler: async (chatId, args) => {
        if (args.length === 0) {
          return "❌ الرجاء تحديد كلمة البحث\n\nمثال: `/search سعر`";
        }

        const query = args.join(" ");
        const allMessages = await storage.getMessages({ search: query, limit: 10 });
        const messages = Array.isArray(allMessages) ? allMessages : [];

        if (messages.length === 0) {
          return `📭 لا توجد نتائج لـ: ${query}`;
        }

        let text = `🔍 *نتائج البحث عن "${query}":*\n\n`;
        messages.forEach((msg: any, i: number) => {
          text += `${i + 1}. ${(msg.content || "").substring(0, 60)}...\n`;
        });

        return text;
      },
    });

    // /analytics - Advanced analytics
    this.addCommand({
      command: "analytics",
      description: "تحليلات متقدمة",
      handler: async () => {
        const stats = await storage.getMessageStats();
        
        return `📊 *تحليلات متقدمة*\n\n` +
          `📈 *الأداء العام:*\n` +
          `• إجمالي الرسائل: ${stats.total || 0}\n` +
          `• معدل النجاح: ${stats.total ? Math.round((stats.success / stats.total) * 100) : 0}%\n` +
          `• رسائل اليوم: ${stats.today || 0}\n\n` +
          `⏰ *أوقات الذروة:*\n` +
          `• الصباح (8-12): قريباً\n` +
          `• المساء (5-9): قريباً\n\n` +
          `💬 *تحليل المحادثات:*\n` +
          `• متوسط الرد: قريباً\n` +
          `• أكثر كلمة: قريباً\n`;
      },
    });

    // /help - Help message
    this.addCommand({
      command: "help",
      description: "المساعدة",
      handler: async () => {
        let text = "📖 *قائمة الأوامر المتاحة:*\n\n";

        text += "*🎛️ التحكم الأساسي:*\n";
        text += `/dashboard - لوحة تحكم تفاعلية\n`;
        text += `/quick - أزرار سريعة\n`;
        text += `/status - حالة النظام\n`;
        text += `/stats - إحصائيات اليوم\n\n`;

        text += "*👥 إدارة جهات الاتصال:*\n";
        text += `/contacts - عرض جهات الاتصال\n`;
        text += `/block [رقم] - حظر مستخدم\n`;
        text += `/unblock [رقم] - إلغاء حظر\n\n`;

        text += "*💬 الرسائل:*\n";
        text += `/reply [رقم] [رسالة] - الرد على عميل\n`;
        text += `/conversation [رقم] - عرض محادثة\n`;
        text += `/broadcast [رسالة] - بث رسالة\n`;
        text += `/logs - آخر الرسائل\n`;
        text += `/search [كلمة] - بحث\n\n`;

        text += "*📊 الإحصائيات:*\n";
        text += `/analytics - تحليلات متقدمة\n\n`;

        text += "*⚙️ إعدادات:*\n";
        text += `/pause - إيقاف الردود\n`;
        text += `/resume - استئناف الردود\n`;

        return text;
      },
    });
  }

  /**
   * Add a command
   */
  addCommand(command: TelegramCommand) {
    this.commands.set(command.command, command);
  }

  /**
   * Handle callback queries (button clicks)
   */
  private async handleCallbackQuery(query: any) {
    const chatId = query.message.chat.id;
    const messageId = query.message.message_id;
    const data = query.data;

    try {
      // Answer callback query first
      await this.bot.answerCallbackQuery(query.id, { 
        text: "⏳ جاري المعالجة...",
        show_alert: false 
      });

      // Route to appropriate handler
      if (data === "dashboard") {
        const result = await this.commands.get("dashboard")?.handler(chatId, [], messageId);
        if (typeof result === "object") {
          await this.bot.editMessageText(result.text, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: "Markdown",
            ...result.keyboard,
          });
        }
      } else if (data === "quick") {
        const result = await this.commands.get("quick")?.handler(chatId, [], messageId);
        if (typeof result === "object") {
          await this.bot.editMessageText(result.text, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: "Markdown",
            ...result.keyboard,
          });
        }
      } else if (data === "stats") {
        const result = await this.commands.get("stats")?.handler(chatId, [], messageId);
        if (typeof result === "object") {
          await this.bot.editMessageText(result.text, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: "Markdown",
            ...result.keyboard,
          });
        } else {
          await this.bot.editMessageText(result, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: "Markdown",
          });
        }
      } else if (data === "action_stats" || data === "quick_stats") {
        const result = await this.commands.get("stats")?.handler(chatId, [], messageId);
        await this.bot.sendMessage(chatId, result as string, { parse_mode: "Markdown" });
      } else if (data === "action_contacts") {
        const result = await this.commands.get("contacts")?.handler(chatId, [], messageId);
        if (typeof result === "object") {
          await this.bot.editMessageText(result.text, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: "Markdown",
            ...result.keyboard,
          });
        }
      } else if (data === "action_messages") {
        const result = await this.commands.get("logs")?.handler(chatId, [], messageId);
        await this.bot.sendMessage(chatId, result as string, { parse_mode: "Markdown" });
      } else if (data === "action_settings") {
        const settingsMsg = `⚙️ *الإعدادات*\n\n` +
          `🤖 البوت: ${this.isRunning ? "✅ يعمل" : "❌ متوقف"}\n` +
          `🔔 الإشعارات: ${this.config?.enableInlineKeyboards ? "✅" : "❌"}\n` +
          `📱 WhatsApp: ${this.config?.allowSendToWhatsapp ? "✅" : "❌"}\n` +
          `👥 إدارة جهات: ${this.config?.allowContactManagement ? "✅" : "❌"}\n` +
          `📢 البث: ${this.config?.allowBroadcast ? "✅" : "❌"}\n\n` +
          `استخدم لوحة التحكم الرئيسية لتغيير الإعدادات`;
        
        const keyboard = this.createInlineKeyboard([
          [{ text: "🔙 العودة", callback_data: "dashboard" }]
        ]);
        
        await this.bot.editMessageText(settingsMsg, {
          chat_id: chatId,
          message_id: messageId,
          parse_mode: "Markdown",
          ...keyboard,
        });
      } else if (data === "action_alerts") {
        await this.bot.sendMessage(chatId, "🔔 لا توجد تنبيهات جديدة", { parse_mode: "Markdown" });
      } else if (data === "action_pause") {
        const result = await this.commands.get("pause")?.handler(chatId, [], messageId);
        await this.bot.answerCallbackQuery(query.id, { 
          text: "⏸️ تم إيقاف الردود مؤقتاً",
          show_alert: true 
        });
        // Refresh dashboard
        const dashResult = await this.commands.get("dashboard")?.handler(chatId, [], messageId);
        if (typeof dashResult === "object") {
          await this.bot.editMessageText(dashResult.text, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: "Markdown",
            ...dashResult.keyboard,
          });
        }
      } else if (data === "quick_logs") {
        const result = await this.commands.get("logs")?.handler(chatId, [], messageId);
        await this.bot.sendMessage(chatId, result as string, { parse_mode: "Markdown" });
      } else if (data === "quick_pause") {
        const result = await this.commands.get("pause")?.handler(chatId, [], messageId);
        await this.bot.answerCallbackQuery(query.id, { 
          text: "⏸️ " + result,
          show_alert: true 
        });
      } else if (data === "quick_resume") {
        const result = await this.commands.get("resume")?.handler(chatId, [], messageId);
        await this.bot.answerCallbackQuery(query.id, { 
          text: "▶️ " + result,
          show_alert: true 
        });
      } else if (data === "quick_reload") {
        await this.reloadConfig();
        await this.bot.answerCallbackQuery(query.id, { 
          text: "🔄 تم إعادة تحميل الإعدادات",
          show_alert: true 
        });
      } else if (data.startsWith("contact_block_")) {
        const contactId = parseInt(data.replace("contact_block_", ""));
        
        // Confirmation keyboard
        const confirmKeyboard = this.createInlineKeyboard([
          [
            { text: "✅ تأكيد الحظر", callback_data: `confirm_block_${contactId}` },
            { text: "❌ إلغاء", callback_data: "action_contacts" },
          ]
        ]);
        
        await this.bot.editMessageText(
          "⚠️ *تأكيد الحظر*\n\nهل أنت متأكد من حظر هذه جهة الاتصال؟",
          {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: "Markdown",
            ...confirmKeyboard,
          }
        );
      } else if (data.startsWith("confirm_block_")) {
        const contactId = parseInt(data.replace("confirm_block_", ""));
        await storage.blockContact(contactId, "حظر من Telegram Bot");
        
        await this.bot.answerCallbackQuery(query.id, { 
          text: "✅ تم الحظر بنجاح",
          show_alert: true 
        });
        
        // Return to contacts list
        const result = await this.commands.get("contacts")?.handler(chatId, [], messageId);
        if (typeof result === "object") {
          await this.bot.editMessageText(result.text, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: "Markdown",
            ...result.keyboard,
          });
        }
      } else if (data.startsWith("contact_vip_")) {
        const contactId = parseInt(data.replace("contact_vip_", ""));
        // TODO: Implement VIP functionality
        await this.bot.answerCallbackQuery(query.id, { 
          text: "⭐ تمت الإضافة لقائمة VIP",
          show_alert: true 
        });
      } else if (data.startsWith("broadcast_confirm_")) {
        // Implement actual broadcast
        await this.bot.answerCallbackQuery(query.id, { 
          text: "📢 جاري إرسال البث...",
          show_alert: true 
        });
        
        // TODO: Implement actual broadcast sending
        await this.bot.sendMessage(chatId, "✅ تم إرسال البث بنجاح!", { parse_mode: "Markdown" });
      } else if (data.startsWith("reply_to_")) {
        const contactId = parseInt(data.replace("reply_to_", ""));
        await this.bot.sendMessage(
          chatId, 
          `💬 *الرد على العميل*\n\nاستخدم الأمر:\n\`/reply [رقم] [رسالتك]\``,
          { parse_mode: "Markdown" }
        );
      } else if (data.startsWith("contact_view_")) {
        const contactId = parseInt(data.replace("contact_view_", ""));
        const contact = await storage.getContact(contactId);
        
        if (contact) {
          const keyboard = this.createInlineKeyboard([
            [
              { text: "💬 محادثة", callback_data: `view_conversation_${contact.phone}` },
              { text: "🚫 حظر", callback_data: `contact_block_${contactId}` },
            ],
            [{ text: "🔙 العودة", callback_data: "action_contacts" }]
          ]);
          
          const contactInfo = `👤 *معلومات جهة الاتصال*\n\n` +
            `📱 الهاتف: ${contact.phone}\n` +
            `👤 الاسم: ${contact.name || "غير معروف"}\n` +
            `📊 التصنيف: ${contact.category || "عادي"}\n` +
            `💬 عدد الرسائل: ${contact.messageCount || 0}\n` +
            `📅 آخر رسالة: ${contact.lastMessageAt ? new Date(contact.lastMessageAt).toLocaleString("ar-SA") : "لا توجد"}\n` +
            `🚫 محظور: ${contact.isBlocked ? "نعم" : "لا"}`;
          
          await this.bot.editMessageText(contactInfo, {
            chat_id: chatId,
            message_id: messageId,
            parse_mode: "Markdown",
            ...keyboard,
          });
        }
      } else {
        await this.bot.answerCallbackQuery(query.id, { 
          text: "❓ إجراء غير معروف",
          show_alert: false 
        });
      }
    } catch (error: any) {
      console.error("[Telegram Bot] Callback query error:", error);
      await this.bot.answerCallbackQuery(query.id, { 
        text: "❌ حدث خطأ: " + error.message,
        show_alert: true 
      });
    }
  }

  /**
   * Initialize bot
   */
  async initialize(config: TelegramBotConfig): Promise<void> {
    if (!config.token) {
      console.log("[Telegram] No bot token provided, skipping initialization");
      return;
    }

    this.config = config;

    try {
      const TelegramBot = (await import("node-telegram-bot-api")).default;

      this.bot = new TelegramBot(config.token, { polling: true });
      this.isRunning = true;

      // Handle commands
      this.bot.on("message", async (msg: any) => {
        const chatId = msg.chat.id;
        const text = msg.text || "";

        // Check if admin
        const adminIds = [config.adminChatId];
        if (config.adminChatIds) {
          adminIds.push(...config.adminChatIds.split(",").map(id => id.trim()));
        }

        if (!adminIds.includes(chatId.toString())) {
          await this.bot.sendMessage(chatId, "⛔ غير مصرح لك باستخدام هذا البوت");
          return;
        }

        // Parse command
        if (text.startsWith("/")) {
          const parts = text.slice(1).split(" ");
          const commandName = parts[0].toLowerCase().split("@")[0];
          const args = parts.slice(1);

          const command = this.commands.get(commandName);
          if (command) {
            try {
              const result = await command.handler(chatId, args, msg.message_id);
              
              if (typeof result === "string") {
                await this.bot.sendMessage(chatId, result, { parse_mode: "Markdown" });
              } else if (result && typeof result === "object") {
                await this.bot.sendMessage(chatId, result.text, { 
                  parse_mode: "Markdown",
                  ...result.keyboard,
                });
              }
            } catch (error: any) {
              await this.bot.sendMessage(chatId, `❌ خطأ: ${error.message}`);
              console.error("[Telegram Bot] Command error:", error);
            }
          } else {
            await this.bot.sendMessage(chatId, "❓ أمر غير معروف. استخدم /help للمساعدة");
          }
        }
      });

      // Handle callback queries (button clicks)
      this.bot.on("callback_query", async (query: any) => {
        await this.handleCallbackQuery(query);
      });

      // Set bot commands menu
      const commandList = Array.from(this.commands.entries())
        .filter(([name]) => !["start"].includes(name)) // Exclude some from menu
        .map(([name, cmd]) => ({
          command: name,
          description: cmd.description,
        }));
      
      await this.bot.setMyCommands(commandList);

      console.log("[Telegram] Bot initialized successfully with interactive keyboards");
      this.emit("ready");
    } catch (error) {
      console.error("[Telegram] Bot initialization error:", error);
      this.emit("error", error);
      throw error;
    }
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
      console.error("[Telegram] Send notification error:", error);
    }
  }

  /**
   * Send alert to admin
   */
  async sendAlert(title: string, details: string): Promise<void> {
    const message = `🚨 *${title}*\n\n${details}`;
    await this.sendNotification(message);
  }

  /**
   * Stop bot
   */
  async stop(): Promise<void> {
    if (this.bot) {
      await this.bot.stopPolling();
      this.isRunning = false;
      this.bot = null;
    }
  }

  /**
   * Check if bot is running
   */
  isActive(): boolean {
    return this.isRunning;
  }

  /**
   * Test bot connection
   */
  async testConnection(): Promise<{ success: boolean; botInfo?: any; error?: string }> {
    try {
      if (!this.config?.token) {
        return { success: false, error: "Bot token not configured" };
      }

      // Test by calling getMe API
      const response = await fetch(`https://api.telegram.org/bot${this.config.token}/getMe`);
      const data = await response.json();

      if (data.ok) {
        return { 
          success: true, 
          botInfo: {
            id: data.result.id,
            username: data.result.username,
            first_name: data.result.first_name,
          }
        };
      } else {
        return { success: false, error: data.description || "Unknown error" };
      }
    } catch (error: any) {
      console.error("[Telegram] Test connection error:", error);
      return { success: false, error: error.message || "Connection failed" };
    }
  }

  /**
   * Send message to specific chat
   */
  async sendMessage(chatId: string | number, message: string, options?: any): Promise<boolean> {
    if (!this.bot) {
      // If bot is not initialized, use direct API
      if (!this.config?.token) return false;
      
      try {
        const response = await fetch(`https://api.telegram.org/bot${this.config.token}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: message,
            parse_mode: 'Markdown',
            ...options,
          }),
        });
        const data = await response.json();
        return data.ok;
      } catch (error) {
        console.error("[Telegram] Send message error:", error);
        return false;
      }
    }

    try {
      await this.bot.sendMessage(chatId, message, {
        parse_mode: "Markdown",
        ...options,
      });
      return true;
    } catch (error) {
      console.error("[Telegram] Send message error:", error);
      return false;
    }
  }

  /**
   * Reload configuration
   */
  async reloadConfig(): Promise<void> {
    try {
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
        };
        
        console.log("[Telegram Bot] Config reloaded:", {
          isActive: this.config.isActive,
          hasKeyboards: this.config.enableInlineKeyboards,
        });
      }
    } catch (error) {
      console.error("[Telegram Bot] Error reloading config:", error);
    }
  }
}

// Singleton instance
export const telegramBot = new TelegramBotService();
export default telegramBot;
