// Contact blocking shared by blocked-word checks, keyword "block" rules and manual blocks.
// Flow: DB block → optional notice to the user → after the configured delay, real WhatsApp
// block → auto-unblock when the duration expires.
import type { AntiSpamConfigType } from "@shared/schema";
import { buildBlockNotice, defaultPolicyNotice } from "./message-utils";

export interface ModerationDeps {
  getAntiSpamConfig(): Promise<AntiSpamConfigType>;
  blockContactInDb(contactId: number, reason: string, durationSec: number): Promise<unknown>;
  unblockContactByPhone(phone: string): Promise<void>;
  sendWhatsApp(phone: string, text: string): Promise<unknown>;
  blockOnWhatsApp(phone: string): Promise<boolean>;
  scheduleAutoUnblock(phone: string, durationSec: number, onExpire: (phone: string) => Promise<void>): void;
  onContactsChanged(): void;
  setTimer(fn: () => void, ms: number): unknown;
}

let deps: ModerationDeps | null = null;

async function loadDefaultDeps(): Promise<ModerationDeps> {
  const [{ storage }, { whatsappService }, { emitDataChanged }] = await Promise.all([
    import("./storage"),
    import("./integrations/whatsapp"),
    import("./websocket"),
  ]);
  return {
    getAntiSpamConfig: () => storage.getAntiSpamConfig(),
    blockContactInDb: (id, reason, dur) => storage.blockContact(id, reason, dur),
    unblockContactByPhone: async (phone) => {
      const c = await storage.getContactByPhone(phone);
      if (c) await storage.unblockContact(c.id);
    },
    sendWhatsApp: (phone, text) => whatsappService.sendMessage({ to: phone, message: text }),
    blockOnWhatsApp: (phone) => whatsappService.blockContact(phone),
    scheduleAutoUnblock: (phone, dur, fn) => whatsappService.scheduleAutoUnblock(phone, dur, fn),
    onContactsChanged: () => emitDataChanged("contacts", "updated"),
    setTimer: (fn, ms) => setTimeout(fn, ms),
  };
}

async function getDeps(): Promise<ModerationDeps> {
  if (!deps) deps = await loadDefaultDeps();
  return deps;
}

/** Test hook: replace the I/O dependencies (pass null to restore defaults). */
export function setModerationDeps(next: ModerationDeps | null) {
  deps = next;
}

export interface WhatsAppBlockOptions {
  phone: string;
  durationSec: number;
  /** Human-readable reason inserted into the notice ({reason}). */
  reason: string;
  /** Default notice text when no custom template is configured. */
  fallbackNotice?: (durationText: string, reason: string) => string;
  /** Short label for logs, e.g. "blocked word", "rule", "manual". */
  source: string;
}

/** Notify (if enabled) then apply the real WhatsApp block after the configured delay. */
export async function scheduleWhatsAppBlock(opts: WhatsAppBlockOptions): Promise<void> {
  const d = await getDeps();
  const cfg = await d.getAntiSpamConfig();
  const delayMs = (cfg.blockDelaySeconds ?? 5) * 1000;

  if (cfg.sendBlockNotification !== false) {
    const notice = buildBlockNotice({
      durationSec: opts.durationSec,
      reason: opts.reason,
      customTemplate: cfg.blockNotificationMessage,
      fallback: opts.fallbackNotice ?? defaultPolicyNotice,
    });
    try {
      await d.sendWhatsApp(opts.phone, notice);
    } catch (e) {
      console.warn(`[Moderation] Block notice to ${opts.phone} failed:`, (e as Error).message);
    }
  }

  d.setTimer(async () => {
    try {
      const ok = await d.blockOnWhatsApp(opts.phone);
      console.log(`[Moderation] 🔒 WhatsApp block ${ok ? "SUCCESS" : "FAILED"} for ${opts.phone} (${opts.source})`);
      if (opts.durationSec > 0) {
        d.scheduleAutoUnblock(opts.phone, opts.durationSec, async (phone) => {
          await d.unblockContactByPhone(phone);
          d.onContactsChanged();
        });
      }
    } catch (e) {
      console.error(`[Moderation] Delayed block error for ${opts.phone}:`, e);
    }
  }, delayMs);
}

export interface EnforceBlockOptions extends Omit<WhatsAppBlockOptions, "durationSec"> {
  contactId: number;
  platform: string | null | undefined;
  /** Reason stored on the contact record. */
  dbReason: string;
  /** Defaults to the anti-spam config block duration. */
  durationSec?: number;
}

/** Block the contact in the DB and, for WhatsApp contacts, on WhatsApp itself. */
export async function enforceBlock(opts: EnforceBlockOptions): Promise<void> {
  const d = await getDeps();
  const durationSec = opts.durationSec ?? ((await d.getAntiSpamConfig()).blockDuration || 3600);
  await d.blockContactInDb(opts.contactId, opts.dbReason, durationSec);
  if (opts.platform === "whatsapp" && opts.phone) {
    await scheduleWhatsAppBlock({ ...opts, durationSec });
  }
}
