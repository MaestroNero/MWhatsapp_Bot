import { test } from "node:test";
import assert from "node:assert/strict";
import { buildBlockNotice, buildWarningNotice, defaultRuleNotice, formatBlockDuration, mediaMetadata, renderTemplateVars } from "../server/message-utils";
import { enforceBlock, scheduleWhatsAppBlock, setModerationDeps, type ModerationDeps } from "../server/moderation";

test("block durations read naturally in Arabic", () => {
  assert.equal(formatBlockDuration(0), "دائم");
  assert.equal(formatBlockDuration(90), "2 دقيقة");
  assert.equal(formatBlockDuration(7200), "2 ساعة");
  assert.equal(formatBlockDuration(3 * 86400), "3 يوم");
});

test("custom block and warning templates are filled, defaults used otherwise", () => {
  assert.equal(buildBlockNotice({ durationSec: 3600, reason: "سبام", customTemplate: "محظور {duration} - {reason}" }), "محظور 1 ساعة - سبام");
  assert.match(buildBlockNotice({ durationSec: 0, reason: "x", fallback: defaultRuleNotice }), /دائم.*مخالفة القواعد/s);
  assert.equal(buildWarningNotice(2, 3, "كلمة", "{count}/{max} {word}"), "2/3 كلمة");
  assert.match(buildWarningNotice(1, 3, "كلمة"), /\(1\/3\)/);
});

test("template variables are replaced case-insensitively", () => {
  const out = renderTemplateVars("{{NAME}} {{phone}} {{platform}} [{{group}}]", { name: "علي", phone: "966", platform: "whatsapp" });
  assert.equal(out, "علي 966 whatsapp []");
});

test("media metadata only exists for messages with media", () => {
  assert.equal(mediaMetadata({}), undefined);
  assert.deepEqual(mediaMetadata({ mediaUrl: "/m/1.jpg", mediaType: "image" })?.hasMedia, true);
});

function fakeDeps(overrides: Partial<Awaited<ReturnType<ModerationDeps["getAntiSpamConfig"]>>> = {}) {
  const calls: string[] = [];
  const timers: Array<() => void> = [];
  const deps: ModerationDeps = {
    getAntiSpamConfig: async () => ({ blockDuration: 600, blockDelaySeconds: 5, sendBlockNotification: true, blockNotificationMessage: null, ...overrides } as any),
    blockContactInDb: async (id, reason, dur) => { calls.push(`db:${id}:${reason}:${dur}`); },
    unblockContactByPhone: async (phone) => { calls.push(`unblock:${phone}`); },
    sendWhatsApp: async (phone, text) => { calls.push(`send:${phone}:${text.split("\n")[0]}`); },
    blockOnWhatsApp: async (phone) => { calls.push(`wa-block:${phone}`); return true; },
    scheduleAutoUnblock: (phone, dur) => { calls.push(`auto-unblock:${phone}:${dur}`); },
    onContactsChanged: () => {},
    setTimer: (fn, ms) => { calls.push(`timer:${ms}`); timers.push(fn); },
  };
  return { deps, calls, flush: async () => { for (const t of timers.splice(0)) await t(); } };
}

test("enforceBlock notifies first, then blocks on WhatsApp after the configured delay", async () => {
  const { deps, calls, flush } = fakeDeps();
  setModerationDeps(deps);
  try {
    await enforceBlock({ contactId: 7, platform: "whatsapp", phone: "966", dbReason: "rule", reason: "قاعدة", source: "test" });
    assert.deepEqual(calls, ["db:7:rule:600", "send:966:🚫 تم حظرك لمدة 10 دقيقة بسبب مخالفة السياسة.", "timer:5000"]);
    await flush();
    assert.deepEqual(calls.slice(3), ["wa-block:966", "auto-unblock:966:600"]);
  } finally { setModerationDeps(null); }
});

test("non-WhatsApp contacts are only blocked in the database", async () => {
  const { deps, calls } = fakeDeps();
  setModerationDeps(deps);
  try {
    await enforceBlock({ contactId: 1, platform: "telegram", phone: "1", dbReason: "r", reason: "r", source: "test" });
    assert.deepEqual(calls, ["db:1:r:600"]);
  } finally { setModerationDeps(null); }
});

test("disabled notices and permanent blocks skip the message and the auto-unblock", async () => {
  const { deps, calls, flush } = fakeDeps({ sendBlockNotification: false });
  setModerationDeps(deps);
  try {
    await scheduleWhatsAppBlock({ phone: "5", durationSec: 0, reason: "r", source: "test" });
    await flush();
    assert.deepEqual(calls, ["timer:5000", "wa-block:5"]);
  } finally { setModerationDeps(null); }
});
