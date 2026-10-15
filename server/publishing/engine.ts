// Publishes a post to each pending target and records per-target results.
import { postStatus, type PostTarget, type PublishTarget, type SocialPost } from "@shared/publishing";
import type { Publisher } from "./publishers";

export interface EngineDeps {
  publishers: Record<PublishTarget, Publisher>;
  save(id: string, targets: PostTarget[], status: ReturnType<typeof postStatus>): Promise<void>;
  onChange?(post: SocialPost): void;
}

/** Targets already published are skipped, so retries only touch the failed ones. */
export async function publishPost(post: SocialPost, deps: EngineDeps): Promise<SocialPost> {
  const targets = post.targets.map(t => ({ ...t }));
  for (const t of targets) {
    if (t.status !== "pending") continue;
    try {
      const out = await deps.publishers[t.target]({ content: post.content, mediaUrl: post.mediaUrl });
      Object.assign(t, { status: "published", externalId: out.externalId, url: out.url, error: undefined, publishedAt: new Date().toISOString() });
    } catch (e) {
      Object.assign(t, { status: "failed", error: (e as Error).message });
    }
    // Persist after every target so a crash never republishes a finished one.
    await deps.save(post.id, targets, postStatus(targets));
  }
  const result = { ...post, targets, status: postStatus(targets) };
  deps.onChange?.(result);
  return result;
}

let timer: NodeJS.Timeout | null = null;

/** Polls for due scheduled posts every `intervalMs`. Safe to call more than once. */
export function startPublishingScheduler(intervalMs = 30_000) {
  if (timer) return;
  const tick = async () => {
    try {
      const [{ claimDuePosts, recoverStuckPosts, savePostResult }, { defaultPublishers }, { emitDataChanged }] = await Promise.all([
        import("./store"), import("./publishers"), import("../websocket"),
      ]);
      await recoverStuckPosts();
      for (const post of await claimDuePosts()) {
        const done = await publishPost(post, {
          publishers: defaultPublishers,
          save: savePostResult,
          onChange: () => emitDataChanged("posts", "updated"),
        });
        console.log(`[Publishing] ${post.id}: ${done.status} (${done.targets.map(t => `${t.target}=${t.status}`).join(", ")})`);
      }
    } catch (e) {
      console.error("[Publishing] Scheduler tick failed:", (e as Error).message);
    }
  };
  timer = setInterval(tick, intervalMs);
  void tick();
}
