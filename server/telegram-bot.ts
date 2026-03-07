/**
 * Telegram Bot Service
 * خدمة بوت تلجرام لإعادة توجيه الرسائل من واتساب
 */

import { db } from "./db";
import { telegramConfig, telegramForwardLog } from "../shared/schema";
import { eq } from "drizzle-orm";

interface TelegramMessage {
  chat_id: string;
  text: string;
  parse_mode?: "HTML" | "Markdown" | "MarkdownV2";
}

interface ForwardMessageData {
  messageId: string;
  senderPhone: string;
  senderName: string;
  messageContent: string;
  matchedKeyword?: string;
  isGroup?: boolean;
  groupName?: string;
}

class TelegramBotService {
  private botToken: string | null = null;
  private adminChatId: string | null = null;
  private isActive: boolean = false;
  private forwardEnabled: boolean = false;
  private forwardKeywords: string[] = [];
  private forwardAllMessages: boolean = false;
  private includeContactInfo: boolean = true;

  constructor() {
    this.loadConfig();
  }

  /**
   * تحميل الإعدادات من قاعدة البيانات
   */
  async loadConfig(): Promise<void> {
    try {
      const [config] = await db.select().from(telegramConfig).limit(1);
      
      if (config) {
        this.botToken = config.botToken;
        this.adminChatId = config.adminChatId;
        this.isActive = config.isActive;
        this.forwardEnabled = config.forwardEnabled;
        this.forwardKeywords = config.forwardKeywords 
          ? config.forwardKeywords.split(",").map(k => k.trim().toLowerCase()).filter(k => k.length > 0)
          : [];
        this.forwardAllMessages = config.forwardAllMessages;
        this.includeContactInfo = config.includeContactInfo;
        
        console.log("[Telegram Bot] Config loaded:", {
          isActive: this.isActive,
          forwardEnabled: this.forwardEnabled,
          keywordsCount: this.forwardKeywords.length
        });
      }
    } catch (error) {
      console.error("[Telegram Bot] Error loading config:", error);
    }
  }

  /**
   * إعادة تحميل الإعدادات (يُستدعى بعد تحديث الإعدادات)
   */
  async reloadConfig(): Promise<void> {
    await this.loadConfig();
  }

  /**
   * التحقق مما إذا كانت الرسالة تحتوي على كلمات مفتاحية للتوجيه
   */
  shouldForwardMessage(messageContent: string): { should: boolean; matchedKeyword?: string } {
    if (!this.isActive || !this.forwardEnabled) {
      return { should: false };
    }

    if (this.forwardAllMessages) {
      return { should: true, matchedKeyword: "all_messages" };
    }

    if (this.forwardKeywords.length === 0) {
      return { should: false };
    }

    const lowercaseContent = messageContent.toLowerCase();
    
    for (const keyword of this.forwardKeywords) {
      if (lowercaseContent.includes(keyword)) {
        return { should: true, matchedKeyword: keyword };
      }
    }

    return { should: false };
  }

  /**
   * إرسال رسالة إلى تلجرام
   */
  async sendMessage(chatId: string, text: string): Promise<{ success: boolean; messageId?: string; error?: string }> {
    // إعادة تحميل الإعدادات إذا لم يكن التوكن موجوداً
    if (!this.botToken) {
      await this.loadConfig();
    }
    
    if (!this.botToken) {
      return { success: false, error: "لم يتم إعداد توكن البوت" };
    }

    try {
      const url = `https://api.telegram.org/bot${this.botToken}/sendMessage`;
      console.log(`[Telegram Bot] Sending message to ${chatId}...`);
      
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          chat_id: chatId,
          text: text,
          parse_mode: "HTML",
        } as TelegramMessage),
      });

      const data = await response.json();
      
      if (data.ok) {
        console.log(`[Telegram Bot] Message sent successfully`);
        return { success: true, messageId: String(data.result.message_id) };
      } else {
        console.error(`[Telegram Bot] Send failed:`, data.description);
        return { success: false, error: data.description || "Unknown error" };
      }
    } catch (error: any) {
      console.error("[Telegram Bot] Send error:", error);
      return { success: false, error: error.message };
    }
  }

  /**
   * توجيه رسالة واتساب إلى تلجرام
   */
  async forwardMessage(data: ForwardMessageData): Promise<boolean> {
    if (!this.adminChatId) {
      console.log("[Telegram Bot] No admin chat ID configured");
      return false;
    }

    const { should, matchedKeyword } = this.shouldForwardMessage(data.messageContent);
    
    if (!should) {
      return false;
    }

    // بناء نص الرسالة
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

    // إرسال الرسالة
    const result = await this.sendMessage(this.adminChatId, messageText);

    // تسجيل محاولة الإرسال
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

    if (result.success) {
      console.log(`[Telegram Bot] Message forwarded successfully (keyword: ${matchedKeyword})`);
    } else {
      console.error(`[Telegram Bot] Forward failed: ${result.error}`);
    }

    return result.success;
  }

  /**
   * إرسال إشعار للأدمن
   */
  async notifyAdmin(title: string, body: string): Promise<boolean> {
    if (!this.isActive || !this.adminChatId) {
      return false;
    }

    const messageText = `⚠️ <b>${title}</b>\n\n${body}`;
    const result = await this.sendMessage(this.adminChatId, messageText);
    return result.success;
  }

  /**
   * اختبار اتصال البوت
   */
  async testConnection(tokenOverride?: string): Promise<{ success: boolean; botInfo?: any; error?: string }> {
    // إعادة تحميل الإعدادات أولاً
    await this.loadConfig();
    
    const token = tokenOverride || this.botToken;
    
    if (!token) {
      return { success: false, error: "لم يتم إدخال توكن البوت" };
    }

    try {
      const url = `https://api.telegram.org/bot${token}/getMe`;
      console.log("[Telegram Bot] Testing connection...");
      const response = await fetch(url);
      const data = await response.json();

      if (data.ok) {
        console.log("[Telegram Bot] Connection successful:", data.result.username);
        return { success: true, botInfo: data.result };
      } else {
        return { success: false, error: data.description };
      }
    } catch (error: any) {
      return { success: false, error: error.message };
    }
  }

  /**
   * الحصول على حالة البوت
   */
  getStatus(): { isActive: boolean; forwardEnabled: boolean; keywordsCount: number } {
    return {
      isActive: this.isActive,
      forwardEnabled: this.forwardEnabled,
      keywordsCount: this.forwardKeywords.length,
    };
  }
}

// إنشاء نسخة واحدة من الخدمة
export const telegramBot = new TelegramBotService();

export default telegramBot;
