/**
 * Seed Script - Add sample data for testing
 * Run with: npx tsx script/seed-data.ts
 */

import "dotenv/config";
import { db, pool } from "../server/db";
import { keywordRules, templates, contacts, groups, blockedWords } from "../shared/schema";

async function seed() {
  console.log("🌱 Seeding database with sample data...\n");

  try {
    // Sample Rules
    const sampleRules = [
      {
        name: "الترحيب الآلي",
        matchType: "contains",
        matchValue: "مرحبا,السلام عليكم,هلا,أهلا",
        action: "reply_text",
        responseText: "أهلاً وسهلاً بك! 👋\nكيف يمكنني مساعدتك اليوم؟",
        priority: 10,
        isActive: true,
        caseSensitive: false,
        applyToGroups: true,
        applyToPrivate: true,
      },
      {
        name: "الاستفسار عن الأسعار",
        matchType: "contains",
        matchValue: "سعر,كم,قيمة,تكلفة,أسعار",
        action: "reply_text",
        responseText: "شكراً لاهتمامك! 💰\nيمكنك الاطلاع على قائمة الأسعار من خلال موقعنا أو التواصل مع فريق المبيعات مباشرة.",
        priority: 8,
        isActive: true,
        caseSensitive: false,
        applyToGroups: false,
        applyToPrivate: true,
      },
      {
        name: "استفسار عن المنتجات",
        matchType: "contains",
        matchValue: "منتج,منتجات,بضاعة,سلعة,خدمات",
        action: "reply_text",
        responseText: "نقدم مجموعة متنوعة من المنتجات والخدمات! 🛍️\nما الذي تبحث عنه تحديداً؟",
        priority: 7,
        isActive: true,
        caseSensitive: false,
        applyToGroups: true,
        applyToPrivate: true,
      },
      {
        name: "طلب الدعم الفني",
        matchType: "contains",
        matchValue: "مشكلة,مساعدة,دعم,لا يعمل,خطأ",
        action: "forward",
        responseText: "نأسف للإزعاج! 🔧\nسيتواصل معك فريق الدعم الفني في أقرب وقت.",
        priority: 9,
        isActive: true,
        caseSensitive: false,
        applyToGroups: true,
        applyToPrivate: true,
      },
      {
        name: "الإجابة على أوقات العمل",
        matchType: "contains",
        matchValue: "أوقات,دوام,ساعات,متى,مفتوح",
        action: "reply_text",
        responseText: "⏰ أوقات العمل:\nالأحد - الخميس: 9 ص - 6 م\nالجمعة والسبت: عطلة\n\nنسعد بخدمتكم!",
        priority: 6,
        isActive: true,
        caseSensitive: false,
        applyToGroups: true,
        applyToPrivate: true,
      },
      {
        name: "رد AI ذكي (معطل)",
        matchType: "regex",
        matchValue: ".*",
        action: "ai_response",
        responseText: "",
        priority: 1,
        isActive: false,
        caseSensitive: false,
        applyToGroups: false,
        applyToPrivate: true,
      },
    ];

    // Sample Templates
    const sampleTemplates = [
      {
        name: "رسالة ترحيب",
        content: "أهلاً وسهلاً {{name}}! 👋\nنحن سعداء بتواصلك معنا.\nكيف يمكننا خدمتك اليوم؟",
        category: "welcome",
        variables: "name",
        isActive: true,
      },
      {
        name: "تأكيد الطلب",
        content: "✅ تم استلام طلبك بنجاح!\n\nرقم الطلب: {{orderNumber}}\nالمبلغ: {{amount}} ريال\n\nسيتم التواصل معك قريباً للتأكيد.",
        category: "orders",
        variables: "orderNumber,amount",
        isActive: true,
      },
      {
        name: "إشعار الشحن",
        content: "📦 تم شحن طلبك!\n\nرقم التتبع: {{trackingNumber}}\nالناقل: {{carrier}}\n\nيمكنك تتبع شحنتك من خلال الرابط التالي:\n{{trackingUrl}}",
        category: "shipping",
        variables: "trackingNumber,carrier,trackingUrl",
        isActive: true,
      },
      {
        name: "رسالة خارج الدوام",
        content: "شكراً لتواصلك! 🌙\n\nنحن حالياً خارج أوقات العمل.\nسنرد على رسالتك في أقرب وقت ممكن خلال ساعات الدوام الرسمي.\n\n⏰ الأحد - الخميس: 9 ص - 6 م",
        category: "auto-reply",
        variables: "",
        isActive: true,
      },
      {
        name: "عرض خاص",
        content: "🎉 عرض خاص لك {{name}}!\n\nاحصل على خصم {{discount}}% على جميع المنتجات!\n\nالعرض ساري حتى {{endDate}}\n\nاستخدم كود: {{promoCode}}",
        category: "promotions",
        variables: "name,discount,endDate,promoCode",
        isActive: true,
      },
      {
        name: "طلب تقييم",
        content: "مرحباً {{name}}! ⭐\n\nنأمل أن تكون تجربتك معنا رائعة!\n\nسنكون ممتنين لو شاركتنا رأيك وتقييمك:\n{{reviewLink}}\n\nشكراً لثقتك بنا! 🙏",
        category: "feedback",
        variables: "name,reviewLink",
        isActive: true,
      },
      {
        name: "تذكير بالموعد",
        content: "📅 تذكير بموعدك!\n\nعزيزي/عزيزتي {{name}}\n\nلديك موعد يوم {{date}} الساعة {{time}}\n\nالموقع: {{location}}\n\nنتطلع لرؤيتك!",
        category: "reminders",
        variables: "name,date,time,location",
        isActive: true,
      },
    ];

    // Sample Contacts
    const sampleContacts = [
      { phone: "966501234567", name: "أحمد محمد", category: "vip", platform: "whatsapp", notes: "عميل VIP - شركة ABC", isBlocked: false },
      { phone: "966509876543", name: "سارة علي", category: "normal", platform: "whatsapp", notes: "مهتمة بخدمات التسويق", isBlocked: false },
      { phone: "966551112222", name: "محمد خالد", category: "normal", platform: "whatsapp", notes: "", isBlocked: false },
      { phone: "966553334444", name: "فاطمة أحمد", category: "vip", platform: "telegram", notes: "شريك تجاري", isBlocked: false },
      { phone: "966555556666", name: "عمر سعيد", category: "blocked", platform: "whatsapp", notes: "سبام", isBlocked: true },
    ];

    // Sample Groups
    const sampleGroups = [
      { groupId: "120363xxx@g.us", name: "فريق المبيعات", platform: "whatsapp", memberCount: 15, isActive: true },
      { groupId: "120363yyy@g.us", name: "الدعم الفني", platform: "whatsapp", memberCount: 8, isActive: true },
      { groupId: "-1001234567890", name: "إعلانات العملاء", platform: "telegram", memberCount: 250, isActive: true },
    ];

    // Sample Blocked Words
    const sampleBlockedWords = [
      { word: "سبام", matchType: "exact", action: "block", severity: "high", isActive: true },
      { word: "احتيال", matchType: "contains", action: "warn", severity: "medium", isActive: true },
      { word: "نصب", matchType: "contains", action: "block", severity: "high", isActive: true },
    ];

    // Insert data
    console.log("📝 Adding rules...");
    for (const rule of sampleRules) {
      await db.insert(keywordRules).values(rule).onConflictDoNothing();
    }

    console.log("📄 Adding templates...");
    for (const template of sampleTemplates) {
      await db.insert(templates).values(template).onConflictDoNothing();
    }

    console.log("👥 Adding contacts...");
    for (const contact of sampleContacts) {
      await db.insert(contacts).values(contact).onConflictDoNothing();
    }

    console.log("👥 Adding groups...");
    for (const group of sampleGroups) {
      await db.insert(groups).values(group).onConflictDoNothing();
    }

    console.log("🚫 Adding blocked words...");
    for (const word of sampleBlockedWords) {
      await db.insert(blockedWords).values(word).onConflictDoNothing();
    }

    console.log("\n✅ Seed completed successfully!");
    console.log(`   - ${sampleRules.length} rules`);
    console.log(`   - ${sampleTemplates.length} templates`);
    console.log(`   - ${sampleContacts.length} contacts`);
    console.log(`   - ${sampleGroups.length} groups`);
    console.log(`   - ${sampleBlockedWords.length} blocked words`);

  } catch (error) {
    console.error("❌ Seed failed:", error);
  } finally {
    await pool.end();
  }
}

seed();
