/**
 * Telegram Bot Settings Page - إعدادات بوت تلجرام
 * Configure Telegram bot for message forwarding
 */

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { 
  Send, Key, User, MessageCircle, Shield, Save, 
  ToggleLeft, ToggleRight, TestTube, RefreshCw, CheckCircle,
  XCircle, AlertCircle, History, Webhook, Forward
} from "lucide-react";
import { motion } from "framer-motion";

// API hooks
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

export default function TelegramSettingsPage() {
  const { data: config, isLoading } = useTelegramConfig();
  const { data: logs = [] } = useTelegramLogs();
  const updateConfig = useUpdateTelegramConfig();
  const testConnection = useTestTelegram();
  const [form, setForm] = useState<any>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [testResult, setTestResult] = useState<{ success: boolean; message?: string; error?: string } | null>(null);

  useEffect(() => {
    if (config) setForm(config);
  }, [config]);

  async function handleSave() {
    if (!form) return;
    setSaveStatus("saving");
    const { id, createdAt, updatedAt, ...updateData } = form;
    await updateConfig.mutateAsync(updateData);
    setSaveStatus("saved");
    setTimeout(() => setSaveStatus("idle"), 2000);
  }

  async function handleTest() {
    setTestResult(null);
    const result = await testConnection.mutateAsync();
    setTestResult(result);
  }

  function Toggle({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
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

  if (isLoading || !form) {
    return (
      <Layout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-8 w-8 border-2 border-primary border-t-transparent" />
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-3">
              <Send className="w-8 h-8 text-blue-500" />
              إعدادات بوت تلجرام
            </h1>
            <p className="text-muted-foreground mt-1">
              قم بإعداد بوت تلجرام لاستقبال إشعارات الرسائل المهمة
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

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Main Toggle */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="lg:col-span-2"
          >
            <div className={`p-6 rounded-2xl border ${form.isActive ? 'bg-blue-500/10 border-blue-500/30' : 'bg-red-500/10 border-red-500/30'}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  {form.isActive ? (
                    <ToggleRight className="w-10 h-10 text-blue-500" />
                  ) : (
                    <ToggleLeft className="w-10 h-10 text-red-500" />
                  )}
                  <div>
                    <h2 className="text-xl font-bold">
                      {form.isActive ? "البوت مفعّل" : "البوت متوقف"}
                    </h2>
                    <p className="text-muted-foreground">
                      {form.isActive ? "البوت يرسل الإشعارات لتلجرام" : "البوت لا يرسل أي إشعارات"}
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
            </div>
          </motion.div>

          {/* Bot Configuration */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-card rounded-2xl border border-border/50 overflow-hidden"
          >
            <div className="p-4 border-b border-border/50 flex items-center gap-2">
              <Key className="w-5 h-5 text-yellow-500" />
              <h3 className="font-medium">إعدادات البوت</h3>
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
                <label className="block text-sm font-medium mb-2">معرف الأدمن (Admin Chat ID)</label>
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
          </motion.div>

          {/* Forward Settings */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-card rounded-2xl border border-border/50 overflow-hidden"
          >
            <div className="p-4 border-b border-border/50 flex items-center gap-2">
              <Forward className="w-5 h-5 text-green-500" />
              <h3 className="font-medium">إعدادات إعادة التوجيه</h3>
            </div>
            <div className="p-4 space-y-4">
              <Toggle
                checked={form.forwardEnabled}
                onChange={(v) => setForm({ ...form, forwardEnabled: v })}
                label="تفعيل إعادة التوجيه"
                description="توجيه الرسائل التي تحتوي على كلمات مفتاحية محددة"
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
            </div>
          </motion.div>

          {/* Keywords for Forwarding */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="lg:col-span-2 bg-card rounded-2xl border border-border/50 overflow-hidden"
          >
            <div className="p-4 border-b border-border/50 flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-purple-500" />
              <h3 className="font-medium">الكلمات المفتاحية للتوجيه</h3>
            </div>
            <div className="p-4">
              <p className="text-sm text-muted-foreground mb-3">
                أدخل الكلمات أو العبارات التي تريد توجيه الرسائل عند احتوائها عليها، مفصولة بفاصلة.
                <br />
                مثال: حولت لك، رقم الحوالة، تم التحويل، إيصال
              </p>
              <textarea
                value={form.forwardKeywords || ""}
                onChange={(e) => setForm({ ...form, forwardKeywords: e.target.value })}
                placeholder="حولت لك, رقم الحوالة, تم التحويل, إيصال, سند تحويل, payment, transfer"
                className="w-full px-4 py-3 bg-black/20 rounded-xl border border-white/10 focus:border-primary focus:outline-none min-h-[100px]"
                dir="rtl"
              />
              <div className="mt-3 flex flex-wrap gap-2">
                {(form.forwardKeywords || "").split(",").filter((k: string) => k.trim()).map((keyword: string, index: number) => (
                  <span key={index} className="px-3 py-1 bg-purple-500/20 text-purple-400 rounded-lg text-sm">
                    {keyword.trim()}
                  </span>
                ))}
              </div>
            </div>
          </motion.div>

          {/* Notification Settings */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="bg-card rounded-2xl border border-border/50 overflow-hidden"
          >
            <div className="p-4 border-b border-border/50 flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-orange-500" />
              <h3 className="font-medium">إشعارات أخرى</h3>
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
          </motion.div>

          {/* Instructions */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="bg-card rounded-2xl border border-border/50 overflow-hidden"
          >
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
              </ol>
            </div>
          </motion.div>

          {/* Forward Log */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.6 }}
            className="lg:col-span-2 bg-card rounded-2xl border border-border/50 overflow-hidden"
          >
            <div className="p-4 border-b border-border/50 flex items-center gap-2">
              <History className="w-5 h-5 text-indigo-500" />
              <h3 className="font-medium">سجل الرسائل المُوجّهة</h3>
              <span className="text-xs text-muted-foreground">آخر {logs.length} رسالة</span>
            </div>
            <div className="max-h-[300px] overflow-y-auto">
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
                            <span className="font-medium">{log.senderName || "Unknown"}</span>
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
          </motion.div>
        </div>
      </div>
    </Layout>
  );
}
