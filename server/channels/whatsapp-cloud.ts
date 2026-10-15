// WhatsApp Business Cloud API (official, Meta-hosted). Runs next to the QR-linked session
// as its own channel ("whatsapp_cloud"); contacts are keyed "wa:<phone>".
import type { ChannelStatus, WhatsAppCloudConfig } from "@shared/channels";
import type { ChannelAdapter, InboundMessage, SendResult } from "./types";
import { getChannelConfig, saveChannelConfig } from "./store";
import { GRAPH_VERSION, graphFetch } from "./meta";

let cache: { config: WhatsAppCloudConfig; isActive: boolean; at: number } | null = null;

export async function getCloudConfig(): Promise<{ config: WhatsAppCloudConfig; isActive: boolean }> {
  if (cache && Date.now() - cache.at < 30_000) return cache;
  const row = await getChannelConfig<WhatsAppCloudConfig>("whatsapp_cloud");
  const config = { ...row?.config };
  cache = { config, isActive: row?.isActive ?? false, at: Date.now() };
  return cache;
}

export async function saveCloudConfig(next: WhatsAppCloudConfig, isActive: boolean) {
  const current = (await getChannelConfig<WhatsAppCloudConfig>("whatsapp_cloud"))?.config ?? {};
  const merged = { ...current, ...Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined && v !== "")) };
  await saveChannelConfig("whatsapp_cloud", merged, isActive);
  cache = null;
}

/** Validates the token + phone number id and returns the number's public details. */
export async function inspectCloudNumber(phoneNumberId: string, token: string) {
  const n = await graphFetch(`/${phoneNumberId}?fields=display_phone_number,verified_name,quality_rating`, token);
  return { displayPhone: n.display_phone_number as string, verifiedName: n.verified_name as string };
}

/** Converts a WhatsApp Cloud webhook into normalized inbound messages (status updates are ignored). */
export function parseCloudWebhook(body: any): InboundMessage[] {
  if (body?.object !== "whatsapp_business_account") return [];
  const out: InboundMessage[] = [];
  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      const value = change.value ?? {};
      const names = new Map<string, string>((value.contacts ?? []).map((c: any) => [c.wa_id, c.profile?.name]));
      for (const m of value.messages ?? []) {
        const content =
          m.text?.body ??
          m.interactive?.button_reply?.title ??
          m.interactive?.list_reply?.title ??
          m.button?.text ??
          m.image?.caption ?? m.video?.caption ?? m.document?.caption ??
          (m.type && m.type !== "text" ? `[${m.type}]` : "");
        if (!content || !m.from) continue;
        out.push({
          platform: "whatsapp_cloud",
          messageId: `whatsapp_cloud:${m.id}`,
          senderId: m.from,
          senderName: names.get(m.from) ?? null,
          content,
          messageType: m.type === "text" ? "text" : m.type,
          timestamp: m.timestamp ? Number(m.timestamp) * 1000 : undefined,
          metadata: m.image?.id ? { hasMedia: true, mediaType: "image", mediaId: m.image.id } : undefined,
        });
      }
    }
  }
  return out;
}

export const whatsappCloudAdapter: ChannelAdapter = {
  id: "whatsapp_cloud",
  async sendText(recipientId: string, text: string): Promise<SendResult> {
    const { config } = await getCloudConfig();
    if (!config.accessToken || !config.phoneNumberId) return { ok: false, error: "لم يتم ربط رقم واتساب الرسمي بعد" };
    try {
      const res = await graphFetch(`/${config.phoneNumberId}/messages`, config.accessToken, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messaging_product: "whatsapp", recipient_type: "individual", to: recipientId, type: "text", text: { body: text, preview_url: true } }),
      });
      return { ok: true, messageId: res.messages?.[0]?.id ? `whatsapp_cloud:${res.messages[0].id}` : undefined };
    } catch (e) {
      const msg = (e as Error).message;
      // Outside the 24-hour service window only approved templates can be sent.
      const hint = /24|re-engagement|131047/i.test(msg) ? " (مرت 24 ساعة على آخر رسالة من العميل؛ يلزم قالب معتمد)" : "";
      return { ok: false, error: msg + hint };
    }
  },
  async status(): Promise<ChannelStatus> {
    const { config, isActive } = await getCloudConfig();
    const connected = Boolean(config.accessToken && config.phoneNumberId);
    return {
      id: "whatsapp_cloud",
      label: "واتساب الرسمي",
      connected,
      enabled: isActive && connected,
      detail: connected ? [config.verifiedName, config.displayPhone].filter(Boolean).join(" · ") || "متصل" : "أضف معرف الرقم ورمز الوصول",
    };
  },
};

export { GRAPH_VERSION };
