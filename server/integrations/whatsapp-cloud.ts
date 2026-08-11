/**
 * WhatsApp Cloud API (Meta Graph) — parallel to whatsapp-web.js
 * Docs: https://developers.facebook.com/docs/whatsapp/cloud-api
 */
import { EventEmitter } from "events";
import crypto from "crypto";
import type { WhatsAppMessage, WhatsAppStatus, SendMessageOptions } from "./whatsapp";
import type { IWhatsAppProvider } from "./whatsapp-provider";
import { normalizePhoneE164 } from "./whatsapp-provider";

export interface WhatsAppCloudConfig {
  phoneNumberId: string;
  accessToken: string;
  verifyToken?: string;
  businessAccountId?: string;
  webhookSecret?: string;
}

const GRAPH = "https://graph.facebook.com/v21.0";

export class WhatsAppCloudService extends EventEmitter implements IWhatsAppProvider {
  readonly providerType = "cloud" as const;
  private config: WhatsAppCloudConfig;
  private messageHandler: ((msg: WhatsAppMessage) => void) | null = null;
  private phoneDisplay: string | null = null;
  private ready = false;

  constructor(config: WhatsAppCloudConfig) {
    super();
    this.config = config;
  }

  updateConfig(config: Partial<WhatsAppCloudConfig>) {
    this.config = { ...this.config, ...config };
  }

  getStatus(): WhatsAppStatus & { provider: "cloud" } {
    return {
      provider: "cloud",
      isReady: this.ready && !!this.config.phoneNumberId && !!this.config.accessToken,
      isAuthenticated: this.ready,
      qrCode: null,
      phoneNumber: this.phoneDisplay,
      lastActivity: new Date(),
      connectionState: this.ready ? "authenticated" : "disconnected",
    };
  }

  async initialize(): Promise<void> {
    if (!this.config.phoneNumberId || !this.config.accessToken) {
      throw new Error("WhatsApp Cloud API: phoneNumberId and accessToken required");
    }
    try {
      const res = await fetch(`${GRAPH}/${this.config.phoneNumberId}?fields=display_phone_number,verified_name`, {
        headers: { Authorization: `Bearer ${this.config.accessToken}` },
      });
      if (res.ok) {
        const data = (await res.json()) as { display_phone_number?: string; verified_name?: string };
        this.phoneDisplay = data.display_phone_number || data.verified_name || this.config.phoneNumberId;
      }
      this.ready = true;
      this.emit("status", this.getStatus());
      this.emit("ready");
      console.log("[WhatsAppCloud] Connected:", this.phoneDisplay);
    } catch (e) {
      console.error("[WhatsAppCloud] Init failed:", e);
      this.ready = false;
      throw e;
    }
  }

  onMessage(handler: (msg: WhatsAppMessage) => void): void {
    this.messageHandler = handler;
  }

  verifyWebhook(mode: string, token: string, challenge: string): string | null {
    const vt = this.config.verifyToken || process.env.WHATSAPP_CLOUD_VERIFY_TOKEN;
    if (mode === "subscribe" && token === vt) return challenge;
    return null;
  }

  async handleWebhook(body: any): Promise<void> {
    const entries = body?.entry || [];
    for (const entry of entries) {
      const changes = entry?.changes || [];
      for (const change of changes) {
        const value = change?.value;
        if (!value?.messages) continue;
        for (const m of value.messages) {
          const from = m.from ? `${m.from}@c.us` : "";
          const text = m.text?.body || m.button?.text || m.interactive?.button_reply?.title || "";
          const msg: WhatsAppMessage = {
            id: m.id,
            from,
            to: value.metadata?.phone_number_id || this.config.phoneNumberId,
            body: text,
            timestamp: Number(m.timestamp) * 1000 || Date.now(),
            isGroup: false,
            hasMedia: !!m.image || !!m.document || !!m.audio || !!m.video,
            mediaType: m.type !== "text" ? m.type : undefined,
            senderName: value.contacts?.[0]?.profile?.name,
            fromMe: false,
            conversationId: from,
          };
          this.messageHandler?.(msg);
          this.emit("message", msg);
        }
      }
    }
  }

  async sendMessage(options: SendMessageOptions): Promise<boolean> {
    if (!this.ready) await this.initialize();
    const to = normalizePhoneE164(options.to.replace(/@.*/, ""));
    const payload: any = {
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
    };

    if (options.mediaUrl || options.mediaBase64) {
      payload.type = options.mediaType || "document";
      if (options.mediaUrl) {
        payload[payload.type] = { link: options.mediaUrl, caption: options.caption || options.message };
      } else {
        // Cloud API prefers link; base64 upload needs media endpoint — send as text fallback
        payload.type = "text";
        payload.text = { body: options.message || options.caption || "[media]" };
      }
    } else {
      payload.type = "text";
      payload.text = { body: options.message || "" };
    }

    const res = await fetch(`${GRAPH}/${this.config.phoneNumberId}/messages`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const err = await res.text();
      throw new Error(`WhatsApp Cloud send failed: ${err}`);
    }
    return true;
  }

  async logout(): Promise<void> {
    this.ready = false;
    this.emit("status", this.getStatus());
  }

  async restart(): Promise<void> {
    this.ready = false;
    await this.initialize();
  }
}
