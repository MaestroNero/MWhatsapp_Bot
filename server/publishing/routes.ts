import { Router } from "express";
import { z } from "zod";
import { createPostSchema } from "@shared/publishing";
import { authMiddleware } from "../auth";
import { storage } from "../storage";
import { emitDataChanged } from "../websocket";
import { createPost, deletePost, getPost, listPosts, resetFailedTargets, savePostResult } from "./store";
import { defaultPublishers, getPublishingSettings, savePublishingSettings } from "./publishers";
import { publishPost } from "./engine";

const router = Router();
router.use(authMiddleware("moderator"));

const runNow = (post: Parameters<typeof publishPost>[0]) =>
  publishPost(post, { publishers: defaultPublishers, save: savePostResult, onChange: () => emitDataChanged("posts", "updated") });

router.get("/", async (_req, res) => {
  res.json(await listPosts());
});

router.post("/", async (req, res) => {
  const parsed = createPostSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
  const user = (req as any).user;
  const post = await createPost({ ...parsed.data, createdBy: user?.userId });
  await storage.createAuditLog({ userId: user?.userId, action: post.scheduledAt ? "schedule_post" : "publish_post", target: `post:${post.id}`, details: post.targets.map(t => t.target).join(",") });
  emitDataChanged("posts", "created");
  if (post.scheduledAt) return res.status(201).json(post);
  // Publishing now: respond with the final per-target result.
  res.status(201).json(await runNow(post));
});

router.post("/:id/retry", async (req, res) => {
  const post = await resetFailedTargets(String(req.params.id));
  if (!post) return res.status(409).json({ message: "لا توجد وجهات فاشلة لإعادة نشرها" });
  res.json(await runNow(post));
});

router.post("/:id/publish-now", async (req, res) => {
  const post = await getPost(String(req.params.id));
  if (!post || post.status !== "scheduled") return res.status(409).json({ message: "المنشور ليس مجدولاً" });
  await savePostResult(post.id, post.targets, "publishing");
  res.json(await runNow({ ...post, status: "publishing" }));
});

router.delete("/:id", async (req, res) => {
  const ok = await deletePost(String(req.params.id));
  if (!ok) return res.status(409).json({ message: "لا يمكن حذف منشور أثناء نشره" });
  emitDataChanged("posts", "deleted");
  res.json({ ok: true });
});

router.get("/settings", async (_req, res) => {
  res.json(await getPublishingSettings());
});

const settingsSchema = z.object({
  telegramChannel: z.string().trim().max(100).regex(/^(@[A-Za-z0-9_]{4,}|-?\d{5,})?$/, "اكتب @اسم_القناة أو المعرف الرقمي").optional(),
});

router.put("/settings", authMiddleware("admin"), async (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: parsed.error.errors[0].message });
  await savePublishingSettings(parsed.data);
  res.json(parsed.data);
});

export default router;
