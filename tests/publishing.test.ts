import { test } from "node:test";
import assert from "node:assert/strict";
import { createPostSchema, postStatus, type SocialPost } from "../shared/publishing";
import { publishPost } from "../server/publishing/engine";

const future = () => new Date(Date.now() + 3600_000).toISOString();

test("posts need text or an image, at least one target, and Instagram needs an image", () => {
  assert.equal(createPostSchema.safeParse({ content: "", targets: ["facebook"] }).success, false);
  assert.equal(createPostSchema.safeParse({ content: "hi", targets: [] }).success, false);
  const ig = createPostSchema.safeParse({ content: "hi", targets: ["instagram"] });
  assert.equal(ig.success, false);
  assert.match(ig.error!.errors[0].message, /إنستقرام/);
  assert.equal(createPostSchema.safeParse({ content: "hi", mediaUrl: "https://x.test/a.jpg", targets: ["instagram", "telegram"], scheduledAt: future() }).success, true);
  assert.equal(createPostSchema.safeParse({ content: "hi", targets: ["telegram"], scheduledAt: "2020-01-01T00:00:00Z" }).success, false);
  assert.equal(createPostSchema.safeParse({ content: "x".repeat(2201), mediaUrl: "https://x.test/a.jpg", targets: ["instagram"] }).success, false);
});

test("overall status reflects per-target results", () => {
  assert.equal(postStatus([{ target: "facebook", status: "published" }, { target: "telegram", status: "failed" }]), "partial");
  assert.equal(postStatus([{ target: "facebook", status: "failed" }]), "failed");
  assert.equal(postStatus([{ target: "facebook", status: "published" }]), "published");
  assert.equal(postStatus([{ target: "facebook", status: "pending" }]), "publishing");
});

function post(targets: SocialPost["targets"]): SocialPost {
  return { id: "p1", content: "مرحبا", mediaUrl: null, targets, status: "publishing", scheduledAt: null, createdBy: 1, createdAt: "", updatedAt: "" };
}

test("one failing destination does not block the others; each result is saved as it lands", async () => {
  const saves: string[] = [];
  const result = await publishPost(post([{ target: "facebook", status: "pending" }, { target: "telegram", status: "pending" }]), {
    publishers: {
      facebook: async () => { throw new Error("token expired"); },
      telegram: async () => ({ externalId: "42", url: "https://t.me/c/42" }),
      instagram: async () => { throw new Error("unused"); },
    },
    save: async (_id, targets, status) => { saves.push(`${targets.map(t => t.status).join("/")}:${status}`); },
  });
  assert.equal(result.status, "partial");
  assert.equal(result.targets[0].error, "token expired");
  assert.equal(result.targets[1].url, "https://t.me/c/42");
  assert.deepEqual(saves, ["failed/pending:publishing", "failed/published:partial"]);
});

test("retries skip destinations that were already published", async () => {
  const called: string[] = [];
  const result = await publishPost(post([{ target: "facebook", status: "published", externalId: "1" }, { target: "telegram", status: "pending" }]), {
    publishers: {
      facebook: async () => { called.push("facebook"); return { externalId: "dup" }; },
      telegram: async () => { called.push("telegram"); return { externalId: "2" }; },
      instagram: async () => ({ externalId: "x" }),
    },
    save: async () => {},
  });
  assert.deepEqual(called, ["telegram"]);
  assert.equal(result.status, "published");
  assert.equal(result.targets[0].externalId, "1");
});
