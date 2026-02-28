/**
 * Enhanced Dashboard - لوحة التحكم المحسّنة
 */

import { Layout } from "@/components/layout";
import { useMessages, useMessageStats, useRules, useContacts, useViolations } from "@/hooks/use-api";
import { MessageCard } from "@/components/message-card";
import { useWebSocket } from "@/hooks/use-websocket";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { 
  Activity, Inbox, MessageSquare, Users, Zap, Shield, CheckCircle, XCircle, Clock,
  Wifi, WifiOff, Send, Bot, TrendingUp, ArrowUpRight, ArrowDownRight, RefreshCw,
  Phone, MessageCircle, Settings, Plus, ChevronRight, Sparkles
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import React, { useState, useEffect } from "react";
import { Link } from "wouter";

// WhatsApp Status Hook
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

// Animated Counter Component - uses ref to animate from previous value
function AnimatedCounter({ value, duration = 800 }: { value: number; duration?: number }) {
  const [display, setDisplay] = useState(value);
  const prevRef = React.useRef(value);
  
  useEffect(() => {
    const prev = prevRef.current;
    prevRef.current = value;
    if (prev === value || value === 0) {
      setDisplay(value);
      return;
    }
    
    const diff = value - prev;
    const steps = Math.min(Math.abs(diff), 30);
    const stepDuration = duration / steps;
    let current = 0;
    
    const timer = setInterval(() => {
      current++;
      const progress = current / steps;
      // Ease out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(Math.round(prev + diff * eased));
      if (current >= steps) {
        setDisplay(value);
        clearInterval(timer);
      }
    }, stepDuration);
    
    return () => clearInterval(timer);
  }, [value, duration]);
  
  return <span>{display.toLocaleString("ar-SA")}</span>;
}

export default function Dashboard() {
  const [filters, setFilters] = useState<{ platform?: string; status?: string }>({});
  const { data: messages, isLoading, refetch } = useMessages(filters);
  const { data: stats } = useMessageStats();
  const { data: rules = [] } = useRules();
  const { data: contacts = [] } = useContacts();
  const { data: violations = [] } = useViolations();
  const { data: whatsappStatus } = useWhatsAppStatus();
  const queryClient = useQueryClient();

  // Real-time: auto-refresh dashboard on WebSocket events
  const { isConnected: wsConnected } = useWebSocket({
    onMessage: (msg) => {
      if (msg.type === "message:new" || msg.type === "message:status") {
        queryClient.invalidateQueries({ queryKey: ["messages"] });
        queryClient.invalidateQueries({ queryKey: ["message-stats"] });
        queryClient.invalidateQueries({ queryKey: ["contacts"] });
      }
      if (msg.type === "stats:update" && msg.data) {
        queryClient.invalidateQueries({ queryKey: ["message-stats"] });
      }
      if (msg.type === "violation:new") {
        queryClient.invalidateQueries({ queryKey: ["violations"] });
      }
    },
  });

  const safeMessages = Array.isArray(messages) ? messages : [];
  const recentMessages = safeMessages.slice(0, 5);
  const isConnected = whatsappStatus?.isReady;
  const isLive = wsConnected;  // WebSocket real-time connected

  // Calculate trends (mock - in real app would compare with previous period)
  const successRate = stats && stats.total > 0 ? Math.round((stats.success / stats.total) * 100) : 0;

  const quickActions = [
    { label: "إرسال رسالة", icon: Send, href: "/broadcast", color: "bg-blue-500" },
    { label: "إضافة قاعدة", icon: Zap, href: "/rules", color: "bg-yellow-500" },
    { label: "القوالب", icon: MessageCircle, href: "/templates", color: "bg-purple-500" },
    { label: "الإعدادات", icon: Settings, href: "/bot-settings", color: "bg-gray-500" },
  ];

  return (
    <Layout>
      <div className="space-y-4 md:space-y-6 pb-20 md:pb-6">
        {/* Header with Status */}
        <header className="sticky top-0 z-10 bg-background/80 backdrop-blur-lg -mx-4 px-4 py-3 md:relative md:bg-transparent md:backdrop-blur-none md:mx-0 md:px-0 md:py-0">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h1 className="text-2xl md:text-3xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white via-white to-white/60">
                لوحة التحكم
              </h1>
              <p className="text-muted-foreground text-sm mt-0.5">
                مرحباً بك! مراقبة النظام والرسائل
              </p>
            </div>
            
            {/* Live Status Bar */}
            <motion.div 
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-sm ${
                isConnected 
                  ? 'bg-green-500/10 border-green-500/30' 
                  : 'bg-red-500/10 border-red-500/30'
              }`}
            >
              {isConnected ? (
                <>
                  <div className="relative">
                    <Wifi className="w-4 h-4 text-green-400" />
                    <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 bg-green-500 rounded-full animate-ping" />
                  </div>
                  <span className="text-green-400 font-medium">متصل</span>
                </>
              ) : (
                <Link href="/whatsapp" className="flex items-center gap-2">
                  <WifiOff className="w-4 h-4 text-red-400" />
                  <span className="text-red-400 font-medium">غير متصل</span>
                </Link>
              )}
            </motion.div>
          </div>
        </header>

        {/* Main Stats - Large Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
          {/* Total Messages Card */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="relative overflow-hidden bg-gradient-to-br from-blue-500/20 via-blue-500/10 to-transparent border border-blue-500/20 rounded-xl md:rounded-2xl p-3 md:p-5"
          >
            <div className="absolute top-0 right-0 w-16 md:w-24 h-16 md:h-24 bg-blue-500/10 rounded-full blur-2xl" />
            <div className="relative">
              <div className="flex items-center justify-between mb-2 md:mb-3">
                <div className="w-8 h-8 md:w-10 md:h-10 bg-blue-500/20 rounded-lg md:rounded-xl flex items-center justify-center">
                  <MessageSquare className="w-4 h-4 md:w-5 md:h-5 text-blue-400" />
                </div>
                <TrendingUp className="w-3 h-3 md:w-4 md:h-4 text-blue-400" />
              </div>
              <div className="text-xl md:text-3xl font-bold text-white mb-0.5 md:mb-1">
                <AnimatedCounter value={stats?.total || 0} />
              </div>
              <div className="text-xs md:text-sm text-blue-300/70">إجمالي الرسائل</div>
            </div>
          </motion.div>

          {/* Today's Messages */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="relative overflow-hidden bg-gradient-to-br from-purple-500/20 via-purple-500/10 to-transparent border border-purple-500/20 rounded-xl md:rounded-2xl p-3 md:p-5"
          >
            <div className="absolute top-0 right-0 w-16 md:w-24 h-16 md:h-24 bg-purple-500/10 rounded-full blur-2xl" />
            <div className="relative">
              <div className="flex items-center justify-between mb-2 md:mb-3">
                <div className="w-8 h-8 md:w-10 md:h-10 bg-purple-500/20 rounded-lg md:rounded-xl flex items-center justify-center">
                  <Clock className="w-4 h-4 md:w-5 md:h-5 text-purple-400" />
                </div>
                <span className="text-[10px] md:text-xs text-purple-400 bg-purple-500/20 px-1.5 md:px-2 py-0.5 md:py-1 rounded-full">اليوم</span>
              </div>
              <div className="text-xl md:text-3xl font-bold text-white mb-0.5 md:mb-1">
                <AnimatedCounter value={stats?.today || 0} />
              </div>
              <div className="text-xs md:text-sm text-purple-300/70">رسائل اليوم</div>
            </div>
          </motion.div>

          {/* Success Rate */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="relative overflow-hidden bg-gradient-to-br from-green-500/20 via-green-500/10 to-transparent border border-green-500/20 rounded-xl md:rounded-2xl p-3 md:p-5"
          >
            <div className="absolute top-0 right-0 w-16 md:w-24 h-16 md:h-24 bg-green-500/10 rounded-full blur-2xl" />
            <div className="relative">
              <div className="flex items-center justify-between mb-2 md:mb-3">
                <div className="w-8 h-8 md:w-10 md:h-10 bg-green-500/20 rounded-lg md:rounded-xl flex items-center justify-center">
                  <CheckCircle className="w-4 h-4 md:w-5 md:h-5 text-green-400" />
                </div>
                <div className="flex items-center gap-0.5 text-green-400">
                  <ArrowUpRight className="w-3 h-3 md:w-4 md:h-4" />
                  <span className="text-[10px] md:text-xs">{successRate}%</span>
                </div>
              </div>
              <div className="text-xl md:text-3xl font-bold text-white mb-0.5 md:mb-1">
                <AnimatedCounter value={stats?.success || 0} />
              </div>
              <div className="text-xs md:text-sm text-green-300/70">ردود ناجحة</div>
            </div>
          </motion.div>

          {/* Active Rules */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="relative overflow-hidden bg-gradient-to-br from-yellow-500/20 via-yellow-500/10 to-transparent border border-yellow-500/20 rounded-xl md:rounded-2xl p-3 md:p-5"
          >
            <div className="absolute top-0 right-0 w-16 md:w-24 h-16 md:h-24 bg-yellow-500/10 rounded-full blur-2xl" />
            <div className="relative">
              <div className="flex items-center justify-between mb-2 md:mb-3">
                <div className="w-8 h-8 md:w-10 md:h-10 bg-yellow-500/20 rounded-lg md:rounded-xl flex items-center justify-center">
                  <Zap className="w-4 h-4 md:w-5 md:h-5 text-yellow-400" />
                </div>
                <Bot className="w-3 h-3 md:w-4 md:h-4 text-yellow-400" />
              </div>
              <div className="text-xl md:text-3xl font-bold text-white mb-0.5 md:mb-1">
                <AnimatedCounter value={rules.filter((r: any) => r.isActive).length} />
              </div>
              <div className="text-xs md:text-sm text-yellow-300/70">قاعدة نشطة</div>
            </div>
          </motion.div>
        </div>

        {/* Secondary Stats Bar - Scrollable on mobile */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 md:mx-0 md:px-0 md:grid md:grid-cols-4 md:gap-3 scrollbar-hide"
        >
          <div className="bg-card/30 border border-white/5 rounded-lg md:rounded-xl p-2.5 md:p-3 flex items-center gap-2 md:gap-3 min-w-[130px] md:min-w-0 flex-shrink-0">
            <div className="w-7 h-7 md:w-8 md:h-8 bg-cyan-500/20 rounded-lg flex items-center justify-center">
              <Users className="w-3.5 h-3.5 md:w-4 md:h-4 text-cyan-400" />
            </div>
            <div>
              <div className="text-base md:text-lg font-semibold">{contacts.length}</div>
              <div className="text-[10px] md:text-xs text-muted-foreground">جهات الاتصال</div>
            </div>
          </div>
          
          <div className="bg-card/30 border border-white/5 rounded-lg md:rounded-xl p-2.5 md:p-3 flex items-center gap-2 md:gap-3 min-w-[130px] md:min-w-0 flex-shrink-0">
            <div className="w-7 h-7 md:w-8 md:h-8 bg-orange-500/20 rounded-lg flex items-center justify-center">
              <Shield className="w-3.5 h-3.5 md:w-4 md:h-4 text-orange-400" />
            </div>
            <div>
              <div className="text-base md:text-lg font-semibold">{violations.length}</div>
              <div className="text-[10px] md:text-xs text-muted-foreground">المخالفات</div>
            </div>
          </div>
          
          <div className="bg-card/30 border border-white/5 rounded-lg md:rounded-xl p-2.5 md:p-3 flex items-center gap-2 md:gap-3 min-w-[130px] md:min-w-0 flex-shrink-0">
            <div className="w-7 h-7 md:w-8 md:h-8 bg-red-500/20 rounded-lg flex items-center justify-center">
              <XCircle className="w-3.5 h-3.5 md:w-4 md:h-4 text-red-400" />
            </div>
            <div>
              <div className="text-base md:text-lg font-semibold">{stats?.error || 0}</div>
              <div className="text-[10px] md:text-xs text-muted-foreground">أخطاء</div>
            </div>
          </div>
          
          <div className="bg-card/30 border border-white/5 rounded-lg md:rounded-xl p-2.5 md:p-3 flex items-center gap-2 md:gap-3 min-w-[130px] md:min-w-0 flex-shrink-0">
            <div className="w-7 h-7 md:w-8 md:h-8 bg-indigo-500/20 rounded-lg flex items-center justify-center">
              <Activity className="w-3.5 h-3.5 md:w-4 md:h-4 text-indigo-400" />
            </div>
            <div>
              <div className="text-base md:text-lg font-semibold">{rules.length}</div>
              <div className="text-[10px] md:text-xs text-muted-foreground">قاعدة إجمالي</div>
            </div>
          </div>
        </motion.div>

        {/* Quick Actions */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="bg-card/20 border border-white/5 rounded-xl md:rounded-2xl p-3 md:p-4"
        >
          <div className="flex items-center justify-between mb-3 md:mb-4">
            <h3 className="font-semibold text-sm md:text-base flex items-center gap-2">
              <Sparkles className="w-3.5 h-3.5 md:w-4 md:h-4 text-primary" />
              إجراءات سريعة
            </h3>
          </div>
          <div className="grid grid-cols-4 gap-2 md:gap-3">
            {quickActions.map((action, idx) => (
              <Link key={idx} href={action.href}>
                <motion.div
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  className="flex flex-col md:flex-row items-center gap-1 md:gap-3 p-2 md:p-3 bg-black/20 hover:bg-black/30 rounded-lg md:rounded-xl cursor-pointer transition-colors group"
                >
                  <div className={`w-8 h-8 md:w-10 md:h-10 ${action.color} rounded-lg md:rounded-xl flex items-center justify-center`}>
                    <action.icon className="w-4 h-4 md:w-5 md:h-5 text-white" />
                  </div>
                  <span className="text-[9px] md:text-sm font-medium group-hover:text-primary transition-colors text-center md:text-right leading-tight">
                    {action.label}
                  </span>
                </motion.div>
              </Link>
            ))}
          </div>
        </motion.div>

        {/* Recent Messages Section */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          className="bg-card/20 border border-white/5 rounded-xl md:rounded-2xl overflow-hidden"
        >
          <div className="p-3 md:p-4 border-b border-white/5 flex items-center justify-between">
            <h3 className="font-semibold text-sm md:text-base flex items-center gap-2">
              <MessageCircle className="w-3.5 h-3.5 md:w-4 md:h-4 text-primary" />
              آخر الرسائل
            </h3>
            <div className="flex items-center gap-2">
              <button 
                onClick={() => refetch()}
                className="p-1.5 md:p-2 hover:bg-white/5 rounded-lg transition-colors"
              >
                <RefreshCw className="w-3.5 h-3.5 md:w-4 md:h-4 text-muted-foreground" />
              </button>
              <Link href="/conversations">
                <span className="text-xs md:text-sm text-primary hover:underline flex items-center gap-1">
                  عرض الكل
                  <ChevronRight className="w-3.5 h-3.5 md:w-4 md:h-4" />
                </span>
              </Link>
            </div>
          </div>

          {isLoading ? (
            <div className="p-6 space-y-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 bg-white/5 animate-pulse rounded-xl" />
              ))}
            </div>
          ) : recentMessages.length === 0 ? (
            <div className="p-12 text-center">
              <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mx-auto mb-4">
                <Inbox className="w-8 h-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-semibold mb-2">لا توجد رسائل بعد</h3>
              <p className="text-muted-foreground text-sm max-w-sm mx-auto">
                ستظهر الرسائل الواردة هنا تلقائياً
              </p>
              <Link href="/simulator">
                <button className="mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm hover:bg-primary/90 transition-colors">
                  جرب المحاكي
                </button>
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              {recentMessages.map((msg: any, idx: number) => (
                <motion.div
                  key={msg.id || idx}
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.05 }}
                  className="p-4 hover:bg-white/[0.02] transition-colors"
                >
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-primary/20 to-primary/10 rounded-full flex items-center justify-center flex-shrink-0">
                      <Phone className="w-4 h-4 text-primary" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium truncate">{msg.senderName || msg.senderPhone || 'مجهول'}</span>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${
                          msg.status === 'success' 
                            ? 'bg-green-500/20 text-green-400' 
                            : msg.status === 'error'
                            ? 'bg-red-500/20 text-red-400'
                            : 'bg-gray-500/20 text-gray-400'
                        }`}>
                          {msg.status === 'success' ? 'تم الرد' : msg.status === 'error' ? 'فشل' : 'بدون رد'}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground truncate">{msg.content}</p>
                      <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                        <span>{msg.senderPlatform || 'whatsapp'}</span>
                        <span>•</span>
                        <span>{new Date(msg.createdAt).toLocaleString('ar-SA', { 
                          hour: '2-digit', 
                          minute: '2-digit',
                          day: 'numeric',
                          month: 'short'
                        })}</span>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </motion.div>
      </div>
    </Layout>
  );
}
