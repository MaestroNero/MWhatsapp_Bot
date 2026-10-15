import { db } from "./db";
import { users, messages, contacts, keywordRules, templates, workflows, type InsertKeywordRule, type InsertTemplate } from "@shared/schema";
import { and, or } from "drizzle-orm";
import { CommerceStore } from "./stores/commerce";

export { hashPassword, verifyPassword } from "./stores/passwords";

// ========================
// DATABASE STORAGE
// Domain methods live in server/stores/* and are layered by inheritance:
// users → messages → analytics → contacts → automation → settings → workflows → commerce.
// Seeding stays here because it touches several domains.
// ========================
export class DatabaseStorage extends CommerceStore {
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
