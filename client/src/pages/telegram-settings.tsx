import { toast } from "@/hooks/use-toast";
const notify = (description: string) => toast({ title: "إعدادات تليجرام", description });
/**
 * Telegram Bot Settings Page - V2 Enhanced 🚀
 * إعدادات بوت تلجرام - النسخة المحسّنة v2
 */

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { 
  Send, Key, MessageCircle, Shield, Save, 
  TestTube, RefreshCw, CheckCircle, Plus, X, Edit2, Trash2,
  XCircle, AlertCircle, History, Forward, Settings,
  Bell, Zap, BarChart3, Radio, FileText,
  MessageSquare, TrendingUp, Bot,
  Download, Upload, Copy, ExternalLink, Activity, Loader2,
  Hash, Tag
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useIsMobile } from "@/hooks/use-mobile";

// ========================
// Types & Interfaces
// ========================
type TabId = "basic" | "keywords" | "commands" | "messages" | "advanced";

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

interface Keyword {
  id: string;
  text: string;
  response?: string;
  isActive: boolean;
}

// ========================
// API Hooks
// ========================
function useTelegramRuntimeStatus() {
  return useQuery({
    queryKey: ["telegramRuntimeStatus"],
    queryFn: async () => {
      const res = await fetch("/api/telegram/status", { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch telegram status");
      return res.json() as Promise<{
        isRunning: boolean;
        isActive: boolean;
        hasToken: boolean;
        hasAdminId: boolean;
        adminChatId: string | null;
        forwardEnabled: boolean;
        sessionCount: number;
      }>;
    },
    refetchInterval: 5000,
  });
}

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
      queryClient.invalidateQueries({ queryKey: ["telegramRuntimeStatus"] });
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

function LiveStats({ isActive }: { isActive: boolean }) {
  const { data: stats, isLoading } = useTelegramStats();
  
  const statCards = [
    { label: "رسائل اليوم", value: stats?.messagesToday || 0, icon: MessageCircle, color: "blue" },
    { label: "إجمالي الرسائل", value: stats?.messagesTotal || 0, icon: TrendingUp, color: "green" },
    { label: "الأوامر المستخدمة", value: stats?.commandsUsed || 0, icon: Zap, color: "purple" },
    { label: "معدل النجاح", value: `${stats?.successRate || 0}%`, icon: Radio, color: isActive ? "green" : "red" },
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
          className={`p-4 rounded-xl bg-${stat.color}-500/10 border border-${stat.color}-500/20 hover:scale-105 transition-transform`}
          style={{
            backgroundColor: `rgb(var(--${stat.color === 'blue' ? '59 130 246' : stat.color === 'green' ? '34 197 94' : stat.color === 'purple' ? '168 85 247' : '239 68 68'}) / 0.1)`,
            borderColor: `rgb(var(--${stat.color === 'blue' ? '59 130 246' : stat.color === 'green' ? '34 197 94' : stat.color === 'purple' ? '168 85 247' : '239 68 68'}) / 0.2)`
          }}
        >
          <div className="flex items-center justify-between mb-2">
            <stat.icon className={`w-5 h-5 text-${stat.color}-400`} style={{ color: stat.color === 'blue' ? '#60a5fa' : stat.color === 'green' ? '#4ade80' : stat.color === 'purple' ? '#c084fc' : '#f87171' }} />
            <span className={`text-2xl font-bold text-${stat.color}-400`} style={{ color: stat.color === 'blue' ? '#60a5fa' : stat.color === 'green' ? '#4ade80' : stat.color === 'purple' ? '#c084fc' : '#f87171' }}>
              {typeof stat.value === 'number' ? stat.value.toLocaleString() : stat.value}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">{stat.label}</p>
        </motion.div>
      ))}
    </div>
  );
}

