import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type WebhookInput } from "@shared/routes";

// Log zod errors helper
function parseWithLogging<T>(schema: any, data: unknown, label: string): T {
  try {
    return schema.parse(data);
  } catch (error) {
    console.error(`[Zod] ${label} validation failed:`, error);
    // Return data anyway so UI doesn't completely crash if there's a minor schema mismatch,
    // though in a strict app you might want to throw here.
    return data as T; 
  }
}

export function useMessages() {
  return useQuery({
    queryKey: [api.messages.list.path],
    queryFn: async () => {
      const res = await fetch(api.messages.list.path, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch messages");
      const data = await res.json();
      return parseWithLogging(api.messages.list.responses[200], data, "messages.list");
    },
    // Polling every 5 seconds since it's a webhook receiver dashboard and we want fresh data
    refetchInterval: 5000, 
  });
}

export function useMessage(id: number) {
  return useQuery({
    queryKey: [api.messages.get.path, id],
    queryFn: async () => {
      // Replace :id parameter in path manually since we don't have buildUrl imported here safely
      const url = api.messages.get.path.replace(":id", String(id));
      const res = await fetch(url, { credentials: "include" });
      if (res.status === 404) return null;
      if (!res.ok) throw new Error("Failed to fetch message");
      const data = await res.json();
      return parseWithLogging(api.messages.get.responses[200], data, "messages.get");
    },
  });
}

export function useSimulateWebhook() {
  const queryClient = useQueryClient();
  
  return useMutation({
    mutationFn: async (data: WebhookInput) => {
      const res = await fetch(api.webhook.receive.path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
        credentials: "include",
      });
      
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.message || "Failed to simulate webhook");
      }
      
      const responseData = await res.json();
      return responseData;
    },
    onSuccess: () => {
      // Align with use-api / realtime invalidation keys
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      queryClient.invalidateQueries({ queryKey: [api.messages.list.path] });
    },
  });
}
