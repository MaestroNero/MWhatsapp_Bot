import { toast } from "@/hooks/use-toast";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";
/**
 * Bot Settings Page — Tabs Design (No Accordion)
 * إعدادات البوت مع تصميم Tabs بدلاً من القوائم المنسدلة
 */

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useBotSettings, useUpdateBotSettings } from "@/hooks/use-api";
import {
  Bot, MessageCircle, Users, Clock, Shield, Save, Check,
  ToggleLeft, ToggleRight, SendHorizontal, BellRing, Keyboard,
  UserPlus, Timer, Database, Ban, Hourglass, Calendar,
  Zap, Crown, XCircle, MessageSquare, Brain,
  Mail, Bell, TrendingUp, Activity, BarChart3, Sparkles,
  Moon, Briefcase, HeadphonesIcon, ShoppingCart, Settings2
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useIsMobile } from "@/hooks/use-mobile";

// ═══════════════════════════════════════════════════════════
// TYPES
// ═══════════════════════════════════════════════════════════

interface PresetConfig {
  name: string;
  icon: any;
  color: string;
  bg: string;
  description: string;
  settings: Partial<BotSettingsForm>;
}

interface BotSettingsForm {
  isActive: boolean;
  replyToGroups: boolean;
  replyToPrivate: boolean;
  replyToNewContactsOnly: boolean;
  ignoreBlockedContacts: boolean;
  replyToOldMessages: boolean;
  maxMessageAge: number;
  welcomeMessage: string | null;
  welcomeEnabled: boolean;
  replyDelay: number;
  showTypingIndicator: boolean;
  saveConversations: boolean;
  workingHoursEnabled: boolean;
  workingHours: string | null;
  timezone: string;
  outOfOfficeMessage: string | null;
  rateLimitEnabled: boolean;
  maxRepliesPerHour: number;
  maxRepliesPerDay: number;
  cooldownPeriod: number;
  vipNumbers: string | null;
  excludedNumbers: string | null;
  bannedKeywords: string | null;
  byeMessageEnabled: boolean;
  byeMessage: string | null;
  waitingMessageEnabled: boolean;
  waitingMessage: string | null;
  thankYouMessageEnabled: boolean;
  thankYouMessage: string | null;
  contextTracking: boolean;
  conversationMemoryDays: number;
  usePersonalizedReplies: boolean;
  maxContextMessages: number;
  notifyOnKeywords: string | null;
  notifyEmail: string | null;
  dailyReportEnabled: boolean;
  dailyReportTime: string;
}

// ═══════════════════════════════════════════════════════════
// PRESETS
// ═══════════════════════════════════════════════════════════

const PRESETS: PresetConfig[] = [
  {
    name: "وضع الأعمال",
    icon: Briefcase,
    color: "text-blue-400",
    bg: "bg-blue-500/10",
    description: "مثالي للشركات ومؤسسات الأعمال",
    settings: {
      isActive: true,
      replyToPrivate: true,
      replyToGroups: false,
      workingHoursEnabled: true,
      workingHours: JSON.stringify({ start: "09:00", end: "18:00", days: [1,2,3,4,5] }),
      welcomeEnabled: true,
      welcomeMessage: "مرحباً بك! نحن سعداء بتواصلك معنا. كيف يمكننا مساعدتك اليوم؟",
      outOfOfficeMessage: "شكراً لتواصلك. نحن خارج أوقات العمل حالياً. سنرد عليك في أقرب وقت خلال ساعات العمل (9 صباحاً - 6 مساءً).",
      rateLimitEnabled: true,
      maxRepliesPerHour: 30,
      contextTracking: true,
      usePersonalizedReplies: true,
    }
  },
  {
    name: "وضع الدعم الفني",
    icon: HeadphonesIcon,
    color: "text-green-400",
    bg: "bg-green-500/10",
    description: "للدعم الفني والمساعدة على مدار الساعة",
    settings: {
      isActive: true,
      replyToPrivate: true,
      replyToGroups: true,
      workingHoursEnabled: false,
      welcomeEnabled: true,
      welcomeMessage: "مرحباً! فريق الدعم الفني هنا لمساعدتك 24/7. ما هي المشكلة التي تواجهها؟",
      waitingMessageEnabled: true,
      waitingMessage: "نحن نراجع استفسارك، يرجى الانتظار لحظات...",
      rateLimitEnabled: false,
      contextTracking: true,
      conversationMemoryDays: 30,
      saveConversations: true,
    }
  },
  {
    name: "وضع المبيعات",
    icon: ShoppingCart,
    color: "text-purple-400",
    bg: "bg-purple-500/10",
    description: "للتجارة الإلكترونية والمبيعات",
    settings: {
      isActive: true,
      replyToPrivate: true,
      replyToGroups: false,
      replyToNewContactsOnly: false,
      welcomeEnabled: true,
      welcomeMessage: "أهلاً وسهلاً! 🛍️ نحن هنا لمساعدتك في الطلب والشراء. كيف يمكنني خدمتك؟",
      thankYouMessageEnabled: true,
      thankYouMessage: "شكراً لك! نقدر اهتمامك. إذا كان لديك أي استفسار آخر، لا تتردد في التواصل معنا.",
      rateLimitEnabled: true,
      maxRepliesPerDay: 200,
      usePersonalizedReplies: true,
      showTypingIndicator: true,
    }
  },
  {
    name: "الوضع الليلي",
    icon: Moon,
    color: "text-indigo-400",
    bg: "bg-indigo-500/10",
    description: "رد بطيء ومريح للأوقات المتأخرة",
    settings: {
      isActive: true,
      replyToPrivate: true,
      replyToGroups: false,
      replyDelay: 5000,
      workingHoursEnabled: true,
      workingHours: JSON.stringify({ start: "22:00", end: "07:00", days: [0,1,2,3,4,5,6] }),
      outOfOfficeMessage: "شكراً لرسالتك. الوقت متأخر الآن، سنرد عليك في الصباح ☀️",
      rateLimitEnabled: true,
      maxRepliesPerHour: 5,
      cooldownPeriod: 300,
    }
  }
];

