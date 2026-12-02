/**
 * Fictional workspace sample for screenshots and a publishable demo database.
 * No real phone numbers, emails, tokens, or customer records.
 *
 * Run: npx tsx script/seed-public-demo.ts
 */
import "dotenv/config";
import { db, pool } from "../server/db";
import { contacts, messages, users } from "../shared/schema";
import { systemSettings } from "../shared/saas-schema";
import { storage } from "../server/storage";
import { eq } from "drizzle-orm";

const DEMO_TAG = "public-demo";

const people = [
  { phone: "966500000001", name: "Demo Customer", platform: "whatsapp", category: "vip", notes: "Fictional record — not a real customer" },
  { phone: "966500000002", name: "Sara Sample", platform: "whatsapp", category: "normal", notes: "Placeholder data for screenshots" },
  { phone: "tg:100000001", name: "Demo Channel", platform: "telegram", category: "normal", notes: "Fictional id" },
  { phone: "fb:100000002", name: "Sample Page", platform: "messenger", category: "normal", notes: "Fictional id" },
];

const threads: Array<{ phone: string; name: string; platform: string; lines: Array<{ direction: "inbound" | "outbound"; text: string; ai?: string }> }> = [
  {
    phone: "966500000001",
    name: "Demo Customer",
    platform: "whatsapp",
    lines: [
      { direction: "inbound", text: "Hi, what are your business hours?" },
      { direction: "outbound", text: "Hello! Demo hours are 9 AM to 6 PM." },
      { direction: "inbound", text: "Perfect, thanks" },
    ],
  },
  {
    phone: "966500000002",
    name: "Sara Sample",
    platform: "whatsapp",
    lines: [
      { direction: "inbound", text: "How much is the demo plan?" },
      { direction: "outbound", text: "The demo plan is for display only — no real charge.", ai: "The demo plan is for display only — no real charge." },
    ],
  },
  {
    phone: "tg:100000001",
    name: "Demo Channel",
    platform: "telegram",
    lines: [
      { direction: "inbound", text: "Hello, did the sample order arrive?" },
      { direction: "outbound", text: "Yes — this is a sample reply in the unified inbox." },
    ],
  },
  {
    phone: "fb:100000002",
    name: "Sample Page",
    platform: "messenger",
    lines: [
      { direction: "inbound", text: "Can I get the demo site link?" },
      { direction: "outbound", text: "Sample only: https://example.com" },
    ],
  },
];

async function main() {
  await storage.seedDefaults();
  await db.update(users).set({ displayName: "Platform Admin" }).where(eq(users.username, "admin"));

  // Prefer English public copy for the landing page.
  const [tagline] = await db.select().from(systemSettings).where(eq(systemSettings.key, "site_tagline")).limit(1);
  if (tagline) {
    await db.update(systemSettings).set({ value: "Multi-tenant WhatsApp automation platform" }).where(eq(systemSettings.key, "site_tagline"));
  } else {
    await db.insert(systemSettings).values({ key: "site_tagline", value: "Multi-tenant WhatsApp automation platform" });
  }

  await db.delete(messages).where(eq(messages.webhookId, DEMO_TAG));
  for (const person of people) {
    await db.delete(contacts).where(eq(contacts.phone, person.phone));
  }

  for (const person of people) {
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

  console.log(`Inserted ${n} fictional English messages`);
  console.log("Public demo seed ready");
  await pool.end();
}

main().catch(async (error) => {
  console.error(error);
  await pool.end();
  process.exit(1);
});
