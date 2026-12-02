import { type ReactNode, useEffect, useMemo, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  LayoutDashboard, Inbox, MessageCircle, Users, Zap, FileText, Send, Clock, Workflow, Bot, BarChart3, Shield,
  Settings, Smartphone, Sliders, Menu, X, LogOut, ChevronDown, PanelLeftClose, PanelLeftOpen, PanelRightClose, PanelRightOpen, Cable, FlaskConical, ScrollText, Megaphone, Building2,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { channelInfo } from "@shared/channels";
import { ChannelMark } from "./channel-mark";
import { useAuth } from "@/lib/auth";
import { LanguageToggle, useLocale } from "@/lib/i18n";
import { useChannelStatuses } from "@/hooks/use-channels";
import { ThemeToggle } from "./theme-toggle";
import { Button } from "./ui/button";
import { cn } from "@/lib/utils";

const ranks: Record<string, number> = { customer: 0, viewer: 1, moderator: 2, admin: 3, super_admin: 4 };
const COLLAPSE_KEY = "wmn.sidebar.collapsed";

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSE_KEY) === "1";
  } catch {
    return false;
  }
}

export function Layout({ children, noPadding }: { children: ReactNode; noPadding?: boolean }) {
  const [location] = useLocation();
  const { user, logout } = useAuth();
  const { t, dir } = useLocale();
  const channels = useChannelStatuses();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const [hiddenGroups, setHiddenGroups] = useState<string[]>([]);
  useEffect(() => setMobileOpen(false), [location]);
  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? "1" : "0");
    } catch { /* storage unavailable: keep in-memory state */ }
  }, [collapsed]);

  const groups = useMemo(() => [
    { title: t("nav.workspace"), items: [
      { href: "/app", label: t("nav.home"), icon: LayoutDashboard, role: 1 },
      { href: "/inbox", label: t("nav.inbox"), icon: Inbox, role: 1 },
      { href: "/conversations", label: t("nav.whatsappChats"), icon: MessageCircle, role: 1 },
      { href: "/contacts", label: t("nav.contacts"), icon: Users, role: 1 },
    ] },
    { title: t("nav.automation"), items: [
      { href: "/rules", label: t("nav.rules"), icon: Zap, role: 1 },
      { href: "/templates", label: t("nav.templates"), icon: FileText, role: 1 },
      { href: "/workflow", label: t("nav.workflows"), icon: Workflow, role: 3 },
      { href: "/ai-agents", label: t("nav.ai"), icon: Bot, role: 3 },
      { href: "/simulator", label: t("nav.simulator"), icon: FlaskConical, role: 2 },
    ] },
    { title: t("nav.campaigns"), items: [
      { href: "/publishing", label: t("nav.publishing"), icon: Megaphone, role: 2 },
      { href: "/broadcast", label: t("nav.broadcast"), icon: Send, role: 2 },
      { href: "/scheduled", label: t("nav.scheduled"), icon: Clock, role: 2 },
    ] },
    { title: t("nav.reports"), items: [
      { href: "/analytics", label: t("nav.analytics"), icon: BarChart3, role: 1 },
      { href: "/logs", label: t("nav.logs"), icon: ScrollText, role: 2 },
    ] },
    { title: t("nav.settings"), items: [
      { href: "/channels", label: t("nav.channels"), icon: Cable, role: 2 },
      { href: "/whatsapp", label: t("nav.whatsapp"), icon: Smartphone, role: 2 },
      { href: "/telegram-settings", label: t("nav.telegram"), icon: Send, role: 3 },
      { href: "/bot-settings", label: t("nav.botSettings"), icon: Sliders, role: 3 },
      { href: "/security", label: t("nav.security"), icon: Shield, role: 2 },
      { href: "/settings", label: t("nav.account"), icon: Settings, role: 3 },
      { href: "/admin", label: t("nav.admin"), icon: Building2, role: 4 },
    ] },
  ], [t]);

  const rank = ranks[user?.role || "viewer"] || 1;
  const allItems = groups.flatMap(g => g.items);
  const isActive = (href: string) => location === href || location.startsWith(`${href}/`);
  const title = allItems.find(i => isActive(i.href))?.label || t("nav.workspace");
  const statuses = channels.data ?? [];
  const rtl = dir === "rtl";
  const ExpandIcon = rtl ? PanelRightOpen : PanelLeftOpen;
  const CollapseIcon = rtl ? PanelRightClose : PanelLeftClose;

  const navigation = (compact = false) => <>
    <Link href="/app" className={cn("flex items-center gap-3 px-5 pt-6 pb-5", compact && "justify-center px-0")} aria-label="NexusFlow">
      <BrandMark />
      {!compact && <span className="leading-tight">
        <strong className="block font-display text-[17px] font-semibold text-sidebar-accent-foreground">NexusFlow</strong>
        <span className="text-[11px] text-sidebar-foreground/70">{t("brand.tagline")}</span>
      </span>}
    </Link>

    <nav aria-label={t("nav.main")} className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 scrollbar-thin">
      {groups.map(group => {
        const items = group.items.filter(i => i.role <= rank);
        if (!items.length) return null;
        const hidden = hiddenGroups.includes(group.title) && !items.some(i => isActive(i.href));
        return <div key={group.title}>
          {!compact && <button
            className="mb-1 flex w-full items-center justify-between rounded-md px-3 py-1 text-[11px] font-medium text-sidebar-foreground/55 hover:text-sidebar-foreground"
            aria-expanded={!hidden}
            onClick={() => setHiddenGroups(prev => prev.includes(group.title) ? prev.filter(x => x !== group.title) : [...prev, group.title])}>
            {group.title}<ChevronDown size={12} className={cn("transition-transform", hidden && "rotate-90")} />
          </button>}
          {(!hidden || compact) && <div className="space-y-0.5">{items.map(item => {
            const active = isActive(item.href);
            return <Link key={item.href} href={item.href} title={compact ? item.label : undefined} aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-h-9 items-center gap-3 rounded-lg px-3 py-2 text-[13.5px] transition-colors",
                active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
                compact && "justify-center px-0",
              )}>
              {active && <span className={cn("absolute inset-y-1.5 w-[3px] rounded-full bg-sidebar-primary", rtl ? "right-0" : "left-0")} aria-hidden />}
              <item.icon size={17} className={cn("shrink-0", active && "text-sidebar-primary")} />
              {!compact && item.label}
            </Link>;
          })}</div>}
        </div>;
      })}
    </nav>

    <div className="space-y-3 border-t border-sidebar-border p-3">
      <Link href="/channels" className={cn("block rounded-lg px-3 py-2.5 hover:bg-sidebar-accent/60", compact && "px-0")} title={t("nav.channels")}>
        {!compact && <span className="mb-2 flex justify-between text-[11px] text-sidebar-foreground/55">
          <span>{t("nav.channelsStatus")}</span>
          <span className="num">{t("nav.connectedOf", { n: statuses.filter(s => s.connected).length, total: statuses.length || 4 })}</span>
        </span>}
        <span className={cn("flex items-center gap-2", compact && "flex-col")}>
          {(["whatsapp", "whatsapp_cloud", "telegram", "messenger", "instagram"] as const).filter(id => id !== "whatsapp_cloud" || statuses.find(x => x.id === id)?.connected).map(id => {
            const st = statuses.find(x => x.id === id);
            return <span key={id} className="relative" title={`${channelInfo(id).label}: ${st?.connected ? t("nav.connected") : t("nav.disconnected")}`}>
              <ChannelMark platform={id} size={26} className={cn(!st?.connected && "opacity-35 grayscale")} />
              {st?.connected && <span className={cn("absolute -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-sidebar bg-success", rtl ? "-left-0.5" : "-right-0.5")} aria-hidden />}
            </span>;
          })}
        </span>
      </Link>
      <div className={cn("flex items-center gap-2 rounded-lg px-2 py-1.5", compact && "justify-center px-0")}>
        {!compact && <>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-sidebar-accent font-display text-sm text-sidebar-accent-foreground">{(user?.displayName || "?").charAt(0)}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-sidebar-accent-foreground">{user?.displayName}</p>
            <p className="text-[11px] text-sidebar-foreground/60">{t(`role.${user?.role || "viewer"}`)}</p>
          </div>
        </>}
        <button title={t("nav.logout")} aria-label={t("nav.logout")} onClick={logout}
          className="flex h-8 w-8 items-center justify-center rounded-md text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground">
          <LogOut size={16} />
        </button>
      </div>
    </div>
  </>;

  return <div dir={dir} className="min-h-screen bg-background text-foreground">
    <a href="#main-content" className={cn("sr-only focus:not-sr-only focus:fixed focus:top-2 z-[100] rounded-lg bg-card p-3", rtl ? "focus:right-2" : "focus:left-2")}>{t("nav.skip")}</a>
    <aside className={cn(
      "fixed inset-y-0 z-30 hidden flex-col border-sidebar-border bg-sidebar text-sidebar-foreground md:flex",
      rtl ? "right-0 border-l" : "left-0 border-r",
      collapsed ? "w-[76px]" : "w-64",
    )}>{navigation(collapsed)}</aside>
    <div className={cn("min-h-screen", collapsed ? (rtl ? "md:mr-[76px]" : "md:ml-[76px]") : (rtl ? "md:mr-64" : "md:ml-64"))}>
      <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b bg-background/90 px-4 backdrop-blur md:px-6">
        <div className="flex items-center gap-2">
          <Dialog.Root open={mobileOpen} onOpenChange={setMobileOpen}>
            <Dialog.Trigger asChild><Button className="md:hidden" size="icon" variant="ghost" aria-label={t("nav.openMenu")}><Menu /></Button></Dialog.Trigger>
            <Dialog.Portal>
              <Dialog.Overlay className="fixed inset-0 z-40 bg-black/50 md:hidden" />
              <Dialog.Content dir={dir} aria-describedby={undefined} className={cn("fixed inset-y-0 z-50 flex w-72 flex-col bg-sidebar text-sidebar-foreground shadow-xl md:hidden", rtl ? "right-0" : "left-0")}>
                <Dialog.Title className="sr-only">{t("nav.main")}</Dialog.Title>
                <Dialog.Close asChild><button aria-label={t("nav.closeMenu")} className={cn("absolute top-6 flex h-8 w-8 items-center justify-center rounded-md text-sidebar-foreground hover:bg-sidebar-accent", rtl ? "left-3" : "right-3")}><X size={18} /></button></Dialog.Close>
                {navigation()}
              </Dialog.Content>
            </Dialog.Portal>
          </Dialog.Root>
          <Button className="hidden md:inline-flex" size="icon" variant="ghost" aria-label={collapsed ? t("nav.expand") : t("nav.collapse")} onClick={() => setCollapsed(v => !v)}>
            {collapsed ? <ExpandIcon /> : <CollapseIcon />}
          </Button>
          <span className="font-display text-[15px] font-medium">{title}</span>
        </div>
        <div className="flex items-center gap-2">
          <LanguageToggle />
          <ThemeToggle />
        </div>
      </header>
      <main id="main-content" className={cn("min-w-0", !noPadding && "mx-auto max-w-[1440px] p-4 md:p-6 lg:p-8")}>{children}</main>
    </div>
  </div>;
}

function BrandMark() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" aria-hidden className="shrink-0">
      <rect width="36" height="36" rx="10" fill="hsl(var(--sidebar-primary))" />
      <path d="M10 12.5a3.5 3.5 0 0 1 3.5-3.5h9a3.5 3.5 0 0 1 3.5 3.5v5a3.5 3.5 0 0 1-3.5 3.5H16l-4 3v-3.4a3.5 3.5 0 0 1-2-3.1z" fill="#16183A" />
      <path d="M19 23.5h3.6l3.4 2.5v-2.8a3 3 0 0 0 1.5-2.6v-4.1" stroke="#16183A" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" opacity=".55" />
    </svg>
  );
}