function KeywordsManager({ 
  keywords: keywordsString, 
  onChange 
}: { 
  keywords: string | null; 
  onChange: (keywords: string) => void;
}) {
  const [keywords, setKeywords] = useState<Keyword[]>([]);
  const [newKeyword, setNewKeyword] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  useEffect(() => {
    if (keywordsString) {
      const parsed = keywordsString.split(',').map((k, i) => ({
        id: `kw-${i}`,
        text: k.trim(),
        isActive: true,
      }));
      setKeywords(parsed);
    }
  }, []);

  const updateParent = (newKeywords: Keyword[]) => {
    setKeywords(newKeywords);
    onChange(newKeywords.map(k => k.text).join(','));
  };

  const addKeyword = () => {
    if (!newKeyword.trim()) return;
    if (keywords.some(k => k.text.toLowerCase() === newKeyword.toLowerCase())) {
      notify("هذه الكلمة موجودة مسبقاً");
      return;
    }
    const updated = [...keywords, { id: `kw-${Date.now()}`, text: newKeyword.trim(), isActive: true }];
    updateParent(updated);
    setNewKeyword("");
  };

  const removeKeyword = (id: string) => {
    updateParent(keywords.filter(k => k.id !== id));
  };

  const startEdit = (keyword: Keyword) => {
    setEditingId(keyword.id);
    setEditValue(keyword.text);
  };

  const saveEdit = () => {
    if (!editValue.trim()) return;
    updateParent(keywords.map(k => k.id === editingId ? { ...k, text: editValue.trim() } : k));
    setEditingId(null);
    setEditValue("");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditValue("");
  };

  return (
    <div className="space-y-4">
      {/* Add New Keyword */}
      <div className="flex gap-2">
        <div className="flex-1 relative">
          <Tag className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            value={newKeyword}
            onChange={(e) => setNewKeyword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && addKeyword()}
            placeholder="أدخل كلمة مفتاحية جديدة..."
            className="w-full pl-10 pr-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none"
            dir="rtl"
          />
        </div>
        <button
          onClick={addKeyword}
          disabled={!newKeyword.trim()}
          className="px-4 py-3 bg-primary text-primary-foreground rounded-xl flex items-center gap-2 font-medium hover:bg-primary/90 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
        >
          <Plus className="w-4 h-4" />
          إضافة
        </button>
      </div>

      {/* Keywords List */}
      <div className="grid grid-cols-1 gap-2">
        <AnimatePresence mode="popLayout">
          {keywords.map((keyword, index) => (
            <motion.div
              key={keyword.id}
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              transition={{ delay: index * 0.02 }}
              className="group p-4 bg-gradient-to-r from-purple-500/10 to-blue-500/10 rounded-xl border border-purple-500/20 hover:border-purple-500/40 transition-all"
            >
              {editingId === keyword.id ? (
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveEdit();
                      if (e.key === 'Escape') cancelEdit();
                    }}
                    className="flex-1 px-3 py-2 bg-black/30 rounded-lg border border-white/20 focus:border-primary focus:outline-none"
                    autoFocus
                    dir="rtl"
                  />
                  <button
                    onClick={saveEdit}
                    className="p-2 bg-green-500/20 text-green-400 rounded-lg hover:bg-green-500/30 transition-colors"
                  >
                    <CheckCircle className="w-4 h-4" />
                  </button>
                  <button
                    onClick={cancelEdit}
                    className="p-2 bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-purple-500/20 flex items-center justify-center">
                      <Hash className="w-4 h-4 text-purple-400" />
                    </div>
                    <span className="font-medium">{keyword.text}</span>
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button
                      onClick={() => startEdit(keyword)}
                      className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                      title="تعديل"
                    >
                      <Edit2 className="w-4 h-4 text-blue-400" />
                    </button>
                    <button
                      onClick={() => removeKeyword(keyword.id)}
                      className="p-2 hover:bg-red-500/20 rounded-lg transition-colors"
                      title="حذف"
                    >
                      <Trash2 className="w-4 h-4 text-red-400" />
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
        
        {keywords.length === 0 && (
          <div className="p-8 text-center bg-black/20 rounded-xl border border-dashed border-white/10">
            <Tag className="w-12 h-12 mx-auto mb-3 text-muted-foreground/30" />
            <p className="text-muted-foreground">لا توجد كلمات مفتاحية</p>
            <p className="text-sm text-muted-foreground/70 mt-1">أضف كلمات لتوجيه الرسائل تلقائياً</p>
          </div>
        )}
      </div>

      {/* Keywords Count */}
      {keywords.length > 0 && (
        <div className="flex items-center justify-between text-sm text-muted-foreground pt-2 border-t border-white/5">
          <span>إجمالي الكلمات: {keywords.length}</span>
          <span>الرسائل المطابقة ستُوجه للمشرف</span>
        </div>
      )}
    </div>
  );
}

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
      <div className="divide-y divide-border/30 max-h-[400px] overflow-y-auto">
        {logs.slice(0, 10).map((log: any, index: number) => (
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

function validateBotToken(token: string): { isValid: boolean; error?: string } {
  if (!token) return { isValid: false, error: "التوكن مطلوب" };
  const pattern = /^\d{8,10}:[A-Za-z0-9_-]{35}$/;
  if (!pattern.test(token)) {
    return { isValid: false, error: "صيغة التوكن غير صحيحة" };
  }
  return { isValid: true };
}

function exportSettings(config: TelegramForm) {
  const { id, ...exportData } = config as any;
  const dataStr = JSON.stringify(exportData, null, 2);
  const dataBlob = new Blob([dataStr], { type: 'application/json' });
  const url = URL.createObjectURL(dataBlob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `telegram-settings-${new Date().toISOString().split('T')[0]}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

// ========================
// Main Component
// ========================
export default function TelegramSettings() {
  const { data: config, isLoading } = useTelegramConfig();
  const { data: runtimeStatus } = useTelegramRuntimeStatus();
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
      if (config.botToken && !String(config.botToken).includes("•")) {
        setTokenValidation(validateBotToken(config.botToken));
      } else {
        setTokenValidation(null);
      }
    }
  }, [config]);

  async function handleSave() {
    if (!form) return;
    
    const token = form.botToken || "";
    const isMasked = token.includes("•") || token === "••••";
    if (token && !isMasked) {
      const validation = validateBotToken(token);
      if (!validation.isValid) {
        notify(validation.error || "التوكن غير صالح");
        return;
      }
    }
    
    setSaveStatus("saving");
    try {
      const { id, createdAt, updatedAt, botTokenSet, ...updateData } = form as any;
      if (isMasked) delete updateData.botToken;
      await updateConfig.mutateAsync(updateData);
      setSaveStatus("saved");
      setTimeout(() => setSaveStatus("idle"), 2000);
    } catch (error) {
      setSaveStatus("idle");
      notify("فشل في حفظ الإعدادات");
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
    if (token && !token.includes("•")) {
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
    { id: "keywords" as TabId, label: "الكلمات المفتاحية", icon: Tag },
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
              إعدادات بوت WMNBot
            </h1>
            <p className="text-muted-foreground mt-1">
              تحكم كامل في النظام عبر بوت تلجرام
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
              {runtimeStatus?.isRunning ? (
                <div className="relative">
                  <Bot className="w-10 h-10 text-blue-500" />
                  <span className="absolute -top-1 -right-1 w-3 h-3 bg-green-500 rounded-full border-2 border-background animate-pulse" />
                </div>
              ) : (
                <Bot className="w-10 h-10 text-gray-500" />
              )}
              <div>
                <h2 className="text-xl font-bold">
                  {runtimeStatus?.isRunning
                    ? "البوت يعمل الآن ✓"
                    : form.isActive
                      ? "مفعّل في الإعدادات — بانتظار التشغيل"
                      : "البوت متوقف"}
                </h2>
                <p className="text-muted-foreground">
                  {runtimeStatus?.isRunning
                    ? `Polling نشط · جلسات: ${runtimeStatus.sessionCount}`
                    : form.isActive
                      ? "احفظ الإعدادات لتشغيل الـ polling فوراً"
                      : "قم بتفعيل البوت ثم احفظ للبدء"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleTest}
                disabled={testConnection.isPending || !(form.botToken || (form as any).botTokenSet)}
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

        {/* Live Stats */}
        <LiveStats isActive={form.isActive} />

        {/* Grid Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main Content */}
          <div className="lg:col-span-2 space-y-6">
            {/* Tabs */}
            <div className={`flex gap-2 border-b border-border/50 ${isMobile ? 'overflow-x-auto pb-2' : 'flex-wrap'}`}>
              {tabs.map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-2 px-4 py-3 font-medium transition-colors whitespace-nowrap rounded-t-lg ${
                    activeTab === tab.id
                      ? "text-primary border-b-2 border-primary bg-primary/5"
                      : "text-muted-foreground hover:text-foreground hover:bg-white/5"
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
                {/* Basic Tab */}
                {activeTab === "basic" && (
                  <div className="space-y-6">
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
                            <a href="https://t.me/BotFather" target="_blank" rel="noopener noreferrer"
                              className="text-primary hover:underline inline-flex items-center gap-1">
                              @BotFather <ExternalLink className="w-3 h-3" />
                            </a>
                          </p>
                        </div>

                        <div>
                          <label className="block text-sm font-medium mb-2">
                            معرف المشرف (Admin Chat ID) *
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
                            <a href="https://t.me/userinfobot" target="_blank" rel="noopener noreferrer"
                              className="text-primary hover:underline inline-flex items-center gap-1">
                              @userinfobot <ExternalLink className="w-3 h-3" />
                            </a>
                          </p>
                        </div>

                        <div>
                          <label className="block text-sm font-medium mb-2">
                            مشرفين إضافيين (اختياري)
                          </label>
                          <textarea
                            value={form.adminChatIds || ""}
                            onChange={(e) => setForm({ ...form, adminChatIds: e.target.value })}
                            placeholder="123456789, 987654321"
                            className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none min-h-[80px]"
                            dir="ltr"
                          />
                        </div>
                      </div>
                    </div>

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
                        />
                        <Toggle
                          checked={form.notifyOnBlock}
                          onChange={(v) => setForm({ ...form, notifyOnBlock: v })}
                          label="إشعار الحظر"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Keywords Tab */}
                {activeTab === "keywords" && (
                  <div className="space-y-6">
                    <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                      <div className="p-4 border-b border-border/50 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Tag className="w-5 h-5 text-purple-500" />
                          <h3 className="font-medium">إدارة الكلمات المفتاحية</h3>
                        </div>
                        <Toggle
                          checked={form.forwardEnabled}
                          onChange={(v) => setForm({ ...form, forwardEnabled: v })}
                          label="تفعيل"
                        />
                      </div>
                      <div className="p-4">
                        <p className="text-sm text-muted-foreground mb-4">
                          عند استقبال رسالة تحتوي على أي من الكلمات المفتاحية، سيتم توجيهها تلقائياً للمشرف عبر البوت
                        </p>
                        <KeywordsManager
                          keywords={form.forwardKeywords}
                          onChange={(keywords) => setForm({ ...form, forwardKeywords: keywords })}
                        />
                      </div>
                    </div>

                    <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                      <div className="p-4 border-b border-border/50 flex items-center gap-2">
                        <Forward className="w-5 h-5 text-green-500" />
                        <h3 className="font-medium">خيارات التوجيه</h3>
                      </div>
                      <div className="p-4 space-y-3">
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
                          description="إرسال الاسم ورقم الهاتف"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Commands Tab */}
                {activeTab === "commands" && (
                  <div className="space-y-5">
                    {/* Header */}
                    <div className="p-4 bg-gradient-to-r from-blue-500/10 to-purple-500/10 rounded-2xl border border-blue-500/20">
                      <p className="text-sm text-muted-foreground">
                        البوت يعتمد على <span className="text-primary font-medium">Reply Keyboard</span> — أزرار ثابتة تظهر في لوحة مفاتيح تلجرام بدلاً من الأوامر التقليدية. اضغط أي زر لتفعيل العملية.
                      </p>
                    </div>

                    {/* Main Menu */}
                    <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                      <div className="p-3 border-b border-border/50 flex items-center gap-2">
                        <span className="text-lg">🏠</span>
                        <h3 className="font-medium text-sm">القائمة الرئيسية</h3>
                        <span className="mr-auto text-xs text-muted-foreground">يظهر بعد /start</span>
                      </div>
                      <div className="p-3">
                        <div className="bg-black/30 rounded-xl p-3 space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            {["📊 لوحة التحكم", "📨 الرسائل"].map(btn => (
                              <div key={btn} className="bg-white/10 hover:bg-white/15 rounded-lg px-3 py-2 text-sm text-center font-medium transition-colors cursor-default">{btn}</div>
                            ))}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {["👥 جهات الاتصال", "📢 البث"].map(btn => (
                              <div key={btn} className="bg-white/10 hover:bg-white/15 rounded-lg px-3 py-2 text-sm text-center font-medium transition-colors cursor-default">{btn}</div>
                            ))}
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {["📋 القوالب", "⚙️ الإعدادات", "📈 إحصائيات"].map(btn => (
                              <div key={btn} className="bg-white/10 hover:bg-white/15 rounded-lg px-2 py-2 text-xs text-center font-medium transition-colors cursor-default">{btn}</div>
                            ))}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {["❓ مساعدة", "🏠 القائمة الرئيسية"].map(btn => (
                              <div key={btn} className="bg-white/10 hover:bg-white/15 rounded-lg px-3 py-2 text-sm text-center font-medium transition-colors cursor-default">{btn}</div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Messages Submenu */}
                    <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                      <div className="p-3 border-b border-border/50 flex items-center gap-2">
                        <span className="text-lg">📨</span>
                        <h3 className="font-medium text-sm">قسم الرسائل</h3>
                        <span className="mr-auto text-xs text-muted-foreground">بعد الضغط على 📨 الرسائل</span>
                      </div>
                      <div className="p-3">
                        <div className="bg-black/30 rounded-xl p-3 space-y-2">
                          <div className="grid grid-cols-2 gap-2">
                            {["📩 رسالة جديدة", "📢 بث للجميع"].map(btn => (
                              <div key={btn} className="bg-white/10 rounded-lg px-3 py-2 text-sm text-center font-medium cursor-default">{btn}</div>
                            ))}
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {["📥 الواردة", "📤 الصادرة", "🔍 بحث"].map(btn => (
                              <div key={btn} className="bg-white/10 rounded-lg px-2 py-2 text-xs text-center font-medium cursor-default">{btn}</div>
                            ))}
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            {["📋 عرض القوالب", "🏠 القائمة الرئيسية"].map(btn => (
                              <div key={btn} className="bg-white/10 rounded-lg px-3 py-2 text-sm text-center font-medium cursor-default">{btn}</div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Dashboard + Settings submenus */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                        <div className="p-3 border-b border-border/50 flex items-center gap-2">
                          <span className="text-lg">📊</span>
                          <h3 className="font-medium text-sm">لوحة التحكم</h3>
                        </div>
                        <div className="p-3">
                          <div className="bg-black/30 rounded-xl p-3 space-y-2">
                            {["📊 لوحة التحكم", "💡 الحالة", "📈 إحصائيات", "👥 جهات الاتصال", "🏠 القائمة الرئيسية"].map(btn => (
                              <div key={btn} className="bg-white/10 rounded-lg px-3 py-2 text-xs text-center font-medium cursor-default">{btn}</div>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                        <div className="p-3 border-b border-border/50 flex items-center gap-2">
                          <span className="text-lg">⚙️</span>
                          <h3 className="font-medium text-sm">الإعدادات</h3>
                        </div>
                        <div className="p-3">
                          <div className="bg-black/30 rounded-xl p-3 space-y-2">
                            {["⚙️ إعدادات البوت", "📞 إعدادات WhatsApp", "🔐 الأمان", "🔔 التنبيهات", "🔄 إعادة تحميل", "🏠 القائمة الرئيسية"].map(btn => (
                              <div key={btn} className="bg-white/10 rounded-lg px-3 py-2 text-xs text-center font-medium cursor-default">{btn}</div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Interactive flows */}
                    <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                      <div className="p-3 border-b border-border/50 flex items-center gap-2">
                        <Zap className="w-4 h-4 text-yellow-500" />
                        <h3 className="font-medium text-sm">العمليات التفاعلية (خطوة بخطوة)</h3>
                      </div>
                      <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                        {[
                          { icon: "📩", title: "إرسال رسالة", steps: ["أدخل رقم الهاتف", "اكتب الرسالة", "تأكيد الإرسال ← يُرسل عبر WhatsApp"] },
                          { icon: "📢", title: "بث جماعي", steps: ["اكتب نص البث", "معاينة + عدد المستلمين", "تأكيد ← يُرسل لجميع النشطين"] },
                          { icon: "🚫", title: "حظر جهة اتصال", steps: ["أدخل رقم الهاتف", "أدخل سبب الحظر", "اختر مدة الحظر"] },
                          { icon: "🔍", title: "بحث في الرسائل", steps: ["اضغط 🔍 بحث", "أرسل كلمة البحث", "تظهر النتائج فوراً"] },
                        ].map((flow, i) => (
                          <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }}
                            className="p-3 bg-black/20 rounded-xl border border-white/5">
                            <p className="font-medium text-sm mb-2">{flow.icon} {flow.title}</p>
                            <div className="space-y-1">
                              {flow.steps.map((step, j) => (
                                <div key={j} className="flex items-center gap-2 text-xs text-muted-foreground">
                                  <span className="w-4 h-4 rounded-full bg-primary/20 text-primary flex items-center justify-center flex-shrink-0 text-[10px]">{j + 1}</span>
                                  {step}
                                </div>
                              ))}
                            </div>
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Messages Tab */}
                {activeTab === "messages" && (
                  <div className="space-y-6">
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
                            placeholder="🎉 مرحباً بك في WMNBot!"
                            className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none min-h-[120px]"
                            dir="rtl"
                          />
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
                        </div>
                        <Toggle
                          checked={form.enableQuickReplies}
                          onChange={(v) => setForm({ ...form, enableQuickReplies: v })}
                          label="تفعيل الردود السريعة"
                        />
                      </div>
                    </div>

                    <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                      <div className="p-4 border-b border-border/50 flex items-center gap-2">
                        <BarChart3 className="w-5 h-5 text-green-500" />
                        <h3 className="font-medium">التقارير</h3>
                      </div>
                      <div className="p-4 space-y-3">
                        <Toggle
                          checked={form.dailyReportEnabled}
                          onChange={(v) => setForm({ ...form, dailyReportEnabled: v })}
                          label="تقرير يومي"
                        />
                        {form.dailyReportEnabled && (
                          <input
                            type="time"
                            value={form.dailyReportTime || "09:00"}
                            onChange={(e) => setForm({ ...form, dailyReportTime: e.target.value })}
                            className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none"
                          />
                        )}
                        <Toggle
                          checked={form.weeklyReportEnabled}
                          onChange={(v) => setForm({ ...form, weeklyReportEnabled: v })}
                          label="تقرير أسبوعي"
                        />
                        <Toggle
                          checked={form.enableAnalytics}
                          onChange={(v) => setForm({ ...form, enableAnalytics: v })}
                          label="تفعيل التحليلات"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Advanced Tab */}
                {activeTab === "advanced" && (
                  <div className="space-y-6">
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
                        />
                        <Toggle
                          checked={form.allowContactManagement}
                          onChange={(v) => setForm({ ...form, allowContactManagement: v })}
                          label="السماح بإدارة جهات الاتصال"
                        />
                        <Toggle
                          checked={form.allowBroadcast}
                          onChange={(v) => setForm({ ...form, allowBroadcast: v })}
                          label="السماح بالبث الجماعي"
                        />
                      </div>
                    </div>

                    <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
                      <div className="p-4 border-b border-border/50 flex items-center gap-2">
                        <FileText className="w-5 h-5 text-indigo-500" />
                        <h3 className="font-medium">معلومات النظام</h3>
                      </div>
                      <div className="p-4 grid grid-cols-2 gap-4">
                        <div className="p-3 bg-black/20 rounded-lg">
                          <p className="text-xs text-muted-foreground">إصدار البوت</p>
                          <p className="font-medium">v2.5.0</p>
                        </div>
                        <div className="p-3 bg-black/20 rounded-lg">
                          <p className="text-xs text-muted-foreground">آخر تحديث</p>
                          <p className="font-medium">{new Date().toLocaleDateString('ar')}</p>
                        </div>
                        <div className="p-3 bg-black/20 rounded-lg">
                          <p className="text-xs text-muted-foreground">الأوامر</p>
                          <p className="font-medium">14 أمر</p>
                        </div>
                        <div className="p-3 bg-black/20 rounded-lg">
                          <p className="text-xs text-muted-foreground">معدل النجاح</p>
                          <p className="font-medium">{stats?.successRate || 0}%</p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Sidebar */}
          <div className="space-y-6">
            <RecentActivity />

            <div className="bg-card rounded-2xl border border-border/50 overflow-hidden">
              <div className="p-4 border-b border-border/50">
                <h3 className="font-medium">إجراءات سريعة</h3>
              </div>
              <div className="p-4 space-y-2">
                <a
                  href={form.botToken ? `https://t.me/Mn_cy_combot` : '#'}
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
                      notify('تم نسخ التوكن');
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

            <div className="bg-amber-500/10 border border-amber-500/20 rounded-2xl p-4">
              <div className="flex items-start gap-2 mb-3">
                <Shield className="w-5 h-5 text-amber-400" />
                <h4 className="font-medium text-amber-400">نصائح الأمان</h4>
              </div>
              <ul className="space-y-2 text-xs text-muted-foreground">
                <li>• لا تشارك Bot Token مع أحد</li>
                <li>• قم بتغيير التوكن فوراً إذا تم اختراقه</li>
                <li>• تأكد من صحة Admin Chat ID</li>
                <li>• راجع الأذونات بانتظام</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </Layout>
  );
}
