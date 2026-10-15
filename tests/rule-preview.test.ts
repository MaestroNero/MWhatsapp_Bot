import { test, mock } from "node:test";
import assert from "node:assert/strict";
// No SQL is executed: all rule storage methods used here are stubbed.
process.env.DATABASE_URL ||= "mysql://test:test@127.0.0.1:1/unused";
const { storage } = await import("../server/storage");
const { testMessage } = await import("../server/keyword-engine");
test("preview explains the winning rule without updating counters", async () => {
  const rules = mock.method(storage, "getActiveKeywordRules", async () => [{ id: 1, name: "ترحيب", priority: 9, matchType: "contains", matchValue: "مرحبا", caseSensitive: false, action: "reply_text", responseText: "أهلاً", applyToPrivate: true, applyToGroups: true } as any]);
  const blocked = mock.method(storage, "getActiveBlockedWords", async () => []);
  const hits = mock.method(storage, "incrementRuleHitCount", async () => { throw new Error("preview must not mutate"); });
  try {
    const result = await testMessage("مرحبا");
    assert.equal(result.keywordMatch.response, "أهلاً"); assert.match(result.explanation, /9/);
    assert.equal(hits.mock.callCount(), 0); assert.equal(result.dryRun, true);
  } finally { rules.mock.restore(); blocked.mock.restore(); hits.mock.restore(); }
});
test("blocked preview stops rule matching and preserves protection counters", async () => {
  const words = mock.method(storage, "getActiveBlockedWords", async () => [{ id: 1, word: "blocked", matchType: "contains", severity: "high", action: "block" } as any]);
  const hits = mock.method(storage, "incrementBlockedWordHitCount", async () => { throw new Error("must not mutate"); });
  const rules = mock.method(storage, "getActiveKeywordRules", async () => { throw new Error("must stop before rules"); });
  try { const result = await testMessage("blocked"); assert.equal(result.blockedWords.blocked, true); assert.equal(result.wouldUseAI, false); assert.equal(hits.mock.callCount(), 0); assert.equal(rules.mock.callCount(), 0); }
  finally { words.mock.restore(); hits.mock.restore(); rules.mock.restore(); }
});
