// One adapter per channel; the inbox and the pipeline send replies through here.
import { CHANNELS, CHANNEL_IDS, channelRecipientId, type ChannelId, type ChannelStatus } from "@shared/channels";
import type { ChannelAdapter, SendResult } from "./types";
import { instagramAdapter, messengerAdapter } from "./meta";
import { whatsappCloudAdapter } from "./whatsapp-cloud";
import { whatsappService } from "../integrations/whatsapp";
import { telegramBotEnhanced } from "../integrations/telegram-bot-enhanced";

const whatsappAdapter: ChannelAdapter = {
  id: "whatsapp",
  async sendText(recipientId, text) {
    const ok = await whatsappService.sendMessage({ to: recipientId, message: text });
    return ok ? { ok } : { ok, error: "تعذر الإرسال عبر واتساب" };
  },
  async status(): Promise<ChannelStatus> {
    const s = whatsappService.getStatus();
    return {
      id: "whatsapp", label: "واتساب", enabled: true, connected: s.isReady,
      detail: s.isReady ? (s.phoneNumber ? `+${s.phoneNumber}` : "متصل") : "امسح رمز QR لربط الرقم",
    };
  },
};

const telegramAdapter: ChannelAdapter = {
  id: "telegram",
  async sendText(recipientId, text) {
    // Empty options = plain text, so customer text is never parsed as Markdown.
    const ok = await telegramBotEnhanced.sendMessage(recipientId, text, {});
    return ok ? { ok } : { ok, error: "تعذر الإرسال عبر تليجرام" };
  },
  async status(): Promise<ChannelStatus> {
    const running = telegramBotEnhanced.isActive();
    return {
      id: "telegram", label: "تليجرام", enabled: running, connected: running,
      detail: running ? "البوت يعمل ويستقبل رسائل العملاء" : "أضف رمز البوت من إعدادات تليجرام",
    };
  },
};

const adapters = new Map<ChannelId, ChannelAdapter>([
  ["whatsapp", whatsappAdapter],
  ["whatsapp_cloud", whatsappCloudAdapter],
  ["telegram", telegramAdapter],
  ["messenger", messengerAdapter],
  ["instagram", instagramAdapter],
]);

export function getChannelAdapter(platform: ChannelId): ChannelAdapter | undefined {
  return adapters.get(platform);
}

export async function listChannelStatuses(): Promise<ChannelStatus[]> {
  const ids = CHANNEL_IDS.filter((id) => adapters.has(id));
  return Promise.all(ids.map(async (id) => {
    try {
      return await adapters.get(id)!.status();
    } catch (e) {
      return { id, label: id, connected: false, enabled: false, detail: (e as Error).message };
    }
  }));
}

/** Channel a contact key belongs to, from its prefix (tg:/fb:/ig:); plain numbers are WhatsApp. */
export function platformForContactKey(key: string): ChannelId {
  for (const id of CHANNEL_IDS) {
    const prefix = CHANNELS[id].contactPrefix;
    if (prefix && key.startsWith(prefix)) return id;
  }
  return "whatsapp";
}

/**
 * Sends a message to a contact on whichever channel they use. WhatsApp keeps native image
 * sending; other channels receive the image link with the caption.
 */
export async function sendToContact(key: string, text: string, imageUrl?: string): Promise<SendResult> {
  const platform = platformForContactKey(key);
  if (platform === "whatsapp") {
    const to = key.includes("@") ? key : `${key}@c.us`;
    const ok = await whatsappService.sendMessage(imageUrl ? { to, message: text, mediaUrl: imageUrl, caption: text || undefined } : { to, message: text });
    return ok ? { ok } : { ok, error: "تعذر الإرسال عبر واتساب" };
  }
  const adapter = adapters.get(platform);
  if (!adapter) return { ok: false, error: `No adapter for ${platform}` };
  const body = imageUrl ? [text, imageUrl].filter(Boolean).join("\n") : text;
  return adapter.sendText(channelRecipientId(platform, key), body);
}
