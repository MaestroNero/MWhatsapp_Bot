import { BadgeCheck, Camera, Facebook, MessageCircle, Send, Webhook, type LucideIcon } from "lucide-react";
import { channelInfo, type ChannelId } from "@shared/channels";
import { cn } from "@/lib/utils";

const ICONS: Record<ChannelId, LucideIcon> = {
  whatsapp: MessageCircle,
  whatsapp_cloud: BadgeCheck,
  telegram: Send,
  messenger: Facebook,
  instagram: Camera,
  webhook: Webhook,
};

/** Square channel glyph filled with the channel color. */
export function ChannelMark({ platform, size = 28, className }: { platform: string | null | undefined; size?: number; className?: string }) {
  const info = channelInfo(platform);
  const Icon = ICONS[info.id];
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-lg", className)}
      style={{ width: size, height: size, background: info.color, color: "#fff" }}
      title={info.label}
      aria-label={info.label}
      role="img"
    >
      <Icon size={Math.round(size * 0.55)} strokeWidth={2.2} aria-hidden />
    </span>
  );
}

/** Inline label: colored dot + channel name. */
export function ChannelTag({ platform, className }: { platform: string | null | undefined; className?: string }) {
  const info = channelInfo(platform);
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
      <span className="h-2 w-2 rounded-full" style={{ background: info.color }} aria-hidden />
      {info.label}
    </span>
  );
}

/** Small round avatar with the sender's initial and a channel corner badge. */
export function ContactAvatar({ name, platform, size = 40 }: { name: string; platform: string | null | undefined; size?: number }) {
  const info = channelInfo(platform);
  const initial = (name || "؟").trim().charAt(0) || "؟";
  return (
    <span className="relative inline-flex shrink-0" style={{ width: size, height: size }}>
      <span className="flex h-full w-full items-center justify-center rounded-full bg-secondary font-display text-sm font-semibold text-foreground">
        {initial}
      </span>
      <span
        className="absolute -bottom-0.5 -left-0.5 h-3.5 w-3.5 rounded-full border-2 border-card"
        style={{ background: info.color }}
        title={info.label}
        aria-label={info.label}
        role="img"
      />
    </span>
  );
}
