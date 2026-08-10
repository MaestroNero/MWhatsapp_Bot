import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

// Generic fetch hook — include full path in queryKey so filters/limit refetch correctly
function useFetch<T>(key: string, path: string, enabled = true, refetchInterval?: number | false) {
  return useQuery<T>({
    queryKey: [key, path],
    queryFn: async () => {
      const res = await fetch(path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    enabled,
    refetchInterval: refetchInterval ?? false,
  });
}

// ============ MESSAGES ============
export function useMessages(
  filters?: {
    platform?: string;
    status?: string;
    search?: string;
    limit?: number;
    conversationId?: string;
  },
  enabled = true,
) {
  const params = new URLSearchParams();
  if (filters?.platform) params.set("platform", filters.platform);
  if (filters?.status) params.set("status", filters.status);
  if (filters?.search) params.set("search", filters.search);
  if (filters?.limit) params.set("limit", String(filters.limit));
  if (filters?.conversationId) params.set("conversationId", filters.conversationId);
  const query = params.toString() ? `?${params}` : "";
  return useFetch<any[]>("messages", `/api/messages${query}`, enabled, enabled ? 15000 : false);
}

export function useMessageStats() {
  return useFetch<{ total: number; success: number; error: number; processing: number; today: number }>("message-stats", "/api/messages/stats", true, 5000);
}

export type WhatsAppChatListItem = {
  id: string;
  name: string;
  isGroup: boolean;
  unreadCount: number;
  timestamp: number;
  lastMessage: string;
  lastMessageFromMe: boolean;
  pinned: boolean;
  archived: boolean;
};

/** Live WhatsApp Web chat list */
export function useWhatsAppChats(enabled = true) {
  return useQuery<WhatsAppChatListItem[]>({
    queryKey: ["whatsapp-chats"],
    queryFn: async () => {
      const res = await fetch("/api/whatsapp/chats", { credentials: "include" });
      if (res.status === 503) return [];
      if (!res.ok) throw new Error("Failed to fetch WhatsApp chats");
      const data = await res.json();
      return Array.isArray(data) ? data : data.chats || [];
    },
    enabled,
    staleTime: 12000,
    refetchInterval: enabled ? 20000 : false,
  });
}

/** Per-chat history via WhatsApp fetchMessages */
export function useWhatsAppChatMessages(chatId: string | null, enabled = true) {
  return useQuery<{ messages: any[]; hasMore: boolean }>({
    queryKey: ["whatsapp-chat-messages", chatId],
    queryFn: async () => {
      if (!chatId) return { messages: [], hasMore: false };
      const res = await fetch(
        `/api/whatsapp/chats/${encodeURIComponent(chatId)}/messages?limit=50`,
        { credentials: "include" },
      );
      if (res.status === 503) return { messages: [], hasMore: false };
      if (!res.ok) throw new Error("Failed to fetch chat messages");
      return res.json();
    },
    enabled: enabled && !!chatId,
  });
}

export async function markWhatsAppChatSeen(chatId: string) {
  await apiRequest("POST", `/api/whatsapp/chats/${encodeURIComponent(chatId)}/seen`, {});
}

export async function fetchOlderWhatsAppMessages(chatId: string, beforeMessageId: string, limit = 50) {
  const res = await fetch(
    `/api/whatsapp/chats/${encodeURIComponent(chatId)}/messages?limit=${limit}&before=${encodeURIComponent(beforeMessageId)}`,
    { credentials: "include" },
  );
  if (!res.ok) throw new Error("Failed to fetch older messages");
  return res.json() as Promise<{ messages: any[]; hasMore: boolean }>;
}

// ============ ANALYTICS ============
export function useAnalyticsOverview(period: string) {
  return useQuery<any>({
    queryKey: ["analytics-overview", period],
    queryFn: async () => {
      const res = await fetch(`/api/analytics/overview?period=${period}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    refetchInterval: 10000,
  });
}

export function useAnalyticsTimeline(period: string) {
  return useQuery<{ label: string; value: number }[]>({
    queryKey: ["analytics-timeline", period],
    queryFn: async () => {
      const res = await fetch(`/api/analytics/timeline?period=${period}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
    refetchInterval: 10000,
  });
}

export function useAnalyticsHeatmap(period: string) {
  return useQuery<{ hour: number; count: number }[]>({
    queryKey: ["analytics-heatmap", period],
    queryFn: async () => {
      const res = await fetch(`/api/analytics/heatmap?period=${period}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });
}

export function useAnalyticsTopContacts(period: string) {
  return useQuery<{ phone: string; name: string; count: number }[]>({
    queryKey: ["analytics-top-contacts", period],
    queryFn: async () => {
      const res = await fetch(`/api/analytics/top-contacts?period=${period}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });
}

export function useAnalyticsPreviousPeriod(period: string) {
  return useQuery<{ total: number; inbound: number; outbound: number; aiResponded: number }>({
    queryKey: ["analytics-previous-period", period],
    queryFn: async () => {
      const res = await fetch(`/api/analytics/previous-period?period=${period}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });
}

export function useAnalyticsMediaStats(period: string) {
  return useQuery<{ type: string; count: number }[]>({
    queryKey: ["analytics-media-stats", period],
    queryFn: async () => {
      const res = await fetch(`/api/analytics/media-stats?period=${period}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch");
      return res.json();
    },
  });
}

// ============ CONTACTS ============
export function useContacts(filters?: { search?: string; category?: string; blocked?: string }) {
  const params = new URLSearchParams();
  if (filters?.search) params.set("search", filters.search);
  if (filters?.category) params.set("category", filters.category);
  if (filters?.blocked) params.set("blocked", filters.blocked);
  const query = params.toString() ? `?${params}` : "";
  return useFetch<any[]>("contacts", `/api/contacts${query}`, true, 3000);
}

export function useContactMutations() {
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/contacts", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["contacts"] }),
  });
  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/contacts/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["contacts"] }),
  });
  const remove = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/contacts/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["contacts"] }),
  });
  const block = useMutation({
    mutationFn: ({ id, reason, duration }: { id: number; reason?: string; duration?: number }) =>
      apiRequest("POST", `/api/contacts/${id}/block`, { reason, duration }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["contacts"] }),
  });
  const unblock = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/contacts/${id}/unblock`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["contacts"] }),
  });
  return { create, update, remove, block, unblock };
}

// ============ PENALTIES ============
export function usePenalizedContacts() {
  return useFetch<any[]>("penalized-contacts", "/api/penalties/contacts", true, 5000);
}

export function usePenaltyMutations() {
  const qc = useQueryClient();
  const resetWarnings = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/contacts/${id}/reset-warnings`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["penalized-contacts"] }); qc.invalidateQueries({ queryKey: ["contacts"] }); },
  });
  const unblock = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/contacts/${id}/unblock`),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["penalized-contacts"] }); qc.invalidateQueries({ queryKey: ["contacts"] }); },
  });
  const resetAllWarnings = useMutation({
    mutationFn: () => apiRequest("POST", "/api/penalties/reset-all-warnings"),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["penalized-contacts"] }); qc.invalidateQueries({ queryKey: ["contacts"] }); },
  });
  const unblockAll = useMutation({
    mutationFn: () => apiRequest("POST", "/api/penalties/unblock-all"),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["penalized-contacts"] }); qc.invalidateQueries({ queryKey: ["contacts"] }); },
  });
  const clearExpiredWarnings = useMutation({
    mutationFn: () => apiRequest("POST", "/api/penalties/clear-expired-warnings"),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["penalized-contacts"] }); qc.invalidateQueries({ queryKey: ["contacts"] }); },
  });
  return { resetWarnings, unblock, resetAllWarnings, unblockAll, clearExpiredWarnings };
}

// ============ GROUPS ============
export function useGroups() {
  return useFetch<any[]>("groups", "/api/groups");
}

export function useGroupMutations() {
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/groups", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["groups"] }),
  });
  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/groups/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["groups"] }),
  });
  const remove = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/groups/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["groups"] }),
  });
  return { create, update, remove };
}

// ============ RULES ============
export function useRules() {
  return useFetch<any[]>("rules", "/api/rules");
}

export function useRuleMutations() {
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/rules", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["rules"] }),
  });
  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/rules/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["rules"] }),
  });
  const remove = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/rules/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["rules"] }),
  });
  const test = useMutation({
    mutationFn: (data: { content: string; isGroup?: boolean; platform?: string }) =>
      apiRequest("POST", "/api/rules/test", data).then((r) => r.json()),
  });
  const clone = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/rules/${id}/clone`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["rules"] }),
  });
  const resetHits = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/rules/${id}/reset-hits`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["rules"] }),
  });
  const importRules = useMutation({
    mutationFn: (data: any[]) => apiRequest("POST", "/api/rules/import", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["rules"] }),
  });
  return { create, update, remove, test, clone, resetHits, importRules };
}

// ============ TEMPLATES ============
export function useTemplates() {
  return useFetch<any[]>("templates", "/api/templates");
}

export function useTemplateMutations() {
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/templates", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["templates"] }),
  });
  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/templates/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["templates"] }),
  });
  const remove = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/templates/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["templates"] }),
  });
  const clone = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/templates/${id}/clone`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["templates"] }),
  });
  const resetUsage = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/templates/${id}/reset-usage`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["templates"] }),
  });
  const importTemplates = useMutation({
    mutationFn: (data: any[]) => apiRequest("POST", "/api/templates/import", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["templates"] }),
  });
  const bulk = useMutation({
    mutationFn: (data: { action: string; ids: number[]; data?: any }) => apiRequest("POST", "/api/templates/bulk", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["templates"] }),
  });
  return { create, update, remove, clone, resetUsage, importTemplates, bulk };
}

// ============ BLOCKED WORDS ============
export function useBlockedWords() {
  return useFetch<any[]>("blocked-words", "/api/blocked-words");
}

export function useBlockedWordMutations() {
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/blocked-words", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["blocked-words"] }),
  });
  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/blocked-words/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["blocked-words"] }),
  });
  const remove = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/blocked-words/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["blocked-words"] }),
  });
  return { create, update, remove };
}

// ============ VIOLATIONS ============
export function useViolations() {
  return useFetch<any[]>("violations", "/api/violations", true, 10000);
}

export function useViolationMutations() {
  const qc = useQueryClient();
  const remove = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/violations/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["violations"] }),
  });
  const clearAll = useMutation({
    mutationFn: () => apiRequest("DELETE", "/api/violations"),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["violations"] }),
  });
  const removeByPhone = useMutation({
    mutationFn: (phone: string) => apiRequest("DELETE", `/api/violations/phone/${phone}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["violations"] }),
  });
  return { remove, clearAll, removeByPhone };
}

