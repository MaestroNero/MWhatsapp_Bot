import { useEffect } from "react";
import { useLocation } from "wouter";
import { useConfirm } from "@/components/confirm-dialog";
export function useUnsavedChanges(dirty: boolean) {
  const confirm = useConfirm();
  const [, navigate] = useLocation();
  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    const click = async (e: MouseEvent) => {
      const link = (e.target as HTMLElement).closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.origin !== location.origin || link.pathname === location.pathname || e.ctrlKey || e.metaKey || link.target === "_blank") return;
      e.preventDefault(); e.stopPropagation();
      if (await confirm("لديك تغييرات غير محفوظة. مغادرة الصفحة والتخلي عنها؟")) navigate(link.pathname + link.search);
    };
    window.addEventListener("beforeunload", unload);
    document.addEventListener("click", click, true);
    return () => { window.removeEventListener("beforeunload", unload); document.removeEventListener("click", click, true); };
  }, [dirty, confirm, navigate]);
}
