/**
 * Telegram Bot Settings Page - Enhanced Version 🚀
 * إعدادات بوت تلجرام - النسخة المحسّنة
 */

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { 
  Send, Key, User, MessageCircle, Shield, Save, 
  ToggleLeft, ToggleRight, TestTube, RefreshCw, CheckCircle,
  XCircle, AlertCircle, History, Webhook, Forward, Settings,
  Bell, Clock, Zap, BarChart3, Users, Radio, FileText,
  MessageSquare, Mail, TrendingUp, Calendar, Target, Bot,
  Download, Upload, Copy, ExternalLink, Activity, Loader2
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

interface BotConnectionStatus {
  isConnected: boolean;
  botInfo?: {
    id: number;
    username: string;
    first_name: string;
  };
  error?: string;
}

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
      if (!res.ok) return { messagesToday: 0, messagesTotal: 0, commandsUsed: 0, lastActive: null, successRate: 0 };
      return res.json();
    },
    refetchInterval: 30000,
  });
}

// ========================
// Components
// ========================

/**
 * Toggle Switch Component
 */
function Toggle({ checked, onChange, label, description }: { 
  checked: boolean; 
  onChange: (v: boolean) => void; 
  label: string; 
  description?: string 
}) {
  return (
    <label className="flex items-center justify-between p-4 bg-black/20 rounded-xl border border-white/5 hover:border-white/10 transition-colors cursor-pointer group">
      <div className="flex-1">
        <span className={`font-medium transition-colors ${checked ? 'text-primary' : 'text-foreground'}`}>
          {label}
        </span>
        {description && (
          <p className="text-sm text-muted-foreground mt-0.5">{description}</p>
        )}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative w-12 h-6 rounded-full transition-all ${
          checked ? 'bg-primary' : 'bg-gray-600'
        } group-hover:scale-105`}
      >
        <motion.span 
          animate={{ x: checked ? 24 : 2 }}
          transition={{ type: "spring", stiffness: 500, damping: 30 }}
          className="absolute top-1 w-4 h-4 rounded-full bg-white shadow-lg"
        />
      </button>
    </label>
  );
}

/**
 * Live Stats Component - Fixed Dynamic Colors
 */
function LiveStats({ isActive }: { isActive: boolean }) {
  const { data: stats, isLoading } = useTelegramStats();
  
  const statCards = [
    { 
      label: "رسائل اليوم", 
      value: stats?.messagesToday || 0, 
      icon: MessageCircle, 
      bgClass: "bg-blue-500/10",
      borderClass: "border-blue-500/20",
      iconClass: "text-blue-400",
      valueClass: "text-blue-400"
    },
    { 
      label: "إجمالي الرسائل", 
      value: stats?.messagesTotal || 0, 
      icon: TrendingUp, 
      bgClass: "bg-green-500/10",
      borderClass: "border-green-500/20",
      iconClass: "text-green-400",
      valueClass: "text-green-400"
    },
    { 
      label: "الأوامر المستخدمة", 
      value: stats?.commandsUsed || 0, 
      icon: Zap, 
      bgClass: "bg-purple-500/10",
      borderClass: "border-purple-500/20",
      iconClass: "text-purple-400",
      valueClass: "text-purple-400"
    },
    { 
      label: "معدل النجاح", 
      value: `${stats?.successRate || 0}%`, 
      icon: Radio, 
      bgClass: isActive ? "bg-green-500/10" : "bg-red-500/10",
      borderClass: isActive ? "border-green-500/20" : "border-red-500/20",
      iconClass: isActive ? "text-green-400" : "text-red-400",
      valueClass: isActive ? "text-green-400" : "text-red-400"
    },
  ];

  if (isLoading) {
    return (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="animate-pulse">
            <div className="h-24 bg-card/50 rounded-xl border border-border/30" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {statCards.map((stat, index) => (
        <motion.div
          key={stat.label}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: index * 0.1 }}
          className={`p-4 rounded-xl ${stat.bgClass} border ${stat.borderClass} hover:scale-105 transition-transform`}
        >
          <div className="flex items-center justify-between mb-2">
            <stat.icon className={`w-5 h-5 ${stat.iconClass}`} />
            <span className={`text-2xl font-bold ${stat.valueClass}`}>
              {typeof stat.value === 'number' ? stat.value.toLocaleString() : stat.value}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">{stat.label}</p>
        </motion.div>
      ))}
    </div>
  );
}

/**
 * Bot Connection Status Card
 */
function BotConnectionCard({ botToken, isActive }: { botToken: string | null; isActive: boolean }) {
  const [status, setStatus] = useState<BotConnectionStatus | null>(null);
  const [checking, setChecking] = useState(false);

  async function checkConnection() {
    if (!botToken) return;
    setChecking(true);
    try {
      const res = await fetch(`https://api.telegram.org/bot${botToken}/getMe`);
      const data = await res.json();
      if (data.ok) {
        setStatus({ isConnected: true, botInfo: data.result });
      } else {
        setStatus({ isConnected: false, error: data.description });
      }
    } catch (error) {
      setStatus({ isConnected: false, error: "فشل الاتصال بسيرفرات Telegram" });
    }
    setChecking(false);
  }

  useEffect(() => {
    if (botToken && isActive) {
      checkConnection();
    }
  }, [botToken, isActive]);

  if (!botToken) {
    return (
      <div className="p-4 bg-amber-500/10 border border-amber-500/20 rounded-xl flex items-start gap-3">
        <AlertCircle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
        <div>
          <p className="font-medium text-amber-400">لم يتم تكوين البوت بعد</p>
          <p className="text-sm text-muted-foreground mt-1">أدخل Bot Token للبدء</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`p-4 rounded-xl border flex items-start gap-3 ${
      status?.isConnected 
        ? "bg-green-500/10 border-green-500/20"
        : status?.error
        ? "bg-red-500/10 border-red-500/20"
        : "bg-blue-500/10 border-blue-500/20"
    }`}>
      {checking ? (
        <Loader2 className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5 animate-spin" />
      ) : status?.isConnected ? (
        <CheckCircle className="w-5 h-5 text-green-400 flex-shrink-0 mt-0.5" />
      ) : status?.error ? (
        <XCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
      ) : (
        <Activity className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
      )}
      
      <div className="flex-1">
        {checking ? (
          <>
            <p className="font-medium text-blue-400">جاري التحقق من الاتصال...</p>
            <p className="text-sm text-muted-foreground mt-1">الرجاء الانتظار</p>
          </>
        ) : status?.isConnected ? (
          <>
            <p className="font-medium text-green-400">✓ البوت متصل بنجاح</p>
            <p className="text-sm text-muted-foreground mt-1">
              @{status.botInfo?.username} • {status.botInfo?.first_name}
            </p>
          </>
        ) : status?.error ? (
          <>
            <p className="font-medium text-red-400">فشل الاتصال</p>
            <p className="text-sm text-muted-foreground mt-1">{status.error}</p>
          </>
        ) : (
          <>
            <p className="font-medium">احفظ الإعدادات للتحقق من الاتصال</p>
            <p className="text-sm text-muted-foreground mt-1">قم بحفظ التوكن أولاً</p>
          </>
        )}
      </div>

      <button
        onClick={checkConnection}
        disabled={checking}
        className="p-2 hover:bg-white/5 rounded-lg transition-colors disabled:opacity-50"
      >
        <RefreshCw className={`w-4 h-4 ${checking ? 'animate-spin' : ''}`} />
      </button>
    </div>
  );
}