// ============ SETTINGS ============
export function useAiConfig() {
  return useFetch<any>("ai-config", "/api/settings/ai");
}

export function useUpdateAiConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => apiRequest("PATCH", "/api/settings/ai", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ai-config"] }),
  });
}

export function useAntiSpamConfig() {
  return useFetch<any>("anti-spam-config", "/api/settings/anti-spam");
}

export function useUpdateAntiSpamConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => apiRequest("PATCH", "/api/settings/anti-spam", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["anti-spam-config"] }),
  });
}

export function useAutoReplySchedule() {
  return useFetch<any>("auto-reply-schedule", "/api/settings/auto-reply");
}

export function useUpdateAutoReplySchedule() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => apiRequest("PATCH", "/api/settings/auto-reply", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["auto-reply-schedule"] }),
  });
}

// ============ BOT SETTINGS ============
export function useBotSettings() {
  return useFetch<any>("bot-settings", "/api/settings/bot");
}

export function useUpdateBotSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => apiRequest("PATCH", "/api/settings/bot", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["bot-settings"] }),
  });
}

// ============ USERS ============
export function useUsers() {
  return useFetch<any[]>("users", "/api/users");
}

export function useUserMutations() {
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/users", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }),
  });
  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/users/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }),
  });
  const remove = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/users/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["users"] }),
  });
  return { create, update, remove };
}

