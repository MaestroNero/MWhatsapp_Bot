// Messaging channels known to the platform. Shared by server and client so labels,
// colors and contact-key rules stay identical on both sides.

export const CHANNEL_IDS = ["whatsapp", "whatsapp_cloud", "telegram", "messenger", "instagram", "webhook"] as const;
export type ChannelId = (typeof CHANNEL_IDS)[number];

export interface ChannelInfo {
  id: ChannelId;
  label: string;
  /** Brand color, used as an identifier (badges, rails), never as decoration. */
  color: string;
  /** Prefix added to the sender id to build a unique contact key (empty for phone-based channels). */
  contactPrefix: string;
  /** Whether replies can be sent from the unified inbox. */
  canReply: boolean;
}

export const CHANNELS: Record<ChannelId, ChannelInfo> = {
  whatsapp: { id: "whatsapp", label: "WhatsApp", color: "#25D366", contactPrefix: "", canReply: true },
  whatsapp_cloud: { id: "whatsapp_cloud", label: "WhatsApp Cloud", color: "#128C7E", contactPrefix: "wa:", canReply: true },
  telegram: { id: "telegram", label: "Telegram", color: "#2AABEE", contactPrefix: "tg:", canReply: true },
  messenger: { id: "messenger", label: "Messenger", color: "#0A7CFF", contactPrefix: "fb:", canReply: true },
  instagram: { id: "instagram", label: "Instagram", color: "#E1306C", contactPrefix: "ig:", canReply: true },
  webhook: { id: "webhook", label: "Webhook", color: "#8B8FA3", contactPrefix: "", canReply: false },
};

export function isChannelId(value: unknown): value is ChannelId {
  return typeof value === "string" && (CHANNEL_IDS as readonly string[]).includes(value);
}

export function channelInfo(platform: string | null | undefined): ChannelInfo {
  return isChannelId(platform) ? CHANNELS[platform] : CHANNELS.webhook;
}

/** Contact/conversation key for a sender on a channel, e.g. "ig:17841400000000000". */
export function contactKey(platform: ChannelId, senderId: string): string {
  const prefix = CHANNELS[platform].contactPrefix;
  return senderId.startsWith(prefix) ? senderId : `${prefix}${senderId}`;
}

/** Inverse of contactKey: the raw id the channel API expects. */
export function channelRecipientId(platform: ChannelId, key: string): string {
  const prefix = CHANNELS[platform].contactPrefix;
  return prefix && key.startsWith(prefix) ? key.slice(prefix.length) : key;
}

/** Platform-level settings for Meta (Messenger + Instagram share one app and page). */
export interface MetaChannelConfig {
  pageId?: string;
  pageName?: string;
  instagramAccountId?: string;
  pageAccessToken?: string;
  appSecret?: string;
  verifyToken?: string;
  messengerEnabled?: boolean;
  instagramEnabled?: boolean;
}

/** WhatsApp Business Cloud API (official) settings. */
export interface WhatsAppCloudConfig {
  phoneNumberId?: string;
  displayPhone?: string;
  verifiedName?: string;
  accessToken?: string;
  appSecret?: string;
  verifyToken?: string;
}

export interface ChannelStatus {
  id: ChannelId;
  label: string;
  connected: boolean;
  enabled: boolean;
  detail: string;
}
