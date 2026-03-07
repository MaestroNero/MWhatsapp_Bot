/**
 * Telegram Bot Settings Page - إعدادات بوت تلجرام
 * Advanced interface with tabs navigation and interactive features
 */

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { 
  Send, Key, User, MessageCircle, Shield, Save, 
  ToggleLeft, ToggleRight, TestTube, RefreshCw, CheckCircle,
  XCircle, AlertCircle, History, Webhook, Forward, Settings,
  Bell, Clock, Zap, BarChart3, Users, Radio, FileText,
  MessageSquare, Mail, TrendingUp, Calendar, Target
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useIsMobile } from "@/hooks/use-mobile";

// ========================
// Types & Interfaces
// ========================
type TabId = "basic" | "commands" | "messages" | "reports" | "permissions" | "advanced";

interface TelegramForm {
  id?: number;
  botToken: string | null;
  adminChatId: string | null;
  adminChatIds: string | null;
  isActive: boolean;
  notifyOnNewMessage: boolean;
  notifyOnError: boolean;
  notifyOnBlock: boolean;
  forwardEnabled: boolean;
  forwardKeywords: string | null;
  forwardAllMessages: boolean;
  includeContactInfo: boolean;
  customWelcomeMessage: string | null;
  dailyReportEnabled: boolean;
  dailyReportTime: string | null;
  weeklyReportEnabled: boolean;
  enableInlineKeyboards: boolean;
  allowSendToWhatsapp: boolean;
  allowContactManagement: boolean;
  allowBroadcast: boolean;
  replySignature: string | null;
  enableQuickReplies: boolean;
  enableAnalytics: boolean;
}

interface PresetConfig {
  name: string;
  description: string;
  icon: typeof Settings;
  config: Partial<TelegramForm>;
}

// ========================
// Presets
// ========================
const PRESETS: PresetConfig[] = [
  {
    name: "أعمال",
    description: "للشركات والمؤسسات",
    icon: Target,
    config: {
      isActive: true,
      forwardEnabled: true,
      forwardAllMessages: false,
      includeContactInfo: true,
      dailyReportEnabled: true,
      dailyReportTime: "09:00",
      enableInlineKeyboards: true,
      allowSendToWhatsapp: true,
      allowContactManagement: true,
      enableAnalytics: true,
      customWelcomeMessage: "مرحباً! أنا بوت الإدارة. أرسل /help للمساعدة.",
      replySignature: "فريق الدعم",
    }
  },
  {
    name: "دعم فني",
    description: "للدعم والمساعدة",
    icon: Users,
    config: {
      isActive: true,
      forwardEnabled: true,
      notifyOnNewMessage: true,
      notifyOnError: true,
      includeContactInfo: true,
      enableInlineKeyboards: true,
      allowSendToWhatsapp: true,
      enableQuickReplies: true,
      customWelcomeMessage: "مرحباً بك في الدعم الفني! كيف يمكنني مساعدتك؟",
    }
  },
  {
    name: "إشعارات فقط",
    description: "استقبال الإشعارات دون تحكم",
    icon: Bell,
    config: {
      isActive: true,
      forwardEnabled: true,
      notifyOnNewMessage: true,
      notifyOnError: true,
      notifyOnBlock: true,
      allowSendToWhatsapp: false,
      allowContactManagement: false,
      allowBroadcast: false,
      enableInlineKeyboards: false,
    }
  },
  {
    name: "تحكم كامل",
    description: "جميع الميزات مفعّلة",
    icon: Zap,
    config: {
      isActive: true,
      forwardEnabled: true,
      forwardAllMessages: false,
      includeContactInfo: true,
      dailyReportEnabled: true,
      weeklyReportEnabled: true,
      enableInlineKeyboards: true,
      allowSendToWhatsapp: true,
      allowContactManagement: true,
      allowBroadcast: true,
      enableQuickReplies: true,
      enableAnalytics: true,
    }
  }
];

// ========================
// API Hooks
// ========================
function useTelegramConfig() {
  return useQuery({
    queryKey: ["telegramConfig"],
    queryFn: async () => {
      const res = await fetch("/api/settings/telegram", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch config");
      return res.json();
    },
  });
}

function useUpdateTelegramConfig() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: any) => {
      const res = await fetch("/api/settings/telegram", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to update config");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["telegramConfig"] });
    },
  });
}

function useTestTelegram() {
  return useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/settings/telegram/test", {
        method: "POST",
        credentials: "include",
      });
      return res.json();
    },
  });
}