// ============ AUDIT LOGS ============
export function useAuditLogs() {
  return useFetch<any[]>("audit-logs", "/api/audit-logs");
}

// ============ QUEUE / SCHEDULED MESSAGES ============
export function useQueueStats() {
  return useFetch<any>("queue-stats", "/api/queue/stats", true, 5000);
}

export function useQueueJobs() {
  return useFetch<any[]>("queue-jobs", "/api/queue/jobs", true, 5000);
}

export function useQueueHistory(statusFilter?: string) {
  const params = statusFilter ? `?status=${statusFilter}` : "";
  return useFetch<any[]>("queue-history", `/api/queue/history${params}`, true, 10000);
}

export function useScheduleMessage() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      contactId?: number; phone?: string; groupId?: string; content: string;
      scheduledAt: string; priority?: number; label?: string;
      recurringPattern?: string; recurringEnd?: string; templateId?: number;
    }) => apiRequest("POST", "/api/queue/schedule-message", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["queue-jobs"] });
      qc.invalidateQueries({ queryKey: ["queue-stats"] });
    },
  });
}

export function useScheduleBroadcast() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: {
      contactIds?: number[]; groupIds?: string[]; content: string;
      scheduledAt: string; priority?: number; label?: string;
      recurringPattern?: string; recurringEnd?: string;
    }) => apiRequest("POST", "/api/queue/schedule-broadcast", data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["queue-jobs"] });
      qc.invalidateQueries({ queryKey: ["queue-stats"] });
    },
  });
}

