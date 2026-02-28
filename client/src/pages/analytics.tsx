import { useState } from "react";
import { Layout } from "@/components/layout";
import {
  useAnalyticsOverview,
  useAnalyticsTimeline,
  useAnalyticsHeatmap,
  useAnalyticsTopContacts,
  useRules,
  useContacts,
} from "@/hooks/use-api";
import {
  BarChart3,
  TrendingUp,
  Users,
  MessageSquare,
  ArrowUpRight,
  ArrowDownLeft,
  Bot,
  Download,
  UserCheck,
  UsersRound,
  MessageCircle,
  Send,
  Flame,
  Activity,
  PieChart,
  Zap,
} from "lucide-react";
import { motion } from "framer-motion";

// ========================
// Period selector
// ========================
type Period = "today" | "7d" | "30d";

const periodLabels: Record<Period, string> = {
  today: "اليوم",
  "7d": "7 أيام",
  "30d": "30 يوم",
};

// ========================
// Bar Chart
// ========================
function BarChartSimple({
  data,
  maxValue,
}: {
  data: { label: string; value: number; color: string }[];
  maxValue: number;
}) {
  return (
    <div className="space-y-3">
      {data.map((item, idx) => (
        <div key={idx} className="space-y-1">
          <div className="flex justify-between text-sm">
            <span className="truncate max-w-[60%]">{item.label}</span>
            <span className="font-semibold tabular-nums">{item.value}</span>
          </div>
          <div className="h-2.5 bg-muted/40 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${maxValue > 0 ? (item.value / maxValue) * 100 : 0}%` }}
              transition={{ duration: 0.6, delay: idx * 0.08, ease: "easeOut" }}
              className={`h-full rounded-full ${item.color}`}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

// ========================
// Donut Chart
// ========================
function DonutChart({
  data,
  size = 130,
  label,
}: {
  data: { label: string; value: number; color: string }[];
  size?: number;
  label?: string;
}) {
  const total = data.reduce((acc, item) => acc + item.value, 0);
  let cumulativePercent = 0;

  return (
    <div className="flex items-center gap-6">
      <div className="relative flex-shrink-0" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox="0 0 42 42" className="transform -rotate-90">
          <circle
            cx="21" cy="21" r="15.5"
            fill="transparent"
            stroke="rgba(255,255,255,0.06)"
            strokeWidth="3"
          />
          {data.map((item, idx) => {
            const percent = total > 0 ? (item.value / total) * 100 : 0;
            const strokeDasharray = `${percent} ${100 - percent}`;
            const strokeDashoffset = 100 - cumulativePercent;
            cumulativePercent += percent;
            return (
              <motion.circle
                key={idx}
                cx="21" cy="21" r="15.5"
                fill="transparent"
                className={item.color.replace("bg-", "stroke-")}
                strokeWidth="3"
                strokeDasharray={strokeDasharray}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: idx * 0.15 }}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold">{total.toLocaleString("ar-SA")}</span>
          {label && <span className="text-[10px] text-muted-foreground">{label}</span>}
        </div>
      </div>
      <div className="space-y-2 min-w-0">
        {data.map((item, idx) => {
          const pct = total > 0 ? ((item.value / total) * 100).toFixed(1) : "0";
          return (
            <div key={idx} className="flex items-center gap-2 text-sm">
              <div className={`w-3 h-3 rounded-full flex-shrink-0 ${item.color}`} />
              <span className="text-muted-foreground truncate">{item.label}</span>
              <span className="font-semibold tabular-nums mr-auto">{item.value}</span>
              <span className="text-xs text-muted-foreground tabular-nums">%{pct}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ========================
// Area Line Chart
// ========================
function AreaChart({
  data,
  height = 160,
  color = "primary",
}: {
  data: { label: string; value: number }[];
  height?: number;
  color?: string;
}) {
  if (!data.length) return <div className="text-muted-foreground text-sm text-center py-8">لا توجد بيانات</div>;

  const max = Math.max(...data.map((d) => d.value), 1);
  const points = data.map((d, idx) => ({
    x: data.length > 1 ? (idx / (data.length - 1)) * 100 : 50,
    y: 100 - (d.value / max) * 85,
  }));

  const pathD = points.map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
  const gradientId = `grad-${color}-${Math.random().toString(36).slice(2, 7)}`;

  return (
    <div className="relative" style={{ height }}>
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        {[0, 25, 50, 75].map((y) => (
          <line key={y} x1="0" y1={y + 10} x2="100" y2={y + 10} stroke="rgba(255,255,255,0.04)" strokeWidth="0.3" />
        ))}
        <path d={`${pathD} L 100 100 L 0 100 Z`} fill={`url(#${gradientId})`} opacity="0.25" />
        <motion.path
          d={pathD}
          fill="none"
          stroke={`hsl(var(--${color}))`}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1.2, ease: "easeInOut" }}
        />
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={`hsl(var(--${color}))`} />
            <stop offset="100%" stopColor="transparent" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute inset-0 pointer-events-none">
        {points.map((p, idx) => (
          <motion.div
            key={idx}
            className="absolute w-1.5 h-1.5 bg-primary rounded-full -translate-x-1/2 -translate-y-1/2 opacity-60"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.3 + idx * 0.03 }}
          />
        ))}
      </div>
      {/* Labels */}
      <div className="flex justify-between text-[10px] text-muted-foreground mt-1 px-px">
        {data.length <= 12
          ? data.map((d, i) => <span key={i}>{d.label}</span>)
          : [0, Math.floor(data.length / 4), Math.floor(data.length / 2), Math.floor((3 * data.length) / 4), data.length - 1].map(
              (i) => <span key={i}>{data[i]?.label}</span>
            )}
      </div>
    </div>
  );
}

// ========================
// Stat Card
// ========================
function StatCard({
  label,
  value,
  icon: Icon,
  color,
  sub,
  delay = 0,
}: {
  label: string;
  value: number;
  icon: any;
  color: string;
  sub?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-5 hover:border-white/[0.15] transition-colors"
    >
      <div className="flex items-center justify-between mb-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color} bg-opacity-15`}>
          <Icon className="w-5 h-5" />
        </div>
      </div>
      <div className="text-3xl font-bold tabular-nums mb-1">{value.toLocaleString("ar-SA")}</div>
      <div className="text-sm text-muted-foreground">{label}</div>
      {sub && <div className="text-xs text-muted-foreground/70 mt-1">{sub}</div>}
    </motion.div>
  );
}

// ========================
// Main analytics page
// ========================
export default function AnalyticsPage() {
  const [period, setPeriod] = useState<Period>("7d");

  const { data: overview, isLoading: loadingOverview } = useAnalyticsOverview(period);
  const { data: timeline = [], isLoading: loadingTimeline } = useAnalyticsTimeline(period);
  const { data: heatmap = [] } = useAnalyticsHeatmap(period);
  const { data: topContacts = [] } = useAnalyticsTopContacts(period);
  const { data: rules = [] } = useRules();
  const { data: contacts = [] } = useContacts();

  const ov = overview || {
    total: 0, inbound: 0, outbound: 0, groupMsgs: 0, privateMsgs: 0,
    aiResponded: 0, success: 0, error: 0, processing: 0, whatsapp: 0, telegram: 0,
  };

  const aiRate = ov.inbound > 0 ? ((ov.aiResponded / ov.inbound) * 100).toFixed(1) : "0";
  const peakHour = heatmap.length > 0
    ? heatmap.reduce((max, h) => (h.count > max.count ? h : max), heatmap[0])
    : { hour: 0, count: 0 };

  // Top rules
  const ruleHits = rules
    .filter((r: any) => r.hitCount > 0)
    .sort((a: any, b: any) => b.hitCount - a.hitCount)
    .slice(0, 5)
    .map((r: any) => ({ label: r.name, value: r.hitCount, color: "bg-primary" }));

  // Contact categories
  const categoryData = contacts.reduce((acc: any, c: any) => {
    acc[c.category] = (acc[c.category] || 0) + 1;
    return acc;
  }, {});

  const handleExportCSV = () => {
    window.open(`/api/analytics/export?period=${period}`, "_blank");
  };

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <BarChart3 className="w-6 h-6 text-primary" /> التحليلات
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              إحصائيات حقيقية من قاعدة البيانات — {periodLabels[period]}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* Period selector */}
            <div className="flex bg-muted/30 rounded-xl p-1 gap-1">
              {(Object.keys(periodLabels) as Period[]).map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                    period === p
                      ? "bg-primary text-primary-foreground shadow-md"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/50"
                  }`}
                >
                  {periodLabels[p]}
                </button>
              ))}
            </div>
            {/* Export */}
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-2 px-4 py-2 bg-muted/30 hover:bg-muted/50 rounded-xl text-sm transition-colors border border-white/[0.08]"
            >
              <Download className="w-4 h-4" />
              <span className="hidden sm:inline">تصدير CSV</span>
            </button>
          </div>
        </header>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard
            label="إجمالي الرسائل"
            value={ov.total}
            icon={MessageSquare}
            color="text-blue-400"
            sub={`${periodLabels[period]}`}
            delay={0}
          />
          <StatCard
            label="الرسائل الواردة"
            value={ov.inbound}
            icon={ArrowDownLeft}
            color="text-green-400"
            sub={ov.total > 0 ? `${((ov.inbound / ov.total) * 100).toFixed(0)}% من الإجمالي` : undefined}
            delay={0.05}
          />
          <StatCard
            label="الرسائل الصادرة"
            value={ov.outbound}
            icon={ArrowUpRight}
            color="text-orange-400"
            sub={ov.total > 0 ? `${((ov.outbound / ov.total) * 100).toFixed(0)}% من الإجمالي` : undefined}
            delay={0.1}
          />
          <StatCard
            label="رد الذكاء الاصطناعي"
            value={ov.aiResponded}
            icon={Bot}
            color="text-violet-400"
            sub={`معدل الرد: ${aiRate}%`}
            delay={0.15}
          />
        </div>

        {/* Charts Row 1 */}
        <div className="grid lg:grid-cols-5 gap-6">
          {/* Timeline chart - wider */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="lg:col-span-3 bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold flex items-center gap-2">
                <Activity className="w-4 h-4 text-primary" />
                {period === "today" ? "نشاط الرسائل (ساعة بساعة)" : "نشاط الرسائل اليومي"}
              </h3>
              <span className="text-xs text-muted-foreground bg-muted/30 px-2 py-1 rounded-lg">
                {timeline.reduce((s, t) => s + t.value, 0).toLocaleString("ar-SA")} رسالة
              </span>
            </div>
            {loadingTimeline ? (
              <div className="h-[160px] flex items-center justify-center text-muted-foreground">جاري التحميل...</div>
            ) : (
              <AreaChart data={timeline} height={160} />
            )}
          </motion.div>

          {/* Direction breakdown */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="lg:col-span-2 bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-6"
          >
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <Send className="w-4 h-4 text-primary" /> واردة / صادرة
            </h3>
            <DonutChart
              label="رسالة"
              data={[
                { label: "واردة", value: ov.inbound, color: "bg-emerald-500" },
                { label: "صادرة", value: ov.outbound, color: "bg-orange-500" },
              ]}
            />
          </motion.div>
        </div>

        {/* Charts Row 2 */}
        <div className="grid lg:grid-cols-5 gap-6">
          {/* Group vs Private */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="lg:col-span-2 bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-6"
          >
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <UsersRound className="w-4 h-4 text-primary" /> مجموعات / خاص
            </h3>
            <DonutChart
              label="رسالة"
              data={[
                { label: "خاص", value: ov.privateMsgs, color: "bg-blue-500" },
                { label: "مجموعات", value: ov.groupMsgs, color: "bg-purple-500" },
              ]}
            />
          </motion.div>

          {/* Platform breakdown */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="lg:col-span-3 bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-6"
          >
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <PieChart className="w-4 h-4 text-primary" /> المنصات والحالة
            </h3>
            <div className="grid sm:grid-cols-2 gap-6">
              <div>
                <p className="text-xs text-muted-foreground mb-3">توزيع المنصات</p>
                <DonutChart
                  size={100}
                  data={[
                    { label: "WhatsApp", value: ov.whatsapp, color: "bg-green-500" },
                    { label: "Telegram", value: ov.telegram, color: "bg-sky-500" },
                  ]}
                />
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-3">حالة الرسائل</p>
                <DonutChart
                  size={100}
                  data={[
                    { label: "نجاح", value: ov.success, color: "bg-green-500" },
                    { label: "فشل", value: ov.error, color: "bg-red-500" },
                    { label: "قيد المعالجة", value: ov.processing, color: "bg-yellow-500" },
                  ]}
                />
              </div>
            </div>
          </motion.div>
        </div>

        {/* Charts Row 3 */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* Top Contacts */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-6"
          >
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-primary" /> أكثر جهات الاتصال نشاطاً
            </h3>
            {topContacts.length > 0 ? (
              <div className="space-y-3">
                {topContacts.map((c, idx) => (
                  <motion.div
                    key={c.phone}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="flex items-center gap-3"
                  >
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                      idx === 0 ? "bg-yellow-500/20 text-yellow-400" :
                      idx === 1 ? "bg-gray-400/20 text-gray-300" :
                      idx === 2 ? "bg-amber-700/20 text-amber-600" :
                      "bg-muted/40 text-muted-foreground"
                    }`}>
                      {idx + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{c.name}</div>
                      <div className="text-xs text-muted-foreground truncate" dir="ltr">{c.phone}</div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <MessageCircle className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-sm font-semibold tabular-nums">{c.count}</span>
                    </div>
                    <div className="w-20">
                      <div className="h-1.5 bg-muted/30 rounded-full overflow-hidden">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${topContacts[0]?.count > 0 ? (c.count / topContacts[0].count) * 100 : 0}%` }}
                          transition={{ duration: 0.5, delay: idx * 0.05 }}
                          className="h-full bg-primary rounded-full"
                        />
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            ) : (
              <p className="text-muted-foreground text-sm text-center py-8">لا توجد بيانات كافية</p>
            )}
          </motion.div>

          {/* Top Rules */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-6"
          >
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary" /> أكثر القواعد تطابقاً
            </h3>
            {ruleHits.length > 0 ? (
              <BarChartSimple data={ruleHits} maxValue={Math.max(...ruleHits.map((d: any) => d.value))} />
            ) : (
              <p className="text-muted-foreground text-sm text-center py-8">لا توجد بيانات كافية</p>
            )}

            <div className="mt-6 pt-4 border-t border-white/[0.06]">
              <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" /> تصنيفات جهات الاتصال
              </h4>
              <div className="flex gap-4">
                {[
                  { label: "عادي", value: categoryData.normal || 0, color: "bg-gray-400", textColor: "text-gray-400" },
                  { label: "VIP", value: categoryData.vip || 0, color: "bg-yellow-500", textColor: "text-yellow-400" },
                  { label: "محظور", value: categoryData.blocked || 0, color: "bg-red-500", textColor: "text-red-400" },
                ].map((cat) => (
                  <div key={cat.label} className="flex-1 text-center bg-muted/20 rounded-xl p-3">
                    <div className={`text-xl font-bold ${cat.textColor}`}>{cat.value}</div>
                    <div className="text-xs text-muted-foreground mt-1">{cat.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>

        {/* AI Response Rate + Peak Hours */}
        <div className="grid lg:grid-cols-2 gap-6">
          {/* AI Response Rate */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-6"
          >
            <h3 className="font-semibold mb-5 flex items-center gap-2">
              <Bot className="w-4 h-4 text-violet-400" /> أداء الذكاء الاصطناعي
            </h3>
            <div className="flex items-center gap-8">
              {/* Big percentage ring */}
              <div className="relative w-32 h-32 flex-shrink-0">
                <svg width="128" height="128" viewBox="0 0 42 42" className="transform -rotate-90">
                  <circle cx="21" cy="21" r="17" fill="transparent" stroke="rgba(255,255,255,0.06)" strokeWidth="2.5" />
                  <motion.circle
                    cx="21" cy="21" r="17"
                    fill="transparent"
                    className="stroke-violet-500"
                    strokeWidth="2.5"
                    strokeDasharray={`${Number(aiRate)} ${100 - Number(aiRate)}`}
                    strokeDashoffset="0"
                    strokeLinecap="round"
                    initial={{ strokeDasharray: "0 100" }}
                    animate={{ strokeDasharray: `${Number(aiRate)} ${100 - Number(aiRate)}` }}
                    transition={{ duration: 1, ease: "easeOut" }}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-2xl font-bold text-violet-400">%{aiRate}</span>
                  <span className="text-[10px] text-muted-foreground">معدل الرد</span>
                </div>
              </div>
              <div className="space-y-4 flex-1">
                <div className="bg-muted/20 rounded-xl p-3">
                  <div className="text-xs text-muted-foreground">رسائل واردة</div>
                  <div className="text-lg font-bold">{ov.inbound.toLocaleString("ar-SA")}</div>
                </div>
                <div className="bg-violet-500/10 rounded-xl p-3">
                  <div className="text-xs text-muted-foreground">تم الرد بالـ AI</div>
                  <div className="text-lg font-bold text-violet-400">{ov.aiResponded.toLocaleString("ar-SA")}</div>
                </div>
                <div className="bg-muted/20 rounded-xl p-3">
                  <div className="text-xs text-muted-foreground">بدون رد AI</div>
                  <div className="text-lg font-bold">{(ov.inbound - ov.aiResponded).toLocaleString("ar-SA")}</div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Peak Hours Heatmap */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold flex items-center gap-2">
                <Flame className="w-4 h-4 text-orange-400" /> ساعات الذروة
              </h3>
              {peakHour.count > 0 && (
                <span className="text-xs bg-orange-500/15 text-orange-400 px-2 py-1 rounded-lg">
                  الذروة: {peakHour.hour}:00 ({peakHour.count} رسالة)
                </span>
              )}
            </div>
            <div className="grid grid-cols-12 gap-1">
              {heatmap.map((h) => {
                const maxCount = Math.max(...heatmap.map((x) => x.count), 1);
                const intensity = h.count / maxCount;
                return (
                  <div key={h.hour} className="text-center group relative">
                    <motion.div
                      initial={{ scaleY: 0 }}
                      animate={{ scaleY: 1 }}
                      transition={{ delay: h.hour * 0.03, duration: 0.4 }}
                      className="h-16 rounded-lg mb-1 origin-bottom cursor-pointer transition-all hover:ring-1 hover:ring-primary/30"
                      style={{
                        background: intensity > 0
                          ? `linear-gradient(to top, rgba(249,115,22,${0.15 + intensity * 0.65}), rgba(249,115,22,${intensity * 0.3}))`
                          : "rgba(255,255,255,0.03)",
                      }}
                    />
                    {/* Tooltip */}
                    <div className="absolute -top-8 left-1/2 -translate-x-1/2 bg-popover text-popover-foreground text-[10px] px-2 py-1 rounded shadow-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-10">
                      {h.hour}:00 — {h.count} رسالة
                    </div>
                    <span className="text-[9px] text-muted-foreground">
                      {h.hour % 3 === 0 ? `${h.hour}` : ""}
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between mt-3 text-xs text-muted-foreground">
              <span>12 ص</span>
              <div className="flex items-center gap-1.5">
                <span>أقل</span>
                <div className="flex gap-0.5">
                  {[0.1, 0.25, 0.45, 0.65, 0.85].map((op) => (
                    <div key={op} className="w-3 h-2 rounded-sm" style={{ backgroundColor: `rgba(249,115,22,${op})` }} />
                  ))}
                </div>
                <span>أكثر</span>
              </div>
              <span>12 ص</span>
            </div>
          </motion.div>
        </div>
      </div>
    </Layout>
  );
}
