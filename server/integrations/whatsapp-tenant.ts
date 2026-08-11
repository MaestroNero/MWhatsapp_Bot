/**
 * Multi-tenant WhatsApp registry — Web (QR) + Cloud API per tenant
 */
import path from "path";
import { WhatsAppService, whatsappService } from "./whatsapp";
import { WhatsAppCloudService, type WhatsAppCloudConfig } from "./whatsapp-cloud";
import type { IWhatsAppProvider } from "./whatsapp-provider";
import { LEGACY_TENANT_ID, type WhatsAppProviderType } from "@shared/saas-schema";
import { saasService } from "../saas/service";

type Handler = (msg: any) => void | Promise<void>;

class WhatsAppTenantRegistry {
  private webInstances = new Map<number, WhatsAppService>();
  private cloudInstances = new Map<number, WhatsAppCloudService>();
  private sharedHandler: Handler | null = null;

  setSharedMessageHandler(handler: Handler) {
    this.sharedHandler = handler;
  }

  async getProviderType(tenantId: number): Promise<WhatsAppProviderType> {
    if (tenantId === LEGACY_TENANT_ID) {
      return (process.env.WHATSAPP_PROVIDER as WhatsAppProviderType) || "web";
    }
    const tenant = await saasService.getTenant(tenantId);
    return (tenant?.whatsappProvider as WhatsAppProviderType) || "web";
  }

  async getCloudConfig(tenantId: number): Promise<WhatsAppCloudConfig | null> {
    const resource = await saasService.getTenantResource(tenantId, "whatsapp", "cloud_api");
    if (!resource?.config) return null;
    try {
      return JSON.parse(resource.config) as WhatsAppCloudConfig;
    } catch {
      return null;
    }
  }

  async getSessionPathForTenant(tenantId: number): Promise<string> {
    if (tenantId === LEGACY_TENANT_ID) {
      return process.env.WHATSAPP_SESSION_PATH || "./data/whatsapp-sessions";
    }
    const tenant = await saasService.getTenant(tenantId);
    if (tenant?.whatsappSessionPath) return tenant.whatsappSessionPath;
    return path.join("./data/whatsapp-sessions", `tenant-${tenantId}`);
  }

  private attachHandler(provider: IWhatsAppProvider) {
    if (this.sharedHandler) {
      provider.onMessage(this.sharedHandler);
    }
  }

  async getForTenant(tenantId: number): Promise<IWhatsAppProvider> {
    const providerType = await this.getProviderType(tenantId);

    if (providerType === "cloud") {
      let inst = this.cloudInstances.get(tenantId);
      if (!inst) {
        const config = await this.getCloudConfig(tenantId);
        if (!config) throw new Error("WhatsApp Cloud API غير مُعد — أضف phoneNumberId و accessToken");
        inst = new WhatsAppCloudService(config);
        this.attachHandler(inst);
        this.cloudInstances.set(tenantId, inst);
        console.log(`[WhatsAppTenant] Cloud instance for tenant ${tenantId}`);
      }
      return inst;
    }

    if (tenantId === LEGACY_TENANT_ID || !tenantId) {
      return whatsappService;
    }

    let inst = this.webInstances.get(tenantId);
    if (!inst) {
      const sessionPath = await this.getSessionPathForTenant(tenantId);
      inst = new WhatsAppService(sessionPath);
      this.attachHandler(inst);
      this.webInstances.set(tenantId, inst);
      console.log(`[WhatsAppTenant] Web instance for tenant ${tenantId} @ ${sessionPath}`);
    }
    return inst;
  }

  async getForTenantOrLegacy(tenantId?: number | null): Promise<IWhatsAppProvider> {
    if (tenantId && tenantId !== LEGACY_TENANT_ID) {
      return this.getForTenant(tenantId);
    }
    const legacyType = await this.getProviderType(LEGACY_TENANT_ID);
    if (legacyType === "cloud") {
      let inst = this.cloudInstances.get(LEGACY_TENANT_ID);
      if (!inst) {
        const config = await this.getCloudConfig(LEGACY_TENANT_ID) || {
          phoneNumberId: process.env.WHATSAPP_CLOUD_PHONE_NUMBER_ID || "",
          accessToken: process.env.WHATSAPP_CLOUD_ACCESS_TOKEN || "",
          verifyToken: process.env.WHATSAPP_CLOUD_VERIFY_TOKEN,
        };
        inst = new WhatsAppCloudService(config);
        this.attachHandler(inst);
        this.cloudInstances.set(LEGACY_TENANT_ID, inst);
      }
      return inst;
    }
    return whatsappService;
  }

  async setProvider(tenantId: number, provider: WhatsAppProviderType, cloudConfig?: WhatsAppCloudConfig) {
    await saasService.updateTenant(tenantId, { whatsappProvider: provider });
    if (provider === "cloud" && cloudConfig) {
      await saasService.upsertTenantResource(tenantId, "whatsapp", "cloud_api", cloudConfig);
      this.cloudInstances.delete(tenantId);
    } else {
      this.webInstances.delete(tenantId);
    }
  }

  getCloudInstance(tenantId: number): WhatsAppCloudService | undefined {
    return this.cloudInstances.get(tenantId);
  }

  getStatusSummary() {
    const statuses: Array<{ tenantId: number; provider: string; status: any }> = [
      { tenantId: LEGACY_TENANT_ID, provider: "web", status: whatsappService.getStatus() },
    ];
    this.webInstances.forEach((inst, tid) => {
      statuses.push({ tenantId: tid, provider: "web", status: inst.getStatus() });
    });
    this.cloudInstances.forEach((inst, tid) => {
      statuses.push({ tenantId: tid, provider: "cloud", status: inst.getStatus() });
    });
    return statuses;
  }

  countActive(): number {
    let n = whatsappService.getStatus().isReady ? 1 : 0;
    this.webInstances.forEach((inst) => {
      if (inst.getStatus().isReady) n++;
    });
    this.cloudInstances.forEach((inst) => {
      if (inst.getStatus().isReady) n++;
    });
    return n;
  }
}

export const whatsappTenantRegistry = new WhatsAppTenantRegistry();
export default whatsappTenantRegistry;