export function useEditJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ jobId, ...data }: {
      jobId: string; content?: string; scheduledAt?: string;
      priority?: number; label?: string;
      recurringPattern?: string; recurringEnd?: string;
    }) => apiRequest("PATCH", `/api/queue/jobs/${jobId}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["queue-jobs"] });
      qc.invalidateQueries({ queryKey: ["queue-stats"] });
    },
  });
}

export function useCancelJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (jobId: string) => apiRequest("DELETE", `/api/queue/jobs/${jobId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["queue-jobs"] });
      qc.invalidateQueries({ queryKey: ["queue-stats"] });
    },
  });
}

export function useBulkCancelJobs() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (jobIds: string[]) => apiRequest("POST", "/api/queue/bulk-cancel", { jobIds }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["queue-jobs"] });
      qc.invalidateQueries({ queryKey: ["queue-stats"] });
    },
  });
}

export function useRetryJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (dbId: number) => apiRequest("POST", `/api/queue/retry/${dbId}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["queue-jobs"] });
      qc.invalidateQueries({ queryKey: ["queue-stats"] });
      qc.invalidateQueries({ queryKey: ["queue-history"] });
    },
  });
}

export function usePauseQueue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest("POST", "/api/queue/pause"),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["queue-stats"] }); },
  });
}

export function useResumeQueue() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => apiRequest("POST", "/api/queue/resume"),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["queue-stats"] }); },
  });
}

// ============ WORKFLOWS ============
export function useWorkflows() {
  return useFetch<any[]>("workflows", "/api/workflows", true, 5000);
}

export function useWorkflow(id: number | null) {
  return useQuery<any>({
    queryKey: ["workflow", id],
    queryFn: async () => {
      if (!id) return null;
      const res = await fetch(`/api/workflows/${id}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch workflow");
      return res.json();
    },
    enabled: !!id,
  });
}

