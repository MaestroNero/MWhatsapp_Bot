/**
 * Layout Component - Responsive Sidebar with smooth animations
 * تصميم محسن متوافق مع جميع الأحجام
 */

import { ReactNode, useState, useEffect } from "react";
import { Link, useLocation } from "wouter";
import { 
  LayoutDashboard, Send, Zap, Users, Shield, FileText, Settings, 
  LogOut, ChevronDown, BarChart3, Smartphone, MessageSquareText, Bot, 
  MessageCircle, Clock, Sliders, Wifi, WifiOff, Workflow, Menu, X,
  ChevronLeft
} from "lucide-react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { useAuth } from "@/lib/auth";
import { motion, AnimatePresence } from "framer-motion";
import { useIsMobile } from "@/hooks/use-mobile";
import { useWhatsApp } from "@/hooks/use-whatsapp";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

interface LayoutProps {
  children: ReactNode;
  noPadding?: boolean;
}

const ROLE_RANK: Record<string, number> = { super_admin: 100, admin: 80, moderator: 60, viewer: 40, customer: 20 };

function roleLabel(role: string) {
  switch (role) {
    case "super_admin": return "مدير أعلى";
    case "admin": return "مدير";
    case "moderator": return "مشرف";
    default: return "مشاهد";
  }
}

// Navigation groups for better organization
const navGroups = [
  {
    title: "الرئيسية",
    items: [
      { href: "/app", label: "لوحة التحكم", icon: LayoutDashboard, minRole: "viewer" },
      { href: "/conversations", label: "المحادثات", icon: MessageCircle, minRole: "viewer" },
      { href: "/analytics", label: "التحليلات", icon: BarChart3, minRole: "viewer" },
    ]
  },
  {
    title: "الرسائل",
    items: [
      { href: "/rules", label: "القواعد", icon: Zap, minRole: "viewer" },
      { href: "/templates", label: "القوالب", icon: FileText, minRole: "viewer" },
      { href: "/broadcast", label: "الرسائل الجماعية", icon: MessageSquareText, minRole: "moderator" },
      { href: "/scheduled", label: "الرسائل المجدولة", icon: Clock, minRole: "moderator" },
    ]
  },
  {
    title: "الأتمتة",
    items: [
      { href: "/workflow", label: "بناء العمليات", icon: Workflow, minRole: "admin" },
      { href: "/ai-agents", label: "وكلاء AI", icon: Bot, minRole: "admin" },
    ]
  },
  {
    title: "الإدارة",
    items: [
      { href: "/contacts", label: "جهات الاتصال", icon: Users, minRole: "viewer" },
      { href: "/whatsapp", label: "WhatsApp", icon: Smartphone, minRole: "moderator" },
      { href: "/security", label: "الحماية", icon: Shield, minRole: "moderator" },
      { href: "/simulator", label: "المحاكي", icon: Send, minRole: "moderator" },
      { href: "/logs", label: "السجلات", icon: FileText, minRole: "moderator" },
    ]
  },
  {
    title: "الإعدادات",
    items: [
      { href: "/bot-settings", label: "إعدادات البوت", icon: Sliders, minRole: "admin" },
      { href: "/telegram-settings", label: "بوت تلجرام", icon: Send, minRole: "admin" },
      { href: "/settings", label: "الإعدادات العامة", icon: Settings, minRole: "admin" },
    ]
  },
];

