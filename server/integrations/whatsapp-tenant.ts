/**
 * Multi-tenant WhatsApp registry
 * Reuses existing WhatsAppService engine — one instance per tenant session path.
 * Legacy/primary workspace keeps the global `whatsappService` singleton.
 */
import path from "path";
import { WhatsAppService, whatsappService } from "./whatsapp";
import { LEGACY_TENANT_ID } from "@shared/saas-schema";
import { saasService } from "../saas/service";

type Handler = (msg: any) => void | Promise<void>;

class WhatsAppTenantRegistry {
  private instances = new Map<number, WhatsAppService>();
  private sharedHandler: Handler | null = null;

  /** Attach the same inbound message pipeline used by the legacy singleton */
  setSharedMessageHandler(handler: Handler) {
    this.sharedHandler = handler;
    // Also ensure legacy instance uses it (routes may set it separately)
  }

  async getSessionPathForTenant(tenantId: number): Promise<string> {
    if (tenantId === LEGACY_TENANT_ID) {
      return process.env.WHATSAPP_SESSION_PATH || "./data/whatsapp-sessions";
    }
    const tenant = await saasService.getTenant(tenantId);
    if (tenant?.whatsappSessionPath) return tenant.whatsappSessionPath;
    return path.join("./data/whatsapp-sessions", `tenant-${tenantId}`);
  }

  /** Resolve WhatsApp service for a tenant (creates lazily) */
  async getForTenant(tenantId: number): Promise<WhatsAppService> {
    if (tenantId === LEGACY_TENANT_ID || !tenantId) {
      return whatsappService;
    }
    let inst = this.instances.get(tenantId);
    if (inst) return inst;

    const sessionPath = await this.getSessionPathForTenant(tenantId);
    inst = new WhatsAppService(sessionPath);
    if (this.sharedHandler) {
      inst.onMessage(this.sharedHandler);
    }
    this.instances.set(tenantId, inst);
    console.log(`[WhatsAppTenant] Created instance for tenant ${tenantId} @ ${sessionPath}`);
    return inst;
  }

  /** Prefer explicit tenant; fall back to legacy singleton */
  async getForTenantOrLegacy(tenantId?: number | null): Promise<WhatsAppService> {
    if (tenantId && tenantId !== LEGACY_TENANT_ID) {
      return this.getForTenant(tenantId);
    }
    return whatsappService;
  }

  getStatusSummary() {
    const statuses: Array<{ tenantId: number; status: any }> = [
      { tenantId: LEGACY_TENANT_ID, status: whatsappService.getStatus() },
    ];
    Array.from(this.instances.entries()).forEach(([tid, inst]) => {
      statuses.push({ tenantId: tid, status: inst.getStatus() });
    });
    return statuses;
  }

  countActive(): number {
    let n = whatsappService.getStatus().isReady ? 1 : 0;
    Array.from(this.instances.values()).forEach((inst) => {
      if (inst.getStatus().isReady) n++;
    });
    return n;
  }
}

export const whatsappTenantRegistry = new WhatsAppTenantRegistry();
export default whatsappTenantRegistry;