export function useWorkflowMutations() {
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: async (data: any) => {
      const res = await apiRequest("POST", "/api/workflows", data);
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["workflows"] }),
  });
  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/workflows/${id}`, data),
    onSuccess: (_, vars) => {
      qc.invalidateQueries({ queryKey: ["workflows"] });
      qc.invalidateQueries({ queryKey: ["workflow", vars.id] });
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/workflows/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["workflows"] }),
  });
  const toggle = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/workflows/${id}/toggle`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["workflows"] }),
  });
  return { create, update, remove, toggle };
}

export function useWorkflowSessions(filters?: { workflowId?: number; status?: string }) {
  const params = new URLSearchParams();
  if (filters?.workflowId) params.set("workflowId", String(filters.workflowId));
  if (filters?.status) params.set("status", filters.status);
  const query = params.toString() ? `?${params}` : "";
  return useFetch<any[]>("workflow-sessions", `/api/workflow-sessions${query}`, true, 5000);
}

export function useWorkflowSessionMutations() {
  const qc = useQueryClient();
  const cancel = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/workflow-sessions/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["workflow-sessions"] }),
  });
  return { cancel };
}

// ============ PRODUCTS ============
export function useProducts() {
  return useFetch<any[]>("products", "/api/products");
}

export function useProductMutations() {
  const qc = useQueryClient();
  const create = useMutation({
    mutationFn: (data: any) => apiRequest("POST", "/api/products", data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["products"] }),
  });
  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/products/${id}`, data),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["products"] }),
  });
  const remove = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/products/${id}`),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["products"] }),
  });
  return { create, update, remove };
}

// ============ ORDERS ============
export function useOrders(filters?: { status?: string }) {
  const params = new URLSearchParams();
  if (filters?.status) params.set("status", filters.status);
  const query = params.toString() ? `?${params}` : "";
  return useFetch<any[]>("orders", `/api/orders${query}`, true, 5000);
}

export function useOrderStats() {
  return useFetch<any>("order-stats", "/api/orders/stats", true, 10000);
}

export function useOrderMutations() {
  const qc = useQueryClient();
  const update = useMutation({
    mutationFn: ({ id, data }: { id: number; data: any }) => apiRequest("PATCH", `/api/orders/${id}`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["order-stats"] });
    },
  });
  const action = useMutation({
    mutationFn: ({ id, ...data }: { id: number; action: string; adminNotes?: string }) =>
      apiRequest("POST", `/api/orders/${id}/action`, data),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["order-stats"] });
      qc.invalidateQueries({ queryKey: ["workflow-sessions"] });
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/orders/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["orders"] });
      qc.invalidateQueries({ queryKey: ["order-stats"] });
    },
  });
  return { update, action, remove };
}

// ============ EXPORT ============
export function exportMessages(filters?: { startDate?: string; endDate?: string; platform?: string }) {
  const params = new URLSearchParams();
  if (filters?.startDate) params.set("startDate", filters.startDate);
  if (filters?.endDate) params.set("endDate", filters.endDate);
  if (filters?.platform) params.set("platform", filters.platform);
  window.open(`/api/export/messages?${params}`, "_blank");
}

export function exportConversations(filters?: { startDate?: string; endDate?: string; platform?: string }) {
  const params = new URLSearchParams();
  if (filters?.startDate) params.set("startDate", filters.startDate);
  if (filters?.endDate) params.set("endDate", filters.endDate);
  if (filters?.platform) params.set("platform", filters.platform);
  window.open(`/api/export/conversations?${params}`, "_blank");
}

export function exportTrainingData(filters?: { startDate?: string; endDate?: string; platform?: string }) {
  const params = new URLSearchParams();
  if (filters?.startDate) params.set("startDate", filters.startDate);
  if (filters?.endDate) params.set("endDate", filters.endDate);
  if (filters?.platform) params.set("platform", filters.platform);
  window.open(`/api/export/training?${params}`, "_blank");
}
