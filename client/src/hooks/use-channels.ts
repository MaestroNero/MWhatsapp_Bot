import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ChannelStatus } from "@shared/channels";
import type { SocialPost, PublishingSettings } from "@shared/publishing";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "./use-toast";

export interface InboxConversation {
  id: string;
  platform: string;
  name: string;
  lastMessage: string;
  lastDirection: string;
  lastStatus: string;
  lastAt: string;
  total: number;
  inboundToday: number;
  isGroup: boolean;
  state: { status: string; assignedTo: number | null; botPaused: boolean; pinned: boolean; archived: boolean } | null;
}

export interface InboxMessage {
  id: number;
  messageId: string;
  senderName: string | null;
  platform: string;
  content: string;
  messageType: string;
  status: string;
  botReply: string | null;
  responseMethod: string | null;
  direction: "inbound" | "outbound";
  metadata: { mediaUrl?: string; mediaType?: string } | null;
  createdAt: string;
}

export interface ChannelVolume {
  days: string[];
  channels: { platform: string; week: number[]; today: number; total: number }[];
}

export interface MetaSettings {
  isActive: boolean;
  pageId: string | null;
  pageName: string | null;
  instagramAccountId: string | null;
  messengerEnabled: boolean;
  instagramEnabled: boolean;
  hasPageToken: boolean;
  hasAppSecret: boolean;
  verifyToken: string | null;
  webhookUrl: string;
  graphVersion: string;
}

export const isInboxKey = (key: unknown) => typeof key === "string" && (key.startsWith("/api/inbox") || key.startsWith("/api/channels") || key.startsWith("/api/posts"));

export function useChannelStatuses() {
  return useQuery<ChannelStatus[]>({ queryKey: ["/api/channels"], refetchInterval: 30000 });
}

export function useChannelVolume() {
  return useQuery<ChannelVolume>({ queryKey: ["/api/inbox/volume"], refetchInterval: 60000 });
}

export function useInboxConversations(filter: { platform?: string; search?: string }) {
  const params = new URLSearchParams();
  if (filter.platform) params.set("platform", filter.platform);
  if (filter.search) params.set("search", filter.search);
  const qs = params.toString();
  return useQuery<InboxConversation[]>({
    queryKey: [`/api/inbox/conversations${qs ? `?${qs}` : ""}`],
    refetchInterval: 20000,
  });
}

export function useConversationMessages(id: string | null) {
  return useQuery<InboxMessage[]>({
    queryKey: [`/api/inbox/conversations/${encodeURIComponent(id ?? "")}/messages`],
    enabled: Boolean(id),
  });
}

export function useInboxReply(id: string | null) {
  const client = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (text: string) => {
      const res = await apiRequest("POST", `/api/inbox/conversations/${encodeURIComponent(id ?? "")}/reply`, { text });
      return res.json();
    },
    onSettled: () => client.invalidateQueries({ predicate: (q) => isInboxKey(q.queryKey[0]) }),
    onError: (e: Error) => toast({ title: "لم تُرسل الرسالة", description: e.message, variant: "destructive" }),
  });
}

export function useMetaSettings(enabled = true) {
  return useQuery<MetaSettings>({ queryKey: ["/api/channels/meta"], enabled });
}

export function useSaveMetaSettings() {
  const client = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (body: Record<string, unknown>) => (await apiRequest("PUT", "/api/channels/meta", body)).json(),
    onSuccess: () => {
      toast({ title: "حُفظت إعدادات ميتا" });
      void client.invalidateQueries({ predicate: (q) => isInboxKey(q.queryKey[0]) });
    },
    onError: (e: Error) => toast({ title: "لم تُحفظ الإعدادات", description: e.message, variant: "destructive" }),
  });
}

// ─── Social publishing ───

export function usePosts() {
  return useQuery<SocialPost[]>({ queryKey: ["/api/posts"], refetchInterval: 20000 });
}

