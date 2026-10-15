import { useWebSocket } from "./use-websocket";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "./use-toast";
import { isInboxKey } from "./use-channels";
export interface ConversationState {
  conversationId: string; status: "new" | "in_progress" | "closed"; assignedTo: number | null;
  botPaused: boolean; pinned: boolean; archived: boolean; notes: string | null;
}
export const conversationKey = (id: string) => id.endsWith("@c.us") ? id.slice(0, -5) : id;
export function useWorkspace() {
  const client = useQueryClient();
  const { toast } = useToast();
  useWebSocket({ onMessage: message => { if (message.type === "data:changed") void client.invalidateQueries({ queryKey: ["/api/workspace/conversations"] }); } });
  const query = useQuery<ConversationState[]>({ queryKey: ["/api/workspace/conversations"], refetchInterval: 15000 });
  const team = useQuery<{ id: number; displayName: string }[]>({ queryKey: ["/api/workspace/team"] });
  const update = useMutation({
    mutationFn: async ({ id, ...patch }: Partial<ConversationState> & { id: string }) => {
      const response = await apiRequest("PATCH", `/api/workspace/conversations/${encodeURIComponent(conversationKey(id))}`, patch);
      return response.json() as Promise<ConversationState>;
    },
    onSuccess: row => { client.setQueryData<ConversationState[]>(["/api/workspace/conversations"], old => [...(old || []).filter(s => s.conversationId !== row.conversationId), row]); void client.invalidateQueries({ predicate: q => isInboxKey(q.queryKey[0]) }); },
    onError: (error: Error) => toast({ title: "لم تُحفظ التغييرات", description: error.message, variant: "destructive" }),
  });
  return { ...query, states: query.data || [], team: team.data || [], update };
}
