import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { channelRecipientId, contactKey } from "../shared/channels";
import { processInbound, setPipelineDeps, type PipelineDeps } from "../server/message-pipeline";
import type { InboundMessage } from "../server/channels/types";

// Meta parsing/signature live in a module that touches the DB lazily; a dummy URL keeps imports offline.
process.env.DATABASE_URL ||= "mysql://test:test@127.0.0.1:1/unused";
const { parseMetaWebhook, verifyMetaSignature } = await import("../server/channels/meta");

test("contact keys are prefixed per channel and reversible", () => {
  assert.equal(contactKey("instagram", "1784"), "ig:1784");
  assert.equal(contactKey("instagram", "ig:1784"), "ig:1784");
  assert.equal(contactKey("whatsapp", "9665"), "9665");
  assert.equal(channelRecipientId("telegram", "tg:42"), "42");
});

test("Meta webhooks become inbound messages; echoes are dropped", () => {
  const ig = parseMetaWebhook({ object: "instagram", entry: [{ messaging: [
    { sender: { id: "1" }, timestamp: 5, message: { mid: "m1", text: "سلام" } },
    { sender: { id: "page" }, message: { mid: "m2", text: "echo", is_echo: true } },
  ] }] });
  assert.deepEqual(ig.map(m => [m.platform, m.messageId, m.content]), [["instagram", "instagram:m1", "سلام"]]);
  const fb = parseMetaWebhook({ object: "page", entry: [{ messaging: [
    { sender: { id: "2" }, message: { mid: "m3", attachments: [{ type: "image", payload: { url: "https://x/y.jpg" } }] } },
    { sender: { id: "2" }, timestamp: 9, postback: { title: "ابدأ", payload: "GET_STARTED" } },
  ] }] });
  assert.equal(fb[0].messageType, "image");
  assert.equal(fb[0].content, "[image]");
  assert.equal(fb[1].content, "ابدأ");
  assert.deepEqual(parseMetaWebhook({ object: "whatsapp_business_account" }), []);
});

test("Meta signatures are checked against the app secret", () => {
  const body = Buffer.from('{"a":1}');
  const sig = "sha256=" + crypto.createHmac("sha256", "s3cret").update(body).digest("hex");
  assert.equal(verifyMetaSignature(body, sig, "s3cret"), true);
  assert.equal(verifyMetaSignature(body, sig, "other"), false);
  assert.equal(verifyMetaSignature(body, undefined, "s3cret"), false);
});

function harness(overrides: { rule?: any; contact?: any; blocked?: any; paused?: boolean; settings?: any; sendOk?: boolean } = {}) {
  const saved: any[] = [];
  const sent: Array<[string, string, string]> = [];
  const blocks: any[] = [];
  const deps: PipelineDeps = {
    storage: {
      getMessageByMessageId: async () => undefined,
      getContactByPhone: async () => overrides.contact,
      createContact: async (c: any) => ({ id: 1, warnings: 0, isBlocked: false, ...c }),
      incrementContactMessages: async () => undefined,
      unblockContact: async () => undefined,
      updateContact: async () => undefined,
      createViolation: async () => undefined,
      createMessage: async (m: any) => { saved.push(m); return { id: saved.length, ...m }; },
      updateMessage: async (id: number, u: any) => { Object.assign(saved[id - 1], u); },
      getAntiSpamConfig: async () => ({ warningsBeforeBlock: 3, blockDuration: 3600, sendBlockNotification: true, warningMessage: null, blockNotificationMessage: null }),
      getBotSettings: async () => ({ isActive: true, replyToPrivate: true, replyToNewContactsOnly: false, welcomeEnabled: true, welcomeMessage: "أهلاً {{name}}", replyDelay: 0, ...overrides.settings }),
      getMessageStats: async () => ({}),
    } as any,
    checkBlockedWords: async () => overrides.blocked ?? { blocked: false },
    processKeywordRules: async () => overrides.rule ?? { matched: false },
    runWorkflow: async () => null,
    generateAiReply: async () => ({ status: "ok", text: "رد ذكي" }),
    enforceBlock: async (o: any) => { blocks.push(o); },
    recordIncomingConversation: async () => {},
    isConversationPaused: async () => overrides.paused ?? false,
    fetchProfileName: async () => "سارة",
    send: async (p, r, t) => { sent.push([p, r, t]); return { ok: overrides.sendOk ?? true, error: "down" }; },
    notifyAdmin: async () => {},
    emit: { newMessage: () => {}, stats: () => {}, dataChanged: () => {} },
    wait: async () => {},
    recordUsage: async () => {},
  };
  setPipelineDeps(deps);
  return { saved, sent, blocks };
}

