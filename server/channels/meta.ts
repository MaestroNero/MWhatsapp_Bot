// Facebook Messenger + Instagram Direct through the Meta Graph API.
// Both channels share one Meta app, one Facebook page and one page access token;
// Instagram requires a professional account linked to that page.
import crypto from "node:crypto";
import type { ChannelStatus, MetaChannelConfig } from "@shared/channels";
import type { ChannelAdapter, InboundMessage, SendResult } from "./types";
import { getChannelConfig, saveChannelConfig } from "./store";

export const GRAPH_VERSION = "v21.0";
const GRAPH = `https://graph.facebook.com/${GRAPH_VERSION}`;

let cache: { config: MetaChannelConfig; isActive: boolean; at: number } | null = null;

export async function getMetaConfig(): Promise<{ config: MetaChannelConfig; isActive: boolean }> {
  if (cache && Date.now() - cache.at < 30_000) return cache;
  const row = await getChannelConfig<MetaChannelConfig>("meta");
  const fromEnv: MetaChannelConfig = {
    pageId: process.env.META_PAGE_ID,
    pageAccessToken: process.env.META_PAGE_ACCESS_TOKEN,
    appSecret: process.env.META_APP_SECRET,
    verifyToken: process.env.META_VERIFY_TOKEN,
    instagramAccountId: process.env.META_INSTAGRAM_ACCOUNT_ID,
  };
  // Stored settings win; env vars fill gaps (handy for first-time setup).
  const config = { ...stripEmpty(fromEnv), ...stripEmpty(row?.config ?? {}) };
  cache = { config, isActive: row?.isActive ?? Boolean(config.pageAccessToken), at: Date.now() };
  return cache;
}

export async function saveMetaConfig(next: MetaChannelConfig, isActive: boolean) {
  const current = (await getChannelConfig<MetaChannelConfig>("meta"))?.config ?? {};
  // Empty secret fields mean "keep the stored value" so the UI never needs to read secrets back.
  const merged: MetaChannelConfig = { ...current, ...stripEmpty(next) };
  if (next.messengerEnabled !== undefined) merged.messengerEnabled = next.messengerEnabled;
  if (next.instagramEnabled !== undefined) merged.instagramEnabled = next.instagramEnabled;
  await saveChannelConfig("meta", merged, isActive);
  cache = null;
}

function stripEmpty<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null && v !== "")) as Partial<T>;
}

/** Validates the X-Hub-Signature-256 header Meta sends with every webhook. */
export function verifyMetaSignature(rawBody: Buffer | undefined, header: string | undefined, appSecret: string | undefined): boolean {
  if (!appSecret) return true; // no secret configured yet: accept (setup mode)
  if (!rawBody || !header?.startsWith("sha256=")) return false;
  const expected = Buffer.from("sha256=" + crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex"));
  const given = Buffer.from(header);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
}

interface MetaMessagingEvent {
  sender?: { id: string };
  recipient?: { id: string };
  timestamp?: number;
  message?: {
    mid: string;
    text?: string;
    is_echo?: boolean;
    attachments?: Array<{ type: string; payload?: { url?: string } }>;
    quick_reply?: { payload: string };
  };
  postback?: { mid?: string; title?: string; payload?: string };
}

/** Converts a Messenger/Instagram webhook payload into normalized inbound messages. */
export function parseMetaWebhook(body: any): InboundMessage[] {
  const platform = body?.object === "instagram" ? "instagram" : body?.object === "page" ? "messenger" : null;
  if (!platform) return [];
  const out: InboundMessage[] = [];
  for (const entry of body.entry ?? []) {
    for (const ev of (entry.messaging ?? []) as MetaMessagingEvent[]) {
      const senderId = ev.sender?.id;
      if (!senderId) continue;
      if (ev.message && !ev.message.is_echo) {
        const attachment = ev.message.attachments?.[0];
        out.push({
          platform,
          messageId: `${platform}:${ev.message.mid}`,
          senderId,
          content: ev.message.text ?? ev.message.quick_reply?.payload ?? (attachment ? `[${attachment.type}]` : ""),
          messageType: attachment && !ev.message.text ? attachment.type : "text",
          timestamp: ev.timestamp,
          metadata: attachment?.payload?.url ? { hasMedia: true, mediaType: attachment.type, mediaUrl: attachment.payload.url } : undefined,
        });
      } else if (ev.postback) {
        out.push({
          platform,
          messageId: `${platform}:${ev.postback.mid ?? `${senderId}-${ev.timestamp}`}`,
          senderId,
          content: ev.postback.title || ev.postback.payload || "",
          messageType: "postback",
          timestamp: ev.timestamp,
        });
      }
    }
  }
  return out.filter(m => m.content);
}

export async function graphFetch(path: string, token: string, init?: RequestInit): Promise<any> {
  const res = await fetch(`${GRAPH}${path}${path.includes("?") ? "&" : "?"}access_token=${encodeURIComponent(token)}`, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) throw new Error(data.error?.message || `Graph API ${res.status}`);
  return data;
}

/** Best-effort display name for a sender; null when the API does not expose it. */
export async function fetchMetaProfileName(platform: "messenger" | "instagram", senderId: string): Promise<string | null> {
  const { config } = await getMetaConfig();
  if (!config.pageAccessToken) return null;
  try {
    const fields = platform === "instagram" ? "name,username" : "first_name,last_name";
    const p = await graphFetch(`/${senderId}?fields=${fields}`, config.pageAccessToken);
    return p.name || p.username || [p.first_name, p.last_name].filter(Boolean).join(" ") || null;
  } catch {
    return null;
  }
}

/** Checks a token against the Graph API and returns the page it belongs to. */
export async function inspectMetaPage(token: string): Promise<{ id: string; name: string; instagramAccountId?: string }> {
  const page = await graphFetch(`/me?fields=id,name,instagram_business_account`, token);
  return { id: page.id, name: page.name, instagramAccountId: page.instagram_business_account?.id };
}

function createMetaAdapter(platform: "messenger" | "instagram"): ChannelAdapter {
  return {
    id: platform,
    async sendText(recipientId: string, text: string): Promise<SendResult> {
      const { config } = await getMetaConfig();
      if (!config.pageAccessToken) return { ok: false, error: "لم يتم ربط صفحة فيسبوك بعد" };
      try {
        const data = await graphFetch(`/me/messages`, config.pageAccessToken, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ recipient: { id: recipientId }, messaging_type: "RESPONSE", message: { text } }),
        });
        return { ok: true, messageId: data.message_id ? `${platform}:${data.message_id}` : undefined };
      } catch (e) {
        return { ok: false, error: (e as Error).message };
      }
    },
    async status(): Promise<ChannelStatus> {
      const { config, isActive } = await getMetaConfig();
      const enabled = isActive && (platform === "messenger" ? config.messengerEnabled !== false : config.instagramEnabled !== false);
      const connected = Boolean(config.pageAccessToken) && (platform === "messenger" || Boolean(config.instagramAccountId));
      const label = platform === "messenger" ? "ماسنجر" : "إنستقرام";
      const detail = !config.pageAccessToken
        ? "أضف رمز الصفحة لبدء الاستقبال"
        : platform === "instagram" && !config.instagramAccountId
          ? "اربط حساب إنستقرام احترافي بالصفحة"
          : config.pageName || "متصل";
      return { id: platform, label, connected, enabled, detail };
    },
  };
}

export const messengerAdapter = createMetaAdapter("messenger");
export const instagramAdapter = createMetaAdapter("instagram");
