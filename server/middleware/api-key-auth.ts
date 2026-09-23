/**
 * Authenticate customer REST API via X-API-Key header
 */
import type { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import { db } from "../db";
import { apiKeys } from "@shared/saas-schema";
import { eq, and } from "drizzle-orm";
import { saasService } from "../saas/service";

function hashKey(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

export async function apiKeyMiddleware(req: Request, res: Response, next: NextFunction) {
  const raw = (req.headers["x-api-key"] as string) || "";
  if (!raw || !raw.startsWith("nx_")) {
    return res.status(401).json({ message: "مفتاح API مطلوب (X-API-Key)" });
  }

  const keyHash = hashKey(raw);
  const [row] = await db.select().from(apiKeys).where(and(eq(apiKeys.keyHash, keyHash), eq(apiKeys.isActive, true))).limit(1);
  if (!row) return res.status(401).json({ message: "مفتاح API غير صالح" });
  if (row.expiresAt && row.expiresAt.getTime() < Date.now()) {
    return res.status(401).json({ message: "انتهت صلاحية مفتاح API" });
  }

  try {
    await saasService.assertSubscriptionActive(row.tenantId);
  } catch (e: any) {
    return res.status(402).json({ message: e?.message || "الاشتراك غير نشط" });
  }

  await db.update(apiKeys).set({ lastUsedAt: new Date() }).where(eq(apiKeys.id, row.id));
  await saasService.incrementUsage(row.tenantId, "api_requests", 1);

  (req as any).apiKey = row;
  (req as any).tenantId = row.tenantId;
  (req as any).user = { userId: row.userId, role: "customer", tenantId: row.tenantId, username: "api" };
  next();
}