function useTelegramLogs() {
  return useQuery({
    queryKey: ["telegramLogs"],
    queryFn: async () => {
      const res = await fetch("/api/settings/telegram/logs", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch logs");
      return res.json();
    },
  });
}

function useTelegramStats() {
  return useQuery({
    queryKey: ["telegramStats"],
    queryFn: async () => {
      const res = await fetch("/api/settings/telegram/stats", { credentials: "include" });
      if (!res.ok) return { messagesToday: 0, messagesTotal: 0, commandsUsed: 0, lastActive: null };
      return res.json();
    },
    refetchInterval: 30000, // Refresh every 30s
  });
}

// ========================
// Components
// ========================
function Toggle({ checked, onChange, label, description }: { 
  checked: boolean; 
  onChange: (v: boolean) => void; 
  label: string; 
  description?: string 
}) {
  return (
    <label className="flex items-center justify-between p-4 bg-black/20 rounded-xl border border-white/5 hover:border-white/10 transition-colors cursor-pointer">
      <div className="flex-1">
        <span className="font-medium text-foreground">{label}</span>
        {description && <p className="text-sm text-muted-foreground mt-0.5">{description}</p>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative w-12 h-6 rounded-full transition-colors ${checked ? 'bg-primary' : 'bg-gray-600'}`}
      >
        <span className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${checked ? 'right-1' : 'left-1'}`} />
      </button>
    </label>
  );
}

function LiveStats({ isActive }: { isActive: boolean }) {
  const { data: stats } = useTelegramStats();
  
  const statCards = [
    { label: "رسائل اليوم", value: stats?.messagesToday || 0, icon: MessageCircle, color: "blue" },
    { label: "إجمالي الرسائل", value: stats?.messagesTotal || 0, icon: TrendingUp, color: "green" },
    { label: "الأوامر المستخدمة", value: stats?.commandsUsed || 0, icon: Zap, color: "purple" },
    { label: "الحالة", value: isActive ? "مفعّل" : "متوقف", icon: Radio, color: isActive ? "green" : "red" },
  ];

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {statCards.map((stat, index) => (
        <motion.div
          key={stat.label}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.1 }}
          className={`p-4 rounded-xl bg-${stat.color}-500/10 border border-${stat.color}-500/20`}
        >
          <div className="flex items-center justify-between mb-2">
            <stat.icon className={`w-5 h-5 text-${stat.color}-400`} />
            <span className={`text-2xl font-bold text-${stat.color}-400`}>
              {typeof stat.value === 'number' ? stat.value.toLocaleString() : stat.value}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">{stat.label}</p>
        </motion.div>
      ))}
    </div>
  );
}

