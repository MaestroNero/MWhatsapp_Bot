/**
 * Tenant / authorization helpers for multi-tenant SaaS
 */
import type { Request, Response, NextFunction } from "express";
import { LEGACY_TENANT_ID } from "@shared/saas-schema";

export type AuthSession = {
  userId: number;
  role: string;
  username: string;
  tenantId?: number | null;
  expiresAt?: number;
};

export const ROLE_RANK: Record<string, number> = {
  super_admin: 100,
  admin: 80,
  moderator: 60,
  viewer: 40,
  customer: 20,
};

export function isPlatformAdmin(role: string): boolean {
  return role === "super_admin";
}

export function isStaffRole(role: string): boolean {
  return ["super_admin", "admin", "moderator", "viewer"].includes(role);
}

export function isCustomerRole(role: string): boolean {
  return role === "customer";
}

/** Effective tenant for data scoping. Platform admins may pass ?tenantId= */
export function resolveTenantId(req: Request): number | null {
  const session = (req as any).user as AuthSession | undefined;
  if (!session) return null;

  if (isPlatformAdmin(session.role)) {
    const q = req.query.tenantId || req.headers["x-tenant-id"];
    if (q) {
      const n = Number(q);
      if (!Number.isNaN(n) && n > 0) return n;
    }
    // Platform admin without explicit tenant → legacy workspace
    return LEGACY_TENANT_ID;
  }

  if (session.tenantId) return session.tenantId;

  // Legacy staff without tenantId → primary workspace
  if (isStaffRole(session.role)) return LEGACY_TENANT_ID;

  return null;
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    const session = (req as any).user as AuthSession | undefined;
    if (!session) return res.status(401).json({ message: "غير مصرح" });
    const rank = ROLE_RANK[session.role] || 0;
    const minRank = Math.min(...roles.map((r) => ROLE_RANK[r] || 0));
    // If specific roles listed as equality set (all same rank group), allow by rank >= min among named, OR exact match
    const exact = roles.includes(session.role);
    const byRank = rank >= minRank && (isStaffRole(session.role) || roles.includes("customer"));
    if (!exact && !byRank) {
      return res.status(403).json({ message: "لا تملك صلاحية لهذا الإجراء" });
    }
    next();
  };
}

export function requirePlatformAdmin() {
  return (req: Request, res: Response, next: NextFunction) => {
    const session = (req as any).user as AuthSession | undefined;
    if (!session || !isPlatformAdmin(session.role)) {
      return res.status(403).json({ message: "صلاحية مدير المنصة مطلوبة" });
    }
    next();
  };
}

/** Ensure the resource tenant matches the caller's tenant (platform admin bypasses) */
export function assertTenantOwnership(req: Request, resourceTenantId: number | null | undefined): boolean {
  const session = (req as any).user as AuthSession | undefined;
  if (!session) return false;
  if (isPlatformAdmin(session.role)) return true;
  const tid = resolveTenantId(req);
  if (tid == null || resourceTenantId == null) return false;
  return tid === resourceTenantId;
}

export function tenantGuard(req: Request, res: Response, next: NextFunction) {
  const tid = resolveTenantId(req);
  (req as any).tenantId = tid;
  next();
}
