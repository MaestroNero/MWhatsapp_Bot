/**
 * Logs Page — Enhanced Professional Design
 * سجل العمليات مع فلاتر متقدمة وتصميم احترافي
 */

import { useState, useMemo } from "react";
import { Layout } from "@/components/layout";
import { useAuditLogs } from "@/hooks/use-api";
import {
  FileText, User, Clock, Search, Filter, Download, RefreshCw,
  LogIn, LogOut, UserPlus, UserMinus, Zap, Trash2, Shield,
  ShieldOff, Bot, AlertTriangle, ChevronDown, Activity
} from "lucide-react";
import { format } from "date-fns";
import { motion, AnimatePresence } from "framer-motion";
import { useIsMobile } from "@/hooks/use-mobile";

// ─── Action Config ───
const actionConfig: Record<string, { label: string; icon: any; color: string; bgColor: string }> = {
  login:             { label: "تسجيل دخول",          icon: LogIn,          color: "text-green-400",  bgColor: "bg-green-500/10" },
  logout:            { label: "تسجيل خروج",          icon: LogOut,         color: "text-gray-400",   bgColor: "bg-gray-500/10" },
  create_user:       { label: "إنشاء مستخدم",        icon: UserPlus,       color: "text-blue-400",   bgColor: "bg-blue-500/10" },
  delete_user:       { label: "حذف مستخدم",          icon: UserMinus,      color: "text-red-400",    bgColor: "bg-red-500/10" },
  create_rule:       { label: "إنشاء قاعدة",         icon: Zap,            color: "text-yellow-400", bgColor: "bg-yellow-500/10" },
  delete_rule:       { label: "حذف قاعدة",           icon: Trash2,         color: "text-red-400",    bgColor: "bg-red-500/10" },
  update_ai_config:  { label: "تحديث إعدادات AI",    icon: Bot,            color: "text-purple-400", bgColor: "bg-purple-500/10" },
  block_contact:     { label: "حظر جهة اتصال",       icon: Shield,         color: "text-orange-400", bgColor: "bg-orange-500/10" },
  unblock_contact:   { label: "إلغاء حظر",           icon: ShieldOff,      color: "text-green-400",  bgColor: "bg-green-500/10" },
  delete_contact:    { label: "حذف جهة اتصال",       icon: UserMinus,      color: "text-red-400",    bgColor: "bg-red-500/10" },
  create_blocked_word: { label: "إضافة كلمة محظورة", icon: AlertTriangle,  color: "text-orange-400", bgColor: "bg-orange-500/10" },
};

const defaultAction = { label: "", icon: Activity, color: "text-primary", bgColor: "bg-primary/10" };

