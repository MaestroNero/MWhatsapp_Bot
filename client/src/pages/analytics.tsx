import { useState, useEffect, useRef, useCallback } from "react";
import { ChannelAnalyticsSection } from "@/components/channel-analytics";
import { Layout } from "@/components/layout";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  useAnalyticsOverview,
  useAnalyticsTimeline,
  useAnalyticsHeatmap,
  useAnalyticsTopContacts,
  useAnalyticsPreviousPeriod,
  useAnalyticsMediaStats,
  useRules,
  useContacts,
} from "@/hooks/use-api";
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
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
  Image as ImageIcon,
  Video,
  FileText,
  Mic,
  File,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

// ========================
// Types
// ========================
type Period = "today" | "7d" | "30d";

const periodLabels: Record<Period, string> = {
  today: "اليوم",
  "7d": "7 أيام",
  "30d": "30 يوم",
};

// ========================
// Animated Counter Hook
// ========================
function useAnimatedCounter(target: number, duration = 1200) {
  const [current, setCurrent] = useState(0);
  const prevTarget = useRef(0);

  useEffect(() => {
    if (target === prevTarget.current) return;
    const startVal = prevTarget.current;
    prevTarget.current = target;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // easeOutExpo
      const eased = progress === 1 ? 1 : 1 - Math.pow(2, -10 * progress);
      setCurrent(Math.round(startVal + (target - startVal) * eased));
      if (progress < 1) requestAnimationFrame(tick);
    };

    requestAnimationFrame(tick);
  }, [target, duration]);

  return current;
}

