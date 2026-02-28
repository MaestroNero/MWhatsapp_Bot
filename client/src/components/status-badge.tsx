import { CheckCircle2, CircleDashed, XCircle, Ban, EyeOff, Send } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export type StatusType = "processing" | "success" | "error" | "blocked" | "ignored" | "no_response" | string;

const statusConfig: Record<string, { label: string; icon: any; classes: string }> = {
  success: { label: "ناجح", icon: CheckCircle2, classes: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  error: { label: "خطأ", icon: XCircle, classes: "bg-rose-500/10 text-rose-400 border-rose-500/20" },
  processing: { label: "قيد المعالجة", icon: CircleDashed, classes: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
  blocked: { label: "محظور", icon: Ban, classes: "bg-red-500/10 text-red-400 border-red-500/20" },
  ignored: { label: "تم التجاهل", icon: EyeOff, classes: "bg-gray-500/10 text-gray-400 border-gray-500/20" },
  no_response: { label: "بدون رد", icon: Send, classes: "bg-sky-500/10 text-sky-400 border-sky-500/20" },
};

export function StatusBadge({ status }: { status: StatusType }) {
  const key = status.toLowerCase();
  const config = statusConfig[key] || statusConfig.processing;
  const Icon = config.icon;
  const isSpinning = key === "processing";

  return (
    <span className={cn("inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border", config.classes)}>
      <Icon className={cn("w-3.5 h-3.5", isSpinning && "animate-[spin_3s_linear_infinite]")} />
      {config.label}
    </span>
  );
}