export function usePublishingSettings(enabled = true) {
  return useQuery<PublishingSettings>({ queryKey: ["/api/posts/settings"], enabled });
}

export function usePostActions() {
  const client = useQueryClient();
  const { toast } = useToast();
  const refresh = () => client.invalidateQueries({ predicate: q => String(q.queryKey[0]).startsWith("/api/posts") });
  const onError = (e: Error) => toast({ title: "لم تكتمل العملية", description: e.message, variant: "destructive" });
  const report = (post: SocialPost) => {
    if (post.status === "scheduled") toast({ title: "جُدول المنشور" });
    else if (post.status === "published") toast({ title: "نُشر في كل الوجهات" });
    else if (post.status === "partial") toast({ title: "نُشر في بعض الوجهات", description: "راجع الوجهات الفاشلة وأعد المحاولة.", variant: "destructive" });
    else toast({ title: "فشل النشر", description: post.targets.find(t => t.error)?.error, variant: "destructive" });
  };
  return {
    create: useMutation({
      mutationFn: async (body: Record<string, unknown>) => (await apiRequest("POST", "/api/posts", body)).json() as Promise<SocialPost>,
      onSuccess: report, onError, onSettled: refresh,
    }),
    retry: useMutation({
      mutationFn: async (id: string) => (await apiRequest("POST", `/api/posts/${id}/retry`)).json() as Promise<SocialPost>,
      onSuccess: report, onError, onSettled: refresh,
    }),
    publishNow: useMutation({
      mutationFn: async (id: string) => (await apiRequest("POST", `/api/posts/${id}/publish-now`)).json() as Promise<SocialPost>,
      onSuccess: report, onError, onSettled: refresh,
    }),
    remove: useMutation({
      mutationFn: async (id: string) => (await apiRequest("DELETE", `/api/posts/${id}`)).json(),
      onSuccess: () => toast({ title: "حُذف المنشور" }), onError, onSettled: refresh,
    }),
    saveSettings: useMutation({
      mutationFn: async (body: PublishingSettings) => (await apiRequest("PUT", "/api/posts/settings", body)).json(),
      onSuccess: () => toast({ title: "حُفظت إعدادات النشر" }), onError, onSettled: refresh,
    }),
  };
}

export interface ConversationProfile {
  contact: { id: number; key: string; name: string | null; platform: string; category: string; tags: string[]; notes: string | null; totalMessages: number; isBlocked: boolean; warnings: number; since: string } | null;
  orders: { id: number; number: string; product: string | null; quantity: number; total: string | null; status: string; createdAt: string }[];
  stats: { firstAt: string | null; total: number; inbound: number; botReplies: number };
}

export function useConversationProfile(id: string | null) {
  return useQuery<ConversationProfile>({
    queryKey: [`/api/inbox/conversations/${encodeURIComponent(id ?? "")}/profile`],
    enabled: Boolean(id),
  });
}

export interface CloudSettings {
  isActive: boolean;
  phoneNumberId: string | null;
  displayPhone: string | null;
  verifiedName: string | null;
  hasAccessToken: boolean;
  hasAppSecret: boolean;
  verifyToken: string | null;
  webhookUrl: string;
}

export function useCloudSettings(enabled = true) {
  return useQuery<CloudSettings>({ queryKey: ["/api/channels/whatsapp-cloud"], enabled });
}

export function useSaveCloudSettings() {
  const client = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (body: Record<string, unknown>) => (await apiRequest("PUT", "/api/channels/whatsapp-cloud", body)).json(),
    onSuccess: () => {
      toast({ title: "حُفظت إعدادات واتساب الرسمي" });
      void client.invalidateQueries({ predicate: (q) => isInboxKey(q.queryKey[0]) });
    },
    onError: (e: Error) => toast({ title: "لم تُحفظ الإعدادات", description: e.message, variant: "destructive" }),
  });
}
