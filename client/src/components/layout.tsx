import { ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { LayoutDashboard, Send, Webhook, Zap, Users, Shield, FileText, Settings, LogOut, ChevronDown, BarChart3, Smartphone, MessageSquareText, GitBranch } from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { useAuth } from "@/lib/auth";
import { useState } from "react";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const [location] = useLocation();
  const { user, logout, isAdmin } = useAuth();
  const [showUserMenu, setShowUserMenu] = useState(false);

  const navItems = [
    { href: "/", label: "لوحة التحكم", icon: LayoutDashboard },
    { href: "/analytics", label: "التحليلات", icon: BarChart3 },
    { href: "/rules", label: "القواعد", icon: Zap },
    { href: "/templates", label: "القوالب", icon: FileText },
    { href: "/contacts", label: "جهات الاتصال", icon: Users },
    { href: "/whatsapp", label: "WhatsApp", icon: Smartphone },
    { href: "/broadcast", label: "الرسائل الجماعية", icon: MessageSquareText },
    { href: "/chatbot", label: "بناء المحادثات", icon: GitBranch },
    { href: "/security", label: "الحماية", icon: Shield },
    { href: "/simulator", label: "المحاكي", icon: Send },
    { href: "/logs", label: "السجلات", icon: FileText },
    { href: "/settings", label: "الإعدادات", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col md:flex-row font-sans" dir="rtl">
      {/* Sidebar */}
      <aside className="w-full md:w-64 md:border-l border-border bg-card/30 flex flex-col">
        <div className="p-6 flex items-center gap-3 border-b border-border/50">
          <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/20">
            <Webhook className="w-4 h-4 text-primary" />
          </div>
          <span className="font-bold text-lg tracking-tight">NexusFlow</span>
        </div>
        
        <nav className="flex-1 px-4 py-6 space-y-2 overflow-y-auto">
          <div className="text-xs font-medium text-muted-foreground mb-4 px-2">
            القائمة الرئيسية
          </div>
          {navItems.map((item) => {
            const isActive = location === item.href;
            return (
              <Link 
                key={item.href} 
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group relative overflow-hidden",
                  isActive 
                    ? "bg-primary/10 text-primary font-medium" 
                    : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                )}
              >
                {isActive && (
                  <div className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-1/2 bg-primary rounded-l-full" />
                )}
                <item.icon className={cn("w-4 h-4", isActive ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* User Section */}
        {user && (
          <div className="p-4 m-4 rounded-xl bg-secondary/50 border border-border/50">
            <div className="relative">
              <button onClick={() => setShowUserMenu(!showUserMenu)} className="w-full flex items-center justify-between text-sm">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-xs font-medium">
                    {user.displayName.charAt(0)}
                  </div>
                  <div className="text-right">
                    <div className="font-medium">{user.displayName}</div>
                    <div className="text-xs text-muted-foreground">{user.role}</div>
                  </div>
                </div>
                <ChevronDown className="w-4 h-4" />
              </button>
              {showUserMenu && (
                <div className="absolute bottom-full mb-2 left-0 right-0 bg-card border border-white/10 rounded-lg overflow-hidden">
                  <button onClick={logout} className="w-full px-3 py-2 text-sm flex items-center gap-2 hover:bg-white/5 text-red-400">
                    <LogOut className="w-4 h-4" /> تسجيل خروج
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        <div className="p-4 pt-0 m-4 mt-0 text-xs text-muted-foreground flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>النظام نشط</span>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative">
        {/* Subtle background glow effect */}
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[300px] bg-primary/5 blur-[120px] rounded-full pointer-events-none" />
        
        <div className="flex-1 overflow-y-auto p-4 md:p-8 lg:p-12 z-10 relative">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
