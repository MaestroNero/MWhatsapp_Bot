// One publisher per destination. Each returns the external id/url or throws with a readable reason.
import type { PublishTarget, PublishingSettings } from "@shared/publishing";
import { getMetaConfig, graphFetch } from "../channels/meta";
import { getChannelConfig, saveChannelConfig } from "../channels/store";

export interface PublishInput {
  content: string;
  mediaUrl: string | null;
}

export interface PublishOutput {
  externalId: string;
  url?: string;
}

export type Publisher = (input: PublishInput) => Promise<PublishOutput>;

export async function getPublishingSettings(): Promise<PublishingSettings> {
  return (await getChannelConfig<PublishingSettings>("publishing"))?.config ?? {};
}

export async function savePublishingSettings(settings: PublishingSettings) {
  await saveChannelConfig("publishing", settings, true);
}

const facebook: Publisher = async ({ content, mediaUrl }) => {
  const { config } = await getMetaConfig();
  if (!config.pageAccessToken || !config.pageId) throw new Error("اربط صفحة فيسبوك من صفحة القنوات أولاً");
  const body = mediaUrl ? { url: mediaUrl, caption: content } : { message: content };
  const res = await graphFetch(`/${config.pageId}/${mediaUrl ? "photos" : "feed"}`, config.pageAccessToken, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const postId: string = res.post_id || res.id;
  return { externalId: postId, url: `https://www.facebook.com/${postId}` };
};

const instagram: Publisher = async ({ content, mediaUrl }) => {
  const { config } = await getMetaConfig();
  if (!config.pageAccessToken || !config.instagramAccountId) throw new Error("اربط حساب إنستقرام احترافياً بالصفحة أولاً");
  if (!mediaUrl) throw new Error("إنستقرام يتطلب صورة");
  const token = config.pageAccessToken;
  const ig = config.instagramAccountId;
  const container = await graphFetch(`/${ig}/media`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image_url: mediaUrl, caption: content }),
  });
  // Instagram processes the image asynchronously; wait until the container is ready.
  for (let i = 0; i < 10; i++) {
    const s = await graphFetch(`/${container.id}?fields=status_code`, token);
    if (s.status_code === "FINISHED") break;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") throw new Error("رفض إنستقرام الصورة (تأكد أنها JPEG ورابطها عام)");
    await new Promise(r => setTimeout(r, 2000));
  }
  const published = await graphFetch(`/${ig}/media_publish`, token, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ creation_id: container.id }),
  });
  let url: string | undefined;
  try {
    url = (await graphFetch(`/${published.id}?fields=permalink`, token)).permalink;
  } catch { /* permalink is optional */ }
  return { externalId: published.id, url };
};

async function telegramToken(): Promise<string> {
  const { db } = await import("../db");
  const { telegramConfig } = await import("@shared/schema");
  const [cfg] = await db.select().from(telegramConfig).limit(1);
  if (!cfg?.botToken) throw new Error("أضف رمز بوت تليجرام من إعدادات تليجرام أولاً");
  return cfg.botToken;
}

async function telegramCall(token: string, method: string, body: Record<string, unknown>) {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!data.ok) throw new Error(data.description || `Telegram ${res.status}`);
  return data.result;
}

const CAPTION_LIMIT = 1024;

const telegram: Publisher = async ({ content, mediaUrl }) => {
  const { telegramChannel } = await getPublishingSettings();
  if (!telegramChannel) throw new Error("حدد قناة تليجرام للنشر من إعدادات النشر");
  const token = await telegramToken();
  let message: any;
  if (mediaUrl) {
    const fits = content.length <= CAPTION_LIMIT;
    message = await telegramCall(token, "sendPhoto", { chat_id: telegramChannel, photo: mediaUrl, caption: fits ? content : undefined });
    if (!fits) message = await telegramCall(token, "sendMessage", { chat_id: telegramChannel, text: content });
  } else {
    message = await telegramCall(token, "sendMessage", { chat_id: telegramChannel, text: content });
  }
  const username = message.chat?.username;
  return { externalId: String(message.message_id), url: username ? `https://t.me/${username}/${message.message_id}` : undefined };
};

export const defaultPublishers: Record<PublishTarget, Publisher> = { facebook, instagram, telegram };
