import { test } from "node:test";
import assert from "node:assert/strict";
import { campaignCounts, campaignOutcome, type CampaignRecipient } from "../shared/campaigns";
import { scheduleBroadcastSchema, scheduleMessageSchema } from "../shared/schema";
const recipients: CampaignRecipient[] = [{ phone: "11111", status: "sent" }, { phone: "22222", status: "failed" }, { phone: "33333", status: "pending" }];
test("stopped campaigns retain unsent recipients instead of reporting completion", () => {
  assert.equal(campaignOutcome(recipients, true), "aborted");
  assert.deepEqual(campaignCounts(recipients), { total: 3, sent: 1, failed: 1, pending: 1 });
  assert.equal(campaignOutcome(recipients), "interrupted");
});
test("complete, partial and failed outcomes remain distinct", () => {
  assert.equal(campaignOutcome(recipients.slice(0, 2)), "partial");
  assert.equal(campaignOutcome(recipients.slice(0, 1)), "completed");
  assert.equal(campaignOutcome(recipients.slice(1, 2)), "failed");
});
test("scheduled campaigns preserve group ids and attachments", () => {
  const parsed = scheduleBroadcastSchema.parse({ content: "hello", groupIds: [12, "123-456@g.us"], mediaUrl: "https://example.org/image.jpg", scheduledAt: new Date(Date.now() + 60000).toISOString() });
  assert.deepEqual(parsed.groupIds, ["12", "123-456@g.us"]);
  assert.equal(parsed.mediaUrl, "https://example.org/image.jpg");
});
test("invalid and past schedule dates and unsafe URL schemes are rejected", () => {
  for (const schema of [scheduleBroadcastSchema, scheduleMessageSchema]) {
    for (const scheduledAt of ["invalid", "2020-01-01T00:00:00Z"]) assert.equal(schema.safeParse({ content: "hello", scheduledAt }).success, false);
  }
  assert.equal(scheduleBroadcastSchema.safeParse({ content: "hello", scheduledAt: new Date(Date.now() + 60000).toISOString(), mediaUrl: "file:///etc/passwd" }).success, false);
});

import { runCampaign } from "../server/campaign-runner";
test("retry sends only failed recipients and persists the actual outcome", async () => {
  const recipients: CampaignRecipient[] = [{ phone: "1", status: "sent" }, { phone: "2", status: "failed", error: "old" }, { phone: "3", status: "pending" }];
  const sent: string[] = [], saved: string[] = [];
  await runCampaign({ recipients, control: { paused: false, aborted: false }, delay: 0,
    send: async r => { sent.push(r.phone); if (r.phone === "3") throw new Error("offline"); },
    persist: async r => { saved.push(r.status); }, wait: async () => {} });
  assert.deepEqual(sent, ["2", "3"]); assert.deepEqual(saved, ["sent", "failed"]);
  assert.equal(recipients[1].error, undefined); assert.equal(recipients[2].error, "offline");
});
test("aborting while paused does not send the next message", async () => {
  const control = { paused: true, aborted: false }; let calls = 0;
  await runCampaign({ recipients: [{ phone: "1", status: "pending" }], control, delay: 0,
    send: async () => { calls++; }, persist: async () => {}, wait: async () => { control.aborted = true; } });
  assert.equal(calls, 0);
});
test("persistence failure stops further sends", async () => {
  let calls = 0;
  await assert.rejects(runCampaign({ recipients: [{ phone: "1", status: "pending" }, { phone: "2", status: "pending" }], control: { paused: false, aborted: false }, delay: 0,
    send: async () => { calls++; }, persist: async () => { throw new Error("db offline"); } }), /db offline/);
  assert.equal(calls, 1);
});
