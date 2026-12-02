/**
 * Fictional workspace sample for screenshots and a publishable demo database.
 * No real phone numbers, emails, tokens, or customer records.
 *
 * Run: npx tsx script/seed-public-demo.ts
 */
import "dotenv/config";
import { db, pool } from "../server/db";
import { contacts, messages } from "../shared/schema";
import { storage } from "../server/storage";
import { eq } from "drizzle-orm";

const DEMO_TAG = "public-demo";

const people = [
  { phone: "966500000001", name: "عميل تجريبي", platform: "whatsapp", category: "vip", notes: "سجل تجريبي — ليس عميلاً حقيقياً" },
  { phone: "966500000002", name: "سارة نموذج", platform: "whatsapp", category: "normal", notes: "بيانات وهمية للعرض" },
  { phone: "tg:100000001", name: "قناة التجربة", platform: "telegram", category: "normal", notes: "معرّف تجريبي" },
  { phone: "fb:100000002", name: "صفحة النموذج", platform: "messenger", category: "normal", notes: "معرّف تجريبي" },
];

const threads: Array<{ phone: string; name: string; platform: string; lines: Array<{ direction: "inbound" | "outbound"; text: string; ai?: string }> }> = [
  {
    phone: "966500000001",
    name: "عميل تجريبي",
    platform: "whatsapp",
    lines: [
      { direction: "inbound", text: "السلام عليكم، أبغى أعرف أوقات العمل" },
      { direction: "outbound", text: "وعليكم السلام. الدوام التجريبي من 9 صباحاً حتى 6 مساءً." },
      { direction: "inbound", text: "تمام، شكراً" },
    ],
  },
  {
    phone: "966500000002",
    name: "سارة نموذج",
    platform: "whatsapp",
    lines: [
      { direction: "inbound", text: "كم سعر الباقة التجريبية؟" },
      { direction: "outbound", text: "الباقة التجريبية للعرض فقط، بدون دفع حقيقي.", ai: "الباقة التجريبية للعرض فقط، بدون دفع حقيقي." },
    ],
  },
  {
    phone: "tg:100000001",
    name: "قناة التجربة",
    platform: "telegram",
    lines: [
      { direction: "inbound", text: "مرحبا، هل الطلب التجريبي وصل؟" },
      { direction: "outbound", text: "نعم، هذا رد نموذجي داخل صندوق الوارد الموحّد." },
    ],
  },
  {
    phone: "fb:100000002",
    name: "صفحة النموذج",
    platform: "messenger",
    lines: [
      { direction: "inbound", text: "أبغى رابط الموقع التجريبي" },
      { direction: "outbound", text: "هذا مثال فقط: https://example.com" },
    ],
  },
];

async function main() {
  await storage.seedDefaults();

  for (const person of people) {
    const [existing] = await db.select({ id: contacts.id }).from(contacts).where(eq(contacts.phone, person.phone)).limit(1);
    if (existing) continue;
    await db.insert(contacts).values({
      phone: person.phone,
      name: person.name,
      platform: person.platform,
      category: person.category,
      notes: person.notes,
      tags: DEMO_TAG,
      totalMessages: 2,
      isBlocked: false,
    });
  }

  const [already] = await db.select({ id: messages.id }).from(messages).where(eq(messages.webhookId, DEMO_TAG)).limit(1);
  if (!already) {
    let n = 0;
    for (const thread of threads) {
      for (const line of thread.lines) {
        n += 1;
        await db.insert(messages).values({
          messageId: `${DEMO_TAG}-${n}`,
          webhookId: DEMO_TAG,
          senderName: line.direction === "inbound" ? thread.name : "NexusFlow",
          senderPhone: thread.phone,
          senderPlatform: thread.platform,
          content: line.text,
          messageType: "text",
          status: "success",
          aiResponse: line.ai ?? null,
          responseMethod: line.ai ? "rule" : line.direction === "outbound" ? "manual" : null,
          conversationId: thread.phone,
          direction: line.direction,
          isGroup: false,
        });
      }
    }
    console.log(`Inserted ${n} fictional messages`);
  } else {
    console.log("Demo messages already present");
  }

  console.log("Public demo seed ready");
  await pool.end();
}

main().catch(async (error) => {
  console.error(error);
  await pool.end();
  process.exit(1);
});