// ========================
// Main Component
// ========================
export default function TelegramSettingsPage() {
  const { data: config, isLoading } = useTelegramConfig();
  const { data: logs = [] } = useTelegramLogs();
  const { data: stats } = useTelegramStats();
  const updateConfig = useUpdateTelegramConfig();
  const testConnection = useTestTelegram();
  const isMobile = useIsMobile();
  
  const [form, setForm] = useState<TelegramForm | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("basic");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [testResult, setTestResult] = useState<{ success: boolean; message?: string; error?: string } | null>(null);
  const [newKeyword, setNewKeyword] = useState<string>("");

  useEffect(() => {
    if (config) setForm(config);
  }, [config]);

  async function handleSave() {
    if (!form) return;
    setSaveStatus("saving");
    const { id, createdAt, updatedAt, ...updateData } = form as any;
    await updateConfig.mutateAsync(updateData);
    setSaveStatus("saved");
    setTimeout(() => setSaveStatus("idle"), 2000);
  }

  async function handleTest() {
    setTestResult(null);
    const result = await testConnection.mutateAsync();
    setTestResult(result);
  }

  function applyPreset(preset: PresetConfig) {
    if (!form) return;
    setForm({ ...form, ...preset.config });
  }

  // Keywords management
  function getKeywordsList(): string[] {
    if (!form?.forwardKeywords) return [];
    return form.forwardKeywords.split(",").map(k => k.trim()).filter(k => k.length > 0);
  }

  function addKeyword() {
    if (!form || !newKeyword.trim()) return;
    const keywords = getKeywordsList();
    if (keywords.includes(newKeyword.trim())) {
      setNewKeyword("");
      return;
    }
    keywords.push(newKeyword.trim());
    setForm({ ...form, forwardKeywords: keywords.join(", ") });
    setNewKeyword("");
  }

  function removeKeyword(keyword: string) {
    if (!form) return;
    const keywords = getKeywordsList().filter(k => k !== keyword);
    setForm({ ...form, forwardKeywords: keywords.join(", ") });
  }

  if (isLoading || !form) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
        </div>
      </Layout>
    );
  }

  const tabs = [
    { id: "basic" as TabId, label: "الأساسيات", icon: Key },
    { id: "commands" as TabId, label: "الأوامر", icon: Zap },
    { id: "messages" as TabId, label: "الرسائل", icon: MessageCircle },
    { id: "reports" as TabId, label: "التقارير", icon: BarChart3 },
    { id: "permissions" as TabId, label: "الصلاحيات", icon: Shield },
    { id: "advanced" as TabId, label: "متقدم", icon: Settings },
  ];

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <header className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-3">
              <Send className="w-8 h-8 text-blue-500" />
              إعدادات بوت تلجرام
            </h1>
            <p className="text-muted-foreground mt-1">
              تحكم كامل في النظام عبر بوت تلجرام مع أوامر تفاعلية
            </p>
          </div>
          <button
            onClick={handleSave}
            disabled={updateConfig.isPending}
            className={`px-6 py-2.5 rounded-xl flex items-center gap-2 font-medium transition-all ${
              saveStatus === "saved" 
                ? "bg-green-600 text-white" 
                : "bg-primary text-primary-foreground hover:bg-primary/90"
            }`}
          >
            <Save className="w-4 h-4" />
            {saveStatus === "saving" ? "جاري الحفظ..." : saveStatus === "saved" ? "تم الحفظ!" : "حفظ الإعدادات"}
          </button>
        </header>

        {/* Status Banner */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`p-6 rounded-2xl border ${form.isActive ? 'bg-blue-500/10 border-blue-500/30' : 'bg-gray-500/10 border-gray-500/30'}`}
        >
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              {form.isActive ? (
                <ToggleRight className="w-10 h-10 text-blue-500" />
              ) : (
                <ToggleLeft className="w-10 h-10 text-gray-500" />
              )}
              <div>
                <h2 className="text-xl font-bold">
                  {form.isActive ? "البوت مفعّل ✓" : "البوت متوقف"}
                </h2>
                <p className="text-muted-foreground">
                  {form.isActive ? "يمكنك التحكم بالنظام من تلجرام" : "قم بتفعيل البوت للبدء"}
                </p>
              </div>
            </div>
            <button
              onClick={() => setForm({ ...form, isActive: !form.isActive })}
              className={`px-6 py-3 rounded-xl font-medium transition-colors ${
                form.isActive 
                  ? "bg-red-500/20 text-red-400 hover:bg-red-500/30" 
                  : "bg-blue-500 text-white hover:bg-blue-600"
              }`}
            >
              {form.isActive ? "إيقاف البوت" : "تفعيل البوت"}
            </button>
          </div>
        </motion.div>

        {/* Live Stats */}
        <LiveStats isActive={form.isActive} />

        {/* Presets */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {PRESETS.map((preset, index) => (
            <motion.button
              key={preset.name}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: index * 0.05 }}
              onClick={() => applyPreset(preset)}
              className="p-4 bg-card rounded-xl border border-border/50 hover:border-primary/50 hover:bg-card/80 transition-all text-right"
            >
              <preset.icon className="w-6 h-6 text-primary mb-2" />
              <h3 className="font-medium text-sm">{preset.name}</h3>
              <p className="text-xs text-muted-foreground mt-1">{preset.description}</p>
            </motion.button>
          ))}
        </div>

        {/* Tabs Navigation */}
        <div className={`flex gap-2 border-b border-border/50 ${isMobile ? 'overflow-x-auto' : 'flex-wrap'}`}>
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-2 px-4 py-3 font-medium transition-colors whitespace-nowrap ${
                activeTab === tab.id
                  ? "text-primary border-b-2 border-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <tab.icon className="w-4 h-4" />
              {tab.label}
            </button>
          ))}
        </div>

        {/* Tab Content */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === "basic" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Bot Configuration */}
                <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50 flex items-center gap-2">
                    <Key className="w-5 h-5 text-yellow-500" />
                    <h3 className="font-medium">معلومات البوت</h3>
                  </div>
                  <div className="p-4 space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-2">توكن البوت (Bot Token)</label>
                      <input
                        type="password"
                        value={form.botToken || ""}
                        onChange={(e) => setForm({ ...form, botToken: e.target.value })}
                        placeholder="1234567890:ABCdefGHIjklMNOpqrsTUVwxyz"
                        className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none"
                        dir="ltr"
                      />
                      <p className="text-xs text-muted-foreground mt-1">
                        احصل على التوكن من @BotFather في تلجرام
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-2">معرف المشرف الأساسي (Admin Chat ID)</label>
                      <input
                        type="text"
                        value={form.adminChatId || ""}
                        onChange={(e) => setForm({ ...form, adminChatId: e.target.value })}
                        placeholder="123456789"
                        className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none"
                        dir="ltr"
                      />
                      <p className="text-xs text-muted-foreground mt-1">
                        أرسل /start للبوت @userinfobot للحصول على معرفك
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-2">مشرفين إضافيين (اختياري)</label>
                      <textarea
                        value={form.adminChatIds || ""}
                        onChange={(e) => setForm({ ...form, adminChatIds: e.target.value })}
                        placeholder="123456789, 987654321, 555666777"
                        className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none min-h-[80px]"
                        dir="ltr"
                      />
                      <p className="text-xs text-muted-foreground mt-1">
                        أدخل معرفات المشرفين الإضافيين مفصولة بفاصلة
                      </p>
                    </div>

                    {/* Test Connection */}
                    <div className="pt-4 border-t border-border/50">
                      <button
                        onClick={handleTest}
                        disabled={testConnection.isPending || !form.botToken}
                        className="w-full px-4 py-3 bg-blue-500/20 text-blue-400 rounded-xl flex items-center justify-center gap-2 hover:bg-blue-500/30 transition-colors disabled:opacity-50"
                      >
                        {testConnection.isPending ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <TestTube className="w-4 h-4" />
                        )}
                        اختبار الاتصال
                      </button>
                      
                      {testResult && (
                        <div className={`mt-3 p-3 rounded-lg flex items-center gap-2 ${
                          testResult.success 
                            ? "bg-green-500/20 text-green-400" 
                            : "bg-red-500/20 text-red-400"
                        }`}>
                          {testResult.success ? (
                            <CheckCircle className="w-4 h-4" />
                          ) : (
                            <XCircle className="w-4 h-4" />
                          )}
                          <span className="text-sm">{testResult.message || testResult.error}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Setup Instructions */}
                <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50 flex items-center gap-2">
                    <Webhook className="w-5 h-5 text-cyan-500" />
                    <h3 className="font-medium">كيفية الإعداد</h3>
                  </div>
                  <div className="p-4">
                    <ol className="space-y-3 text-sm text-muted-foreground">
                      <li className="flex gap-2">
                        <span className="w-6 h-6 bg-cyan-500/20 text-cyan-400 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0">1</span>
                        <span>افتح تلجرام وابحث عن @BotFather</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="w-6 h-6 bg-cyan-500/20 text-cyan-400 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0">2</span>
                        <span>أرسل /newbot واتبع التعليمات لإنشاء بوت جديد</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="w-6 h-6 bg-cyan-500/20 text-cyan-400 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0">3</span>
                        <span>انسخ التوكن الذي ستحصل عليه والصقه هنا</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="w-6 h-6 bg-cyan-500/20 text-cyan-400 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0">4</span>
                        <span>ابحث عن @userinfobot وأرسل /start للحصول على معرفك</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="w-6 h-6 bg-cyan-500/20 text-cyan-400 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0">5</span>
                        <span>أرسل /start لبوتك الجديد قبل اختبار الاتصال</span>
                      </li>
                      <li className="flex gap-2">
                        <span className="w-6 h-6 bg-cyan-500/20 text-cyan-400 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0">6</span>
                        <span>استخدم /help في البوت لعرض جميع الأوامر المتاحة</span>
                      </li>
                    </ol>
                  </div>
                </div>

                {/* Notification Settings */}
                <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50 flex items-center gap-2">
                    <Bell className="w-5 h-5 text-orange-500" />
                    <h3 className="font-medium">الإشعارات</h3>
                  </div>
                  <div className="p-4 space-y-4">
                    <Toggle
                      checked={form.notifyOnNewMessage}
                      onChange={(v) => setForm({ ...form, notifyOnNewMessage: v })}
                      label="إشعار الرسائل الجديدة"
                      description="إشعار عند وصول رسالة جديدة"
                    />

                    <Toggle
                      checked={form.notifyOnError}
                      onChange={(v) => setForm({ ...form, notifyOnError: v })}
                      label="إشعار الأخطاء"
                      description="إشعار عند حدوث خطأ في النظام"
                    />

                    <Toggle
                      checked={form.notifyOnBlock}
                      onChange={(v) => setForm({ ...form, notifyOnBlock: v })}
                      label="إشعار الحظر"
                      description="إشعار عند حظر جهة اتصال"
                    />
                  </div>
                </div>

                {/* Forward Settings */}
                <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50 flex items-center gap-2">
                    <Forward className="w-5 h-5 text-green-500" />
                    <h3 className="font-medium">إعادة التوجيه</h3>
                  </div>
                  <div className="p-4 space-y-4">
                    <Toggle
                      checked={form.forwardEnabled}
                      onChange={(v) => setForm({ ...form, forwardEnabled: v })}
                      label="تفعيل إعادة التوجيه"
                      description="توجيه الرسائل التي تحتوي على كلمات مفتاحية"
                    />

                    <Toggle
                      checked={form.forwardAllMessages}
                      onChange={(v) => setForm({ ...form, forwardAllMessages: v })}
                      label="توجيه جميع الرسائل"
                      description="إرسال كل الرسائل بدون فلترة"
                    />

                    <Toggle
                      checked={form.includeContactInfo}
                      onChange={(v) => setForm({ ...form, includeContactInfo: v })}
                      label="تضمين معلومات العميل"
                      description="إرسال الاسم ورقم الهاتف مع الرسالة"
                    />

                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <label className="text-sm font-medium">الكلمات المفتاحية</label>
                        <span className="text-xs text-muted-foreground">
                          {getKeywordsList().length} كلمة
                        </span>
                      </div>
                      
                      {/* Add Keyword Input */}
                      <div className="flex gap-2 mb-3">
                        <input
                          type="text"
                          value={newKeyword}
                          onChange={(e) => setNewKeyword(e.target.value)}
                          onKeyPress={(e) => e.key === 'Enter' && addKeyword()}
                          placeholder="أدخل كلمة مفتاحية جديدة..."
                          className="flex-1 px-4 py-2.5 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none text-sm"
                          dir="rtl"
                        />
                        <button
                          onClick={addKeyword}
                          disabled={!newKeyword.trim()}
                          className="px-6 py-2.5 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 text-sm font-medium"
                        >
                          <span>+</span>
                          إضافة
                        </button>
                      </div>

                      {/* Keywords List */}
                      {getKeywordsList().length > 0 ? (
                        <div className="flex flex-wrap gap-2 p-3 bg-black/20 rounded-xl border border-white/10 min-h-[100px]">
                          {getKeywordsList().map((keyword, index) => (
                            <motion.span
                              key={index}
                              initial={{ opacity: 0, scale: 0.8 }}
                              animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.8 }}
                              className="inline-flex items-center gap-2 px-3 py-1.5 bg-purple-500/20 text-purple-400 rounded-lg text-sm border border-purple-500/30 hover:bg-purple-500/30 transition-colors"
                            >
                              <span>{keyword}</span>
                              <button
                                onClick={() => removeKeyword(keyword)}
                                className="hover:text-purple-300 transition-colors"
                                title="حذف"
                              >
                                ×
                              </button>
                            </motion.span>
                          ))}
                        </div>
                      ) : (
                        <div className="p-8 bg-black/20 rounded-xl border border-white/10 border-dashed text-center">
                          <MessageCircle className="w-8 h-8 mx-auto mb-2 opacity-30" />
                          <p className="text-sm text-muted-foreground">لا توجد كلمات مفتاحية</p>
                          <p className="text-xs text-muted-foreground mt-1">أضف الكلمات التي تريد توجيه الرسائل عند احتوائها</p>
                        </div>
                      )}

                      <p className="text-xs text-muted-foreground mt-2">
                        💡 الرسائل التي تحتوي على أي من هذه الكلمات سيتم توجيهها تلقائياً
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "commands" && (
              <div className="space-y-6">
                {/* Available Commands */}
                <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50 flex items-center gap-2">
                    <Zap className="w-5 h-5 text-yellow-500" />
                    <h3 className="font-medium">الأوامر المتاحة</h3>
                  </div>
                  <div className="p-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {[
                        { cmd: "/start", desc: "عرض القائمة الرئيسية وزر Dashboard" },
                        { cmd: "/dashboard", desc: "لوحة تحكم تفاعلية بالأزرار" },
                        { cmd: "/quick", desc: "أزرار سريعة (إيقاف/تشغيل/إحصائيات)" },
                        { cmd: "/status", desc: "حالة النظام (WhatsApp, AI, Database)" },
                        { cmd: "/stats", desc: "إحصائيات اليوم والأسبوع" },
                        { cmd: "/contacts", desc: "عرض جهات الاتصال مع أزرار تحكم" },
                        { cmd: "/reply [رقم] [رسالة]", desc: "إرسال رد لعميل عبر واتساب" },
                        { cmd: "/conversation [رقم]", desc: "عرض آخر محادثات مع عميل" },
                        { cmd: "/block [رقم]", desc: "حظر مستخدم" },
                        { cmd: "/unblock [رقم]", desc: "إلغاء حظر مستخدم" },
                        { cmd: "/broadcast [رسالة]", desc: "إرسال رسالة للجميع" },
                        { cmd: "/schedule [وقت] [رسالة]", desc: "جدولة رسالة" },
                        { cmd: "/logs", desc: "آخر 10 رسائل في النظام" },
                        { cmd: "/search [كلمة]", desc: "بحث في الرسائل" },
                        { cmd: "/analytics", desc: "إحصائيات وتحليلات متقدمة" },
                        { cmd: "/pause", desc: "إيقاف الردود التلقائية مؤقتاً" },
                        { cmd: "/resume", desc: "استئناف الردود التلقائية" },
                        { cmd: "/help", desc: "عرض جميع الأوامر" },
                      ].map((item, index) => (
                        <div key={index} className="p-3 bg-black/20 rounded-lg border border-white/5">
                          <code className="text-primary font-mono text-sm">{item.cmd}</code>
                          <p className="text-xs text-muted-foreground mt-1">{item.desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Interactive Features */}
                <div className="bg-blue-500/10 border border-blue-500/20 rounded-2xl p-6">
                  <div className="flex items-start gap-3">
                    <Zap className="w-6 h-6 text-blue-400 flex-shrink-0 mt-1" />
                    <div>
                      <h3 className="font-medium text-blue-400 mb-2">ميزات تفاعلية بالأزرار (Inline Keyboards)</h3>
                      <ul className="text-sm text-muted-foreground space-y-1">
                        <li>• أزرار Dashboard تفاعلية (📊 Stats | ⚙️ Settings | 📨 Messages)</li>
                        <li>• أزرار Quick Actions (⏸️ Pause | ▶️ Resume | 🔄 Refresh)</li>
                        <li>• أزرار إدارة جهات الاتصال (👤 View | 🚫 Block | ⭐ VIP)</li>
                        <li>• أزرار التنقل (⏭️ Next | ⏮️ Previous | 🔙 Back)</li>
                        <li>• أزرار تأكيد الإجراءات (✅ Confirm | ❌ Cancel)</li>
                      </ul>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "messages" && (
              <div className="space-y-6">
                {/* Custom Messages */}
                <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50 flex items-center gap-2">
                    <MessageSquare className="w-5 h-5 text-purple-500" />
                    <h3 className="font-medium">الرسائل المخصصة</h3>
                  </div>
                  <div className="p-4 space-y-4">
                    <div>
                      <label className="block text-sm font-medium mb-2">رسالة الترحيب</label>
                      <textarea
                        value={form.customWelcomeMessage || ""}
                        onChange={(e) => setForm({ ...form, customWelcomeMessage: e.target.value })}
                        placeholder="مرحباً! أنا بوت الإدارة. أرسل /help للمساعدة."
                        className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none min-h-[100px]"
                        dir="rtl"
                      />
                      <p className="text-xs text-muted-foreground mt-1">
                        الرسالة التي تظهر عند إرسال /start للبوت
                      </p>
                    </div>

                    <div>
                      <label className="block text-sm font-medium mb-2">التوقيع</label>
                      <input
                        type="text"
                        value={form.replySignature || ""}
                        onChange={(e) => setForm({ ...form, replySignature: e.target.value })}
                        placeholder="فريق الدعم"
                        className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none"
                        dir="rtl"
                      />
                      <p className="text-xs text-muted-foreground mt-1">
                        يُضاف في نهاية الردود المرسلة عبر البوت
                      </p>
                    </div>

                    <Toggle
                      checked={form.enableQuickReplies}
                      onChange={(v) => setForm({ ...form, enableQuickReplies: v })}
                      label="تفعيل الردود السريعة"
                      description="إظهار أزرار ردود جاهزة للاستخدام السريع"
                    />
                  </div>
                </div>

                {/* Forward Log */}
                <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50 flex items-center gap-2">
                    <History className="w-5 h-5 text-indigo-500" />
                    <h3 className="font-medium">سجل الرسائل المُوجّهة</h3>
                    <span className="text-xs text-muted-foreground">آخر {logs.length} رسالة</span>
                  </div>
                  <div className="max-h-[400px] overflow-y-auto">
                    {logs.length === 0 ? (
                      <div className="p-8 text-center text-muted-foreground">
                        <History className="w-12 h-12 mx-auto mb-3 opacity-50" />
                        <p>لا توجد رسائل مُوجّهة بعد</p>
                      </div>
                    ) : (
                      <div className="divide-y divide-border/50">
                        {logs.map((log: any) => (
                          <div key={log.id} className="p-4 hover:bg-black/10">
                            <div className="flex items-start justify-between">
                              <div className="flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-medium">{log.senderName || "غير معروف"}</span>
                                  <span className="text-xs text-muted-foreground">{log.senderPhone}</span>
                                </div>
                                <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
                                  {log.messageContent}
                                </p>
                                {log.matchedKeyword && (
                                  <span className="inline-block mt-2 px-2 py-0.5 bg-purple-500/20 text-purple-400 rounded text-xs">
                                    {log.matchedKeyword}
                                  </span>
                                )}
                              </div>
                              <span className={`px-2 py-1 rounded text-xs ${
                                log.status === "sent" 
                                  ? "bg-green-500/20 text-green-400" 
                                  : "bg-red-500/20 text-red-400"
                              }`}>
                                {log.status === "sent" ? "تم الإرسال" : "فشل"}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === "reports" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Daily Reports */}
                <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50 flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-blue-500" />
                    <h3 className="font-medium">التقارير اليومية</h3>
                  </div>
                  <div className="p-4 space-y-4">
                    <Toggle
                      checked={form.dailyReportEnabled}
                      onChange={(v) => setForm({ ...form, dailyReportEnabled: v })}
                      label="تفعيل التقرير اليومي"
                      description="إرسال تقرير تلقائي يومياً"
                    />

                    <div>
                      <label className="block text-sm font-medium mb-2">وقت إرسال التقرير</label>
                      <input
                        type="time"
                        value={form.dailyReportTime || "09:00"}
                        onChange={(e) => setForm({ ...form, dailyReportTime: e.target.value })}
                        className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none"
                        dir="ltr"
                      />
                      <p className="text-xs text-muted-foreground mt-1">
                        الوقت بتوقيت السيرفر
                      </p>
                    </div>
                  </div>
                </div>

                {/* Weekly Reports */}
                <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50 flex items-center gap-2">
                    <TrendingUp className="w-5 h-5 text-green-500" />
                    <h3 className="font-medium">التقارير الأسبوعية</h3>
                  </div>
                  <div className="p-4 space-y-4">
                    <Toggle
                      checked={form.weeklyReportEnabled}
                      onChange={(v) => setForm({ ...form, weeklyReportEnabled: v })}
                      label="تفعيل التقرير الأسبوعي"
                      description="إرسال تقرير تحليلي كل أسبوع"
                    />

                    <div className="p-3 bg-green-500/10 border border-green-500/20 rounded-lg">
                      <p className="text-sm text-muted-foreground">
                        يتم إرسال التقرير الأسبوعي كل يوم سبت في الساعة 10:00 صباحاً
                      </p>
                    </div>
                  </div>
                </div>

                {/* Analytics */}
                <div className="lg:col-span-2 bg-card rounded-2xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50 flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-purple-500" />
                    <h3 className="font-medium">الإحصائيات والتحليلات</h3>
                  </div>
                  <div className="p-4 space-y-4">
                    <Toggle
                      checked={form.enableAnalytics}
                      onChange={(v) => setForm({ ...form, enableAnalytics: v })}
                      label="تفعيل التحليلات المتقدمة"
                      description="جمع وعرض إحصائيات تفصيلية عن الأداء"
                    />

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                      {[
                        { label: "عدد الرسائل", value: "تحليل يومي/أسبوعي/شهري" },
                        { label: "أوقات الذروة", value: "معرفة الأوقات الأكثر نشاطاً" },
                        { label: "معدل الاستجابة", value: "متوسط وقت الرد على العملاء" },
                        { label: "الكلمات الشائعة", value: "أكثر الكلمات استخداماً" },
                        { label: "تحليل المشاعر", value: "تحليل مشاعر المحادثات" },
                        { label: "معدل النجاح", value: "نسبة الرسائل الناجحة/الفاشلة" },
                      ].map((item, index) => (
                        <div key={index} className="p-3 bg-purple-500/10 rounded-lg border border-purple-500/20">
                          <p className="font-medium text-sm">{item.label}</p>
                          <p className="text-xs text-muted-foreground mt-1">{item.value}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "permissions" && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Control Permissions */}
                <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50 flex items-center gap-2">
                    <Shield className="w-5 h-5 text-red-500" />
                    <h3 className="font-medium">صلاحيات التحكم</h3>
                  </div>
                  <div className="p-4 space-y-4">
                    <Toggle
                      checked={form.enableInlineKeyboards}
                      onChange={(v) => setForm({ ...form, enableInlineKeyboards: v })}
                      label="الأزرار التفاعلية"
                      description="تفعيل Inline Keyboards في البوت"
                    />

                    <Toggle
                      checked={form.allowSendToWhatsapp}
                      onChange={(v) => setForm({ ...form, allowSendToWhatsapp: v })}
                      label="إرسال رسائل واتساب"
                      description="السماح بإرسال رسائل لواتساب من البوت"
                    />

                    <Toggle
                      checked={form.allowContactManagement}
                      onChange={(v) => setForm({ ...form, allowContactManagement: v })}
                      label="إدارة جهات الاتصال"
                      description="حظر/إلغاء حظر/إضافة VIP من البوت"
                    />

                    <Toggle
                      checked={form.allowBroadcast}
                      onChange={(v) => setForm({ ...form, allowBroadcast: v })}
                      label="البث الجماعي"
                      description="السماح بإرسال رسائل جماعية"
                    />
                  </div>
                </div>

                {/* Security Notice */}
                <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50 flex items-center gap-2">
                    <AlertCircle className="w-5 h-5 text-yellow-500" />
                    <h3 className="font-medium">ملاحظات الأمان</h3>
                  </div>
                  <div className="p-4 space-y-3 text-sm text-muted-foreground">
                    <div className="flex items-start gap-2">
                      <Shield className="w-4 h-4 text-yellow-400 flex-shrink-0 mt-0.5" />
                      <p>يُنصح بتفعيل فقط الصلاحيات التي تحتاجها فعلياً</p>
                    </div>
                    <div className="flex items-start gap-2">
                      <Shield className="w-4 h-4 text-yellow-400 flex-shrink-0 mt-0.5" />
                      <p>تأكد من إضافة معرفات المشرفين الموثوقين فقط</p>
                    </div>
                    <div className="flex items-start gap-2">
                      <Shield className="w-4 h-4 text-yellow-400 flex-shrink-0 mt-0.5" />
                      <p>احفظ توكن البوت بشكل آمن ولا تشاركه مع أحد</p>
                    </div>
                    <div className="flex items-start gap-2">
                      <Shield className="w-4 h-4 text-yellow-400 flex-shrink-0 mt-0.5" />
                      <p>يمكنك إلغاء توكن البوت من @BotFather إذا تم اختراقه</p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {activeTab === "advanced" && (
              <div className="space-y-6">
                {/* Advanced Settings */}
                <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50 flex items-center gap-2">
                    <Settings className="w-5 h-5 text-gray-500" />
                    <h3 className="font-medium">إعدادات متقدمة</h3>
                  </div>
                  <div className="p-4 space-y-4">
                    <div className="p-4 bg-blue-500/10 border border-blue-500/20 rounded-xl">
                      <h4 className="font-medium text-blue-400 mb-2">📊 الإحصائيات المتاحة</h4>
                      <div className="grid grid-cols-2 gap-3">
                        <div className="p-3 bg-blue-500/10 rounded-lg">
                          <p className="text-xs text-muted-foreground mb-1">رسائل اليوم</p>
                          <p className="text-xl font-bold text-blue-400">{stats?.messagesToday || 0}</p>
                        </div>
                        <div className="p-3 bg-blue-500/10 rounded-lg">
                          <p className="text-xs text-muted-foreground mb-1">إجمالي الرسائل</p>
                          <p className="text-xl font-bold text-blue-400">{stats?.messagesTotal || 0}</p>
                        </div>
                        <div className="p-3 bg-blue-500/10 rounded-lg">
                          <p className="text-xs text-muted-foreground mb-1">الأوامر المستخدمة</p>
                          <p className="text-xl font-bold text-blue-400">{stats?.commandsUsed || 0}</p>
                        </div>
                        <div className="p-3 bg-blue-500/10 rounded-lg">
                          <p className="text-xs text-muted-foreground mb-1">معدل النجاح</p>
                          <p className="text-xl font-bold text-blue-400">{stats?.successRate || 0}%</p>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 bg-green-500/10 border border-green-500/20 rounded-xl">
                      <h4 className="font-medium text-green-400 mb-2">✨ الميزات القادمة</h4>
                      <ul className="space-y-1 text-sm text-muted-foreground">
                        <li>• تكامل مع أنظمة CRM خارجية</li>
                        <li>• Webhooks لإرسال التنبيهات لأنظمة أخرى</li>
                        <li>• تسجيلات صوتية (Voice Messages)</li>
                        <li>• إرسال الصور والملفات</li>
                        <li>• استطلاعات رأي (Polls) للعملاء</li>
                        <li>• Macros وسيناريوهات مخصصة</li>
                      </ul>
                    </div>
                  </div>
                </div>

                {/* Bot Information */}
                <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                  <div className="p-4 border-b border-border/50 flex items-center gap-2">
                    <FileText className="w-5 h-5 text-indigo-500" />
                    <h3 className="font-medium">معلومات النظام</h3>
                  </div>
                  <div className="p-4 grid grid-cols-2 gap-4">
                    <div className="p-3 bg-black/20 rounded-lg">
                      <p className="text-xs text-muted-foreground mb-1">إصدار البوت</p>
                      <p className="font-medium">v2.0.0</p>
                    </div>
                    <div className="p-3 bg-black/20 rounded-lg">
                      <p className="text-xs text-muted-foreground mb-1">آخر تحديث</p>
                      <p className="font-medium">2026-03-07</p>
                    </div>
                    <div className="p-3 bg-black/20 rounded-lg">
                      <p className="text-xs text-muted-foreground mb-1">الأوامر المتاحة</p>
                      <p className="font-medium">18 أمر</p>
                    </div>
                    <div className="p-3 bg-black/20 rounded-lg">
                      <p className="text-xs text-muted-foreground mb-1">الميزات التفاعلية</p>
                      <p className="font-medium">{form.enableInlineKeyboards ? "مفعّلة" : "معطّلة"}</p>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
    </Layout>
  );
}
