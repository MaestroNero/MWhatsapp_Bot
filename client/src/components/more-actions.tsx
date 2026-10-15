import * as Dropdown from "@radix-ui/react-dropdown-menu";
import { MoreVertical } from "lucide-react";
import { Button } from "./ui/button";
export function MoreActions({ items }: { items: { label: string; disabled?: boolean; run: () => void }[] }) {
  return <Dropdown.Root dir="rtl"><Dropdown.Trigger asChild><Button variant="ghost" size="icon" aria-label="المزيد من الإجراءات"><MoreVertical /></Button></Dropdown.Trigger><Dropdown.Portal><Dropdown.Content align="end" sideOffset={6} className="z-50 min-w-44 rounded-xl border bg-popover p-1 shadow-lg">
    {items.map(item => <Dropdown.Item key={item.label} disabled={item.disabled} onSelect={item.run} className="rounded-lg px-3 py-2 text-sm cursor-pointer outline-none focus:bg-accent data-[disabled]:opacity-40 data-[disabled]:pointer-events-none">{item.label}</Dropdown.Item>)}
  </Dropdown.Content></Dropdown.Portal></Dropdown.Root>;
}
