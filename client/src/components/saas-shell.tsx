import { Link, useLocation } from "wouter";
import { useAuth } from "@/lib/auth";
import { ReactNode, useState } from "react";
import {
  LayoutDashboard, MessageSquare, Smartphone, CreditCard, Bell, Settings,
  Users, Package, Receipt, Megaphone, Activity, LogOut, Menu, X, Shield, Sparkles, Key,
} from "lucide-react";

type NavItem = { href: string; label: string; icon: any };

export function CustomerShell({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const [loc] = useLocation();
  const [open, setOpen] = useState(false);
  const nav: NavItem[] = [
    { href: "/dashboard", label: "نظرة عامة", icon: LayoutDashboard },
    { href: "/dashboard/whatsapp", label: "واتساب", icon: Smartphone },
    { href: "/dashboard/onboarding", label: "دليل البدء", icon: Sparkles },
    { href: "/dashboard/api-keys", label: "API", icon: Key },
    { href: "/dashboard/team", label: "الفريق", icon: Users },
    { href: "/conversations", label: "المحادثات", icon: MessageSquare },
    { href: "/dashboard/billing", label: "الاشتراك والفوترة", icon: CreditCard },
    { href: "/dashboard/notifications", label: "الإشعارات", icon: Bell },
    { href: "/bot-settings", label: "إعدادات البوت", icon: Settings },
  ];

  return (
    <ShellFrame
      brand="NexusFlow"
      subtitle={user?.displayName || "مساحتي"}
      nav={nav}
      loc={loc}
      open={open}
      setOpen={setOpen}
      onLogout={logout}
      accent="from-teal-600 to-emerald-700"
    >
      {children}
    </ShellFrame>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const { logout } = useAuth();
  const [loc] = useLocation();
  const [open, setOpen] = useState(false);
  const nav: NavItem[] = [
    { href: "/admin", label: "لوحة المنصة", icon: Shield },
    { href: "/admin/customers", label: "العملاء", icon: Users },
    { href: "/admin/plans", label: "الخطط", icon: Package },
    { href: "/admin/subscriptions", label: "الاشتراكات", icon: Sparkles },
    { href: "/admin/payments", label: "المدفوعات", icon: Receipt },
    { href: "/admin/announcements", label: "التحديثات", icon: Megaphone },
    { href: "/admin/activity", label: "السجلات", icon: Activity },
    { href: "/admin/settings", label: "إعدادات النظام", icon: Settings },
    { href: "/app", label: "تشغيل النظام", icon: LayoutDashboard },
  ];

  return (
    <ShellFrame
      brand="NexusFlow Admin"
      subtitle="إدارة المنصة"
      nav={nav}
      loc={loc}
      open={open}
      setOpen={setOpen}
      onLogout={logout}
      accent="from-slate-700 to-slate-900"
    >
      {children}
    </ShellFrame>
  );
}

function ShellFrame({
  brand, subtitle, nav, loc, open, setOpen, onLogout, children, accent,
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
}) {
  return (
    <div className="min-h-screen bg-[#0b1220] text-white flex" dir="rtl">
      <aside className={`fixed inset-y-0 right-0 z-40 w-64 border-l border-white/10 bg-[#0f172a] transition-transform lg:static lg:translate-x-0 ${open ? "translate-x-0" : "translate-x-full lg:translate-x-0"}`}>
        <div className={`p-5 bg-gradient-to-l ${accent}`}>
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
        <button onClick={onLogout} className="absolute bottom-4 right-3 left-3 flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-sm text-slate-400 hover:text-red-300 hover:bg-red-500/10">
          <LogOut className="w-4 h-4" /> تسجيل الخروج
        </button>
      </aside>
      {open && <div className="fixed inset-0 bg-black/50 z-30 lg:hidden" onClick={() => setOpen(false)} />}
      <div className="flex-1 min-w-0">
        <header className="lg:hidden sticky top-0 z-20 flex items-center justify-between px-4 py-3 border-b border-white/10 bg-[#0b1220]/90 backdrop-blur">
          <button onClick={() => setOpen(true)} className="p-2 rounded-lg hover:bg-white/5"><Menu className="w-5 h-5" /></button>
          <span className="font-semibold">{brand}</span>
          <button onClick={() => setOpen(false)} className="p-2 opacity-0"><X className="w-5 h-5" /></button>
        </header>
        <main className="p-4 md:p-8 max-w-7xl mx-auto">{children}</main>
      </div>
    </div>
  );
}
