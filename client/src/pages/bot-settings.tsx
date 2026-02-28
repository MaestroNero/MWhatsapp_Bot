/**
 * Bot Settings Page - إعدادات البوت
 * Control how the bot responds to messages
 */

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useBotSettings, useUpdateBotSettings } from "@/hooks/use-api";
import { 
  Bot, MessageCircle, Users, Clock, Shield, Save, 
  ToggleLeft, ToggleRight, SendHorizontal, BellRing
} from "lucide-react";
import { motion } from "framer-motion";

export default function BotSettingsPage() {
  const { data: botSettings, isLoading } = useBotSettings();
  const updateSettings = useUpdateBotSettings();
  const [form, setForm] = useState<any>(null);
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");

  useEffect(() => {
    if (botSettings) setForm(botSettings);
  }, [botSettings]);

  async function handleSave() {
    if (!form) return;
    setSaveStatus("saving");
    // Exclude id and updatedAt from the update payload
    const { id, updatedAt, ...updateData } = form;
    await updateSettings.mutateAsync(updateData);
    setSaveStatus("saved");
    setTimeout(() => setSaveStatus("idle"), 2000);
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
              <Bot className="w-8 h-8 text-primary" />
              إعدادات البوت
            </h1>
            <p className="text-muted-foreground mt-1">تحكم في سلوك البوت وكيفية الرد على الرسائل</p>
          </div>
          <button
            onClick={handleSave}
            disabled={updateSettings.isPending}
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
            <div className={`p-6 rounded-2xl border ${form.isActive ? 'bg-primary/10 border-primary/30' : 'bg-red-500/10 border-red-500/30'}`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  {form.isActive ? (
                    <ToggleRight className="w-10 h-10 text-primary" />
                  ) : (
                    <ToggleLeft className="w-10 h-10 text-red-500" />
                  )}
                  <div>
                    <h2 className="text-xl font-bold">
                      {form.isActive ? "البوت مفعّل" : "البوت متوقف"}
                    </h2>
                    <p className="text-muted-foreground">
                      {form.isActive ? "البوت يرد على الرسائل تلقائياً" : "البوت لا يرد على أي رسائل"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setForm({ ...form, isActive: !form.isActive })}
                  className={`px-6 py-3 rounded-xl font-medium transition-colors ${
                    form.isActive 
                      ? "bg-red-500/20 text-red-400 hover:bg-red-500/30" 
                      : "bg-primary text-primary-foreground hover:bg-primary/90"
                  }`}
                >
                  {form.isActive ? "إيقاف البوت" : "تفعيل البوت"}
                </button>
              </div>
            </div>
          </motion.div>

          {/* Response Targets */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-card/40 border border-white/10 rounded-2xl p-6"
          >
            <div className="flex items-center gap-3 mb-4">
              <MessageCircle className="w-6 h-6 text-primary" />
              <h3 className="text-lg font-bold">أهداف الرد</h3>
            </div>
            <div className="space-y-3">
              <Toggle
                checked={form.replyToPrivate}
                onChange={(v) => setForm({ ...form, replyToPrivate: v })}
                label="الرد على المحادثات الخاصة"
                description="الرد على الأفراد في المحادثات الخاصة"
              />
              <Toggle
                checked={form.replyToGroups}
                onChange={(v) => setForm({ ...form, replyToGroups: v })}
                label="الرد في المجموعات"
                description="الرد على الرسائل في المجموعات"
              />
              <Toggle
                checked={form.replyToNewContactsOnly}
                onChange={(v) => setForm({ ...form, replyToNewContactsOnly: v })}
                label="الأرقام الجديدة فقط"
                description="الرد فقط على الأرقام التي تتواصل لأول مرة"
              />
            </div>
          </motion.div>

          {/* Group Info */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="bg-card/40 border border-white/10 rounded-2xl p-6"
          >
            <div className="flex items-center gap-3 mb-4">
              <Users className="w-6 h-6 text-primary" />
              <h3 className="text-lg font-bold">إعدادات المجموعات</h3>
            </div>
            
            {form.replyToGroups ? (
              <div className="space-y-4">
                <div className="p-4 bg-green-500/10 border border-green-500/20 rounded-xl">
                  <p className="text-sm text-green-400">
                    ✓ البوت يرد على الرسائل في جميع المجموعات
                  </p>
                </div>
                <p className="text-sm text-muted-foreground">
                  عند تمكين الرد في المجموعات، سيقوم البوت بمعالجة جميع الرسائل التي تصل
                  في أي مجموعة يتواجد فيها ويحاول مطابقتها مع القواعد المحددة.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-xl">
                  <p className="text-sm text-yellow-400">
                    ⚠ البوت لا يرد على رسائل المجموعات
                  </p>
                </div>
                <p className="text-sm text-muted-foreground">
                  قم بتفعيل "الرد في المجموعات" من القسم أعلاه للسماح للبوت
                  بالرد على الرسائل في المجموعات.
                </p>
              </div>
            )}
          </motion.div>

          {/* Security Settings */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="bg-card/40 border border-white/10 rounded-2xl p-6"
          >
            <div className="flex items-center gap-3 mb-4">
              <Shield className="w-6 h-6 text-primary" />
              <h3 className="text-lg font-bold">الأمان والحماية</h3>
            </div>
            <div className="space-y-3">
              <Toggle
                checked={form.ignoreBlockedContacts}
                onChange={(v) => setForm({ ...form, ignoreBlockedContacts: v })}
                label="تجاهل المحظورين"
                description="عدم الرد على الأرقام المحظورة"
              />
              <Toggle
                checked={form.replyToOldMessages}
                onChange={(v) => setForm({ ...form, replyToOldMessages: v })}
                label="الرد على الرسائل القديمة"
                description="الرد على الرسائل التي وصلت قبل تشغيل البوت"
              />
              <div className="pt-2">
                <label className="text-sm text-muted-foreground">الحد الأقصى لعمر الرسالة (ثانية)</label>
                <input
                  type="number"
                  value={form.maxMessageAge}
                  onChange={(e) => setForm({ ...form, maxMessageAge: Number(e.target.value) })}
                  min={10}
                  max={3600}
                  className="w-full mt-1 bg-black/30 border border-white/10 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
              </div>
            </div>
          </motion.div>

          {/* Response Behavior */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="bg-card/40 border border-white/10 rounded-2xl p-6"
          >
            <div className="flex items-center gap-3 mb-4">
              <SendHorizontal className="w-6 h-6 text-primary" />
              <h3 className="text-lg font-bold">سلوك الرد</h3>
            </div>
            <div className="space-y-4">
              <Toggle
                checked={form.showTypingIndicator}
                onChange={(v) => setForm({ ...form, showTypingIndicator: v })}
                label="إظهار 'جاري الكتابة'"
                description="إظهار مؤشر الكتابة قبل إرسال الرد"
              />
              <Toggle
                checked={form.saveConversations}
                onChange={(v) => setForm({ ...form, saveConversations: v })}
                label="حفظ المحادثات"
                description="حفظ سجل المحادثات في قاعدة البيانات"
              />
              <div>
                <label className="text-sm text-muted-foreground">تأخير الرد (مللي ثانية)</label>
                <input
                  type="number"
                  value={form.replyDelay}
                  onChange={(e) => setForm({ ...form, replyDelay: Number(e.target.value) })}
                  min={0}
                  max={10000}
                  step={100}
                  className="w-full mt-1 bg-black/30 border border-white/10 rounded-xl px-4 py-2.5 focus:outline-none focus:ring-2 focus:ring-primary/50"
                />
                <p className="text-xs text-muted-foreground mt-1">لمحاكاة سرعة الكتابة البشرية</p>
              </div>
            </div>
          </motion.div>

          {/* Welcome Message */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="lg:col-span-2 bg-card/40 border border-white/10 rounded-2xl p-6"
          >
            <div className="flex items-center gap-3 mb-4">
              <BellRing className="w-6 h-6 text-primary" />
              <h3 className="text-lg font-bold">رسالة الترحيب</h3>
            </div>
            <div className="space-y-4">
              <Toggle
                checked={form.welcomeEnabled}
                onChange={(v) => setForm({ ...form, welcomeEnabled: v })}
                label="تفعيل رسالة الترحيب"
                description="إرسال رسالة ترحيب للأرقام الجديدة"
              />
              {form.welcomeEnabled && (
                <div>
                  <label className="text-sm text-muted-foreground">نص رسالة الترحيب</label>
                  <textarea
                    value={form.welcomeMessage || ""}
                    onChange={(e) => setForm({ ...form, welcomeMessage: e.target.value })}
                    placeholder="مرحباً بك! كيف يمكنني مساعدتك اليوم؟"
                    className="w-full mt-1 bg-black/30 border border-white/10 rounded-xl px-4 py-3 resize-none h-24 focus:outline-none focus:ring-2 focus:ring-primary/50"
                  />
                </div>
              )}
            </div>
          </motion.div>
        </div>
      </div>
    </Layout>
  );
}
