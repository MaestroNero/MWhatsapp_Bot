import type { ChannelId, ChannelStatus } from "@shared/channels";

/** A message received on any channel, normalized before it enters the pipeline. */
export interface InboundMessage {
  platform: ChannelId;
  /** Unique id from the channel (prefixed by the adapter when ids could collide). */
  messageId: string;
  /** Raw sender id as the channel knows it (phone, PSID, IGSID, chat id). */
  senderId: string;
  senderName?: string | null;
  content: string;
  messageType?: string;
  isGroup?: boolean;
  groupId?: string | null;
  groupName?: string | null;
  timestamp?: number;
  metadata?: Record<string, unknown>;
}

export interface SendResult {
  ok: boolean;
  /** Channel id of the sent message, when the API returns one. */
  messageId?: string;
  error?: string;
}

export interface ChannelAdapter {
  id: ChannelId;
  /** Send a plain-text message to a recipient id in the channel's own format. */
  sendText(recipientId: string, text: string): Promise<SendResult>;
  status(): Promise<ChannelStatus>;
}
