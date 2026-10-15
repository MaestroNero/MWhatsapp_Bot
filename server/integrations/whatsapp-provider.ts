/**
 * Unified WhatsApp provider interface — Web (whatsapp-web.js) + Cloud API
 */
import type { WhatsAppMessage, WhatsAppStatus, SendMessageOptions } from "./whatsapp";
import type { WhatsAppProviderType } from "@shared/saas-schema";

export type { WhatsAppMessage, WhatsAppStatus, SendMessageOptions };

export interface IWhatsAppProvider {
  readonly providerType: WhatsAppProviderType;
  getStatus(): WhatsAppStatus & { provider: WhatsAppProviderType };
  initialize(): Promise<void>;
  sendMessage(options: SendMessageOptions): Promise<boolean>;
  logout?(): Promise<void>;
  restart?(): Promise<void>;
  onMessage(handler: (msg: WhatsAppMessage) => void): void;
  /** Cloud API: verify webhook challenge */
  verifyWebhook?(mode: string, token: string, challenge: string): string | null;
  /** Cloud API: handle inbound webhook payload */
  handleWebhook?(body: unknown): Promise<void>;
}

export function normalizePhoneE164(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.startsWith("0") ? digits.slice(1) : digits;
}
