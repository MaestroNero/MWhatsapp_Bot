import { useAuth } from "@/lib/auth";
import { conversationKey, useWorkspace } from "@/hooks/use-workspace";
import { Button } from "./ui/button";
export function ConversationControls({ id }: { id: string }) {
  const { states, team, update, isError } = useWorkspace();
  const { user } = useAuth();
  const state = states.find(s => s.conversationId === conversationKey(id));
  const disabled = user?.role === "viewer" || update.isPending || isError;
  return <div className="flex flex-wrap items-center gap-2 border-b bg-card px-4 py-2 text-xs">
    <label className="flex items-center gap-2">الحالة
      <select aria-label="حالة المحادثة" disabled={disabled} className="rounded-lg border bg-background p-2" value={state?.status || "new"}
        onChange={e => update.mutate({ id, status: e.target.value as "new" | "in_progress" | "closed" })}>
        <option value="new">جديدة</option><option value="in_progress">قيد المتابعة</option><option value="closed">مغلقة</option>
      </select></label>
    <label className="flex items-center gap-2">المسؤول
      <select aria-label="الموظف المسؤول" disabled={disabled} className="rounded-lg border bg-background p-2" value={state?.assignedTo || ""}
        onChange={e => update.mutate({ id, assignedTo: e.target.value ? Number(e.target.value) : null })}>
        <option value="">غير مسندة</option>{team.map(u => <option key={u.id} value={u.id}>{u.displayName}</option>)}
      </select></label>
    <Button size="sm" variant={state?.botPaused ? "secondary" : "outline"} disabled={disabled}
      onClick={() => update.mutate({ id, botPaused: !state?.botPaused })}>
      {state?.botPaused ? "تشغيل الرد الآلي" : "تحويل للموظف"}
    </Button><span className="text-muted-foreground" role="status">{isError ? "تعذر تحميل حالة المحادثة" : update.isPending ? "جارٍ الحفظ…" : state?.botPaused ? "الرد الآلي متوقف لهذه المحادثة" : "الرد الآلي متاح"}</span>
  </div>;
}
