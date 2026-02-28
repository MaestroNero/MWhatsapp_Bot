import { Layout } from "@/components/layout";
import { useMessages, useMessageStats, useRules, useContacts, useViolations } from "@/hooks/use-api";
import { MessageCard } from "@/components/message-card";
import { Activity, Inbox, MessageSquare, Users, Zap, Shield, CheckCircle, XCircle, Clock } from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";

export default function Dashboard() {
  const [filters, setFilters] = useState<{ platform?: string; status?: string }>({});
  const { data: messages, isLoading, error } = useMessages(filters);
  const { data: stats } = useMessageStats();
  const { data: rules = [] } = useRules();
  const { data: contacts = [] } = useContacts();
  const { data: violations = [] } = useViolations();

  const safeMessages = Array.isArray(messages) ? messages : [];

  const statCards = [
    { label: "إجمالي الرسائل", value: stats?.total || 0, icon: MessageSquare, color: "bg-blue-500/20 text-blue-400" },
    { label: "اليوم", value: stats?.today || 0, icon: Clock, color: "bg-purple-500/20 text-purple-400" },
    { label: "نجاح", value: stats?.success || 0, icon: CheckCircle, color: "bg-green-500/20 text-green-400" },
    { label: "فشل", value: stats?.error || 0, icon: XCircle, color: "bg-red-500/20 text-red-400" },
    { label: "القواعد النشطة", value: rules.filter((r: any) => r.isActive).length, icon: Zap, color: "bg-yellow-500/20 text-yellow-400" },
    { label: "جهات الاتصال", value: contacts.length, icon: Users, color: "bg-cyan-500/20 text-cyan-400" },
    { label: "المخالفات", value: violations.length, icon: Shield, color: "bg-orange-500/20 text-orange-400" },
  ];

  return (
    <Layout>
      <div className="space-y-8">
        <header>
          <h1 className="text-3xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-white/60">
            لوحة التحكم
          </h1>
          <p className="text-muted-foreground mt-2">
            مراقبة الرسائل الواردة والردود التلقائية
          </p>
        </header>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
          {statCards.map((stat, idx) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05 }}
              className="bg-card/40 border border-white/10 rounded-xl p-4"
            >
              <div className={`w-8 h-8 rounded-lg ${stat.color} flex items-center justify-center mb-2`}>
                <stat.icon className="w-4 h-4" />
              </div>
              <div className="text-2xl font-bold">{stat.value}</div>
              <div className="text-xs text-muted-foreground">{stat.label}</div>
            </motion.div>
          ))}
        </div>

        {/* Filters */}
        <div className="flex gap-3 flex-wrap">
          <select
            value={filters.platform || ""}
            onChange={(e) => setFilters({ ...filters, platform: e.target.value || undefined })}
            className="bg-card/40 border border-white/10 rounded-lg px-3 py-2 text-sm"
          >
            <option value="">كل المنصات</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="telegram">Telegram</option>
          </select>
          <select
            value={filters.status || ""}
            onChange={(e) => setFilters({ ...filters, status: e.target.value || undefined })}
            className="bg-card/40 border border-white/10 rounded-lg px-3 py-2 text-sm"
          >
            <option value="">كل الحالات</option>
            <option value="success">نجاح</option>
            <option value="error">فشل</option>
            <option value="processing">قيد المعالجة</option>
          </select>
        </div>

        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 w-full bg-card/20 animate-pulse rounded-2xl border border-white/5" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center bg-rose-500/10 border border-rose-500/20 rounded-2xl text-rose-400">
            <p className="font-semibold">فشل تحميل البيانات</p>
            <p className="text-sm mt-1 opacity-80">{(error as Error).message}</p>
          </div>
        ) : safeMessages.length === 0 ? (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center justify-center py-24 px-4 text-center border border-dashed border-white/10 rounded-3xl bg-white/[0.02]"
          >
            <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-4">
              <Inbox className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-xl font-semibold mb-2">لا توجد رسائل بعد</h3>
            <p className="text-muted-foreground max-w-sm">
              ستظهر الرسائل الواردة هنا تلقائياً. استخدم المحاكي لإرسال رسالة تجريبية.
            </p>
          </motion.div>
        ) : (
          <div className="space-y-6">
            {safeMessages.map((msg: any, idx: number) => (
              <MessageCard key={msg.id || idx} message={msg} index={idx} />
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
