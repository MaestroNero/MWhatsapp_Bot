import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, pool } from "../server/db";
import { campaigns, conversationState } from "../shared/schema";
import { createCampaign, listCampaigns, saveCampaign } from "../server/campaign-store";
import { isConversationPaused, recordIncomingConversation } from "../server/workspace-routes";
const conversationId = `qa-${randomUUID()}`;
let campaignId: string | undefined;
try {
  await recordIncomingConversation(conversationId);
  assert.equal(await isConversationPaused(conversationId), false);
  await db.update(conversationState).set({ botPaused: true, status: "closed", notes: "QA disposable fixture" }).where(eq(conversationState.conversationId, conversationId));
  assert.equal(await isConversationPaused(conversationId), true);
  await recordIncomingConversation(conversationId);
  const row = await db.query.conversationState.findFirst({ where: eq(conversationState.conversationId, conversationId) });
  assert.equal(row?.status, "new"); assert.equal(row?.botPaused, true); assert.equal(row?.notes, "QA disposable fixture");
  campaignId = await createCampaign("QA fixture - never sent", [{ phone: "QA-NO-SEND", status: "pending" }]);
  await saveCampaign(campaignId, [{ phone: "QA-NO-SEND", status: "failed", error: "fixture" }], "failed");
  const saved = (await listCampaigns()).find(c => c.id === campaignId);
  assert.equal(saved?.failed, 1); assert.equal(saved?.sent, 0); assert.equal(saved?.status, "failed");
  console.log("Database checks passed: persistence, handoff, reopening and campaign outcomes. No messages sent.");
} finally {
  if (campaignId) await db.delete(campaigns).where(eq(campaigns.id, campaignId));
  await db.delete(conversationState).where(eq(conversationState.conversationId, conversationId));
  await pool.end();
}
