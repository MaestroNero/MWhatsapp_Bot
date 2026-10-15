import { Router } from "express";
import { z } from "zod";
import { eq, inArray, sql } from "drizzle-orm";
import { db } from "./db";
import { conversationState, users, auditLog } from "../shared/schema";
import { authMiddleware } from "./auth";
import { emitDataChanged } from "./websocket";

export function conversationKey(id: string) {
  return id.endsWith("@c.us") ? id.slice(0, -5) : id;
}
export async function isConversationPaused(id: string) {
  const state = await db.query.conversationState.findFirst({ where: eq(conversationState.conversationId, conversationKey(id)) });
  return state?.botPaused || false;
}
export async function recordIncomingConversation(id: string) {
  const key = conversationKey(id);
  await db.insert(conversationState).values({ conversationId: key }).onDuplicateKeyUpdate({ set: { status: sql`CASE WHEN ${conversationState.status} = 'closed' THEN 'new' ELSE ${conversationState.status} END`, archived: false, updatedAt: new Date() } });
}
const router = Router();
router.use(authMiddleware());
router.get("/conversations", async (_req, res) => {
  res.json(await db.select().from(conversationState));
});
router.get("/team", async (_req, res) => {
  const rows = await db.select({ id: users.id, displayName: users.displayName, role: users.role, isActive: users.isActive }).from(users)
    .where(inArray(users.role, ["moderator", "admin", "super_admin"]));
  res.json(rows.filter(u => u.isActive));
});
router.patch("/conversations/:id", authMiddleware("moderator"), async (req, res) => {
  const schema = z.object({ status: z.enum(["new", "in_progress", "closed"]).optional(), assignedTo: z.number().int().positive().nullable().optional(),
    botPaused: z.boolean().optional(), pinned: z.boolean().optional(), archived: z.boolean().optional(), notes: z.string().max(10000).optional() }).strict();
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: "بيانات المحادثة غير صالحة" });
  const id = conversationKey(String(req.params.id));
  if (!id || id.length > 100) return res.status(400).json({ message: "معرّف المحادثة غير صالح" });
  if (parsed.data.assignedTo) {
    const user = await db.query.users.findFirst({ where: eq(users.id, parsed.data.assignedTo) });
    if (!user?.isActive || user.role === "viewer") return res.status(400).json({ message: "اختر موظفاً نشطاً" });
  }
  const values = { ...parsed.data, updatedAt: new Date() };
  await db.insert(conversationState).values({ conversationId: id, ...values }).onDuplicateKeyUpdate({ set: values });
  await db.insert(auditLog).values({ userId: (req as any).user.userId, action: "update_conversation", target: id,
    details: `تحديث: ${Object.keys(parsed.data).join(", ")}` });
  emitDataChanged("conversation-state", "updated");
  res.json(await db.query.conversationState.findFirst({ where: eq(conversationState.conversationId, id) }));
});
export default router;