const ig: InboundMessage = { platform: "instagram", messageId: "instagram:m1", senderId: "1784", content: "كم السعر؟" };

test("new Instagram contact gets the welcome message rendered with their profile name", async () => {
  const h = harness();
  try {
    const r = await processInbound(ig);
    assert.equal(r.status, "replied");
    assert.deepEqual(h.sent, [["instagram", "1784", "أهلاً سارة"]]);
    assert.equal(h.saved[0].senderPhone, "ig:1784");
    assert.equal(h.saved[0].aiResponse, "أهلاً سارة");
  } finally { setPipelineDeps(null); }
});

test("keyword rules reply, and forward_ai uses the AI", async () => {
  let h = harness({ contact: { id: 2, name: "x", warnings: 0 }, rule: { matched: true, action: "reply_text", response: "السعر 50", rule: { id: 9 } } });
  try {
    await processInbound(ig);
    assert.equal(h.sent[0][2], "السعر 50");
    assert.equal(h.saved[0].matchedRuleId, 9);
    h = harness({ contact: { id: 2, warnings: 0 }, rule: { matched: true, action: "forward_ai", rule: { id: 3 } } });
    const r = await processInbound(ig);
    assert.equal(r.responseMethod, "ai");
    assert.equal(h.sent[0][2], "رد ذكي");
  } finally { setPipelineDeps(null); }
});

test("paused conversations and disabled bots never reply", async () => {
  let h = harness({ paused: true });
  try {
    assert.equal((await processInbound(ig)).status, "handoff");
    assert.equal(h.sent.length, 0);
    h = harness({ settings: { isActive: false } });
    assert.equal((await processInbound(ig)).responseMethod, "bot_disabled");
    assert.equal(h.sent.length, 0);
  } finally { setPipelineDeps(null); }
});

test("blocked words warn first, then block once the threshold is reached", async () => {
  let h = harness({ contact: { id: 5, warnings: 0 }, blocked: { blocked: true, word: "سب", severity: "medium", action: "warn" } });
  try {
    await processInbound({ ...ig, platform: "telegram", senderId: "42" });
    assert.equal(h.blocks.length, 0);
    assert.match(h.sent[0][2], /تحذير \(1\/3\)/);
    h = harness({ contact: { id: 5, warnings: 2 }, blocked: { blocked: true, word: "سب", severity: "medium", action: "warn" } });
    await processInbound({ ...ig, platform: "telegram", senderId: "42" });
    assert.equal(h.blocks.length, 1);
    assert.equal(h.blocks[0].platform, "telegram");
    assert.match(h.sent[0][2], /تم حظرك/);
  } finally { setPipelineDeps(null); }
});

test("failed sends mark the saved message as an error", async () => {
  const h = harness({ sendOk: false });
  try {
    assert.equal((await processInbound(ig)).status, "send_failed");
    assert.equal(h.saved[0].status, "error");
  } finally { setPipelineDeps(null); }
});

const { parseCloudWebhook } = await import("../server/channels/whatsapp-cloud");

test("WhatsApp Cloud webhooks yield messages with profile names; status updates are ignored", () => {
  const msgs = parseCloudWebhook({ object: "whatsapp_business_account", entry: [{ changes: [{ value: {
    contacts: [{ wa_id: "9665", profile: { name: "فهد" } }],
    messages: [
      { from: "9665", id: "wamid.1", timestamp: "1700000000", type: "text", text: { body: "مرحبا" } },
      { from: "9665", id: "wamid.2", type: "interactive", interactive: { type: "button_reply", button_reply: { id: "b", title: "تأكيد الطلب" } } },
    ],
    statuses: [{ id: "wamid.0", status: "read" }],
  } }] }] });
  assert.deepEqual(msgs.map(m => [m.messageId, m.senderName, m.content]), [
    ["whatsapp_cloud:wamid.1", "فهد", "مرحبا"],
    ["whatsapp_cloud:wamid.2", "فهد", "تأكيد الطلب"],
  ]);
  assert.equal(msgs[0].timestamp, 1700000000000);
  assert.equal(contactKey("whatsapp_cloud", "9665"), "wa:9665");
});
