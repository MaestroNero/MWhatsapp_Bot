// Persistence for social posts (table created on first use).
import crypto from "node:crypto";
import type { RowDataPacket } from "mysql2";
import type { PostStatus, PostTarget, PublishTarget, SocialPost } from "@shared/publishing";
import { pool } from "../db";
import { ensureTable } from "../channels/store";

const CREATE_SQL = `CREATE TABLE IF NOT EXISTS social_posts (
  id VARCHAR(36) PRIMARY KEY,
  content TEXT NOT NULL,
  media_url TEXT NULL,
  targets JSON NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'scheduled',
  scheduled_at DATETIME NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_posts_due (status, scheduled_at)
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`;

export const ensurePostsTable = () => ensureTable("social_posts", CREATE_SQL);

function toPost(r: RowDataPacket): SocialPost {
  const targets = typeof r.targets === "string" ? JSON.parse(r.targets) : r.targets;
  return {
    id: r.id,
    content: r.content,
    mediaUrl: r.media_url,
    targets: targets ?? [],
    status: r.status,
    scheduledAt: r.scheduled_at ? new Date(r.scheduled_at).toISOString() : null,
    createdBy: r.created_by,
    createdAt: new Date(r.created_at).toISOString(),
    updatedAt: new Date(r.updated_at).toISOString(),
  };
}

export async function createPost(input: { content: string; mediaUrl?: string | null; targets: PublishTarget[]; scheduledAt?: string | null; createdBy?: number | null }): Promise<SocialPost> {
  await ensurePostsTable();
  const id = crypto.randomUUID();
  const targets: PostTarget[] = input.targets.map(target => ({ target, status: "pending" }));
  const scheduled = input.scheduledAt ? new Date(input.scheduledAt) : null;
  await pool.query(
    "INSERT INTO social_posts (id, content, media_url, targets, status, scheduled_at, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [id, input.content, input.mediaUrl ?? null, JSON.stringify(targets), scheduled ? "scheduled" : "publishing", scheduled, input.createdBy ?? null],
  );
  return (await getPost(id))!;
}

export async function getPost(id: string): Promise<SocialPost | null> {
  await ensurePostsTable();
  const [rows] = await pool.query<RowDataPacket[]>("SELECT * FROM social_posts WHERE id = ?", [id]);
  return rows[0] ? toPost(rows[0]) : null;
}

export async function listPosts(limit = 100): Promise<SocialPost[]> {
  await ensurePostsTable();
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT * FROM social_posts ORDER BY COALESCE(scheduled_at, created_at) DESC LIMIT ?", [Math.min(limit, 300)]);
  return rows.map(toPost);
}

export async function savePostResult(id: string, targets: PostTarget[], status: PostStatus): Promise<void> {
  await pool.query("UPDATE social_posts SET targets = ?, status = ? WHERE id = ?", [JSON.stringify(targets), status, id]);
}

/**
 * Atomically claims due scheduled posts (status → publishing) so two ticks or two
 * processes never publish the same post twice.
 */
export async function claimDuePosts(now = new Date()): Promise<SocialPost[]> {
  await ensurePostsTable();
  const [due] = await pool.query<RowDataPacket[]>(
    "SELECT id FROM social_posts WHERE status = 'scheduled' AND scheduled_at <= ? ORDER BY scheduled_at LIMIT 20", [now]);
  const claimed: SocialPost[] = [];
  for (const { id } of due) {
    const [res] = await pool.query<any>("UPDATE social_posts SET status = 'publishing' WHERE id = ? AND status = 'scheduled'", [id]);
    if (res.affectedRows === 1) {
      const post = await getPost(id);
      if (post) claimed.push(post);
    }
  }
  return claimed;
}

/** Posts left in "publishing" by a crash are retried as failures of their pending targets. */
export async function recoverStuckPosts(olderThanMinutes = 10): Promise<number> {
  await ensurePostsTable();
  const [rows] = await pool.query<RowDataPacket[]>(
    "SELECT * FROM social_posts WHERE status = 'publishing' AND updated_at < DATE_SUB(NOW(), INTERVAL ? MINUTE)", [olderThanMinutes]);
  for (const r of rows) {
    const post = toPost(r);
    const targets = post.targets.map(t => t.status === "pending" ? { ...t, status: "failed" as const, error: "انقطع النشر قبل اكتماله" } : t);
    const ok = targets.filter(t => t.status === "published").length;
    await savePostResult(post.id, targets, ok === 0 ? "failed" : ok === targets.length ? "published" : "partial");
  }
  return rows.length;
}

export async function deletePost(id: string): Promise<boolean> {
  await ensurePostsTable();
  const [res] = await pool.query<any>("DELETE FROM social_posts WHERE id = ? AND status IN ('scheduled', 'failed', 'partial', 'published')", [id]);
  return res.affectedRows === 1;
}

export async function resetFailedTargets(id: string): Promise<SocialPost | null> {
  const post = await getPost(id);
  if (!post || post.status === "publishing" || post.status === "scheduled") return null;
  const targets = post.targets.map(t => t.status === "failed" ? { target: t.target, status: "pending" as const } : t);
  if (!targets.some(t => t.status === "pending")) return null;
  await savePostResult(id, targets, "publishing");
  return { ...post, targets, status: "publishing" };
}