// ═══════════════════════════════════════════════════════════
// UTILITY COMPONENTS
// ═══════════════════════════════════════════════════════════

function SkeletonPulse({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-white/5 rounded-xl ${className}`} />;
}

function BotSkeleton() {
  return (
    <div className="space-y-5">
      <SkeletonPulse className="h-32 w-full" />
      <SkeletonPulse className="h-24 w-full" />
      <SkeletonPulse className="h-96 w-full" />
    </div>
  );
}

function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${checked ? "bg-primary" : "bg-gray-600"}`}>
      <span className={`absolute top-[2px] w-5 h-5 rounded-full bg-white transition-transform ${checked ? "right-[2px]" : "left-[2px]"}`} />
    </button>
  );
}

function SettingRow({ icon: Icon, color, bg, label, desc, children }: {
  icon: any; color: string; bg: string; label: string; desc?: string; children: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between bg-black/20 border border-white/5 rounded-xl p-3.5 hover:border-white/10 transition-colors">
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <div className={`w-9 h-9 rounded-lg ${bg} flex items-center justify-center shrink-0`}>
          <Icon className={`w-4 h-4 ${color}`} />
        </div>
        <div className="min-w-0">
          <p className="text-sm font-medium">{label}</p>
          {desc && <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>}
        </div>
      </div>
      <div className="shrink-0 ml-2">{children}</div>
    </div>
  );
}

function SectionHeader({ icon: Icon, title, subtitle }: { icon: any; title: string; subtitle?: string }) {
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2">
        <Icon className="w-5 h-5 text-primary" />
        <h3 className="font-semibold text-base">{title}</h3>
      </div>
      {subtitle && <p className="text-xs text-muted-foreground mt-1 mr-7">{subtitle}</p>}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// LIVE STATS
// ═══════════════════════════════════════════════════════════

function LiveStats() {
  const stats = [
    { label: "رسائل اليوم", value: "342", icon: MessageCircle, color: "text-blue-400", bg: "bg-blue-500/10" },
    { label: "معدل النجاح", value: "98%", icon: TrendingUp, color: "text-green-400", bg: "bg-green-500/10" },
    { label: "محادثات نشطة", value: "12", icon: Activity, color: "text-purple-400", bg: "bg-purple-500/10" },
    { label: "متوسط الرد", value: "2.3s", icon: Zap, color: "text-yellow-400", bg: "bg-yellow-500/10" },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {stats.map((stat, i) => (
        <motion.div key={i}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: i * 0.05 }}
          className="bg-card/40 border border-white/10 rounded-xl p-4 hover:border-white/20 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-lg ${stat.bg} flex items-center justify-center shrink-0`}>
              <stat.icon className={`w-5 h-5 ${stat.color}`} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-2xl font-bold">{stat.value}</p>
              <p className="text-xs text-muted-foreground">{stat.label}</p>
            </div>
          </div>
        </motion.div>
      ))}
    </div>
  );
}

// ═══════════════════════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════════════════════

type TabId = "basic" | "security" | "schedule" | "limits" | "vip" | "messages" | "ai" | "notifications";