export function Layout({ children, noPadding }: LayoutProps) {
  const [location] = useLocation();
  const { user, logout } = useAuth();
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>([]);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const isMobile = useIsMobile();
  const { status: whatsappStatus } = useWhatsApp();
  const isConnected = whatsappStatus?.isReady;
  const userRank = ROLE_RANK[user?.role || "viewer"] || 0;
  const visibleGroups = navGroups
    .map((g) => ({
      ...g,
      items: g.items.filter((item) => userRank >= (ROLE_RANK[item.minRole] || 0)),
    }))
    .filter((g) => g.items.length > 0);

  // Close mobile menu on route change
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [location]);

  // Close mobile menu on escape key
  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setIsMobileMenuOpen(false);
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, []);

  // Toggle group collapse
  const toggleGroup = (title: string) => {
    setCollapsedGroups(prev => 
      prev.includes(title) 
        ? prev.filter(g => g !== title)
        : [...prev, title]
    );
  };

  // Sidebar content renderer (called as function to preserve DOM stability)
  const sidebarContent = (isMobileView = false) => (
    <>
      {/* Logo */}
      <div className={cn(
        "flex items-center gap-3 border-b border-white/5",
        isMobileView ? "p-4" : "p-4 py-5"
      )}>
        <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center border border-primary/20 shadow-lg shadow-primary/10">
          <Bot className="w-5 h-5 text-primary" />
        </div>
        {(!isSidebarCollapsed || isMobileView) && (
          <motion.span 
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            className="font-bold text-lg tracking-tight bg-gradient-to-r from-white to-white/70 bg-clip-text"
          >
            WMNBot
          </motion.span>
        )}
        {isMobileView && (
          <button
            onClick={() => setIsMobileMenuOpen(false)}
            className="mr-auto p-2 hover:bg-white/5 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>
      
      {/* Navigation */}
      <nav className={cn(
        "flex-1 overflow-y-auto scrollbar-thin",
        isMobileView ? "px-3 py-4" : "px-3 py-4"
      )}>
        {visibleGroups.map((group, groupIdx) => {
          const isGroupCollapsed = collapsedGroups.includes(group.title);
          
          return (
            <div key={group.title} className={groupIdx > 0 ? "mt-4" : ""}>
              {/* Group Header */}
              {(!isSidebarCollapsed || isMobileView) && (
                <button
                  onClick={() => toggleGroup(group.title)}
                  className="w-full flex items-center justify-between px-3 py-2 text-xs font-medium text-muted-foreground/70 hover:text-muted-foreground transition-colors"
                >
                  <span>{group.title}</span>
                  <motion.div
                    animate={{ rotate: isGroupCollapsed ? -90 : 0 }}
                    transition={{ duration: 0.2 }}
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </motion.div>
                </button>
              )}
              
              {/* Group Items */}
              <AnimatePresence initial={false}>
                {!isGroupCollapsed && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeInOut" }}
                    className="overflow-hidden"
                  >
                    <div className="space-y-1">
                      {group.items.map((item) => {
                        const isActive = location === item.href;
                        return (
                          <Link 
                            key={item.href} 
                            href={item.href}
                            className={cn(
                              "flex items-center gap-3 px-3 py-2.5 rounded-xl transition-all duration-200 group relative",
                              isActive 
                                ? "bg-primary/10 text-primary font-medium shadow-sm" 
                                : "text-muted-foreground hover:bg-white/5 hover:text-foreground"
                            )}
                            title={isSidebarCollapsed && !isMobileView ? item.label : undefined}
                          >
                            {isActive && (
                              <motion.div 
                                layoutId="activeIndicator"
                                className="absolute right-0 top-1/2 -translate-y-1/2 w-1 h-3/5 bg-primary rounded-l-full"
                                transition={{ type: "spring", stiffness: 300, damping: 30 }}
                              />
                            )}
                            <item.icon className={cn(
                              "w-[18px] h-[18px] flex-shrink-0",
                              isActive ? "text-primary" : "text-muted-foreground/70 group-hover:text-foreground"
                            )} />
                            {(!isSidebarCollapsed || isMobileView) && (
                              <span className="truncate text-sm">{item.label}</span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </nav>

      {/* WhatsApp Status */}
      <div className={cn(
        "px-4 py-3 border-t border-white/5",
        isSidebarCollapsed && !isMobileView ? "flex justify-center" : ""
      )}>
        <Link 
          href="/whatsapp" 
          className={cn(
            "flex items-center gap-2 text-sm transition-all hover:opacity-80",
            isSidebarCollapsed && !isMobileView ? "justify-center" : ""
          )}
        >
          {isConnected ? (
            <>
              <div className="relative">
                <Wifi className="w-4 h-4 text-green-500" />
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 bg-green-500 rounded-full animate-pulse" />
              </div>
              {(!isSidebarCollapsed || isMobileView) && (
                <span className="text-green-500 font-medium">واتساب متصل</span>
              )}
            </>
          ) : (
            <>
              <WifiOff className="w-4 h-4 text-red-500" />
              {(!isSidebarCollapsed || isMobileView) && (
                <span className="text-red-500 font-medium">غير متصل</span>
              )}
            </>
          )}
        </Link>
      </div>

      {/* User Section */}
      {user && (
        <div className={cn(
          "p-3 m-3 mt-0 rounded-xl bg-gradient-to-br from-white/5 to-transparent border border-white/5",
          isSidebarCollapsed && !isMobileView ? "p-2 m-2" : ""
        )}>
          <div className="relative">
            <button 
              onClick={() => setShowUserMenu(!showUserMenu)} 
              className={cn(
                "w-full flex items-center text-sm transition-colors hover:bg-white/5 rounded-lg p-2 -m-2",
                isSidebarCollapsed && !isMobileView ? "justify-center" : "justify-between"
              )}
            >
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-primary/30 to-primary/10 flex items-center justify-center text-sm font-semibold text-primary border border-primary/20">
                  {user.displayName.charAt(0)}
                </div>
                {(!isSidebarCollapsed || isMobileView) && (
                  <div className="text-right">
                    <div className="font-medium text-foreground">{user.displayName}</div>
                    <div className="text-xs text-muted-foreground">{roleLabel(user.role)}</div>
                  </div>
                )}
              </div>
              {(!isSidebarCollapsed || isMobileView) && (
                <ChevronDown className={cn("w-4 h-4 transition-transform", showUserMenu && "rotate-180")} />
              )}
            </button>
            
            <AnimatePresence>
              {showUserMenu && (
                <motion.div 
                  initial={{ opacity: 0, y: 5, scale: 0.95 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 5, scale: 0.95 }}
                  transition={{ duration: 0.15 }}
                  className="absolute bottom-full mb-2 left-0 right-0 bg-card/95 backdrop-blur-xl border border-white/10 rounded-xl overflow-hidden shadow-xl z-50"
                >
                  <button 
                    onClick={logout} 
                    className="w-full px-4 py-3 text-sm flex items-center gap-3 hover:bg-red-500/10 text-red-400 transition-colors"
                  >
                    <LogOut className="w-4 h-4" /> 
                    <span>تسجيل خروج</span>
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Collapse Toggle (Desktop only) */}
      {!isMobileView && (
        <button
          onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
          className="hidden lg:flex items-center justify-center py-3 border-t border-white/5 hover:bg-white/5 transition-colors"
        >
          <motion.div
            animate={{ rotate: isSidebarCollapsed ? 180 : 0 }}
            transition={{ duration: 0.2 }}
          >
            <ChevronLeft className="w-4 h-4 text-muted-foreground" />
          </motion.div>
        </button>
      )}
    </>
  );

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden" dir="rtl">
      {/* Mobile Header */}
      <header className="md:hidden fixed top-0 left-0 right-0 z-40 bg-card/80 backdrop-blur-xl border-b border-white/5">
        <div className="flex items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-primary/20 to-primary/5 flex items-center justify-center border border-primary/20">
              <Bot className="w-4 h-4 text-primary" />
            </div>
            <span className="font-bold text-lg">WMNBot</span>
          </div>
          <button
            onClick={() => setIsMobileMenuOpen(true)}
            className="p-2 hover:bg-white/5 rounded-lg transition-colors"
          >
            <Menu className="w-6 h-6" />
          </button>
        </div>
      </header>

      {/* Mobile Menu Overlay */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="md:hidden fixed inset-0 bg-black/60 backdrop-blur-sm z-40"
            />
            
            {/* Mobile Sidebar */}
            <motion.aside
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 25, stiffness: 300 }}
              className="md:hidden fixed top-0 right-0 bottom-0 w-[280px] bg-card/95 backdrop-blur-xl border-l border-white/5 z-50 flex flex-col overflow-hidden"
            >
              {sidebarContent(true)}
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Desktop Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: isSidebarCollapsed ? 80 : 260 }}
        transition={{ duration: 0.2, ease: "easeInOut" }}
        className="hidden md:flex fixed top-0 right-0 bottom-0 bg-card/50 backdrop-blur-sm border-l border-white/5 flex-col z-30"
      >
        {sidebarContent(false)}
      </motion.aside>

      {/* Main Content */}
      <motion.main
        initial={false}
        animate={{ marginRight: isMobile ? 0 : (isSidebarCollapsed ? 80 : 260) }}
        transition={{ duration: 0.2, ease: "easeInOut" }}
        className="min-h-screen pt-16 md:pt-0 overflow-x-hidden"
      >
        {/* Subtle background gradient */}
        <div className="fixed top-0 left-1/2 -translate-x-1/2 w-full max-w-[1000px] h-[400px] bg-primary/5 blur-[150px] rounded-full pointer-events-none" />
        
        <div className={`relative z-10 w-full ${noPadding ? "" : "p-3 sm:p-4 md:p-6 lg:p-8"}`}>
          <div className={`w-full ${noPadding ? "" : "overflow-hidden"}`}>
            {children}
          </div>
        </div>
      </motion.main>
    </div>
  );
}
