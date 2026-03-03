/**
 * Dashboard - لوحة التحكم الرئيسية
 * مركز القيادة: حالة النظام + ملخص الحماية + أنشطة حية + إجراءات سريعة + آخر الرسائل
 */

import { Layout } from "@/components/layout";
import { useMessages, useMessageStats, useRules, useContacts, useViolations, usePenalizedContacts } from "@/hooks/use-api";
import { useWebSocket } from "@/hooks/use-websocket";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity, Inbox, MessageSquare, Users, Zap, Shield, CheckCircle, XCircle, Clock,
  Wifi, WifiOff, Send, Bot, TrendingUp, ArrowUpRight, RefreshCw,
  Phone, MessageCircle, Settings, ChevronRight, Sparkles, UserX, AlertTriangle,
  Server, Cpu, Globe, Eye, Lock, Unlock, Star, Crown, Hash, BellRing, Timer
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import React, { useState, useEffect, useMemo } from "react";
import { Link } from "wouter";

/* ═══════════════════════════════════════════ */
/*  Hooks                                      */
/* ═══════════════════════════════════════════ */
function useWhatsAppStatus() {
  return useQuery({
    queryKey: ["whatsapp-status"],
    queryFn: async () => {
      const res = await fetch("/api/whatsapp/status", { credentials: "include" });
      if (!res.ok) return { isReady: false, connectionState: "disconnected" };
      return res.json();
    },
    refetchInterval: 5000,
  });
}

function useBotSettings() {
  return useQuery({
    queryKey: ["bot-settings"],
    queryFn: async () => {
      const res = await fetch("/api/settings/bot", { credentials: "include" });
      if (!res.ok) return null;
      return res.json();
    },
    refetchInterval: 30000,
  });
}

/* ═══════════════════════════════════════════ */
/*  Animated Counter                           */
/* ═══════════════════════════════════════════ */
function AnimatedCounter({ value, duration = 800 }: { value: number; duration?: number }) {
  const [display, setDisplay] = useState(value);
  const prevRef = React.useRef(value);

  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = value;
    if (prev === value || value === 0) { setDisplay(value); return; }
    const diff = value - prev;
    const steps = Math.min(Math.abs(diff), 30);
    const stepDur = duration / steps;
    let cur = 0;
    const t = setInterval(() => {
      cur++;
      const p = cur / steps;
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(prev + diff * eased));
      if (cur >= steps) { setDisplay(value); clearInterval(t); }
    }, stepDur);
    return () => clearInterval(t);
  }, [value, duration]);

  return <span>{display.toLocaleString("ar-SA")}</span>;
}

/* ═══════════════════════════════════════════ */
/*  Time-based Greeting                        */
/* ═══════════════════════════════════════════ */
function getGreeting(): { text: string; emoji: string } {
  const h = new Date().getHours();
  if (h < 6) return { text: "مساء الخير", emoji: "🌙" };
  if (h < 12) return { text: "صباح الخير", emoji: "☀️" };
  if (h < 17) return { text: "مساء النور", emoji: "🌤️" };
  if (h < 21) return { text: "مساء الخير", emoji: "🌆" };
  return { text: "مساء النور", emoji: "🌙" };
}

/* ═══════════════════════════════════════════ */
/*  Relative Time Formatter                    */
/* ═══════════════════════════════════════════ */
function timeAgo(date: string | Date | null | undefined): string {
  if (!date) return "—";
  const now = Date.now();
  const d = new Date(date).getTime();
  const diff = Math.max(0, now - d);
  const sec = Math.floor(diff / 1000);
  if (sec < 60) return "الآن";
  const min = Math.floor(sec / 60);
  if (min < 60) return `منذ ${min} د`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `منذ ${hr} س`;
  const day = Math.floor(hr / 24);
  return `منذ ${day} يوم`;
}