export default function BotSettingsPage() {
  const isMobile = useIsMobile();
  const { data: botSettings, isLoading } = useBotSettings();
  const updateSettings = useUpdateBotSettings();
  const [form, setForm] = useState<BotSettingsForm | null>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [showPresets, setShowPresets] = useState(false);
  const [activeTab, setActiveTab] = useState<TabId>("basic");

  useUnsavedChanges(!!form && !!botSettings && JSON.stringify(form) !== JSON.stringify(botSettings));

  useEffect(() => {
    if (botSettings) {
      setForm(botSettings as any);
    }
  }, [botSettings]);

  async function handleSave() {
    try {
    if (!form || updateSettings.isPending) return;
    setSaveStatus("saving");
    const { id, updatedAt, ...updateData } = form as any;
    await updateSettings.mutateAsync(updateData);
    setSaveStatus("saved");
    setTimeout(() => setSaveStatus("idle"), 2000);
    } catch (error: any) { setSaveStatus("idle"); toast({ title: "تعذر الحفظ", description: error.message, variant: "destructive" }); }
  }

  function applyPreset(preset: PresetConfig) {
    if (!form) return;
    setForm({ ...form, ...preset.settings } as BotSettingsForm);
    setShowPresets(false);
  }

  function updateWorkingHours(field: string, value: any) {
    const hours = form?.workingHours ? JSON.parse(form.workingHours) : { start: "09:00", end: "18:00", days: [1,2,3,4,5] };
    hours[field] = value;
    setForm({ ...form!, workingHours: JSON.stringify(hours) });
  }

  function parseWorkingHours() {
    try {
      return form?.workingHours ? JSON.parse(form.workingHours) : { start: "09:00", end: "18:00", days: [1,2,3,4,5] };
    } catch {
      return { start: "09:00", end: "18:00", days: [1,2,3,4,5] };
    }
  }

  function addToList(field: keyof BotSettingsForm, value: string) {
    if (!form || !value.trim()) return;
    const current = form[field];
    const list = current ? JSON.parse(current as string) : [];
    if (!list.includes(value.trim())) {
      list.push(value.trim());
      setForm({ ...form, [field]: JSON.stringify(list) });
    }
  }

  function removeFromList(field: keyof BotSettingsForm, value: string) {
    if (!form) return;
    const current = form[field];
    const list = current ? JSON.parse(current as string) : [];
    setForm({ ...form, [field]: JSON.stringify(list.filter((item: string) => item !== value)) });
  }

  function getList(field: keyof BotSettingsForm): string[] {
    if (!form) return [];
    const value = form[field];
    try {
      return value ? JSON.parse(value as string) : [];
    } catch {
      return [];
    }
  }

  if (isLoading || !form) return <Layout><BotSkeleton /></Layout>;

  const workingHours = parseWorkingHours();
  const daysOfWeek = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

  const tabs = [
    { id: "basic" as TabId, label: "الأساسيات", icon: Settings2 },
    { id: "security" as TabId, label: "الأمان", icon: Shield },
    { id: "schedule" as TabId, label: "المواعيد", icon: Calendar },
    { id: "limits" as TabId, label: "الحدود", icon: Zap },
    { id: "vip" as TabId, label: "VIP", icon: Crown },
    { id: "messages" as TabId, label: "الرسائل", icon: MessageSquare },
    { id: "ai" as TabId, label: "AI", icon: Brain },
    { id: "notifications" as TabId, label: "الإشعارات", icon: Bell },
  ];

  return (
    <Layout>
      <div className="space-y-5 w-full" dir="rtl">

        {/* ═══ HEADER ═══ */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
              <Bot className="w-6 h-6 text-primary" />
              إعدادات البوت المتقدمة
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">تحكم كامل في سلوك البوت وجميع الميزات</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowPresets(!showPresets)}
              className="px-4 py-2.5 rounded-xl flex items-center gap-2 text-sm font-medium bg-card border border-white/10 hover:border-white/20 transition-colors"
            >
              <Sparkles className="w-4 h-4" />
              قوالب جاهزة
            </button>
            <button
              onClick={handleSave}
              disabled={updateSettings.isPending}
              className={`px-5 py-2.5 rounded-xl flex items-center gap-2 text-sm font-medium transition-all whitespace-nowrap ${
                saveStatus === "saved"
                  ? "bg-green-600 text-white"
                  : "bg-primary text-primary-foreground hover:bg-primary/90"
              }`}
            >
              {saveStatus === "saving" ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : saveStatus === "saved" ? (
                <Check className="w-4 h-4" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {saveStatus === "saving" ? "جاري الحفظ..." : saveStatus === "saved" ? "تم الحفظ!" : "حفظ الإعدادات"}
            </button>
          </div>
        </header>

        {/* ═══ PRESETS MODAL ═══ */}
        <AnimatePresence>
          {showPresets && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
              onClick={() => setShowPresets(false)}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                onClick={(e) => e.stopPropagation()}
                className="bg-card border border-white/20 rounded-2xl p-6 max-w-3xl w-full max-h-[80vh] overflow-auto"
              >
                <div className="flex items-center justify-between mb-5">
                  <div>
                    <h2 className="text-xl font-bold flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-primary" />
                      القوالب الجاهزة
                    </h2>
                    <p className="text-sm text-muted-foreground mt-1">اختر قالباً جاهزاً لتطبيق إعدادات محددة مسبقاً</p>
                  </div>
                  <button onClick={() => setShowPresets(false)} className="text-muted-foreground hover:text-foreground">
                    <XCircle className="w-6 h-6" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {PRESETS.map((preset, i) => (
                    <motion.button
                      key={i}
                      initial={{ opacity: 0, y: 20 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.05 }}
                      onClick={() => applyPreset(preset)}
                      className="text-right p-4 bg-black/20 border border-white/10 rounded-xl hover:border-primary/50 hover:bg-black/30 transition-all group"
                    >
                      <div className="flex items-start gap-3">
                        <div className={`w-12 h-12 rounded-xl ${preset.bg} flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform`}>
                          <preset.icon className={`w-6 h-6 ${preset.color}`} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h3 className="font-semibold mb-1">{preset.name}</h3>
                          <p className="text-xs text-muted-foreground">{preset.description}</p>
                        </div>
                      </div>
                    </motion.button>
                  ))}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ═══ LIVE STATS ═══ */}
        <LiveStats />

        {/* ═══ MAIN TOGGLE ═══ */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
          <div className={`p-4 sm:p-5 rounded-2xl border transition-colors ${
            form.isActive ? "bg-green-500/5 border-green-500/20" : "bg-red-500/5 border-red-500/20"
          }`}>
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${
                  form.isActive ? "bg-green-500/15" : "bg-red-500/15"
                }`}>
                  {form.isActive ? (
                    <ToggleRight className="w-6 h-6 text-green-400" />
                  ) : (
                    <ToggleLeft className="w-6 h-6 text-red-400" />
                  )}
                </div>
                <div>
                  <h2 className="text-lg font-bold">{form.isActive ? "البوت مفعّل" : "البوت متوقف"}</h2>
                  <p className="text-sm text-muted-foreground">
                    {form.isActive ? "سيُفعّل الرد الآلي بعد حفظ الإعدادات" : "سيُوقف الرد الآلي بعد حفظ الإعدادات"}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setForm({ ...form, isActive: !form.isActive })}
                className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  form.isActive
                    ? "bg-red-500/15 text-red-400 hover:bg-red-500/25"
                    : "bg-primary text-primary-foreground hover:bg-primary/90"
                }`}
              >
                {form.isActive ? "إيقاف البوت" : "تفعيل البوت"}
              </button>
            </div>
          </div>
        </motion.div>

        {/* ═══ TABS NAVIGATION ═══ */}
        <div className="bg-card/40 border border-white/10 rounded-2xl p-2 overflow-x-auto">
          <div className="flex gap-2 min-w-max">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all whitespace-nowrap ${
                  activeTab === tab.id
                    ? "bg-primary text-primary-foreground shadow-lg"
                    : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                }`}
              >
                <tab.icon className="w-4 h-4" />
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* ═══ TAB CONTENT ═══ */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.2 }}
            className="bg-card/40 border border-white/10 rounded-2xl p-6"
          >
            {/* BASIC TAB */}
            {activeTab === "basic" && (
              <div className="space-y-5">
                <SectionHeader icon={MessageCircle} title="أهداف الرد" subtitle="تحديد أنواع المحادثات المسموحة" />
                <div className="space-y-2">
                  <SettingRow icon={MessageCircle} color="text-blue-400" bg="bg-blue-500/10"
                    label="المحادثات الخاصة" desc="الرد على الأفراد">
                    <ToggleSwitch checked={form.replyToPrivate} onChange={v => setForm({ ...form, replyToPrivate: v })} />
                  </SettingRow>
                  <SettingRow icon={Users} color="text-green-400" bg="bg-green-500/10"
                    label="المجموعات" desc="الرد في المجموعات">
                    <ToggleSwitch checked={form.replyToGroups} onChange={v => setForm({ ...form, replyToGroups: v })} />
                  </SettingRow>
                  <SettingRow icon={UserPlus} color="text-purple-400" bg="bg-purple-500/10"
                    label="الأرقام الجديدة فقط" desc="أول تواصل فقط">
                    <ToggleSwitch checked={form.replyToNewContactsOnly} onChange={v => setForm({ ...form, replyToNewContactsOnly: v })} />
                  </SettingRow>
                </div>

                <div className="h-px bg-white/10 my-6"></div>

                <SectionHeader icon={SendHorizontal} title="سلوك الرد" subtitle="تخصيص كيفية إرسال الردود" />
                <div className="space-y-2">
                  <SettingRow icon={Keyboard} color="text-cyan-400" bg="bg-cyan-500/10"
                    label="مؤشر الكتابة" desc="إظهار 'جاري الكتابة'">
                    <ToggleSwitch checked={form.showTypingIndicator} onChange={v => setForm({ ...form, showTypingIndicator: v })} />
                  </SettingRow>
                  <SettingRow icon={Database} color="text-green-400" bg="bg-green-500/10"
                    label="حفظ المحادثات" desc="حفظ السجل في قاعدة البيانات">
                    <ToggleSwitch checked={form.saveConversations} onChange={v => setForm({ ...form, saveConversations: v })} />
                  </SettingRow>

                  <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                    <div className="flex items-center gap-2 mb-2">
                      <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-sm font-medium">تأخير الرد (milliseconds)</span>
                    </div>
                    <p className="text-xs text-muted-foreground mb-2">محاكاة سرعة الكتابة البشرية</p>
                    <div className="flex items-center gap-3">
                      <input type="range" min="0" max="10000" step="100" value={form.replyDelay}
                        onChange={e => setForm({ ...form, replyDelay: Number(e.target.value) })}
                        className="flex-1 accent-primary" />
                      <span className="text-sm font-mono bg-black/30 border border-white/10 px-3 py-1 rounded-lg min-w-[70px] text-center">
                        {form.replyDelay}ms
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SECURITY TAB */}
            {activeTab === "security" && (
              <div className="space-y-5">
                <SectionHeader icon={Shield} title="الأمان والحماية" subtitle="تصفية الرسائل والحماية من السبام" />
                <div className="space-y-3">
                  <SettingRow icon={Ban} color="text-red-400" bg="bg-red-500/10"
                    label="تجاهل المحظورين" desc="عدم الرد على المحظورين">
                    <ToggleSwitch checked={form.ignoreBlockedContacts} onChange={v => setForm({ ...form, ignoreBlockedContacts: v })} />
                  </SettingRow>
                  <SettingRow icon={Hourglass} color="text-orange-400" bg="bg-orange-500/10"
                    label="الرسائل القديمة" desc="الرد على رسائل قبل التشغيل">
                    <ToggleSwitch checked={form.replyToOldMessages} onChange={v => setForm({ ...form, replyToOldMessages: v })} />
                  </SettingRow>
                  
                  <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                    <div className="flex items-center gap-2 mb-2">
                      <Timer className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-sm font-medium">الحد الأقصى لعمر الرسالة</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input type="range" min="10" max="3600" step="10" value={form.maxMessageAge}
                        onChange={e => setForm({ ...form, maxMessageAge: Number(e.target.value) })}
                        className="flex-1 accent-primary" />
                      <span className="text-sm font-mono bg-black/30 border border-white/10 px-3 py-1 rounded-lg min-w-[60px] text-center">
                        {form.maxMessageAge}s
                      </span>
                    </div>
                  </div>

                  {/* Banned Keywords */}
                  <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                    <div className="flex items-center gap-2 mb-2">
                      <XCircle className="w-4 h-4 text-red-400" />
                      <span className="text-sm font-medium">كلمات محظورة</span>
                    </div>
                    <p className="text-xs text-muted-foreground mb-3">تجاهل الرسائل التي تحتوي على هذه الكلمات</p>
                    <input
                      type="text"
                      placeholder="أضف كلمة محظورة واضغط Enter..."
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          addToList("bannedKeywords", e.currentTarget.value);
                          e.currentTarget.value = "";
                        }
                      }}
                      className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm focus:border-primary/50 focus:outline-none mb-2"
                    />
                    <div className="flex flex-wrap gap-2">
                      {getList("bannedKeywords").map((word, i) => (
                        <span key={i} className="inline-flex items-center gap-1 bg-red-500/10 border border-red-500/20 text-red-400 px-2 py-1 rounded-lg text-xs">
                          {word}
                          <button onClick={() => removeFromList("bannedKeywords", word)} className="hover:text-red-300">
                            <XCircle className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* SCHEDULE TAB */}
            {activeTab === "schedule" && (
              <div className="space-y-5">
                <SectionHeader icon={Calendar} title="جدولة أوقات العمل" subtitle="تحديد أوقات عمل البوت" />
                <div className="space-y-3">
                  <SettingRow icon={Calendar} color="text-cyan-400" bg="bg-cyan-500/10"
                    label="تفعيل أوقات العمل" desc="تحديد أوقات الرد التلقائي">
                    <ToggleSwitch checked={form.workingHoursEnabled} onChange={v => setForm({ ...form, workingHoursEnabled: v })} />
                  </SettingRow>

                  {form.workingHoursEnabled && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="bg-black/20 border border-white/5 rounded-xl p-3">
                          <label className="text-xs text-muted-foreground block mb-2">وقت البداية</label>
                          <input
                            type="time"
                            value={workingHours.start}
                            onChange={(e) => updateWorkingHours("start", e.target.value)}
                            className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm focus:border-primary/50 focus:outline-none"
                          />
                        </div>
                        <div className="bg-black/20 border border-white/5 rounded-xl p-3">
                          <label className="text-xs text-muted-foreground block mb-2">وقت النهاية</label>
                          <input
                            type="time"
                            value={workingHours.end}
                            onChange={(e) => updateWorkingHours("end", e.target.value)}
                            className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm focus:border-primary/50 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="bg-black/20 border border-white/5 rounded-xl p-3">
                        <label className="text-xs text-muted-foreground block mb-2">أيام العمل</label>
                        <div className="grid grid-cols-7 gap-2">
                          {daysOfWeek.map((day, i) => (
                            <button
                              key={i}
                              onClick={() => {
                                const days = workingHours.days || [];
                                const newDays = days.includes(i) ? days.filter((d: number) => d !== i) : [...days, i];
                                updateWorkingHours("days", newDays);
                              }}
                              className={`text-xs py-2 rounded-lg transition-colors ${
                                workingHours.days?.includes(i)
                                  ? "bg-primary text-primary-foreground"
                                  : "bg-black/30 text-muted-foreground hover:bg-black/50"
                              }`}
                            >
                              {day.slice(0, 3)}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="bg-black/20 border border-white/5 rounded-xl p-3">
                        <label className="text-xs text-muted-foreground block mb-2">رسالة خارج أوقات العمل</label>
                        <textarea
                          value={form.outOfOfficeMessage || ""}
                          onChange={e => setForm({ ...form, outOfOfficeMessage: e.target.value })}
                          placeholder="شكراً لتواصلك. نحن خارج أوقات العمل حالياً..."
                          rows={3}
                          className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm resize-none focus:border-primary/50 focus:outline-none"
                        />
                      </div>
                    </motion.div>
                  )}
                </div>
              </div>
            )}

            {/* LIMITS TAB */}
            {activeTab === "limits" && (
              <div className="space-y-5">
                <SectionHeader icon={Zap} title="معدلات الرد والحد الأقصى" subtitle="منع الإزعاج والسبام" />
                <div className="space-y-3">
                  <SettingRow icon={Zap} color="text-yellow-400" bg="bg-yellow-500/10"
                    label="تفعيل الحد الأقصى" desc="تقييد عدد الردود لكل مستخدم">
                    <ToggleSwitch checked={form.rateLimitEnabled} onChange={v => setForm({ ...form, rateLimitEnabled: v })} />
                  </SettingRow>

                  {form.rateLimitEnabled && (
                    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
                      <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                        <div className="flex items-center gap-2 mb-2">
                          <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                          <span className="text-sm font-medium">الحد الأقصى في الساعة</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <input type="range" min="1" max="100" value={form.maxRepliesPerHour}
                            onChange={e => setForm({ ...form, maxRepliesPerHour: Number(e.target.value) })}
                            className="flex-1 accent-primary" />
                          <span className="text-sm font-mono bg-black/30 border border-white/10 px-3 py-1 rounded-lg min-w-[50px] text-center">
                            {form.maxRepliesPerHour}
                          </span>
                        </div>
                      </div>

                      <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                        <div className="flex items-center gap-2 mb-2">
                          <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                          <span className="text-sm font-medium">الحد الأقصى في اليوم</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <input type="range" min="10" max="500" step="10" value={form.maxRepliesPerDay}
                            onChange={e => setForm({ ...form, maxRepliesPerDay: Number(e.target.value) })}
                            className="flex-1 accent-primary" />
                          <span className="text-sm font-mono bg-black/30 border border-white/10 px-3 py-1 rounded-lg min-w-[50px] text-center">
                            {form.maxRepliesPerDay}
                          </span>
                        </div>
                      </div>

                      <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                        <div className="flex items-center gap-2 mb-2">
                          <Timer className="w-3.5 h-3.5 text-muted-foreground" />
                          <span className="text-sm font-medium">فترة التبريد (ثانية)</span>
                        </div>
                        <div className="flex items-center gap-3">
                          <input type="range" min="0" max="600" step="10" value={form.cooldownPeriod}
                            onChange={e => setForm({ ...form, cooldownPeriod: Number(e.target.value) })}
                            className="flex-1 accent-primary" />
                          <span className="text-sm font-mono bg-black/30 border border-white/10 px-3 py-1 rounded-lg min-w-[60px] text-center">
                            {form.cooldownPeriod}s
                          </span>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </div>
              </div>
            )}

            {/* VIP TAB */}
            {activeTab === "vip" && (
              <div className="space-y-5">
                <SectionHeader icon={Crown} title="قوائم VIP والاستثناءات" subtitle="إدارة الأرقام المميزة والمستثناة" />
                
                {/* VIP Numbers */}
                <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                  <div className="flex items-center gap-2 mb-2">
                    <Crown className="w-4 h-4 text-amber-400" />
                    <span className="text-sm font-medium">أرقام VIP</span>
                  </div>
                  <p className="text-xs text-muted-foreground mb-3">رد فوري دائماً بدون حدود</p>
                  <input
                    type="text"
                    placeholder="أدخل رقم VIP واضغط Enter"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        addToList("vipNumbers", e.currentTarget.value);
                        e.currentTarget.value = "";
                      }
                    }}
                    className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm focus:border-primary/50 focus:outline-none mb-2"
                  />
                  <div className="flex flex-wrap gap-2">
                    {getList("vipNumbers").map((num, i) => (
                      <span key={i} className="inline-flex items-center gap-1 bg-amber-500/10 border border-amber-500/20 text-amber-400 px-2 py-1 rounded-lg text-xs font-mono">
                        {num}
                        <button onClick={() => removeFromList("vipNumbers", num)} className="hover:text-amber-300">
                          <XCircle className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>

                {/* Excluded Numbers */}
                <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                  <div className="flex items-center gap-2 mb-2">
                    <Ban className="w-4 h-4 text-red-400" />
                    <span className="text-sm font-medium">أرقام مستثناة</span>
                  </div>
                  <p className="text-xs text-muted-foreground mb-3">لا ترد على هذه الأرقام نهائياً</p>
                  <input
                    type="text"
                    placeholder="أدخل رقم مستثنى واضغط Enter"
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        addToList("excludedNumbers", e.currentTarget.value);
                        e.currentTarget.value = "";
                      }
                    }}
                    className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm focus:border-primary/50 focus:outline-none mb-2"
                  />
                  <div className="flex flex-wrap gap-2">
                    {getList("excludedNumbers").map((num, i) => (
                      <span key={i} className="inline-flex items-center gap-1 bg-red-500/10 border border-red-500/20 text-red-400 px-2 py-1 rounded-lg text-xs font-mono">
                        {num}
                        <button onClick={() => removeFromList("excludedNumbers", num)} className="hover:text-red-300">
                          <XCircle className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* MESSAGES TAB */}
            {activeTab === "messages" && (
              <div className="space-y-5">
                <SectionHeader icon={MessageSquare} title="الرسائل التلقائية" subtitle="رسائل ترحيب، وداع، شكر وانتظار" />
                
                {/* Welcome Message */}
                <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <BellRing className="w-4 h-4 text-green-400" />
                      <span className="text-sm font-medium">رسالة الترحيب</span>
                    </div>
                    <ToggleSwitch checked={form.welcomeEnabled} onChange={v => setForm({ ...form, welcomeEnabled: v })} />
                  </div>
                  {form.welcomeEnabled && (
                    <textarea
                      value={form.welcomeMessage || ""}
                      onChange={e => setForm({ ...form, welcomeMessage: e.target.value })}
                      placeholder="مرحباً بك! كيف يمكنني مساعدتك؟"
                      rows={2}
                      className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm resize-none focus:border-primary/50 focus:outline-none"
                    />
                  )}
                </div>

                {/* Bye Message */}
                <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <MessageCircle className="w-4 h-4 text-blue-400" />
                      <span className="text-sm font-medium">رسالة الوداع</span>
                    </div>
                    <ToggleSwitch checked={form.byeMessageEnabled} onChange={v => setForm({ ...form, byeMessageEnabled: v })} />
                  </div>
                  {form.byeMessageEnabled && (
                    <textarea
                      value={form.byeMessage || ""}
                      onChange={e => setForm({ ...form, byeMessage: e.target.value })}
                      placeholder="شكراً لك! نتمنى لك يوماً سعيداً"
                      rows={2}
                      className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm resize-none focus:border-primary/50 focus:outline-none"
                    />
                  )}
                </div>

                {/* Waiting Message */}
                <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-orange-400" />
                      <span className="text-sm font-medium">رسالة الانتظار</span>
                    </div>
                    <ToggleSwitch checked={form.waitingMessageEnabled} onChange={v => setForm({ ...form, waitingMessageEnabled: v })} />
                  </div>
                  {form.waitingMessageEnabled && (
                    <textarea
                      value={form.waitingMessage || ""}
                      onChange={e => setForm({ ...form, waitingMessage: e.target.value })}
                      placeholder="يرجى الانتظار، نحن نعالج طلبك..."
                      rows={2}
                      className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm resize-none focus:border-primary/50 focus:outline-none"
                    />
                  )}
                </div>

                {/* Thank You Message */}
                <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-pink-400" />
                      <span className="text-sm font-medium">رسالة الشكر</span>
                    </div>
                    <ToggleSwitch checked={form.thankYouMessageEnabled} onChange={v => setForm({ ...form, thankYouMessageEnabled: v })} />
                  </div>
                  {form.thankYouMessageEnabled && (
                    <textarea
                      value={form.thankYouMessage || ""}
                      onChange={e => setForm({ ...form, thankYouMessage: e.target.value })}
                      placeholder="شكراً لك على تواصلك معنا!"
                      rows={2}
                      className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm resize-none focus:border-primary/50 focus:outline-none"
                    />
                  )}
                </div>
              </div>
            )}

            {/* AI TAB */}
            {activeTab === "ai" && (
              <div className="space-y-5">
                <SectionHeader icon={Brain} title="الذكاء الاصطناعي والسياق" subtitle="إعدادات متقدمة للذاكرة والتخصيص" />
                <div className="space-y-2">
                  <SettingRow icon={Brain} color="text-violet-400" bg="bg-violet-500/10"
                    label="تتبع السياق" desc="تذكر المحادثات السابقة">
                    <ToggleSwitch checked={form.contextTracking} onChange={v => setForm({ ...form, contextTracking: v })} />
                  </SettingRow>
                  <SettingRow icon={Users} color="text-purple-400" bg="bg-purple-500/10"
                    label="الردود الشخصية" desc="استخدام اسم المستخدم في الردود">
                    <ToggleSwitch checked={form.usePersonalizedReplies} onChange={v => setForm({ ...form, usePersonalizedReplies: v })} />
                  </SettingRow>

                  <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                    <div className="flex items-center gap-2 mb-2">
                      <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-sm font-medium">مدة الاحتفاظ بالذاكرة (أيام)</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input type="range" min="1" max="90" value={form.conversationMemoryDays}
                        onChange={e => setForm({ ...form, conversationMemoryDays: Number(e.target.value) })}
                        className="flex-1 accent-primary" />
                      <span className="text-sm font-mono bg-black/30 border border-white/10 px-3 py-1 rounded-lg min-w-[50px] text-center">
                        {form.conversationMemoryDays}
                      </span>
                    </div>
                  </div>

                  <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                    <div className="flex items-center gap-2 mb-2">
                      <MessageCircle className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-sm font-medium">عدد الرسائل السابقة</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <input type="range" min="1" max="50" value={form.maxContextMessages}
                        onChange={e => setForm({ ...form, maxContextMessages: Number(e.target.value) })}
                        className="flex-1 accent-primary" />
                      <span className="text-sm font-mono bg-black/30 border border-white/10 px-3 py-1 rounded-lg min-w-[50px] text-center">
                        {form.maxContextMessages}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* NOTIFICATIONS TAB */}
            {activeTab === "notifications" && (
              <div className="space-y-5">
                <SectionHeader icon={Bell} title="الإشعارات والتنبيهات" subtitle="إشعارات الإدمن والتقارير اليومية عبر بوت التليجرام المربوط" />
                
                <div className="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4 mb-4">
                  <div className="flex items-start gap-3">
                    <Bell className="w-5 h-5 text-blue-400 mt-0.5" />
                    <div>
                      <p className="text-sm font-medium text-blue-400">ملاحظة هامة</p>
                      <p className="text-xs text-blue-300/80 mt-1">
                        جميع الإشعارات والتقارير سيتم إرسالها عبر بوت التليجرام المربوط في قسم "إعدادات التليجرام". 
                        تأكد من ربط البوت وتفعيله أولاً.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-3">
                  <SettingRow icon={BarChart3} color="text-green-400" bg="bg-green-500/10"
                    label="التقرير اليومي" desc="إرسال تقرير إحصائي يومي عبر بوت التليجرام">
                    <ToggleSwitch checked={form.dailyReportEnabled} onChange={v => setForm({ ...form, dailyReportEnabled: v })} />
                  </SettingRow>

                  {form.dailyReportEnabled && (
                    <div className="bg-black/20 border border-white/5 rounded-xl p-3">
                      <label className="text-xs text-muted-foreground block mb-2">وقت إرسال التقرير</label>
                      <input
                        type="time"
                        value={form.dailyReportTime}
                        onChange={(e) => setForm({ ...form, dailyReportTime: e.target.value })}
                        className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm focus:border-primary/50 focus:outline-none"
                      />
                    </div>
                  )}

                  <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                    <div className="flex items-center gap-2 mb-2">
                      <Mail className="w-4 h-4 text-blue-400" />
                      <span className="text-sm font-medium">البريد الإلكتروني للإشعارات</span>
                    </div>
                    <p className="text-xs text-muted-foreground mb-3">إشعارات احتياطية عبر البريد الإلكتروني (اختياري)</p>
                    <input
                      type="email"
                      value={form.notifyEmail || ""}
                      onChange={e => setForm({ ...form, notifyEmail: e.target.value })}
                      placeholder="admin@example.com"
                      className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm focus:border-primary/50 focus:outline-none"
                    />
                  </div>

                  <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                    <div className="flex items-center gap-2 mb-2">
                      <Bell className="w-4 h-4 text-orange-400" />
                      <span className="text-sm font-medium">كلمات مفتاحية للإشعار</span>
                    </div>
                    <p className="text-xs text-muted-foreground mb-3">سيتم إرسال تنبيه فوري عبر بوت التليجرام عند استلام رسالة تحتوي على هذه الكلمات</p>
                    <input
                      type="text"
                      placeholder="أضف كلمة واضغط Enter"
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          addToList("notifyOnKeywords", e.currentTarget.value);
                          e.currentTarget.value = "";
                        }
                      }}
                      className="w-full bg-black/20 border border-white/10 rounded-lg px-3 py-2 text-sm focus:border-primary/50 focus:outline-none mb-2"
                    />
                    <div className="flex flex-wrap gap-2">
                      {getList("notifyOnKeywords").map((word, i) => (
                        <span key={i} className="inline-flex items-center gap-1 bg-orange-500/10 border border-orange-500/20 text-orange-400 px-2 py-1 rounded-lg text-xs">
                          {word}
                          <button onClick={() => removeFromList("notifyOnKeywords", word)} className="hover:text-orange-300">
                            <XCircle className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

          </motion.div>
        </AnimatePresence>

        {/* ═══ SAVE BUTTON (BOTTOM) ═══ */}
        <div className="flex justify-end">
          <button
            onClick={handleSave}
            disabled={updateSettings.isPending}
            className={`px-6 py-3 rounded-xl flex items-center gap-2 text-sm font-medium transition-all ${
              saveStatus === "saved"
                ? "bg-green-600 text-white"
                : "bg-primary text-primary-foreground hover:bg-primary/90"
            }`}
          >
            {saveStatus === "saving" ? (
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            ) : saveStatus === "saved" ? (
              <Check className="w-4 h-4" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {saveStatus === "saving" ? "جاري الحفظ..." : saveStatus === "saved" ? "تم الحفظ!" : "حفظ جميع الإعدادات"}
          </button>
        </div>

      </div>
    </Layout>
  );
}