/**
 * Recent Activity Component
 */
function RecentActivity() {
  const { data: logs = [], isLoading } = useTelegramLogs();

  if (isLoading) {
    return (
      <div className="bg-card rounded-2xl border border-border/50 p-6">
        <div className="animate-pulse space-y-3">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-16 bg-white/5 rounded-lg" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
      <div className="p-4 border-b border-border/50 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <History className="w-5 h-5 text-blue-500" />
          <h3 className="font-medium">آخر النشاطات</h3>
        </div>
        <span className="text-xs text-muted-foreground">{logs.length} رسالة</span>
      </div>
      <div className="divide-y divide-border/30">
        {logs.slice(0, 5).map((log: any, index: number) => (
          <motion.div
            key={log.id}
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: index * 0.05 }}
            className="p-4 hover:bg-white/5 transition-colors"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-sm font-medium text-primary truncate">
                    {log.senderName || log.senderPhone}
                  </span>
                  <span className={`text-xs px-2 py-0.5 rounded-full ${
                    log.status === 'sent' 
                      ? 'bg-green-500/20 text-green-400' 
                      : 'bg-red-500/20 text-red-400'
                  }`}>
                    {log.status === 'sent' ? 'تم الإرسال' : 'فشل'}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground line-clamp-2">
                  {log.messageContent}
                </p>
                {log.matchedKeyword && (
                  <p className="text-xs text-purple-400 mt-1">
                    🔑 {log.matchedKeyword}
                  </p>
                )}
              </div>
              <span className="text-xs text-muted-foreground whitespace-nowrap">
                {new Date(log.createdAt).toLocaleTimeString('ar')}
              </span>
            </div>
          </motion.div>
        ))}
        {logs.length === 0 && (
          <div className="p-8 text-center">
            <History className="w-12 h-12 mx-auto mb-2 opacity-30" />
            <p className="text-sm text-muted-foreground">لا توجد نشاطات حديثة</p>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Token Validator
 */
function validateBotToken(token: string): { isValid: boolean; error?: string } {
  if (!token) return { isValid: false, error: "التوكن مطلوب" };
  
  // Telegram bot token format: 1234567890:ABCdefGHIjklMNOpqrsTUVwxyz
  const pattern = /^\d{8,10}:[A-Za-z0-9_-]{35}$/;
  
  if (!pattern.test(token)) {
    return { 
      isValid: false, 
      error: "صيغة التوكن غير صحيحة. الصيغة: 1234567890:ABCdefGHIjklMNOpqrsTUVwxyz" 
    };
  }
  
  return { isValid: true };
}

/**
 * Export Settings Function
 */
function exportSettings(config: TelegramForm) {
  const { id, createdAt, updatedAt, ...exportData } = config as any;
  const dataStr = JSON.stringify(exportData, null, 2);
  const dataBlob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(dataBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `telegram-settings-${new Date().toISOString().split('T')[0]}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Import Settings Function
 */
function importSettings(onImport: (config: Partial<TelegramForm>) => void) {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json';
  input.onchange = (e) => {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const config = JSON.parse(ev.target?.result as string);
        onImport(config);
      } catch (error) {
        alert('فشل في قراءة الملف. تأكد من صحة ملف الإعدادات.');
      }
    };
    reader.readAsText(file);
  };
  input.click();
}

// ========================
// Main Component
// ========================
export default function TelegramSettingsEnhanced() {
  const { data: config, isLoading } = useTelegramConfig();
  const { data: stats } = useTelegramStats();
  const updateConfig = useUpdateTelegramConfig();
  const testConnection = useTestTelegram();
  const isMobile = useIsMobile();
  
  const [form, setForm] = useState<TelegramForm | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>("basic");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [testResult, setTestResult] = useState<{ success: boolean; message?: string; error?: string } | null>(null);
  const [tokenValidation, setTokenValidation] = useState<{ isValid: boolean; error?: string } | null>(null);

  useEffect(() => {
    if (config) {
      setForm(config);
      if (config.botToken) {
        setTokenValidation(validateBotToken(config.botToken));
      }
    }
  }, [config]);

  async function handleSave() {
    if (!form) return;
    
    // Validate token
    if (form.botToken) {
      const validation = validateBotToken(form.botToken);
      if (!validation.isValid) {
        alert(validation.error);
        return;
      }
    }
    
    setSaveStatus("saving");
    try {
      const { id, createdAt, updatedAt, ...updateData } = form as any;
      await updateConfig.mutateAsync(updateData);
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2000);
    } catch (error) {
      setSaveStatus("idle");
      alert("فشل في حفظ الإعدادات");
    }
  }

  async function handleTest() {
    setTestResult(null);
    try {
      const result = await testConnection.mutateAsync();
      setTestResult(result);
    } catch (error) {
      setTestResult({ success: false, error: "فشل الاتصال بالسرفر" });
    }
  }

  function handleTokenChange(token: string) {
    setForm({ ...form!, botToken: token });
    if (token) {
      setTokenValidation(validateBotToken(token));
    } else {
      setTokenValidation(null);
    }
  }

  if (isLoading || !form) {
    return (
      <Layout>
        <div className="flex flex-col items-center justify-center h-64 gap-4">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <p className="text-muted-foreground">جاري تحميل الإعدادات...</p>
        </div>
      </Layout>
    );
  }

  const tabs = [
    { id: "basic" as TabId, label: "الأساسيات", icon: Key },
    { id: "commands" as TabId, label: "الأوامر", icon: Zap },
    { id: "messages" as TabId, label: "الرسائل", icon: MessageCircle },
    { id: "advanced" as TabId, label: "متقدم", icon: Settings },
  ];

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <header className="flex items-center justify-between flex-wrap gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-500/30 flex items-center justify-center">
                <Send className="w-5 h-5 text-blue-400" />
              </div>
              إعدادات بوت WMNBot 🚀
            </h1>
            <p className="text-muted-foreground mt-1">
              تحكم كامل في النظام عبر بوت تلجرام مع أوامر تفاعلية
            </p>
          </div>
          
          <div className="flex items-center gap-2">
            <button
              onClick={() => exportSettings(form)}
              className="px-4 py-2.5 rounded-xl flex items-center gap-2 font-medium transition-all bg-card border border-border hover:bg-card/80"
            >
              <Download className="w-4 h-4" />
              {!isMobile && "تصدير"}
            </button>
            
            <button
              onClick={() => importSettings((imported) => setForm({ ...form, ...imported }))}
              className="px-4 py-2.5 rounded-xl flex items-center gap-2 font-medium transition-all bg-card border border-border hover:bg-card/80"
            >
              <Upload className="w-4 h-4" />
              {!isMobile && "استيراد"}
            </button>
            
            <button
              onClick={handleSave}
              disabled={updateConfig.isPending || saveStatus === "saving"}
              className={`px-6 py-2.5 rounded-xl flex items-center gap-2 font-medium transition-all ${
                saveStatus === "saved" 
                  ? "bg-green-600 text-white" 
                  : "bg-primary text-primary-foreground hover:bg-primary/90"
              }`}
            >
              {saveStatus === "saving" ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : saveStatus === "saved" ? (
                <CheckCircle className="w-4 h-4" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {saveStatus === "saving" ? "جاري الحفظ..." : saveStatus === "saved" ? "تم!" : "حفظ"}
            </button>
          </div>
        </header>

        {/* Status Banner */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className={`p-6 rounded-2xl border ${
            form.isActive 
              ? 'bg-blue-500/10 border-blue-500/30' 
              : 'bg-gray-500/10 border-gray-500/30'
          }`}
        >
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-4">
              {form.isActive ? (
                <div className="relative">
                  <Bot className="w-10 h-10 text-blue-500" />
                  <span className="absolute -top-1 -right-1 w-3 h-3 bg-green-500 rounded-full border-2 border-background animate-pulse" />
                </div>
              ) : (
                <Bot className="w-10 h-10 text-gray-500" />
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
            <div className="flex items-center gap-2">
              <button
                onClick={handleTest}
                disabled={testConnection.isPending || !form.botToken}
                className="px-4 py-2.5 rounded-xl flex items-center gap-2 font-medium transition-colors bg-card border border-border hover:bg-card/80 disabled:opacity-50"
              >
                {testConnection.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <TestTube className="w-4 h-4" />
                )}
                اختبار
              </button>
              <button
                onClick={() => setForm({ ...form, isActive: !form.isActive })}
                className={`px-6 py-3 rounded-xl font-medium transition-colors ${
                  form.isActive 
                    ? "bg-red-500/20 text-red-400 hover:bg-red-500/30" 
                    : "bg-blue-500 text-white hover:bg-blue-600"
                }`}
              >
                {form.isActive ? "إيقاف" : "تفعيل"}
              </button>
            </div>
          </div>

          {/* Test Result */}
          <AnimatePresence>
            {testResult && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="mt-4"
              >
                <div className={`p-4 rounded-xl border flex items-start gap-3 ${
                  testResult.success 
                    ? "bg-green-500/10 border-green-500/20" 
                    : "bg-red-500/10 border-red-500/20"
                }`}>
                  {testResult.success ? (
                    <CheckCircle className="w-5 h-5 text-green-400 flex-shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className={`font-medium ${testResult.success ? 'text-green-400' : 'text-red-400'}`}>
                      {testResult.success ? "نجح الاختبار!" : "فشل الاختبار"}
                    </p>
                    <p className="text-sm text-muted-foreground mt-1">
                      {testResult.message || testResult.error}
                    </p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* Bot Connection Status */}
        <BotConnectionCard botToken={form.botToken} isActive={form.isActive} />

        {/* Live Stats */}
        <LiveStats isActive={form.isActive} />

        {/* Grid Layout for Content */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content - 2/3 */}
          <div className="lg:col-span-2 space-y-6">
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
                  <div className="space-y-6">
                    {/* Bot Configuration */}
                    <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                      <div className="p-4 border-b border-border/50 flex items-center gap-2">
                        <Key className="w-5 h-5 text-yellow-500" />
                        <h3 className="font-medium">معلومات البوت</h3>
                      </div>
                      <div className="p-4 space-y-4">
                        <div>
                          <label className="block text-sm font-medium mb-2">
                            توكن البوت (Bot Token) *
                          </label>
                          <input
                            type="password"
                            value={form.botToken || ""}
                            onChange={(e) => handleTokenChange(e.target.value)}
                            placeholder="1234567890:ABCdefGHIjklMNOpqrsTUVwxyz"
                            className={`w-full px-4 py-3 bg-black/20 rounded-xl border ${
                              tokenValidation?.isValid === false 
                                ? "border-red-500/50" 
                                : "border-white/10"
                            } focus:border-primary focus:outline-none`}
                            dir="ltr"
                          />
                          {tokenValidation?.error && (
                            <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" />
                              {tokenValidation.error}
                            </p>
                          )}
                          {tokenValidation?.isValid && (
                            <p className="text-xs text-green-400 mt-1 flex items-center gap-1">
                              <CheckCircle className="w-3 h-3" />
                              التوكن صحيح
                            </p>
                          )}
                          <p className="text-xs text-muted-foreground mt-1">
                            احصل على التوكن من{" "}
                            <a 
                              href="https://t.me/BotFather" 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-primary hover:underline inline-flex items-center gap-1"
                            >
                              @BotFather
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </p>
                        </div>

                        <div>
                          <label className="block text-sm font-medium mb-2">
                            معرف المشرف الأساسي (Admin Chat ID) *
                          </label>
                          <input
                            type="text"
                            value={form.adminChatId || ""}
                            onChange={(e) => setForm({ ...form, adminChatId: e.target.value })}
                            placeholder="123456789"
                            className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none"
                            dir="ltr"
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            أرسل /start للبوت{" "}
                            <a 
                              href="https://t.me/userinfobot" 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-primary hover:underline inline-flex items-center gap-1"
                            >
                              @userinfobot
                              <ExternalLink className="w-3 h-3" />
                            </a>
                            {" "}للحصول على معرفك
                          </p>
                        </div>

                        <div>
                          <label className="block text-sm font-medium mb-2">
                            مشرفين إضافيين (اختياري)
                          </label>
                          <textarea
                            value={form.adminChatIds || ""}
                            onChange={(e) => setForm({ ...form, adminChatIds: e.target.value })}
                            placeholder="123456789, 987654321, 555666777"
                            className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none min-h-[80px]"
                            dir="ltr"
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            افصل بين المعرفات بفاصلة (,)
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Notifications */}
                    <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                      <div className="p-4 border-b border-border/50 flex items-center gap-2">
                        <Bell className="w-5 h-5 text-blue-500" />
                        <h3 className="font-medium">الإشعارات</h3>
                      </div>
                      <div className="p-4 space-y-3">
                        <Toggle
                          checked={form.notifyOnNewMessage}
                          onChange={(v) => setForm({ ...form, notifyOnNewMessage: v })}
                          label="إشعار الرسائل الجديدة"
                          description="إشعار عند استقبال رسالة جديدة"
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
                      <div className="p-4 space-y-3">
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
                          <label className="block text-sm font-medium mb-2">
                            الكلمات المفتاحية
                          </label>
                          <input
                            type="text"
                            value={form.forwardKeywords || ""}
                            onChange={(e) => setForm({ ...form, forwardKeywords: e.target.value })}
                            placeholder="تحويل, حوالة, دفع, اشتراك"
                            className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none"
                            dir="rtl"
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            افصل بين الكلمات بفاصلة (,)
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
                      <div className="p-4 border-b border-border/50 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Zap className="w-5 h-5 text-yellow-500" />
                          <h3 className="font-medium">الأوامر المتاحة</h3>
                        </div>
                        <span className="text-xs bg-primary/20 text-primary px-3 py-1 rounded-full">
                          14+ أمر
                        </span>
                      </div>
                      <div className="p-4">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {[
                            { cmd: "/start", desc: "عرض القائمة الرئيسية مع Reply Keyboard", emoji: "🏠" },
                            { cmd: "/dashboard", desc: "لوحة تحكم تفاعلية", emoji: "📊" },
                            { cmd: "/status", desc: "حالة النظام (WhatsApp + Database)", emoji: "💡" },
                            { cmd: "/stats", desc: "إحصائيات اليوم والأسبوع", emoji: "📈" },
                            { cmd: "/contacts", desc: "عرض وإدارة جهات الاتصال", emoji: "👥" },
                            { cmd: "/reply", desc: "إرسال رسالة WhatsApp تفاعلي", emoji: "💬" },
                            { cmd: "/broadcast", desc: "بث رسالة للجميع", emoji: "📢" },
                            { cmd: "/block", desc: "حظر مستخدم", emoji: "🚫" },
                            { cmd: "/unblock", desc: "إلغاء حظر", emoji: "✅" },
                            { cmd: "/logs", desc: "آخر الرسائل", emoji: "📋" },
                            { cmd: "/templates", desc: "القوالب المحفوظة", emoji: "📄" },
                            { cmd: "/analytics", desc: "تحليلات متقدمة", emoji: "📊" },
                            { cmd: "/settings", desc: "إعدادات النظام", emoji: "⚙️" },
                            { cmd: "/help", desc: "عرض جميع الأوامر", emoji: "❓" },
                          ].map((item, index) => (
                            <motion.div
                              key={index}
                              initial={{ opacity: 0, scale: 0.95 }}
                              animate={{ opacity: 1, scale: 1 }}
                              transition={{ delay: index * 0.03 }}
                              className="p-4 bg-black/20 rounded-xl border border-white/5 hover:border-primary/30 transition-all group"
                            >
                              <div className="flex items-start gap-3">
                                <span className="text-2xl flex-shrink-0 group-hover:scale-110 transition-transform">
                                  {item.emoji}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <code className="text-primary font-mono text-sm">
                                    {item.cmd}
                                  </code>
                                  <p className="text-xs text-muted-foreground mt-1">
                                    {item.desc}
                                  </p>
                                </div>
                                <button
                                  onClick={() => {
                                    navigator.clipboard.writeText(item.cmd);
                                  }}
                                  className="p-1.5 hover:bg-white/5 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                                  title="نسخ"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </motion.div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Interactive Features */}
                    <div className="bg-gradient-to-br from-blue-500/10 to-purple-500/10 border border-blue-500/20 rounded-2xl p-6">
                      <div className="flex items-start gap-3">
                        <Zap className="w-6 h-6 text-blue-400 flex-shrink-0 mt-1" />
                        <div>
                          <h3 className="font-medium text-blue-400 mb-3">
                            ✨ ميزات تفاعلية بالأزرار (Reply Keyboard)
                          </h3>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div className="p-3 bg-white/5 rounded-lg">
                              <p className="text-sm font-medium mb-1">📊 لوحة التحكم</p>
                              <p className="text-xs text-muted-foreground">
                                إحصائيات • رسائل • جهات اتصال
                              </p>
                            </div>
                            <div className="p-3 bg-white/5 rounded-lg">
                              <p className="text-sm font-medium mb-1">📨 الرسائل</p>
                              <p className="text-xs text-muted-foreground">
                                رسالة جديدة • بث • قوالب
                              </p>
                            </div>
                            <div className="p-3 bg-white/5 rounded-lg">
                              <p className="text-sm font-medium mb-1">⚙️ الإعدادات</p>
                              <p className="text-xs text-muted-foreground">
                                WhatsApp • البوت • الأمان
                              </p>
                            </div>
                            <div className="p-3 bg-white/5 rounded-lg">
                              <p className="text-sm font-medium mb-1">🔄 تفاعلي</p>
                              <p className="text-xs text-muted-foreground">
                                خطوة بخطوة • تأكيد • إلغاء
                              </p>
                            </div>
                          </div>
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
                          <label className="block text-sm font-medium mb-2">
                            رسالة الترحيب
                          </label>
                          <textarea
                            value={form.customWelcomeMessage || ""}
                            onChange={(e) => setForm({ ...form, customWelcomeMessage: e.target.value })}
                            placeholder="🎉 مرحباً بك في WMNBot!&#10;&#10;أنا بوت إدارة احترافي. استخدم الأزرار أدناه أو /help للمساعدة."
                            className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none min-h-[120px] font-mono text-sm"
                            dir="rtl"
                          />
                          <p className="text-xs text-muted-foreground mt-1">
                            الرسالة التي تظهر عند إرسال /start للبوت
                          </p>
                        </div>

                        <div>
                          <label className="block text-sm font-medium mb-2">
                            التوقيع
                          </label>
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
                          description="إمكانية إنشاء ردود جاهزة"
                        />

                        <Toggle
                          checked={form.enableInlineKeyboards}
                          onChange={(v) => setForm({ ...form, enableInlineKeyboards: v })}
                          label="تفعيل الأزرار التفاعلية"
                          description="استخدام Reply Keyboard في البوت"
                        />
                      </div>
                    </div>

                    {/* Reports */}
                    <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                      <div className="p-4 border-b border-border/50 flex items-center gap-2">
                        <BarChart3 className="w-5 h-5 text-green-500" />
                        <h3 className="font-medium">التقارير التلقائية</h3>
                      </div>
                      <div className="p-4 space-y-4">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-medium">تقرير يومي</p>
                            <p className="text-sm text-muted-foreground">
                              إرسال ملخص يومي للنشاطات
                            </p>
                          </div>
                          <Toggle
                            checked={form.dailyReportEnabled}
                            onChange={(v) => setForm({ ...form, dailyReportEnabled: v })}
                            label=""
                          />
                        </div>

                        {form.dailyReportEnabled && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                          >
                            <label className="block text-sm font-medium mb-2">
                              وقت التقرير اليومي
                            </label>
                            <input
                              type="time"
                              value={form.dailyReportTime || "09:00"}
                              onChange={(e) => setForm({ ...form, dailyReportTime: e.target.value })}
                              className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none"
                            />
                          </motion.div>
                        )}

                        <div className="flex items-center justify-between">
                          <div>
                            <p className="font-medium">تقرير أسبوعي</p>
                            <p className="text-sm text-muted-foreground">
                              ملخص أسبوعي كل يوم أحد
                            </p>
                          </div>
                          <Toggle
                            checked={form.weeklyReportEnabled}
                            onChange={(v) => setForm({ ...form, weeklyReportEnabled: v })}
                            label=""
                          />
                        </div>

                        <Toggle
                          checked={form.enableAnalytics}
                          onChange={(v) => setForm({ ...form, enableAnalytics: v })}
                          label="تفعيل التحليلات"
                          description="جمع إحصائيات تفصيلية عن الاستخدام"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === "advanced" && (
                  <div className="space-y-6">
                    {/* Permissions */}
                    <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                      <div className="p-4 border-b border-border/50 flex items-center gap-2">
                        <Shield className="w-5 h-5 text-red-500" />
                        <h3 className="font-medium">الصلاحيات</h3>
                      </div>
                      <div className="p-4 space-y-3">
                        <Toggle
                          checked={form.allowSendToWhatsapp}
                          onChange={(v) => setForm({ ...form, allowSendToWhatsapp: v })}
                          label="السماح بإرسال رسائل WhatsApp"
                          description="إمكانية إرسال رسائل للعملاء عبر البوت"
                        />
                        <Toggle
                          checked={form.allowContactManagement}
                          onChange={(v) => setForm({ ...form, allowContactManagement: v })}
                          label="السماح بإدارة جهات الاتصال"
                          description="حظر/إلغاء حظر/تحرير جهات الاتصال"
                        />
                        <Toggle
                          checked={form.allowBroadcast}
                          onChange={(v) => setForm({ ...form, allowBroadcast: v })}
                          label="السماح بالبث الجماعي"
                          description="إرسال رسائل جماعية عبر البوت"
                        />
                      </div>
                    </div>

                    {/* System Info */}
                    <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                      <div className="p-4 border-b border-border/50 flex items-center gap-2">
                        <FileText className="w-5 h-5 text-indigo-500" />
                        <h3 className="font-medium">معلومات النظام</h3>
                      </div>
                      <div className="p-4 grid grid-cols-2 gap-4">
                        <div className="p-3 bg-black/20 rounded-lg">
                          <p className="text-xs text-muted-foreground mb-1">إصدار البوت</p>
                          <p className="font-medium">v2.5.0 Enhanced</p>
                        </div>
                        <div className="p-3 bg-black/20 rounded-lg">
                          <p className="text-xs text-muted-foreground mb-1">آخر تحديث</p>
                          <p className="font-medium">{new Date().toLocaleDateString('ar')}</p>
                        </div>
                        <div className="p-3 bg-black/20 rounded-lg">
                          <p className="text-xs text-muted-foreground mb-1">الأوامر المتاحة</p>
                          <p className="font-medium">14 أمر</p>
                        </div>
                        <div className="p-3 bg-black/20 rounded-lg">
                          <p className="text-xs text-muted-foreground mb-1">معدل النجاح</p>
                          <p className="font-medium">{stats?.successRate || 0}%</p>
                        </div>
                      </div>
                    </div>

                    {/* Advanced Stats */}
                    <div className="p-4 bg-gradient-to-br from-blue-500/10 to-purple-500/10 border border-blue-500/20 rounded-xl">
                      <h4 className="font-medium text-blue-400 mb-3 flex items-center gap-2">
                        <BarChart3 className="w-5 h-5" />
                        📊 الإحصائيات التفصيلية
                      </h4>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div className="p-3 bg-blue-500/10 rounded-lg">
                          <p className="text-xs text-muted-foreground mb-1">رسائل اليوم</p>
                          <p className="text-xl font-bold text-blue-400">
                            {stats?.messagesToday || 0}
                          </p>
                        </div>
                        <div className="p-3 bg-green-500/10 rounded-lg">
                          <p className="text-xs text-muted-foreground mb-1">إجمالي الرسائل</p>
                          <p className="text-xl font-bold text-green-400">
                            {stats?.messagesTotal || 0}
                          </p>
                        </div>
                        <div className="p-3 bg-purple-500/10 rounded-lg">
                          <p className="text-xs text-muted-foreground mb-1">الأوامر</p>
                          <p className="text-xl font-bold text-purple-400">
                            {stats?.commandsUsed || 0}
                          </p>
                        </div>
                        <div className="p-3 bg-yellow-500/10 rounded-lg">
                          <p className="text-xs text-muted-foreground mb-1">معدل النجاح</p>
                          <p className="text-xl font-bold text-yellow-400">
                            {stats?.successRate || 0}%
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Upcoming Features */}
                    <div className="p-4 bg-green-500/10 border border-green-500/20 rounded-xl">
                      <h4 className="font-medium text-green-400 mb-3 flex items-center gap-2">
                        <Zap className="w-5 h-5" />
                        ✨ الميزات القادمة
                      </h4>
                      <ul className="space-y-2 text-sm text-muted-foreground">
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                          تكامل مع أنظمة CRM خارجية
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                          Webhooks لإرسال التنبيهات
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                          دعم الرسائل الصوتية
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                          إرسال الصور والملفات
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                          استطلاعات رأي تفاعلية
                        </li>
                        <li className="flex items-center gap-2">
                          <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
                          Macros وسيناريوهات مخصصة
                        </li>
                      </ul>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Sidebar - 1/3 */}
          <div className="space-y-6">
            {/* Recent Activity */}
            <RecentActivity />

            {/* Quick Actions */}
            <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
              <div className="p-4 border-b border-border/50">
                <h3 className="font-medium">إجراءات سريعة</h3>
              </div>
              <div className="p-4 space-y-2">
                <a
                  href={form.botToken ? `https://t.me/${form.botToken.split(':')[0]}` : '#'}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-3 bg-blue-500/10 hover:bg-blue-500/20 rounded-xl transition-colors border border-blue-500/20"
                >
                  <span className="text-sm font-medium">فتح البوت في Telegram</span>
                  <ExternalLink className="w-4 h-4 text-blue-400" />
                </a>
                
                <button
                  onClick={() => {
                    if (form.botToken) {
                      navigator.clipboard.writeText(form.botToken);
                      alert('تم نسخ التوكن');
                    }
                  }}
                  className="w-full flex items-center justify-between p-3 bg-purple-500/10 hover:bg-purple-500/20 rounded-xl transition-colors border border-purple-500/20"
                >
                  <span className="text-sm font-medium">نسخ Bot Token</span>
                  <Copy className="w-4 h-4 text-purple-400" />
                </button>

                <button
                  onClick={handleTest}
                  disabled={testConnection.isPending || !form.botToken}
                  className="w-full flex items-center justify-between p-3 bg-green-500/10 hover:bg-green-500/20 rounded-xl transition-colors border border-green-500/20 disabled:opacity-50"
                >
                  <span className="text-sm font-medium">اختبار الاتصال</span>
                  {testConnection.isPending ? (
                    <Loader2 className="w-4 h-4 text-green-400 animate-spin" />
                  ) : (
                    <TestTube className="w-4 h-4 text-green-400" />
                  )}
                </button>
              </div>
            </div>

            {/* Security Tips */}
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4">
              <div className="flex items-start gap-2 mb-3">
                <Shield className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                <h4 className="font-medium text-amber-400">نصائح الأمان</h4>
              </div>
              <ul className="space-y-2 text-xs text-muted-foreground">
                <li className="flex items-start gap-2">
                  <span className="text-amber-400 mt-0.5">•</span>
                  <span>لا تشارك Bot Token مع أحد</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-400 mt-0.5">•</span>
                  <span>قم بتغيير التوكن فوراً إذا تم اختراقه</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-400 mt-0.5">•</span>
                  <span>تأكد من صحة Admin Chat ID</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="text-amber-400 mt-0.5">•</span>
                  <span>راجع الأذونات بانتظام</span>
                </li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