// ─── Skeleton ───
function SkeletonPulse({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-white/5 rounded-xl ${className}`} />;
}

function LogSkeleton() {
  return (
    <div className="bg-card/40 border border-white/10 rounded-xl p-4 flex items-center gap-3">
      <SkeletonPulse className="w-10 h-10 rounded-xl shrink-0" />
      <div className="flex-1 space-y-2">
        <SkeletonPulse className="h-4 w-32" />
        <SkeletonPulse className="h-3 w-48" />
      </div>
      <SkeletonPulse className="h-3 w-24" />
    </div>
  );
}

export default function LogsPage() {
  const { data: logs = [], isLoading, refetch } = useAuditLogs();
  const isMobile = useIsMobile();
  const [search, setSearch] = useState("");
  const [filterAction, setFilterAction] = useState<string>("");

  // ─── Get unique actions in logs ───
  const uniqueActions = useMemo(() => {
    const actions = new Set((logs as any[]).map((l: any) => l.action));
    return Array.from(actions);
  }, [logs]);

  // ─── Filtered & sorted logs ───
  const filteredLogs = useMemo(() => {
    return (logs as any[]).filter((log: any) => {
      if (filterAction && log.action !== filterAction) return false;
      if (search) {
        const s = search.toLowerCase();
        const actionLabel = actionConfig[log.action]?.label || log.action;
        const matchesSearch =
          actionLabel.toLowerCase().includes(s) ||
          log.action?.toLowerCase().includes(s) ||
          log.target?.toLowerCase().includes(s) ||
          log.details?.toLowerCase().includes(s) ||
          log.ipAddress?.toLowerCase().includes(s);
        if (!matchesSearch) return false;
      }
      return true;
    });
  }, [logs, search, filterAction]);

  // ─── Stats ───
  const stats = useMemo(() => {
    const all = logs as any[];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return {
      total: all.length,
      today: all.filter((l: any) => new Date(l.createdAt) >= today).length,
      logins: all.filter((l: any) => l.action === "login").length,
      security: all.filter((l: any) => ["block_contact", "create_blocked_word", "delete_user"].includes(l.action)).length,
    };
  }, [logs]);

  // ─── Export ───
  function exportLogs() {
    const rows = filteredLogs.map((l: any) => ({
      العملية: actionConfig[l.action]?.label || l.action,
      الهدف: l.target || "",
      التفاصيل: l.details || "",
      IP: l.ipAddress || "",
      التاريخ: l.createdAt ? format(new Date(l.createdAt), "yyyy-MM-dd HH:mm:ss") : "",
    }));
    if (rows.length === 0) return;
    const headers = Object.keys(rows[0]);
    const csv = [
      headers.join(","),
      ...rows.map(r => headers.map(h => `"${(r as any)[h]}"`).join(","))
    ].join("\n");
    const BOM = "\uFEFF";
    const blob = new Blob([BOM + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `logs_${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Layout>
      <div className="space-y-5 w-full" dir="rtl">

        {/* ─── Header ─── */}
        <header className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
              <FileText className="w-6 h-6 text-primary" />
              سجل العمليات
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">تتبع جميع العمليات والأحداث في النظام</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => refetch()}
              className="px-3 py-2 rounded-xl bg-card/60 border border-white/10 hover:border-white/20 text-sm flex items-center gap-1.5 transition-colors"
            >
              <RefreshCw className="w-4 h-4" /> تحديث
            </button>
            <button
              onClick={exportLogs}
              className="px-3 py-2 rounded-xl bg-card/60 border border-white/10 hover:border-white/20 text-sm flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-4 h-4" /> تصدير
            </button>
          </div>
        </header>

        {/* ─── Stats ─── */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { label: "إجمالي العمليات", value: stats.total, icon: Activity, color: "text-blue-400", bg: "bg-blue-500/10" },
            { label: "عمليات اليوم", value: stats.today, icon: Clock, color: "text-green-400", bg: "bg-green-500/10" },
            { label: "عمليات الدخول", value: stats.logins, icon: LogIn, color: "text-purple-400", bg: "bg-purple-500/10" },
            { label: "عمليات أمنية", value: stats.security, icon: Shield, color: "text-orange-400", bg: "bg-orange-500/10" },
          ].map((s, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
              className="bg-card/40 border border-white/10 rounded-2xl p-4 hover:border-white/20 transition-all"
            >
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 ${s.bg} rounded-xl flex items-center justify-center`}>
                  <s.icon className={`w-5 h-5 ${s.color}`} />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">{s.label}</p>
                  <p className="text-xl font-bold">{s.value}</p>
                </div>
              </div>
            </motion.div>
          ))}
        </div>

        {/* ─── Filters ─── */}
        <div className="bg-card/30 border border-white/10 rounded-2xl p-3 sm:p-4">
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="relative flex-1">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="بحث في السجلات..."
                className="w-full bg-black/20 border border-white/10 rounded-xl pr-10 pl-4 py-2.5 text-sm focus:border-primary/50 focus:outline-none transition-colors"
              />
            </div>
            <select
              value={filterAction}
              onChange={e => setFilterAction(e.target.value)}
              className="bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm"
            >
              <option value="">كل العمليات</option>
              {uniqueActions.map(a => (
                <option key={a} value={a}>{actionConfig[a]?.label || a}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center justify-between mt-2 text-xs text-muted-foreground">
            <span>{filteredLogs.length} عملية</span>
            {filterAction && (
              <button onClick={() => setFilterAction("")} className="text-primary hover:underline">
                مسح الفلتر
              </button>
            )}
          </div>
        </div>

        {/* ─── Logs List ─── */}
        {isLoading ? (
          <div className="space-y-2">
            {[1, 2, 3, 4, 5, 6, 7, 8].map(i => <LogSkeleton key={i} />)}
          </div>
        ) : filteredLogs.length === 0 ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="text-center py-16">
            <div className="w-16 h-16 bg-card/40 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <FileText className="w-8 h-8 text-muted-foreground/30" />
            </div>
            <p className="text-muted-foreground font-medium">لا توجد سجلات</p>
            <p className="text-sm text-muted-foreground/60 mt-1">لم يتم تسجيل أي عمليات بعد</p>
          </motion.div>
        ) : (
          <div className="space-y-1.5">
            {filteredLogs.map((log: any, idx: number) => {
              const config = actionConfig[log.action] || { ...defaultAction, label: log.action };
              const Icon = config.icon;
              return (
                <motion.div
                  key={log.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: Math.min(idx * 0.02, 0.3) }}
                  className="bg-card/40 border border-white/10 rounded-xl p-3 sm:p-4 flex items-center gap-3 hover:border-white/20 transition-all group"
                >
                  {/* Icon */}
                  <div className={`w-10 h-10 ${config.bgColor} rounded-xl flex items-center justify-center shrink-0`}>
                    <Icon className={`w-5 h-5 ${config.color}`} />
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm flex items-center gap-2 flex-wrap">
                      <span>{config.label}</span>
                      {log.target && (
                        <span className="text-xs bg-white/5 px-2 py-0.5 rounded-md text-muted-foreground truncate max-w-[200px]">
                          {log.target}
                        </span>
                      )}
                    </div>
                    {log.details && (
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">{log.details}</p>
                    )}
                  </div>

                  {/* Meta */}
                  <div className="text-left shrink-0 space-y-0.5">
                    <div className="text-xs text-muted-foreground flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {format(new Date(log.createdAt), "d/M HH:mm")}
                    </div>
                    {log.ipAddress && (
                      <div className="text-[10px] text-muted-foreground/60 font-mono">{log.ipAddress}</div>
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </Layout>
  );
}
