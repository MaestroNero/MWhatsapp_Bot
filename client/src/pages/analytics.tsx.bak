import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useMessageStats, useRules, useContacts, useViolations } from "@/hooks/use-api";
import { BarChart3, TrendingUp, Users, MessageSquare, Clock, Zap, Shield, PieChart } from "lucide-react";
import { motion } from "framer-motion";

// Simple chart components (no external library needed)
function BarChartSimple({ data, maxValue }: { data: { label: string; value: number; color: string }[]; maxValue: number }) {
  return (
    <div className="space-y-3">
      {data.map((item, idx) => (
        <div key={idx} className="space-y-1">
          <div className="flex justify-between text-sm">
            <span>{item.label}</span>
            <span className="font-medium">{item.value}</span>
          </div>
          <div className="h-3 bg-black/20 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${(item.value / maxValue) * 100}%` }}
              transition={{ duration: 0.5, delay: idx * 0.1 }}
              className={`h-full rounded-full ${item.color}`}
            />
          </div>
        </div>
      ))}
    </div>
  );
}

function DonutChart({ data, size = 120 }: { data: { label: string; value: number; color: string }[]; size?: number }) {
  const total = data.reduce((acc, item) => acc + item.value, 0);
  let cumulativePercent = 0;

  return (
    <div className="flex items-center gap-6">
      <div className="relative" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox="0 0 42 42" className="transform -rotate-90">
          <circle cx="21" cy="21" r="15.5" fill="transparent" stroke="rgba(255,255,255,0.1)" strokeWidth="3" />
          {data.map((item, idx) => {
            const percent = total > 0 ? (item.value / total) * 100 : 0;
            const strokeDasharray = `${percent} ${100 - percent}`;
            const strokeDashoffset = 100 - cumulativePercent;
            cumulativePercent += percent;

            return (
              <circle
                key={idx}
                cx="21"
                cy="21"
                r="15.5"
                fill="transparent"
                className={item.color.replace("bg-", "stroke-")}
                strokeWidth="3"
                strokeDasharray={strokeDasharray}
                strokeDashoffset={strokeDashoffset}
                strokeLinecap="round"
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-xl font-bold">{total}</span>
        </div>
      </div>
      <div className="space-y-2">
        {data.map((item, idx) => (
          <div key={idx} className="flex items-center gap-2 text-sm">
            <div className={`w-3 h-3 rounded-full ${item.color}`} />
            <span className="text-muted-foreground">{item.label}</span>
            <span className="font-medium">{item.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function LineChartSimple({ data, height = 100 }: { data: number[]; height?: number }) {
  const max = Math.max(...data, 1);
  const points = data.map((value, idx) => ({
    x: (idx / (data.length - 1)) * 100,
    y: 100 - (value / max) * 100,
  }));
  
  const pathD = points
    .map((p, idx) => `${idx === 0 ? "M" : "L"} ${p.x} ${p.y}`)
    .join(" ");

  return (
    <div className="relative" style={{ height }}>
      <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none">
        {/* Grid lines */}
        {[0, 25, 50, 75, 100].map((y) => (
          <line key={y} x1="0" y1={y} x2="100" y2={y} stroke="rgba(255,255,255,0.05)" strokeWidth="0.5" />
        ))}
        {/* Area fill */}
        <path
          d={`${pathD} L 100 100 L 0 100 Z`}
          fill="url(#gradient)"
          opacity="0.3"
        />
        {/* Line */}
        <motion.path
          d={pathD}
          fill="none"
          stroke="hsl(var(--primary))"
          strokeWidth="2"
          strokeLinecap="round"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 1 }}
        />
        {/* Gradient definition */}
        <defs>
          <linearGradient id="gradient" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--primary))" />
            <stop offset="100%" stopColor="transparent" />
          </linearGradient>
        </defs>
      </svg>
      {/* Data points */}
      <div className="absolute inset-0">
        {points.map((p, idx) => (
          <motion.div
            key={idx}
            className="absolute w-2 h-2 bg-primary rounded-full -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            transition={{ delay: idx * 0.1 }}
          />
        ))}
      </div>
    </div>
  );
}

export default function AnalyticsPage() {
  const { data: stats } = useMessageStats();
  const { data: rules = [] } = useRules();
  const { data: contacts = [] } = useContacts();
  const { data: violations = [] } = useViolations();

  // Mock hourly data (in real app, fetch from API)
  const hourlyData = [12, 19, 3, 5, 2, 3, 9, 15, 22, 35, 42, 38, 31, 28, 25, 30, 45, 50, 42, 35, 20, 15, 8, 5];
  const weeklyData = [120, 150, 180, 200, 220, 190, 250];

  const statusData = [
    { label: "نجاح", value: stats?.success || 0, color: "bg-green-500" },
    { label: "فشل", value: stats?.error || 0, color: "bg-red-500" },
    { label: "قيد المعالجة", value: stats?.processing || 0, color: "bg-yellow-500" },
  ];

  const platformData = [
    { label: "WhatsApp", value: 65, color: "bg-green-500" },
    { label: "Telegram", value: 25, color: "bg-blue-500" },
    { label: "أخرى", value: 10, color: "bg-gray-500" },
  ];

  const ruleHits = rules
    .filter((r: any) => r.hitCount > 0)
    .sort((a: any, b: any) => b.hitCount - a.hitCount)
    .slice(0, 5)
    .map((r: any) => ({ label: r.name, value: r.hitCount, color: "bg-primary" }));

  const categoryData = contacts.reduce((acc: any, c: any) => {
    acc[c.category] = (acc[c.category] || 0) + 1;
    return acc;
  }, {});

  const contactStats = [
    { label: "عادي", value: categoryData.normal || 0, color: "bg-gray-500" },
    { label: "VIP", value: categoryData.vip || 0, color: "bg-yellow-500" },
    { label: "محظور", value: categoryData.blocked || 0, color: "bg-red-500" },
  ];

  return (
    <Layout>
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <BarChart3 className="w-6 h-6" /> التحليلات
          </h1>
          <p className="text-muted-foreground">إحصائيات ورسوم بيانية تفاعلية</p>
        </header>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: "الرسائل اليوم", value: stats?.today || 0, icon: MessageSquare, color: "text-blue-400" },
            { label: "إجمالي الرسائل", value: stats?.total || 0, icon: TrendingUp, color: "text-green-400" },
            { label: "جهات الاتصال", value: contacts.length, icon: Users, color: "text-purple-400" },
            { label: "المخالفات", value: violations.length, icon: Shield, color: "text-red-400" },
          ].map((stat, idx) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.1 }}
              className="bg-card/40 border border-white/10 rounded-xl p-4"
            >
              <stat.icon className={`w-5 h-5 ${stat.color} mb-2`} />
              <div className="text-2xl font-bold">{stat.value}</div>
              <div className="text-sm text-muted-foreground">{stat.label}</div>
            </motion.div>
          ))}
        </div>

        {/* Charts Grid */}
        <div className="grid md:grid-cols-2 gap-6">
          {/* Activity Chart */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-card/40 border border-white/10 rounded-xl p-6"
          >
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <TrendingUp className="w-4 h-4" /> نشاط الرسائل (24 ساعة)
            </h3>
            <LineChartSimple data={hourlyData} height={150} />
            <div className="flex justify-between text-xs text-muted-foreground mt-2">
              <span>12 ص</span>
              <span>6 ص</span>
              <span>12 م</span>
              <span>6 م</span>
              <span>12 ص</span>
            </div>
          </motion.div>

          {/* Status Distribution */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-card/40 border border-white/10 rounded-xl p-6"
          >
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <PieChart className="w-4 h-4" /> توزيع حالات الرسائل
            </h3>
            <DonutChart data={statusData} />
          </motion.div>

          {/* Platform Distribution */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-card/40 border border-white/10 rounded-xl p-6"
          >
            <h3 className="font-semibold mb-4">توزيع المنصات</h3>
            <BarChartSimple data={platformData} maxValue={Math.max(...platformData.map(d => d.value))} />
          </motion.div>

          {/* Top Rules */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-card/40 border border-white/10 rounded-xl p-6"
          >
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <Zap className="w-4 h-4" /> أكثر القواعد تطابقاً
            </h3>
            {ruleHits.length > 0 ? (
              <BarChartSimple data={ruleHits} maxValue={Math.max(...ruleHits.map((d: any) => d.value))} />
            ) : (
              <p className="text-muted-foreground text-sm">لا توجد بيانات كافية</p>
            )}
          </motion.div>

          {/* Contact Categories */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-card/40 border border-white/10 rounded-xl p-6"
          >
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <Users className="w-4 h-4" /> تصنيفات جهات الاتصال
            </h3>
            <DonutChart data={contactStats} />
          </motion.div>

          {/* Weekly Trend */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-card/40 border border-white/10 rounded-xl p-6"
          >
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <Clock className="w-4 h-4" /> نشاط الأسبوع
            </h3>
            <LineChartSimple data={weeklyData} height={120} />
            <div className="flex justify-between text-xs text-muted-foreground mt-2">
              <span>سبت</span>
              <span>أحد</span>
              <span>إثنين</span>
              <span>ثلاثاء</span>
              <span>أربعاء</span>
              <span>خميس</span>
              <span>جمعة</span>
            </div>
          </motion.div>
        </div>

        {/* Peak Hours */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="bg-card/40 border border-white/10 rounded-xl p-6"
        >
          <h3 className="font-semibold mb-4">ساعات الذروة</h3>
          <div className="grid grid-cols-12 gap-1">
            {hourlyData.map((value, idx) => {
              const intensity = value / Math.max(...hourlyData);
              return (
                <div key={idx} className="text-center">
                  <div
                    className="h-16 rounded-t-lg mb-1 transition-all"
                    style={{
                      backgroundColor: `rgba(var(--primary-rgb), ${intensity})`,
                      opacity: 0.3 + intensity * 0.7,
                    }}
                  />
                  <span className="text-xs text-muted-foreground">
                    {idx % 2 === 0 ? `${idx}` : ""}
                  </span>
                </div>
              );
            })}
          </div>
          <p className="text-sm text-muted-foreground mt-2">
            أعلى نشاط: الساعة {hourlyData.indexOf(Math.max(...hourlyData))}:00
          </p>
        </motion.div>
      </div>
    </Layout>
  );
}
