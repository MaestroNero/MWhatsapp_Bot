import { useState } from "react";
import { useWorkspace, conversationKey } from "@/hooks/use-workspace";
import { usePermissions } from "@/hooks/use-permissions";
import { Button } from "./ui/button";
export function LegacyWorkspaceImport() {
  const { canManage } = usePermissions();
  const workspace = useWorkspace();
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [legacy] = useState(() => {
    try {
      const notes = JSON.parse(localStorage.getItem("contact-notes") || "{}");
      const pins = JSON.parse(localStorage.getItem("pinned-conversations") || "[]");
      const archive = JSON.parse(localStorage.getItem("archived-conversations") || "[]");
      return { notes, pins, archive, ids: Array.from(new Set<string>([...Object.keys(notes), ...pins, ...archive])) };
    } catch { return { notes: {}, pins: [], archive: [], ids: [] }; }
  });
  if (!canManage || done || !legacy.ids.length) return null;
  return <div className="flex flex-wrap items-center gap-3 border-b bg-primary/5 p-3 text-xs"><span>توجد ملاحظات أو أرشفة قديمة على هذا الجهاز. يمكنك نسخ البيانات غير الموجودة إلى مساحة العمل المشتركة.</span>
    <Button size="sm" variant="outline" disabled={busy || workspace.isLoading || workspace.isError} onClick={async () => {
      setBusy(true);
      try {
        for (const id of legacy.ids) {
          const current = workspace.states.find(s => s.conversationId === conversationKey(id));
          await workspace.update.mutateAsync({ id, notes: current?.notes || legacy.notes[id] || "", pinned: !!current?.pinned || legacy.pins.includes(id), archived: !!current?.archived || legacy.archive.includes(id) });
        }
        setDone(true);
      } catch { /* The workspace hook reports the failure; retain local originals. */ }
      finally { setBusy(false); }
    }}>{busy ? "جارٍ النسخ…" : "استيراد بيانات الجهاز"}</Button>
    <button onClick={() => setDone(true)} className="text-muted-foreground">لاحقًا</button>
  </div>;
}
