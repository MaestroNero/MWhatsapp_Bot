// Social publishing: one post, several destinations (Facebook page, Instagram, Telegram channel).
import { z } from "zod";

export const PUBLISH_TARGETS = ["facebook", "instagram", "telegram"] as const;
export type PublishTarget = (typeof PUBLISH_TARGETS)[number];

export const PUBLISH_TARGET_INFO: Record<PublishTarget, { label: string; color: string; needsImage: boolean; maxLength: number }> = {
  facebook: { label: "صفحة فيسبوك", color: "#1877F2", needsImage: false, maxLength: 63206 },
  instagram: { label: "إنستقرام", color: "#E1306C", needsImage: true, maxLength: 2200 },
  telegram: { label: "قناة تليجرام", color: "#2AABEE", needsImage: false, maxLength: 4096 },
};

export type TargetStatus = "pending" | "published" | "failed";
export type PostStatus = "scheduled" | "publishing" | "published" | "partial" | "failed";

export interface PostTarget {
  target: PublishTarget;
  status: TargetStatus;
  externalId?: string;
  url?: string;
  error?: string;
  publishedAt?: string;
}

export interface SocialPost {
  id: string;
  content: string;
  mediaUrl: string | null;
  targets: PostTarget[];
  status: PostStatus;
  scheduledAt: string | null;
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
}

export const createPostSchema = z.object({
  content: z.string().trim().max(5000).default(""),
  mediaUrl: z.string().trim().url("رابط الصورة غير صالح").refine(u => /^https?:\/\//i.test(u), "الرابط يجب أن يبدأ بـ http").nullable().optional(),
  targets: z.array(z.enum(PUBLISH_TARGETS)).min(1, "اختر وجهة نشر واحدة على الأقل"),
  scheduledAt: z.string().datetime({ offset: true }).nullable().optional()
    .refine(v => !v || new Date(v).getTime() > Date.now() - 60_000, "موعد النشر في الماضي"),
}).superRefine((post, ctx) => {
  if (!post.content && !post.mediaUrl) ctx.addIssue({ code: "custom", message: "اكتب نصاً أو أضف صورة" });
  if (post.targets.includes("instagram") && !post.mediaUrl) ctx.addIssue({ code: "custom", message: "إنستقرام يتطلب صورة" });
  for (const t of post.targets) {
    const max = PUBLISH_TARGET_INFO[t].maxLength;
    if (post.content.length > max) ctx.addIssue({ code: "custom", message: `النص أطول من حد ${PUBLISH_TARGET_INFO[t].label} (${max} حرف)` });
  }
});
export type CreatePostInput = z.infer<typeof createPostSchema>;

/** Overall status from per-target results. */
export function postStatus(targets: PostTarget[]): PostStatus {
  if (targets.some(t => t.status === "pending")) return "publishing";
  const ok = targets.filter(t => t.status === "published").length;
  if (ok === targets.length) return "published";
  return ok === 0 ? "failed" : "partial";
}

export interface PublishingSettings {
  /** Telegram channel to post into: @username or numeric id (bot must be an admin there). */
  telegramChannel?: string;
}
