import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { LanguageToggle, useLocale } from "@/lib/i18n";
import { ReactNode, useMemo, useState } from "react";
import {
  LayoutDashboard, MessageSquare, Smartphone, CreditCard, Bell, Settings,
  Users, Package, Receipt, Megaphone, Activity, LogOut, Menu, X, Shield, Sparkles, Key,
} from "lucide-react";

type NavItem = { href: string; label: string; icon: any };

export function CustomerShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const { t, dir } = useLocale();
  const [loc] = useLocation();
  const [open, setOpen] = useState(false);
  const nav: NavItem[] = useMemo(() => [
    { href: "/dashboard", label: t("customer.overview"), icon: LayoutDashboard },
    { href: "/dashboard/whatsapp", label: t("customer.whatsapp"), icon: Smartphone },
    { href: "/dashboard/onboarding", label: t("customer.onboarding"), icon: Sparkles },
    { href: "/dashboard/api-keys", label: t("customer.api"), icon: Key },
    { href: "/dashboard/team", label: t("customer.team"), icon: Users },
    { href: "/conversations", label: t("customer.conversations"), icon: MessageSquare },
    { href: "/dashboard/billing", label: t("customer.billing"), icon: CreditCard },
    { href: "/dashboard/notifications", label: t("customer.notifications"), icon: Bell },
    { href: "/bot-settings", label: t("customer.bot"), icon: Settings },
  ], [t]);

  return (
    <ShellFrame
      brand="NexusFlow"
      subtitle={user?.displayName || t("customer.mine")}
      nav={nav}
      loc={loc}
      open={open}
      setOpen={setOpen}
      onLogout={logout}
      accent="from-teal-600 to-emerald-700"
      dir={dir}
      logoutLabel={t("nav.logout")}
    >
      {children}
    </ShellFrame>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const { logout } = useAuth();
  const { t, dir } = useLocale();
  const [loc] = useLocation();
  const [open, setOpen] = useState(false);
  const nav: NavItem[] = useMemo(() => [
    { href: "/admin", label: t("admin.overview"), icon: Shield },
    { href: "/admin/customers", label: t("admin.customers"), icon: Users },
    { href: "/admin/plans", label: t("admin.plans"), icon: Package },
    { href: "/admin/subscriptions", label: t("admin.subscriptions"), icon: Sparkles },
    { href: "/admin/payments", label: t("admin.payments"), icon: Receipt },
    { href: "/admin/announcements", label: t("admin.announcements"), icon: Megaphone },
    { href: "/admin/activity", label: t("admin.activity"), icon: Activity },
    { href: "/admin/settings", label: t("admin.settings"), icon: Settings },
    { href: "/app", label: t("admin.run"), icon: LayoutDashboard },
  ], [t]);

  return (
    <ShellFrame
      brand={t("admin.brand")}
      subtitle={t("admin.subtitle")}
      nav={nav}
      loc={loc}
      open={open}
      setOpen={setOpen}
      onLogout={logout}
      accent="from-slate-700 to-slate-900"
      dir={dir}
      logoutLabel={t("nav.logout")}
    >
      {children}
    </ShellFrame>
  );
}

function ShellFrame({
  brand, subtitle, nav, loc, open, setOpen, onLogout, children, accent, dir, logoutLabel,
}: {
  brand: string;
  subtitle: string;
  nav: NavItem[];
  loc: string;
  open: boolean;
  setOpen: (v: boolean) => void;
  onLogout: () => void;
  children: ReactNode;
  accent: string;
  dir: "ltr" | "rtl";
  logoutLabel: string;
}) {
  const rtl = dir === "rtl";
  return (
    <div className="min-h-screen bg-[#0b1220] text-white flex" dir={dir}>
      <aside className={`fixed inset-y-0 z-40 w-64 border-white/10 bg-[#0f172a] transition-transform lg:static lg:translate-x-0 ${rtl ? "right-0 border-l" : "left-0 border-r"} ${open ? "translate-x-0" : rtl ? "translate-x-full lg:translate-x-0" : "-translate-x-full lg:translate-x-0"}`}>
        <div className={`p-5 bg-gradient-to-br ${accent}`}>
          <p className="text-lg font-bold tracking-tight">{brand}</p>
          <p className="text-xs text-white/70 mt-1 truncate">{subtitle}</p>
        </div>
        <nav className="p-3 space-y-1">
          {nav.map((item) => {
            const active = loc === item.href || (item.href !== "/dashboard" && item.href !== "/admin" && loc.startsWith(item.href));
            const Icon = item.icon;
            return (
              <Link key={item.href} href={item.href}>
                <a
                  onClick={() => setOpen(false)}
                  className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm transition-colors ${active ? "bg-white/10 text-white" : "text-slate-400 hover:text-white hover:bg-white/5"}`}
                >
                  <Icon className="w-4 h-4" />
                  {item.label}
                </a>
              </Link>
            );
          })}
        </nav>
        <button onClick={onLogout} className={`absolute bottom-4 ${rtl ? "right-3 left-3" : "left-3 right-3"} flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm text-slate-400 hover:text-red-300 hover:bg-red-500/10`}>
          <LogOut className="w-4 h-4" /> {logoutLabel}
        </button>
      </aside>
      {open && <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="flex-1 min-w-0">
        <header className="lg:hidden sticky top-0 z-20 flex items-center justify-between px-4 py-3 border-b border-white/10 bg-[#0b1220]/90 backdrop-blur">
          <button onClick={() => setOpen(true)} className="p-2 rounded-lg hover:bg-white/5"><Menu className="w-5 h-5" /></button>
          <span className="font-semibold">{brand}</span>
          <LanguageToggle />
        </header>
        <div className="hidden lg:flex justify-end px-8 pt-4"><LanguageToggle /></div>
        <main className="p-4 md:p-8 max-w-7xl mx-auto">{children}</main>
      </div>
    </div>
  );
}