/* ═══════════════════════════════════════════ */
/*  Main Dashboard                             */
/* ═══════════════════════════════════════════ */
export default function Dashboard() {
  const { data: messages, isLoading, refetch } = useMessages({});
  const { data: stats } = useMessageStats();
  const { data: rules = [] } = useRules();
  const { data: contacts = [] } = useContacts();
  const { data: violations = [] } = useViolations();
  const { data: whatsappStatus } = useWhatsAppStatus();
  const { data: botSettings } = useBotSettings();
  const { data: penalizedContacts = [] } = usePenalizedContacts();
  const queryClient = useQueryClient();
  const [now, setNow] = useState(Date.now());

  // Live clock for uptime
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // WebSocket live updates
  const { isConnected: wsConnected } = useWebSocket({
    onMessage: (msg) => {
      if (msg.type === "message:new" || msg.type === "message:status") {
        queryClient.invalidateQueries({ queryKey: ["messages"] });
        queryClient.invalidateQueries({ queryKey: ["message-stats"] });
        queryClient.invalidateQueries({ queryKey: ["contacts"] });
      }
      if (msg.type === "stats:update") queryClient.invalidateQueries({ queryKey: ["message-stats"] });
      if (msg.type === "violation:new") queryClient.invalidateQueries({ queryKey: ["violations"] });
      if (msg.type === "data:changed") {
        queryClient.invalidateQueries({ queryKey: ["penalized-contacts"] });
        queryClient.invalidateQueries({ queryKey: ["contacts"] });
      }
    },
  });

  const safeMessages = Array.isArray(messages) ? messages : [];
  const recentMessages = safeMessages.slice(0, 6);
  const isConnected = whatsappStatus?.isReady;
  const greeting = getGreeting();
  const successRate = stats && stats.total > 0 ? Math.round((stats.success / stats.total) * 100) : 0;

  // Derived security stats
  const blockedCount = useMemo(() =>
    Array.isArray(penalizedContacts) ? penalizedContacts.filter((c: any) => c.isBlocked).length : 0,
  [penalizedContacts]);
  const warnedCount = useMemo(() =>
    Array.isArray(penalizedContacts) ? penalizedContacts.filter((c: any) => !c.isBlocked && (c.warnings || 0) > 0).length : 0,
  [penalizedContacts]);

  // Top 5 most active contacts
  const topContacts = useMemo(() => {
    if (!Array.isArray(contacts)) return [];
    return [...contacts]
      .sort((a: any, b: any) => (b.totalMessages || 0) - (a.totalMessages || 0))
      .slice(0, 5);
  }, [contacts]);

  // Recent violations (last 5)
  const recentViolations = useMemo(() => {
    if (!Array.isArray(violations)) return [];
    return violations.slice(0, 5);
  }, [violations]);

  // Quick navigation
  const quickActions = [
    { label: "إرسال رسالة", icon: Send, href: "/broadcast", color: "from-blue-500 to-blue-600" },
    { label: "القواعد", icon: Zap, href: "/rules", color: "from-yellow-500 to-amber-600" },
    { label: "الحماية", icon: Shield, href: "/security", color: "from-red-500 to-rose-600" },
    { label: "جهات الاتصال", icon: Users, href: "/contacts", color: "from-cyan-500 to-teal-600" },
    { label: "القوالب", icon: MessageCircle, href: "/templates", color: "from-purple-500 to-violet-600" },
    { label: "الإعدادات", icon: Settings, href: "/bot-settings", color: "from-gray-500 to-gray-600" },
  ];

  // System uptime
  const uptimeText = useMemo(() => {
    if (!whatsappStatus?.lastActivity) return null;
    const last = new Date(whatsappStatus.lastActivity).getTime();
    const diff = Math.max(0, now - last);
    if (diff < 60000) return "نشط الآن";
    const min = Math.floor(diff / 60000);
    if (min < 60) return `آخر نشاط: ${min} د`;
    const hr = Math.floor(min / 60);
    return `آخر نشاط: ${hr} س`;
  }, [whatsappStatus, now]);

  return (
    <Layout>
      <div className="space-y-4 md:space-y-5 pb-20 md:pb-6" dir="rtl">

        {/* ═══ Header ═══ */}
        <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-xl -mx-4 px-4 py-3 md:relative md:bg-transparent md:backdrop-blur-none md:mx-0 md:px-0 md:py-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="hidden md:flex w-11 h-11 bg-gradient-to-br from-primary/30 to-primary/10 rounded-xl items-center justify-center">
                <Cpu className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h1 className="text-xl md:text-2xl font-bold tracking-tight">
                  {greeting.emoji} {greeting.text}
                </h1>
                <p className="text-muted-foreground text-xs md:text-sm mt-0.5">
                  مركز القيادة — مراقبة النظام في الوقت الحقيقي
                </p>
              </div>
            </div>

            {/* Connection Status Pill */}
            <div className="flex items-center gap-2">
              {/* Real-time indicator */}
              {wsConnected && (
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }}
                  className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-400">
                  <Activity className="w-3 h-3" />
                  <span>مباشر</span>
                </motion.div>
              )}
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium ${
                  isConnected
                    ? "bg-green-500/10 border-green-500/25 text-green-400"
                    : "bg-red-500/10 border-red-500/25 text-red-400"
                }`}>
                {isConnected ? (
                  <>
                    <div className="relative"><Wifi className="w-3.5 h-3.5" /><span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-green-500 rounded-full animate-ping" /></div>
                    <span>متصل</span>
                  </>
                ) : (
                  <Link href="/whatsapp" className="flex items-center gap-1.5">
                    <WifiOff className="w-3.5 h-3.5" />
                    <span>غير متصل</span>
                  </Link>
                )}
              </motion.div>
            </div>
          </div>
        </header>

        {/* ═══ System Status Bar ═══ */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
          className="bg-gradient-to-r from-card/60 to-card/30 border border-white/[0.06] rounded-xl md:rounded-2xl p-3 md:p-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
            {/* WhatsApp Status */}
            <div className="flex items-center gap-2.5">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${isConnected ? "bg-green-500/15" : "bg-red-500/15"}`}>
                <Phone className={`w-4 h-4 ${isConnected ? "text-green-400" : "text-red-400"}`} />
              </div>
              <div>
                <div className="text-[10px] md:text-xs text-muted-foreground">واتساب</div>
                <div className={`text-xs md:text-sm font-semibold ${isConnected ? "text-green-400" : "text-red-400"}`}>
                  {isConnected ? "متصل" : "غير متصل"}
                </div>
              </div>
            </div>

            {/* Bot Status */}
            <div className="flex items-center gap-2.5">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${botSettings?.isActive ? "bg-emerald-500/15" : "bg-yellow-500/15"}`}>
                <Bot className={`w-4 h-4 ${botSettings?.isActive ? "text-emerald-400" : "text-yellow-400"}`} />
              </div>
              <div>
                <div className="text-[10px] md:text-xs text-muted-foreground">البوت</div>
                <div className={`text-xs md:text-sm font-semibold ${botSettings?.isActive ? "text-emerald-400" : "text-yellow-400"}`}>
                  {botSettings?.isActive ? "يعمل" : "متوقف"}
                </div>
              </div>
            </div>

            {/* WebSocket */}
            <div className="flex items-center gap-2.5">
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${wsConnected ? "bg-indigo-500/15" : "bg-gray-500/15"}`}>
                <Globe className={`w-4 h-4 ${wsConnected ? "text-indigo-400" : "text-gray-400"}`} />
              </div>
              <div>
                <div className="text-[10px] md:text-xs text-muted-foreground">البث المباشر</div>
                <div className={`text-xs md:text-sm font-semibold ${wsConnected ? "text-indigo-400" : "text-gray-400"}`}>
                  {wsConnected ? "نشط" : "منقطع"}
                </div>
              </div>
            </div>

            {/* Last Activity */}
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-lg flex items-center justify-center bg-purple-500/15">
                <Timer className="w-4 h-4 text-purple-400" />
              </div>
              <div>
                <div className="text-[10px] md:text-xs text-muted-foreground">آخر نشاط</div>
                <div className="text-xs md:text-sm font-semibold text-purple-400">
                  {uptimeText || "—"}
                </div>
              </div>
            </div>
          </div>
        </motion.div>

        {/* ═══ Main Stats Cards ═══ */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 md:gap-3">
          {[
            { label: "إجمالي الرسائل", value: stats?.total || 0, icon: MessageSquare, color: "blue", sub: `${stats?.today || 0} اليوم` },
            { label: "ردود ناجحة", value: stats?.success || 0, icon: CheckCircle, color: "green", sub: `${successRate}% نسبة النجاح` },
            { label: "جهات الاتصال", value: contacts.length, icon: Users, color: "cyan", sub: `${topContacts.length > 0 ? topContacts[0]?.name || "—" : "—"} الأنشط` },
            { label: "قواعد نشطة", value: rules.filter((r: any) => r.isActive).length, icon: Zap, color: "yellow", sub: `${rules.length} إجمالي` },
          ].map((card, i) => {
            const colors: Record<string, { bg: string; border: string; text: string; glow: string }> = {
              blue: { bg: "from-blue-500/15 to-blue-500/5", border: "border-blue-500/15", text: "text-blue-400", glow: "bg-blue-500/10" },
              green: { bg: "from-green-500/15 to-green-500/5", border: "border-green-500/15", text: "text-green-400", glow: "bg-green-500/10" },
              cyan: { bg: "from-cyan-500/15 to-cyan-500/5", border: "border-cyan-500/15", text: "text-cyan-400", glow: "bg-cyan-500/10" },
              yellow: { bg: "from-yellow-500/15 to-yellow-500/5", border: "border-yellow-500/15", text: "text-yellow-400", glow: "bg-yellow-500/10" },
            };
            const c = colors[card.color];
            return (
              <motion.div key={i} initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.05 }}
                className={`relative overflow-hidden bg-gradient-to-br ${c.bg} border ${c.border} rounded-xl md:rounded-2xl p-3 md:p-4`}>
                <div className={`absolute -top-4 -right-4 w-16 h-16 ${c.glow} rounded-full blur-2xl`} />
                <div className="relative">
                  <div className="flex items-center justify-between mb-2">
                    <div className={`w-8 h-8 ${c.glow} rounded-lg flex items-center justify-center`}>
                      <card.icon className={`w-4 h-4 ${c.text}`} />
                    </div>
                  </div>
                  <div className="text-xl md:text-2xl font-bold text-white mb-0.5">
                    <AnimatedCounter value={card.value} />
                  </div>
                  <div className={`text-[10px] md:text-xs ${c.text} opacity-70`}>{card.label}</div>
                  <div className="text-[9px] md:text-[10px] text-muted-foreground mt-1">{card.sub}</div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {/* ═══ Two Column Layout: Security Summary + Quick Actions ═══ */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-4">

          {/* Security Summary */}
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
            className="bg-card/30 border border-white/[0.06] rounded-xl md:rounded-2xl p-3 md:p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-sm md:text-base flex items-center gap-2">
                <Shield className="w-4 h-4 text-red-400" />
                ملخص الحماية
              </h3>
              <Link href="/security">
                <span className="text-[10px] md:text-xs text-primary hover:underline flex items-center gap-1">
                  التفاصيل <ChevronRight className="w-3 h-3" />
                </span>
              </Link>
            </div>

            <div className="grid grid-cols-3 gap-2 mb-3">
              <div className="bg-red-500/10 border border-red-500/15 rounded-lg p-2 text-center">
                <UserX className="w-4 h-4 text-red-400 mx-auto mb-1" />
                <div className="text-lg font-bold text-red-400">{blockedCount}</div>
                <div className="text-[9px] text-red-300/60">محظور</div>
              </div>
              <div className="bg-yellow-500/10 border border-yellow-500/15 rounded-lg p-2 text-center">
                <AlertTriangle className="w-4 h-4 text-yellow-400 mx-auto mb-1" />
                <div className="text-lg font-bold text-yellow-400">{warnedCount}</div>
                <div className="text-[9px] text-yellow-300/60">تحت التحذير</div>
              </div>
              <div className="bg-orange-500/10 border border-orange-500/15 rounded-lg p-2 text-center">
                <BellRing className="w-4 h-4 text-orange-400 mx-auto mb-1" />
                <div className="text-lg font-bold text-orange-400">{violations.length}</div>
                <div className="text-[9px] text-orange-300/60">مخالفة</div>
              </div>
            </div>

            {/* Recent Violations */}
            {recentViolations.length > 0 ? (
              <div className="space-y-1.5 max-h-[140px] overflow-y-auto scrollbar-hide">
                {recentViolations.map((v: any, i: number) => (
                  <div key={v.id || i} className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-white/[0.03] transition-colors">
                    <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${
                      v.severity === "high" ? "bg-red-500" : v.severity === "medium" ? "bg-yellow-500" : "bg-blue-500"
                    }`} />
                    <span className="text-[11px] truncate flex-1">{v.contactName || v.contactPhone || "مجهول"}</span>
                    <span className="text-[9px] text-muted-foreground flex-shrink-0">{v.matchedWord ? `"${v.matchedWord}"` : v.violationType}</span>
                    <span className="text-[9px] text-muted-foreground flex-shrink-0">{timeAgo(v.createdAt)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-center py-3 text-xs text-muted-foreground">لا توجد مخالفات حديثة ✨</div>
            )}
          </motion.div>

          {/* Quick Actions */}
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.35 }}
            className="bg-card/30 border border-white/[0.06] rounded-xl md:rounded-2xl p-3 md:p-4">
            <h3 className="font-semibold text-sm md:text-base flex items-center gap-2 mb-3">
              <Sparkles className="w-4 h-4 text-primary" />
              الوصول السريع
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {quickActions.map((action, idx) => (
                <Link key={idx} href={action.href}>
                  <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                    className="flex flex-col items-center gap-1.5 p-2.5 md:p-3 bg-black/20 hover:bg-black/30 rounded-xl cursor-pointer transition-all group">
                    <div className={`w-9 h-9 md:w-10 md:h-10 bg-gradient-to-br ${action.color} rounded-xl flex items-center justify-center shadow-lg`}>
                      <action.icon className="w-4 h-4 md:w-5 md:h-5 text-white" />
                    </div>
                    <span className="text-[10px] md:text-xs font-medium group-hover:text-primary transition-colors text-center leading-tight">
                      {action.label}
                    </span>
                  </motion.div>
                </Link>
              ))}
            </div>
          </motion.div>
        </div>

        {/* ═══ Two Column: Top Contacts + Recent Messages ═══ */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-3 md:gap-4">

          {/* Top Active Contacts (2 cols) */}
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.4 }}
            className="lg:col-span-2 bg-card/30 border border-white/[0.06] rounded-xl md:rounded-2xl p-3 md:p-4">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-semibold text-sm md:text-base flex items-center gap-2">
                <Crown className="w-4 h-4 text-amber-400" />
                الأكثر نشاطاً
              </h3>
              <Link href="/contacts">
                <span className="text-[10px] md:text-xs text-primary hover:underline flex items-center gap-1">
                  الكل <ChevronRight className="w-3 h-3" />
                </span>
              </Link>
            </div>

            {topContacts.length > 0 ? (
              <div className="space-y-2">
                {topContacts.map((contact: any, i: number) => {
                  const medal = i === 0 ? "🥇" : i === 1 ? "🥈" : i === 2 ? "🥉" : null;
                  return (
                    <div key={contact.id || i} className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-white/[0.03] transition-colors">
                      <div className="w-8 h-8 bg-gradient-to-br from-primary/20 to-primary/5 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0">
                        {medal || <span className="text-muted-foreground">{i + 1}</span>}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs md:text-sm font-medium truncate">{contact.name || contact.phone}</span>
                          {contact.category === "vip" && <Star className="w-3 h-3 text-amber-400 flex-shrink-0" />}
                        </div>
                        <div className="text-[9px] md:text-[10px] text-muted-foreground">
                          {contact.phone}
                        </div>
                      </div>
                      <div className="text-left flex-shrink-0">
                        <div className="text-xs md:text-sm font-semibold text-primary">{contact.totalMessages || 0}</div>
                        <div className="text-[8px] md:text-[9px] text-muted-foreground">رسالة</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-center py-6 text-xs text-muted-foreground">لا توجد جهات اتصال بعد</div>
            )}
          </motion.div>

          {/* Recent Messages (3 cols) */}
          <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.45 }}
            className="lg:col-span-3 bg-card/30 border border-white/[0.06] rounded-xl md:rounded-2xl overflow-hidden">
            <div className="p-3 md:p-4 border-b border-white/5 flex items-center justify-between">
              <h3 className="font-semibold text-sm md:text-base flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-primary" />
                آخر الرسائل
              </h3>
              <div className="flex items-center gap-2">
                <button onClick={() => refetch()} className="p-1.5 hover:bg-white/5 rounded-lg transition-colors">
                  <RefreshCw className="w-3.5 h-3.5 text-muted-foreground" />
                </button>
                <Link href="/conversations">
                  <span className="text-[10px] md:text-xs text-primary hover:underline flex items-center gap-1">
                    عرض الكل <ChevronRight className="w-3 h-3" />
                  </span>
                </Link>
              </div>
            </div>

            {isLoading ? (
              <div className="p-4 space-y-3">
                {[1, 2, 3].map(i => <div key={i} className="h-14 bg-white/5 animate-pulse rounded-lg" />)}
              </div>
            ) : recentMessages.length === 0 ? (
              <div className="p-10 text-center">
                <div className="w-12 h-12 bg-white/5 rounded-full flex items-center justify-center mx-auto mb-3">
                  <Inbox className="w-6 h-6 text-muted-foreground" />
                </div>
                <h3 className="text-sm font-semibold mb-1">لا توجد رسائل بعد</h3>
                <p className="text-muted-foreground text-xs">ستظهر الرسائل الواردة هنا تلقائياً</p>
              </div>
            ) : (
              <div className="divide-y divide-white/[0.04]">
                {recentMessages.map((msg: any, idx: number) => (
                  <motion.div key={msg.id || idx} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: idx * 0.03 }}
                    className="px-3 md:px-4 py-2.5 hover:bg-white/[0.02] transition-colors">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                        msg.status === "blocked" ? "bg-red-500/15" : "bg-primary/15"
                      }`}>
                        {msg.status === "blocked" ? (
                          <Lock className="w-3.5 h-3.5 text-red-400" />
                        ) : (
                          <span className="text-xs font-bold text-primary">
                            {(msg.senderName || msg.senderPhone || "?")[0]}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs md:text-sm font-medium truncate">{msg.senderName || msg.senderPhone || "مجهول"}</span>
                          <span className={`text-[9px] px-1.5 py-0.5 rounded-full flex-shrink-0 ${
                            msg.status === "success" ? "bg-green-500/15 text-green-400"
                            : msg.status === "error" ? "bg-red-500/15 text-red-400"
                            : msg.status === "blocked" ? "bg-red-500/15 text-red-400"
                            : "bg-gray-500/15 text-gray-400"
                          }`}>
                            {msg.status === "success" ? "✓ رد" : msg.status === "error" ? "✕ فشل" : msg.status === "blocked" ? "محظور" : "بدون رد"}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground truncate mt-0.5">{msg.content}</p>
                      </div>
                      <div className="text-[9px] text-muted-foreground flex-shrink-0">
                        {timeAgo(msg.createdAt)}
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            )}
          </motion.div>
        </div>

      </div>
    </Layout>
  );
}
