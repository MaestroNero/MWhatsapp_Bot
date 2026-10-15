import { useRef } from "react";
import { useConfirm } from "@/components/confirm-dialog";
import { useUnsavedChanges } from "./use-unsaved-changes";
/** Tracks a modal draft independently from saving, filtering or other mutations. */
export function useFormDraft(open: boolean, value: unknown, close: () => void) {
  const snapshot = useRef({ open: false, value: "" });
  const serialized = JSON.stringify(value);
  if (open && !snapshot.current.open) snapshot.current.value = serialized;
  snapshot.current.open = open;
  const dirty = open && snapshot.current.value !== serialized;
  const confirm = useConfirm();
  useUnsavedChanges(dirty);
  return async () => { if (!dirty || await confirm("إغلاق النموذج والتخلي عن التغييرات غير المحفوظة؟")) close(); };
}
