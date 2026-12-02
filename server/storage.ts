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
        displayName: "Platform Admin",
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
          name: "Welcome",
          content: "Welcome! How can we help you today?",
          category: "welcome",
          isActive: true,
        },
        {
          name: "Business hours",
          content: "Hours: Sat–Thu 9 AM – 6 PM. Friday closed.",
          category: "info",
          isActive: true,
        },
        {
          name: "Thanks",
          content: "Thank you for reaching out. We appreciate your time.",
          category: "general",
          isActive: true,
        },
        {
          name: "Pricing",
          content: "Ask our sales team for the latest offers and pricing.",
          category: "sales",
          isActive: true,
        },
        {
          name: "After hours",
          content: "We are currently offline. We will reply during business hours.",
          category: "auto_reply",
          isActive: true,
        },
        {
          name: "Location",
          content: "Find us at https://maps.google.com",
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
          name: "Greeting",
          matchType: "contains",
          matchValue: "hi,hello,hey,good morning",
          action: "reply_text",
          responseText: "Hello! How can I help you?",
          priority: 1,
          isActive: true,
          applyToGroups: true,
          applyToPrivate: true,
        },
        {
          name: "Business hours",
          matchType: "contains",
          matchValue: "hours,open,when are you open,business hours",
          action: "reply_text",
          responseText: "We are open Sat–Thu, 9 AM to 6 PM. Friday is closed.",
          priority: 2,
          isActive: true,
          applyToGroups: true,
          applyToPrivate: true,
        },
        {
          name: "Pricing",
          matchType: "contains",
          matchValue: "price,cost,how much,pricing",
          action: "reply_text",
          responseText: "Thanks for asking — our team can share the latest pricing.",
          priority: 3,
          isActive: true,
          applyToGroups: false,
          applyToPrivate: true,
        },
        {
          name: "Location",
          matchType: "contains",
          matchValue: "address,location,where,directions",
          action: "reply_text",
          responseText: "Our demo address is listed on example.com / maps.google.com",
          priority: 4,
          isActive: true,
          applyToGroups: true,
          applyToPrivate: true,
        },
        {
          name: "Thanks",
          matchType: "contains",
          matchValue: "thanks,thank you",
          action: "reply_text",
          responseText: "You are welcome!",
          priority: 5,
          isActive: true,
          applyToGroups: true,
          applyToPrivate: true,
        },
        {
          name: "Help request",
          matchType: "contains",
          matchValue: "help,need help,problem,support",
          action: "reply_text",
          responseText: "Of course — tell us what you need and we will assist.",
          priority: 6,
          isActive: true,
          applyToGroups: false,
          applyToPrivate: true,
        },
        {
          name: "Suspicious link",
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
          name: "Farewell",
          matchType: "contains",
          matchValue: "bye,goodbye,see you",
          action: "reply_text",
          responseText: "Goodbye! Have a great day.",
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
