import { randomUUID, createHash } from "node:crypto";
import { db } from "./db";
import { campaigns, messages } from "../shared/schema";
import { desc, eq } from "drizzle-orm";
import { campaignCounts, type CampaignRecipient } from "../shared/campaigns";

export async function createCampaign(content: string, recipients: CampaignRecipient[], mediaUrl?: string, createdBy?: number) {
  const id = `bc_${randomUUID()}`;
  await db.insert(campaigns).values({ id, content, recipients, mediaUrl, createdBy });
  return id;
}
export async function saveCampaign(id: string, recipients: CampaignRecipient[], status: string) {
  await db.update(campaigns).set({ recipients: [...recipients], status, updatedAt: new Date() }).where(eq(campaigns.id, id));
}
export async function listCampaigns() {
  const rows = await db.select().from(campaigns).orderBy(desc(campaigns.createdAt)).limit(100);
  return rows.map(row => {
    const recipients = typeof row.recipients === "string" ? JSON.parse(row.recipients) as CampaignRecipient[] : row.recipients as CampaignRecipient[];
    if (!Array.isArray(recipients)) throw new Error("بيانات مستلمي الحملة غير صالحة");
    return { ...row, recipients, ...campaignCounts(recipients), message: row.content, date: row.createdAt, totalContacts: recipients.length };
  });
}

// Called once before queue recovery when a new server process starts.
export async function recoverInterruptedCampaigns() {
  await db.update(campaigns).set({ status: "interrupted", updatedAt: new Date() }).where(eq(campaigns.status, "sending"));
}

export async function recordCampaignDelivery(campaignId: string, recipient: CampaignRecipient, content: string, mediaUrl?: string) {
  const messageId = `bc:${createHash("sha256").update(`${campaignId}:${recipient.phone}`).digest("hex")}`;
  await db.insert(messages).values({ messageId, webhookId: "campaign", senderName: "WMNBot",
    senderPhone: recipient.phone, senderPlatform: "whatsapp", conversationId: recipient.phone,
    content: content.replace(/\{\{name\}\}/gi, recipient.name || recipient.phone).replace(/\{\{phone\}\}/gi, recipient.phone),
    messageType: mediaUrl ? "document" : "text", status: "sent", direction: "outbound", isGroup: recipient.phone.endsWith("@g.us"),
    metadata: { campaignId, outbound: true, mediaUrl },
  }).onDuplicateKeyUpdate({ set: { status: "sent" } });
}
