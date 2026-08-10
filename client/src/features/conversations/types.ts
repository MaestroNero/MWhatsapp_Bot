export interface Message {
  id: number;
  messageId?: string;
  senderPhone: string;
  senderName: string | null;
  content: string;
  messageType: string;
  status: string;
  direction: string;
  isGroup: boolean;
  groupName: string | null;
  conversationId: string | null;
  aiResponse: string | null;
  metadata: any;
  createdAt: string;
}

export interface Conversation {
  phone: string;
  name: string;
  lastMessage: string;
  lastMessageTime: string;
  unreadCount: number;
  isGroup: boolean;
  groupName: string | null;
  status: string;
  messages: Message[];
  hasFailedMessages: boolean;
  isStarred: boolean;
  isPinned: boolean;
  isMuted: boolean;
}

export type FilterType = "all" | "unread" | "groups" | "private" | "starred" | "failed";
export type SectionTab = "all" | "people" | "groups" | "archived";

export type MediaAutoDownloadSettings = {
  images: boolean;
  videos: boolean;
  audio: boolean;
  documents: boolean;
  maxSizeMB: number;
};
