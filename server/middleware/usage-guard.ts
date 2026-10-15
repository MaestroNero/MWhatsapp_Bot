/**
 * Enforce SaaS plan limits before costly operations
 */
import type { Request, Response, NextFunction } from "express";
import { saasService } from "../saas/service";
import { resolveTenantId } from "../tenant-context";

export function requireUsage(metric: string, limitKey?: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const tenantId = resolveTenantId(req) || (req as any).tenantId;
      if (!tenantId) return next();

      await saasService.assertSubscriptionActive(tenantId);
      const check = await saasService.checkLimit(tenantId, metric, limitKey);
      if (!check.ok) {
        return res.status(402).json({
          message: "وصلت لحد خطتك",
          metric,
          used: check.used,
          limit: check.limit,
        });
      }
      next();
    } catch (e: any) {
      const status = e?.status || 402;
      return res.status(status).json({ message: e?.message || "تجاوز الحد أو انتهى الاشتراك" });
    }
  };
}
