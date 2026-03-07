/**
 * Telegram Admin Bot
 * Provides admin controls via Telegram commands
 */

import { EventEmitter } from "events";
import { storage } from "../storage";

export interface TelegramBotConfig {
  token: string;
  adminChatId: string;
  isActive: boolean;
}

export interface TelegramCommand {
  command: string;
  description: string;
  handler: (chatId: number, args: string[]) => Promise<string>;
}

class TelegramBotService extends EventEmitter {
  private bot: any = null;
  private config: TelegramBotConfig | null = null;
  private isRunning = false;
  private commands: Map<string, TelegramCommand> = new Map();

  constructor() {
    super();
    this.registerCommands();
  }

  /**
   * Register all bot commands
   */
  private registerCommands() {
    // /start - Welcome message
    this.addCommand({
      command: "start",
      description: "عرض القائمة الرئيسية",
      handler: async () => {
        return `🤖 *NexusFlow Admin Bot*\n\n` +
          `مرحباً بك في بوت إدارة NexusFlow!\n\n` +
          `*الأوامر المتاحة:*\n` +
          `/status - حالة النظام\n` +
          `/stats - إحصائيات اليوم\n` +
          `/block [رقم] - حظر مستخدم\n` +
          `/unblock [رقم] - إلغاء حظر\n` +
          `/pause - إيقاف الردود\n` +
          `/resume - استئناف الردود\n` +
          `/addword [كلمة] - إضافة كلمة محظورة\n` +
          `/removeword [كلمة] - حذف كلمة محظورة\n` +
          `/logs - آخر 10 رسائل\n` +
          `/search [كلمة] - بحث في الرسائل\n` +
          `/broadcast [رسالة] - إرسال رسالة للجميع\n` +
          `/help - المساعدة`;
      },
    });

    // /status - System status
    this.addCommand({
      command: "status",
      description: "حالة النظام",
      handler: async () => {
        const waStatus = "✅ متصل"; // Get from whatsapp service
        const aiStatus = process.env.OPENAI_API_KEY ? "✅ مفعل" : "❌ غير مفعل";

        return `📊 *حالة النظام*\n\n` +
          `📱 WhatsApp: ${waStatus}\n` +
          `🤖 AI: ${aiStatus}\n` +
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
          `📨 إجمالي الرسائل: ${stats.total}\n` +
          `✅ نجاح: ${stats.success}\n` +
          `❌ فشل: ${stats.error}\n` +
          `📅 اليوم: ${stats.today}\n`;
      },
    });

    // /block [phone] - Block user
    this.addCommand({
      command: "block",
      description: "حظر مستخدم",
      handler: async (chatId, args) => {
        if (args.length === 0) {
          return "❌ الرجاء تحديد رقم الهاتف\n\nمثال: `/block 966501234567`";
        }

        const phone = args[0].replace(/[^0-9]/g, "");
        const contact = await storage.getContactByPhone(phone);

        if (contact) {
          await storage.blockContact(contact.id, "تم الحظر من Telegram Bot");
          return `✅ تم حظر ${phone}`;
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
        if (args.length === 0) {
          return "❌ الرجاء تحديد رقم الهاتف\n\nمثال: `/unblock 966501234567`";
        }

        const phone = args[0].replace(/[^0-9]/g, "");
        const contact = await storage.getContactByPhone(phone);

        if (contact) {
          await storage.unblockContact(contact.id);
          return `✅ تم إلغاء حظر ${phone}`;
        }

        return `❌ جهة الاتصال غير موجودة: ${phone}`;
      },
    });

    // /pause - Pause auto-replies
    this.addCommand({
      command: "pause",
      description: "إيقاف الردود مؤقتاً",
      handler: async () => {
        await storage.updateAiConfig({ isActive: false });
        return "⏸️ تم إيقاف الردود التلقائية";
      },
    });

    // /resume - Resume auto-replies
    this.addCommand({
      command: "resume",
      description: "استئناف الردود",
      handler: async () => {
        await storage.updateAiConfig({ isActive: true });
        return "▶️ تم استئناف الردود التلقائية";
      },
    });

    // /addword [word] - Add blocked word
    this.addCommand({
      command: "addword",
      description: "إضافة كلمة محظورة",
      handler: async (chatId, args) => {
        if (args.length === 0) {
          return "❌ الرجاء تحديد الكلمة\n\nمثال: `/addword كلمة`";
        }

        const word = args.join(" ");
        await storage.createBlockedWord({
          word,
          matchType: "contains",
          severity: "medium",
          action: "warn",
        });

        return `✅ تم إضافة الكلمة المحظورة: ${word}`;
      },
    });

    // /removeword [word] - Remove blocked word
    this.addCommand({
      command: "removeword",
      description: "حذف كلمة محظورة",
      handler: async (chatId, args) => {
        if (args.length === 0) {
          return "❌ الرجاء تحديد الكلمة\n\nمثال: `/removeword كلمة`";
        }

        const word = args.join(" ");
        const blockedWords = await storage.getBlockedWords();
        const found = blockedWords.find((w: any) => w.word === word);

        if (found) {
          await storage.deleteBlockedWord(found.id);
          return `✅ تم حذف الكلمة: ${word}`;
        }

        return `❌ الكلمة غير موجودة: ${word}`;
      },
    });

    // /logs - Last 10 messages
    this.addCommand({
      command: "logs",
      description: "آخر 10 رسائل",
      handler: async () => {
        const messages = await storage.getMessages({ limit: 10 });

        if (messages.length === 0) {
          return "📭 لا توجد رسائل";
        }

        let text = "📋 *آخر 10 رسائل:*\n\n";
        messages.forEach((msg: any, i: number) => {
          const status = msg.status === "success" ? "✅" : msg.status === "error" ? "❌" : "⏳";
          text += `${i + 1}. ${status} ${msg.platform || "unknown"} - ${(msg.content || "").substring(0, 50)}...\n`;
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
        const messages = await storage.getMessages({ search: query, limit: 10 });

        if (messages.length === 0) {
          return `📭 لا توجد نتائج لـ: ${query}`;
        }

        let text = `🔍 *نتائج البحث عن "${query}":*\n\n`;
        messages.forEach((msg: any, i: number) => {
          text += `${i + 1}. ${(msg.content || "").substring(0, 80)}...\n`;
        });

        return text;
      },
    });

    // /help - Help message
    this.addCommand({
      command: "help",
      description: "المساعدة",
      handler: async () => {
        let text = "📖 *قائمة الأوامر المتاحة:*\n\n";

        this.commands.forEach((cmd, name) => {
          text += `/${name} - ${cmd.description}\n`;
        });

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
        if (config.adminChatId && chatId.toString() !== config.adminChatId) {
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
              const response = await command.handler(chatId, args);
              await this.bot.sendMessage(chatId, response, { parse_mode: "Markdown" });
            } catch (error: any) {
              await this.bot.sendMessage(chatId, `❌ خطأ: ${error.message}`);
            }
          } else {
            await this.bot.sendMessage(chatId, "❓ أمر غير معروف. استخدم /help للمساعدة");
          }
        }
      });

      // Set bot commands menu
      const commandList = Array.from(this.commands.entries()).map(([name, cmd]) => ({
        command: name,
        description: cmd.description,
      }));
      await this.bot.setMyCommands(commandList);

      console.log("[Telegram] Bot initialized successfully");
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
  async sendNotification(message: string, options?: { silent?: boolean }): Promise<void> {
    if (!this.bot || !this.config?.adminChatId) return;

    try {
      await this.bot.sendMessage(this.config.adminChatId, message, {
        parse_mode: "Markdown",
        disable_notification: options?.silent,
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
}

// Singleton instance
export const telegramBot = new TelegramBotService();
export default telegramBot;
