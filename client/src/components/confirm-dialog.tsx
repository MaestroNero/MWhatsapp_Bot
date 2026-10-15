import { createContext, useContext, useRef, useState, type ReactNode } from "react";
import * as Dialog from "@radix-ui/react-alert-dialog";
import { Button } from "./ui/button";
const Context = createContext<(message: string) => Promise<boolean>>(async () => false);
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState("");
  const resolver = useRef<((value: boolean) => void) | null>(null);
  const settle = (value: boolean) => { resolver.current?.(value); resolver.current = null; setMessage(""); };
  return <Context.Provider value={text => new Promise(resolve => { resolver.current?.(false); resolver.current = resolve; setMessage(text); })}>
    {children}
    <Dialog.Root open={!!message} onOpenChange={open => { if (!open) settle(false); }}>
      <Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-[100] bg-black/50" />
        <Dialog.Content dir="rtl" className="fixed z-[101] top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-2rem)] max-w-md rounded-2xl border bg-card p-6 shadow-xl">
          <Dialog.Title className="text-lg font-semibold">تأكيد الإجراء</Dialog.Title>
          <Dialog.Description className="my-4 text-sm text-muted-foreground">{message}</Dialog.Description>
          <div className="flex justify-end gap-2"><Dialog.Cancel asChild><Button variant="outline" onClick={() => settle(false)}>إلغاء</Button></Dialog.Cancel>
            <Dialog.Action asChild><Button variant="destructive" onClick={() => settle(true)}>تأكيد</Button></Dialog.Action></div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </Context.Provider>;
}
export const useConfirm = () => useContext(Context);