// ========================
// Change Badge
// ========================
function ChangeBadge({ current, previous }: { current: number; previous: number }) {
  if (previous === 0 && current === 0) return null;
  const change = previous > 0 ? ((current - previous) / previous) * 100 : current > 0 ? 100 : 0;
  const isPositive = change >= 0;

  return (
    <div className={`flex items-center gap-1 text-[10px] sm:text-xs font-medium ${
      isPositive ? "text-emerald-400" : "text-red-400"
    }`}>
      {isPositive ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
      <span dir="ltr">{isPositive ? "+" : ""}{change.toFixed(0)}%</span>
    </div>
  );
}

// ========================
// Skeleton Components
// ========================
function SkeletonPulse({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <div className={`animate-pulse bg-muted/30 rounded-lg ${className || ""}`} style={style} />
  );
}

function StatCardSkeleton() {
  return (
    <div className="bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between">
        <SkeletonPulse className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl" />
        <SkeletonPulse className="w-14 h-4" />
      </div>
      <SkeletonPulse className="w-20 sm:w-24 h-7 sm:h-8" />
      <SkeletonPulse className="w-28 sm:w-32 h-3 sm:h-4" />
    </div>
  );
}

function ChartSkeleton({ height = "h-[160px]" }: { height?: string }) {
  return (
    <div className="bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-4 sm:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <SkeletonPulse className="w-32 sm:w-40 h-5" />
        <SkeletonPulse className="w-16 sm:w-20 h-6 rounded-lg" />
      </div>
      <div className={`${height} flex items-end gap-1`}>
        {Array.from({ length: 12 }).map((_, i) => (
          <SkeletonPulse
            key={i}
            className="flex-1 rounded-t-md"
            style={{ height: `${20 + Math.random() * 70}%` }}
          />
        ))}
      </div>
    </div>
  );
}

function DonutSkeleton() {
  return (
    <div className="flex items-center gap-4 sm:gap-6">
      <SkeletonPulse className="w-[100px] h-[100px] sm:w-[130px] sm:h-[130px] rounded-full flex-shrink-0" />
      <div className="space-y-3 flex-1">
        <SkeletonPulse className="w-full h-4" />
        <SkeletonPulse className="w-3/4 h-4" />
        <SkeletonPulse className="w-1/2 h-4" />
      </div>
    </div>
  );
}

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
          <div className="flex justify-between text-xs sm:text-sm">
            <span className="truncate max-w-[55%] sm:max-w-[60%]">{item.label}</span>
            <span className="font-semibold tabular-nums">{item.value}</span>
          </div>
          <div className="h-2 sm:h-2.5 bg-muted/40 rounded-full overflow-hidden">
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
// Donut Chart (responsive)
// ========================
function DonutChart({
  data,
  size = 130,
  mobileSize,
  label,
}: {
  data: { label: string; value: number; color: string }[];
  size?: number;
  mobileSize?: number;
  label?: string;
}) {
  const total = data.reduce((acc, item) => acc + item.value, 0);
  let cumulativePercent = 0;
  const actualMobileSize = mobileSize || Math.min(size, 100);

  return (
    <div className="flex items-center gap-4 sm:gap-6">
      <div className="relative flex-shrink-0">
        {/* Mobile size */}
        <div className="block sm:hidden" style={{ width: actualMobileSize, height: actualMobileSize }}>
          <svg width={actualMobileSize} height={actualMobileSize} viewBox="0 0 42 42" className="transform -rotate-90">
            <circle cx="21" cy="21" r="15.5" fill="transparent" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
            {data.map((item, idx) => {
              const percent = total > 0 ? (item.value / total) * 100 : 0;
              const strokeDasharray = `${percent} ${100 - percent}`;
              let offset = 0;
              for (let i = 0; i < idx; i++) offset += total > 0 ? (data[i].value / total) * 100 : 0;
              return (
                <motion.circle key={idx} cx="21" cy="21" r="15.5" fill="transparent"
                  className={item.color.replace("bg-", "stroke-")} strokeWidth="3"
                  strokeDasharray={strokeDasharray} strokeDashoffset={100 - offset}
                  strokeLinecap="round" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  transition={{ delay: idx * 0.15 }} />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-lg font-bold">{total.toLocaleString("ar-SA")}</span>
            {label && <span className="text-[9px] text-muted-foreground">{label}</span>}
          </div>
        </div>
        {/* Desktop size */}
        <div className="hidden sm:block" style={{ width: size, height: size }}>
          <svg width={size} height={size} viewBox="0 0 42 42" className="transform -rotate-90">
            <circle cx="21" cy="21" r="15.5" fill="transparent" stroke="rgba(255,255,255,0.06)" strokeWidth="3" />
            {(() => { cumulativePercent = 0; return null; })()}
            {data.map((item, idx) => {
              const percent = total > 0 ? (item.value / total) * 100 : 0;
              const strokeDasharray = `${percent} ${100 - percent}`;
              const strokeDashoffset = 100 - cumulativePercent;
              cumulativePercent += percent;
              return (
                <motion.circle key={idx} cx="21" cy="21" r="15.5" fill="transparent"
                  className={item.color.replace("bg-", "stroke-")} strokeWidth="3"
                  strokeDasharray={strokeDasharray} strokeDashoffset={strokeDashoffset}
                  strokeLinecap="round" initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                  transition={{ delay: idx * 0.15 }} />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="text-2xl font-bold">{total.toLocaleString("ar-SA")}</span>
            {label && <span className="text-[10px] text-muted-foreground">{label}</span>}
          </div>
        </div>
      </div>
      <div className="space-y-1.5 sm:space-y-2 min-w-0 flex-1">
        {data.map((item, idx) => {
          const pct = total > 0 ? ((item.value / total) * 100).toFixed(1) : "0";
          return (
            <div key={idx} className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-sm">
              <div className={`w-2 h-2 sm:w-3 sm:h-3 rounded-full flex-shrink-0 ${item.color}`} />
              <span className="text-muted-foreground truncate">{item.label}</span>
              <span className="font-semibold tabular-nums mr-auto">{item.value}</span>
              <span className="text-[10px] sm:text-xs text-muted-foreground tabular-nums">%{pct}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ========================
// Interactive Area Chart with Tooltip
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
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const handleMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (!svgRef.current || !data.length) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const idx = Math.min(Math.max(Math.round(x * (data.length - 1)), 0), data.length - 1);
    setHoveredIdx(idx);
  }, [data.length]);

  const handleTouchMove = useCallback((e: React.TouchEvent<SVGSVGElement>) => {
    if (!svgRef.current || !data.length) return;
    const rect = svgRef.current.getBoundingClientRect();
    const touch = e.touches[0];
    const x = (touch.clientX - rect.left) / rect.width;
    const idx = Math.min(Math.max(Math.round(x * (data.length - 1)), 0), data.length - 1);
    setHoveredIdx(idx);
  }, [data.length]);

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
      <svg
        ref={svgRef}
        width="100%"
        height="100%"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoveredIdx(null)}
        onTouchMove={handleTouchMove}
        onTouchEnd={() => setHoveredIdx(null)}
        className="cursor-crosshair touch-none"
      >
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
        {/* Hover line */}
        {hoveredIdx !== null && points[hoveredIdx] && (
          <line
            x1={points[hoveredIdx].x} y1="0"
            x2={points[hoveredIdx].x} y2="100"
            stroke="rgba(255,255,255,0.15)" strokeWidth="0.5" strokeDasharray="2 2"
          />
        )}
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
            className={`absolute rounded-full -translate-x-1/2 -translate-y-1/2 transition-all ${
              hoveredIdx === idx
                ? "w-3 h-3 bg-primary ring-2 ring-primary/30 opacity-100"
                : "w-1.5 h-1.5 bg-primary opacity-60"
            }`}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: 0.3 + idx * 0.03 }}
          />
        ))}
      </div>
      {/* Tooltip */}
      <AnimatePresence>
        {hoveredIdx !== null && data[hoveredIdx] && points[hoveredIdx] && (
          <motion.div
            initial={{ opacity: 0, y: 5 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="absolute z-20 bg-popover/95 backdrop-blur border border-white/10 text-popover-foreground text-xs px-3 py-2 rounded-xl shadow-xl pointer-events-none"
            style={{
              left: `${Math.min(Math.max(points[hoveredIdx].x, 12), 88)}%`,
              top: `${Math.max(points[hoveredIdx].y - 20, 0)}%`,
              transform: "translateX(-50%)",
            }}
          >
            <div className="font-semibold text-sm tabular-nums">{data[hoveredIdx].value.toLocaleString("ar-SA")}</div>
            <div className="text-muted-foreground text-[10px]">{data[hoveredIdx].label}</div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Labels */}
      <div className="flex justify-between text-[8px] sm:text-[10px] text-muted-foreground mt-1 px-px">
        {data.length <= 12
          ? data.map((d, i) => <span key={i} className="truncate">{d.label}</span>)
          : [0, Math.floor(data.length / 4), Math.floor(data.length / 2), Math.floor((3 * data.length) / 4), data.length - 1].map(
              (i) => <span key={i}>{data[i]?.label}</span>
            )}
      </div>
    </div>
  );
}

// ========================
// Stat Card with Animated Counter + Change
// ========================
function StatCard({
  label,
  value,
  previousValue,
  icon: Icon,
  color,
  bgColor,
  sub,
  delay = 0,
}: {
  label: string;
  value: number;
  previousValue?: number;
  icon: any;
  color: string;
  bgColor: string;
  sub?: string;
  delay?: number;
}) {
  const animatedValue = useAnimatedCounter(value);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
      className="bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-3.5 sm:p-5 hover:border-white/[0.15] transition-colors"
    >
      <div className="flex items-center justify-between mb-2 sm:mb-3">
        <div className={`w-8 h-8 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center ${bgColor}`}>
          <Icon className={`w-4 h-4 sm:w-5 sm:h-5 ${color}`} />
        </div>
        {previousValue !== undefined && (
          <ChangeBadge current={value} previous={previousValue} />
        )}
      </div>
      <div className="text-xl sm:text-3xl font-bold tabular-nums mb-0.5 sm:mb-1">{animatedValue.toLocaleString("ar-SA")}</div>
      <div className="text-[11px] sm:text-sm text-muted-foreground leading-tight">{label}</div>
      {sub && <div className="text-[9px] sm:text-xs text-muted-foreground/70 mt-0.5 sm:mt-1">{sub}</div>}
    </motion.div>
  );
}

// ========================
// Media type config
// ========================
const mediaTypeConfig: Record<string, { icon: any; label: string; color: string; bgColor: string }> = {
  text: { icon: FileText, label: "نصية", color: "text-blue-400", bgColor: "bg-blue-500/15" },
  image: { icon: ImageIcon, label: "صور", color: "text-green-400", bgColor: "bg-green-500/15" },
  video: { icon: Video, label: "فيديو", color: "text-purple-400", bgColor: "bg-purple-500/15" },
  audio: { icon: Mic, label: "صوتي", color: "text-orange-400", bgColor: "bg-orange-500/15" },
  document: { icon: File, label: "مستندات", color: "text-cyan-400", bgColor: "bg-cyan-500/15" },
  sticker: { icon: ImageIcon, label: "ملصقات", color: "text-pink-400", bgColor: "bg-pink-500/15" },
  unknown: { icon: File, label: "أخرى", color: "text-gray-400", bgColor: "bg-gray-500/15" },
};

// ========================
// Main Analytics Page
// ========================
export default function AnalyticsPage() {
  const [period, setPeriod] = useState<Period>("7d");
  const isMobile = useIsMobile();

  const { data: overview, isLoading: loadingOverview } = useAnalyticsOverview(period);
  const { data: timeline = [], isLoading: loadingTimeline } = useAnalyticsTimeline(period);
  const { data: heatmap = [] } = useAnalyticsHeatmap(period);
  const { data: topContacts = [] } = useAnalyticsTopContacts(period);
  const { data: previousPeriod } = useAnalyticsPreviousPeriod(period);
  const { data: mediaStats = [] } = useAnalyticsMediaStats(period);
  const { data: rules = [] } = useRules();
  const { data: contacts = [] } = useContacts();

  const ov = overview || {
    total: 0, inbound: 0, outbound: 0, groupMsgs: 0, privateMsgs: 0,
    aiResponded: 0, success: 0, error: 0, processing: 0, whatsapp: 0, telegram: 0,
  };

  const prev = previousPeriod || { total: 0, inbound: 0, outbound: 0, aiResponded: 0 };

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

  // Media stats
  const mediaTotals = mediaStats.reduce((acc, m) => acc + m.count, 0);
  const nonTextMedia = mediaStats.filter(m => m.type !== "text");
  const totalMediaFiles = nonTextMedia.reduce((acc, m) => acc + m.count, 0);

  const handleExportCSV = () => {
    window.open(`/api/analytics/export?period=${period}`, "_blank");
  };

  return (
    <Layout>
      <div className="space-y-4 sm:space-y-6 w-full max-w-full overflow-hidden">
        {/* ── Header ── */}
        <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
              <BarChart3 className="w-5 h-5 sm:w-6 sm:h-6 text-primary" /> التحليلات
            </h1>
            <p className="text-muted-foreground text-xs sm:text-sm mt-1">
              إحصائيات حقيقية من قاعدة البيانات — {periodLabels[period]}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {/* Period selector */}
            <div className="flex bg-muted/30 rounded-xl p-1 gap-0.5 sm:gap-1 flex-1 sm:flex-initial">
              {(Object.keys(periodLabels) as Period[]).map((p) => (
                <button
                  key={p}
                  onClick={() => setPeriod(p)}
                  className={`flex-1 sm:flex-initial px-3 sm:px-4 py-1.5 sm:py-2 rounded-lg text-[11px] sm:text-sm font-medium transition-all ${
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
              className="flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-4 py-1.5 sm:py-2 bg-muted/30 hover:bg-muted/50 rounded-xl text-[11px] sm:text-sm transition-colors border border-white/[0.08]"
            >
              <Download className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="hidden sm:inline">تصدير CSV</span>
            </button>
          </div>
        </header>

        <ChannelAnalyticsSection days={period === "today" ? 1 : period === "7d" ? 7 : 30} />

        {/* ── Quick Stats ── */}
        {loadingOverview ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {Array.from({ length: 4 }).map((_, i) => <StatCardSkeleton key={i} />)}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <StatCard
              label="إجمالي الرسائل"
              value={ov.total}
              previousValue={prev.total}
              icon={MessageSquare}
              color="text-blue-400"
              bgColor="bg-blue-500/15"
              sub={periodLabels[period]}
              delay={0}
            />
            <StatCard
              label="الرسائل الواردة"
              value={ov.inbound}
              previousValue={prev.inbound}
              icon={ArrowDownLeft}
              color="text-green-400"
              bgColor="bg-green-500/15"
              sub={ov.total > 0 ? `${((ov.inbound / ov.total) * 100).toFixed(0)}% من الإجمالي` : undefined}
              delay={0.05}
            />
            <StatCard
              label="الرسائل الصادرة"
              value={ov.outbound}
              previousValue={prev.outbound}
              icon={ArrowUpRight}
              color="text-orange-400"
              bgColor="bg-orange-500/15"
              sub={ov.total > 0 ? `${((ov.outbound / ov.total) * 100).toFixed(0)}% من الإجمالي` : undefined}
              delay={0.1}
            />
            <StatCard
              label="رد الذكاء الاصطناعي"
              value={ov.aiResponded}
              previousValue={prev.aiResponded}
              icon={Bot}
              color="text-violet-400"
              bgColor="bg-violet-500/15"
              sub={`معدل الرد: ${aiRate}%`}
              delay={0.15}
            />
          </div>
        )}

        {/* ── Row 1: Timeline + Direction ── */}
        <div className="grid lg:grid-cols-5 gap-4 sm:gap-6">
          {loadingTimeline ? (
            <div className="lg:col-span-3"><ChartSkeleton /></div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="lg:col-span-3 bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-4 sm:p-6"
            >
              <div className="flex items-center justify-between mb-3 sm:mb-4">
                <h3 className="text-sm sm:text-base font-semibold flex items-center gap-2">
                  <Activity className="w-4 h-4 text-primary" />
                  <span className="hidden sm:inline">{period === "today" ? "نشاط الرسائل (ساعة بساعة)" : "نشاط الرسائل اليومي"}</span>
                  <span className="sm:hidden">{period === "today" ? "النشاط الساعي" : "النشاط اليومي"}</span>
                </h3>
                <span className="text-[9px] sm:text-xs text-muted-foreground bg-muted/30 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg tabular-nums">
                  {timeline.reduce((s, t) => s + t.value, 0).toLocaleString("ar-SA")} رسالة
                </span>
              </div>
              <AreaChart data={timeline} height={isMobile ? 120 : 160} />
            </motion.div>
          )}

          {loadingOverview ? (
            <div className="lg:col-span-2 bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-4 sm:p-6">
              <SkeletonPulse className="w-28 sm:w-32 h-5 mb-4" />
              <DonutSkeleton />
            </div>
          ) : (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 }}
              className="lg:col-span-2 bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-4 sm:p-6"
            >
              <h3 className="text-sm sm:text-base font-semibold mb-3 sm:mb-4 flex items-center gap-2">
                <Send className="w-4 h-4 text-primary" /> واردة / صادرة
              </h3>
              <DonutChart
                label="رسالة"
                size={130}
                mobileSize={100}
                data={[
                  { label: "واردة", value: ov.inbound, color: "bg-emerald-500" },
                  { label: "صادرة", value: ov.outbound, color: "bg-orange-500" },
                ]}
              />
            </motion.div>
          )}
        </div>

        {/* ── Row 2: Group/Private + Platform/Status ── */}
        <div className="grid lg:grid-cols-5 gap-4 sm:gap-6">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="lg:col-span-2 bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-4 sm:p-6"
          >
            <h3 className="text-sm sm:text-base font-semibold mb-3 sm:mb-4 flex items-center gap-2">
              <UsersRound className="w-4 h-4 text-primary" /> مجموعات / خاص
            </h3>
            <DonutChart
              label="رسالة"
              size={130}
              mobileSize={100}
              data={[
                { label: "خاص", value: ov.privateMsgs, color: "bg-blue-500" },
                { label: "مجموعات", value: ov.groupMsgs, color: "bg-purple-500" },
              ]}
            />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="lg:col-span-3 bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-4 sm:p-6"
          >
            <h3 className="text-sm sm:text-base font-semibold mb-3 sm:mb-4 flex items-center gap-2">
              <PieChart className="w-4 h-4 text-primary" /> المنصات والحالة
            </h3>
            <div className="grid grid-cols-2 gap-4 sm:gap-6">
              <div>
                <p className="text-xs text-muted-foreground mb-2 sm:mb-3">توزيع المنصات</p>
                <DonutChart
                  size={100}
                  mobileSize={80}
                  data={[
                    { label: "WhatsApp", value: ov.whatsapp, color: "bg-green-500" },
                    { label: "Telegram", value: ov.telegram, color: "bg-sky-500" },
                  ]}
                />
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-2 sm:mb-3">حالة الرسائل</p>
                <DonutChart
                  size={100}
                  mobileSize={80}
                  data={[
                    { label: "نجاح", value: ov.success, color: "bg-green-500" },
                    { label: "فشل", value: ov.error, color: "bg-red-500" },
                    { label: "معالجة", value: ov.processing, color: "bg-yellow-500" },
                  ]}
                />
              </div>
            </div>
          </motion.div>
        </div>

        {/* ── Media Statistics ── */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.22 }}
          className="bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-4 sm:p-6"
        >
          <div className="flex items-center justify-between mb-3 sm:mb-4">
            <h3 className="text-sm sm:text-base font-semibold flex items-center gap-2">
              <ImageIcon className="w-4 h-4 text-primary" /> إحصائيات الوسائط
            </h3>
            <span className="text-[9px] sm:text-xs text-muted-foreground bg-muted/30 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg tabular-nums">
              {totalMediaFiles.toLocaleString("ar-SA")} ملف وسائط
            </span>
          </div>
          {mediaStats.length > 0 ? (
            <div className="grid grid-cols-3 sm:grid-cols-3 md:grid-cols-6 gap-2 sm:gap-3">
              {mediaStats.map((m, idx) => {
                const config = mediaTypeConfig[m.type] || mediaTypeConfig.unknown;
                const MIcon = config.icon;
                const pct = mediaTotals > 0 ? ((m.count / mediaTotals) * 100).toFixed(1) : "0";
                return (
                  <motion.div
                    key={m.type}
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ delay: 0.05 * idx }}
                    className="bg-muted/20 rounded-xl p-2.5 sm:p-4 text-center hover:bg-muted/30 transition-colors"
                  >
                    <div className={`w-7 h-7 sm:w-10 sm:h-10 rounded-lg mx-auto mb-1.5 sm:mb-2 flex items-center justify-center ${config.bgColor}`}>
                      <MIcon className={`w-3.5 h-3.5 sm:w-5 sm:h-5 ${config.color}`} />
                    </div>
                    <div className="text-sm sm:text-xl font-bold tabular-nums">{m.count.toLocaleString("ar-SA")}</div>
                    <div className="text-[9px] sm:text-xs text-muted-foreground">{config.label}</div>
                    <div className="text-[8px] sm:text-[10px] text-muted-foreground/60 mt-0.5">%{pct}</div>
                  </motion.div>
                );
              })}
            </div>
          ) : (
            <p className="text-muted-foreground text-sm text-center py-6">لا توجد بيانات</p>
          )}
        </motion.div>

        {/* ── Row 3: Top Contacts + Top Rules ── */}
        <div className="grid lg:grid-cols-2 gap-4 sm:gap-6">
          {/* Top Contacts */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-4 sm:p-6"
          >
            <h3 className="text-sm sm:text-base font-semibold mb-3 sm:mb-4 flex items-center gap-2">
              <UserCheck className="w-4 h-4 text-primary" /> أكثر جهات الاتصال نشاطاً
            </h3>
            {topContacts.length > 0 ? (
              <div className="space-y-2 sm:space-y-3">
                {topContacts.map((c, idx) => (
                  <motion.div
                    key={c.phone}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="flex items-center gap-2 sm:gap-3"
                  >
                    <div className={`w-6 h-6 sm:w-8 sm:h-8 rounded-full flex items-center justify-center text-[10px] sm:text-xs font-bold flex-shrink-0 ${
                      idx === 0 ? "bg-yellow-500/20 text-yellow-400" :
                      idx === 1 ? "bg-gray-400/20 text-gray-300" :
                      idx === 2 ? "bg-amber-700/20 text-amber-600" :
                      "bg-muted/40 text-muted-foreground"
                    }`}>
                      {idx + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] sm:text-sm font-medium truncate">{c.name}</div>
                      <div className="text-[9px] sm:text-xs text-muted-foreground truncate hidden sm:block" dir="ltr">{c.phone}</div>
                    </div>
                    <div className="flex items-center gap-1 sm:gap-1.5 flex-shrink-0">
                      <MessageCircle className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-muted-foreground" />
                      <span className="text-[11px] sm:text-sm font-semibold tabular-nums">{c.count}</span>
                    </div>
                    <div className="w-10 sm:w-20 hidden sm:block">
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
              <p className="text-muted-foreground text-xs sm:text-sm text-center py-6 sm:py-8">لا توجد بيانات كافية</p>
            )}
          </motion.div>

          {/* Top Rules + Contact Categories */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-4 sm:p-6"
          >
            <h3 className="text-sm sm:text-base font-semibold mb-3 sm:mb-4 flex items-center gap-2">
              <Zap className="w-4 h-4 text-primary" /> أكثر القواعد تطابقاً
            </h3>
            {ruleHits.length > 0 ? (
              <BarChartSimple data={ruleHits} maxValue={Math.max(...ruleHits.map((d: any) => d.value))} />
            ) : (
              <p className="text-muted-foreground text-xs sm:text-sm text-center py-6 sm:py-8">لا توجد بيانات كافية</p>
            )}

            <div className="mt-4 sm:mt-6 pt-3 sm:pt-4 border-t border-white/[0.06]">
              <h4 className="text-sm font-medium mb-2 sm:mb-3 flex items-center gap-2">
                <Users className="w-4 h-4 text-primary" /> تصنيفات جهات الاتصال
              </h4>
              <div className="flex gap-2 sm:gap-4">
                {[
                  { label: "عادي", value: categoryData.normal || 0, textColor: "text-gray-400" },
                  { label: "VIP", value: categoryData.vip || 0, textColor: "text-yellow-400" },
                  { label: "محظور", value: categoryData.blocked || 0, textColor: "text-red-400" },
                ].map((cat) => (
                  <div key={cat.label} className="flex-1 text-center bg-muted/20 rounded-xl p-2 sm:p-3">
                    <div className={`text-base sm:text-xl font-bold ${cat.textColor}`}>{cat.value}</div>
                    <div className="text-[9px] sm:text-xs text-muted-foreground mt-0.5">{cat.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        </div>

        {/* ── AI Performance + Peak Hours ── */}
        <div className="grid lg:grid-cols-2 gap-4 sm:gap-6">
          {/* AI Response Rate */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-4 sm:p-6"
          >
            <h3 className="text-sm sm:text-base font-semibold mb-3 sm:mb-5 flex items-center gap-2">
              <Bot className="w-4 h-4 text-violet-400" /> أداء الذكاء الاصطناعي
            </h3>
            <div className="flex items-center gap-3 sm:gap-8">
              {/* Ring */}
              <div className="relative w-20 h-20 sm:w-32 sm:h-32 flex-shrink-0">
                <svg width="100%" height="100%" viewBox="0 0 42 42" className="transform -rotate-90">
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
                  <span className="text-base sm:text-2xl font-bold text-violet-400">%{aiRate}</span>
                  <span className="text-[7px] sm:text-[10px] text-muted-foreground">معدل الرد</span>
                </div>
              </div>
              <div className="space-y-1.5 sm:space-y-3 flex-1 min-w-0">
                <div className="bg-muted/20 rounded-lg sm:rounded-xl p-2 sm:p-3">
                  <div className="text-[9px] sm:text-xs text-muted-foreground">رسائل واردة</div>
                  <div className="text-sm sm:text-lg font-bold">{ov.inbound.toLocaleString("ar-SA")}</div>
                </div>
                <div className="bg-violet-500/10 rounded-lg sm:rounded-xl p-2 sm:p-3">
                  <div className="text-[9px] sm:text-xs text-muted-foreground">تم الرد بالـ AI</div>
                  <div className="text-sm sm:text-lg font-bold text-violet-400">{ov.aiResponded.toLocaleString("ar-SA")}</div>
                </div>
                <div className="bg-muted/20 rounded-lg sm:rounded-xl p-2 sm:p-3">
                  <div className="text-[9px] sm:text-xs text-muted-foreground">بدون رد AI</div>
                  <div className="text-sm sm:text-lg font-bold">{(ov.inbound - ov.aiResponded).toLocaleString("ar-SA")}</div>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Peak Hours */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-card/50 backdrop-blur border border-white/[0.08] rounded-2xl p-4 sm:p-6"
          >
            <div className="flex items-center justify-between mb-3 sm:mb-4">
              <h3 className="text-sm sm:text-base font-semibold flex items-center gap-2">
                <Flame className="w-4 h-4 text-orange-400" /> ساعات الذروة
              </h3>
              {peakHour.count > 0 && (
                <span className="text-[9px] sm:text-xs bg-orange-500/15 text-orange-400 px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-lg">
                  الذروة: {peakHour.hour}:00
                </span>
              )}
            </div>
            {/* Heatmap - uses flex for even distribution */}
            <div className="overflow-x-auto pb-1">
              <div className="flex gap-px sm:gap-1 min-w-[320px] sm:min-w-0">
                {heatmap.map((h) => {
                  const maxCount = Math.max(...heatmap.map((x) => x.count), 1);
                  const intensity = h.count / maxCount;
                  return (
                    <div key={h.hour} className="flex-1 text-center group relative">
                      <motion.div
                        initial={{ scaleY: 0 }}
                        animate={{ scaleY: 1 }}
                        transition={{ delay: h.hour * 0.03, duration: 0.4 }}
                        className="h-8 sm:h-14 rounded-sm sm:rounded-md mb-px sm:mb-1 origin-bottom cursor-pointer transition-all hover:ring-1 hover:ring-primary/30"
                        style={{
                          background: intensity > 0
                            ? `linear-gradient(to top, rgba(249,115,22,${0.15 + intensity * 0.65}), rgba(249,115,22,${intensity * 0.3}))`
                            : "rgba(255,255,255,0.03)",
                        }}
                      />
                      {/* Tooltip */}
                      <div className="absolute -top-7 sm:-top-8 left-1/2 -translate-x-1/2 bg-popover text-popover-foreground text-[9px] sm:text-[10px] px-1.5 sm:px-2 py-0.5 sm:py-1 rounded shadow-lg opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none whitespace-nowrap z-10">
                        {h.hour}:00 — {h.count} رسالة
                      </div>
                      <span className="text-[5px] sm:text-[8px] text-muted-foreground leading-none block">
                        {h.hour % 6 === 0 ? `${h.hour}` : ""}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="flex items-center justify-between mt-1 sm:mt-3 text-[8px] sm:text-xs text-muted-foreground">
              <span>12 ص</span>
              <div className="flex items-center gap-1 sm:gap-1.5">
                <span>أقل</span>
                <div className="flex gap-px sm:gap-0.5">
                  {[0.1, 0.25, 0.45, 0.65, 0.85].map((op) => (
                    <div key={op} className="w-2 h-1 sm:w-3 sm:h-2 rounded-sm" style={{ backgroundColor: `rgba(249,115,22,${op})` }} />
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
