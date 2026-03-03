/**
 * Bot Settings Page — Enhanced Professional Design
 * إعدادات البوت مع تصميم احترافي وتجربة مستخدم عصرية
 */

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useBotSettings, useUpdateBotSettings } from "@/hooks/use-api";
import {
  Bot, MessageCircle, Users, Clock, Shield, Save, Check,
  ToggleLeft, ToggleRight, SendHorizontal, BellRing, Keyboard,
  UserPlus, Timer, Database, Eye, Ban, Hourglass
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useIsMobile } from "@/hooks/use-mobile";

// ─── Skeleton ───
function SkeletonPulse({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-white/5 rounded-xl ${className}`} />;
}

function BotSkeleton() {
  return (
    <div className="space-y-5">
      <SkeletonPulse className="h-24 w-full" />
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <SkeletonPulse className="h-52" />
        <SkeletonPulse className="h-52" />
        <SkeletonPulse className="h-52" />
        <SkeletonPulse className="h-52" />
      </div>
    </div>
  );
}

// ─── Toggle Switch ───
function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${checked ? "bg-primary" : "bg-gray-600"}`}>
      <span className={`absolute top-[2px] w-5 h-5 rounded-full bg-white transition-transform ${checked ? "right-[2px]" : "left-[2px]"}`} />
    </button>
  );
}

// ─── Setting Row ───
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
      <div className="shrink-0 mr-2">{children}</div>
    </div>
  );
}

export default function BotSettingsPage() {
  const isMobile = useIsMobile();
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
    const { id, updatedAt, ...updateData } = form;
    await updateSettings.mutateAsync(updateData);
    setSaveStatus("saved");
    setTimeout(() => setSaveStatus("idle"), 2000);
  }

  return (
    <Layout>
      <div className="space-y-5 w-full" dir="rtl">

        {/* ─── Header ─── */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
              <Bot className="w-6 h-6 text-primary" />
              إعدادات البوت
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">تحكم في سلوك البوت وكيفية الرد على الرسائل</p>
          </div>
          {form && (
            <button onClick={handleSave} disabled={updateSettings.isPending}
              className={`px-5 py-2.5 rounded-xl flex items-center gap-2 text-sm font-medium transition-all whitespace-nowrap ${
                saveStatus === "saved"
                  ? "bg-green-600 text-white"
                  : "bg-primary text-primary-foreground hover:bg-primary/90"
              }`}>
              {saveStatus === "saving" ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : saveStatus === "saved" ? (
                <Check className="w-4 h-4" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {saveStatus === "saving" ? "جاري الحفظ..." : saveStatus === "saved" ? "تم الحفظ!" : "حفظ الإعدادات"}
            </button>
          )}
        </header>

        {isLoading || !form ? <BotSkeleton /> : (
          <div className="space-y-5">

            {/* ═══ Main Toggle ═══ */}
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
                        {form.isActive ? "البوت يرد على الرسائل تلقائياً" : "البوت لا يرد على أي رسائل حالياً"}
                      </p>
                    </div>
                  </div>
                  <button onClick={() => setForm({ ...form, isActive: !form.isActive })}
                    className={`px-5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      form.isActive
                        ? "bg-red-500/15 text-red-400 hover:bg-red-500/25"
                        : "bg-primary text-primary-foreground hover:bg-primary/90"
                    }`}>
                    {form.isActive ? "إيقاف البوت" : "تفعيل البوت"}
                  </button>
                </div>
              </div>
            </motion.div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

              {/* ─── Response Targets ─── */}
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}
                className="bg-card/40 border border-white/10 rounded-2xl overflow-hidden">
                <div className="p-4 border-b border-white/10 flex items-center gap-3">
                  <div className="w-9 h-9 bg-blue-500/10 rounded-lg flex items-center justify-center">
                    <MessageCircle className="w-4 h-4 text-blue-400" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm">أهداف الرد</h3>
                    <p className="text-xs text-muted-foreground">تحديد أنواع المحادثات المسموحة</p>
                  </div>
                </div>
                <div className="p-3 space-y-2">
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
              </motion.div>

              {/* ─── Security ─── */}
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
                className="bg-card/40 border border-white/10 rounded-2xl overflow-hidden">
                <div className="p-4 border-b border-white/10 flex items-center gap-3">
                  <div className="w-9 h-9 bg-red-500/10 rounded-lg flex items-center justify-center">
                    <Shield className="w-4 h-4 text-red-400" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm">الأمان والحماية</h3>
                    <p className="text-xs text-muted-foreground">تصفية الرسائل القديمة والمحظورين</p>
                  </div>
                </div>
                <div className="p-3 space-y-2">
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
                </div>
              </motion.div>

              {/* ─── Response Behavior ─── */}
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
                className="bg-card/40 border border-white/10 rounded-2xl overflow-hidden">
                <div className="p-4 border-b border-white/10 flex items-center gap-3">
                  <div className="w-9 h-9 bg-cyan-500/10 rounded-lg flex items-center justify-center">
                    <SendHorizontal className="w-4 h-4 text-cyan-400" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm">سلوك الرد</h3>
                    <p className="text-xs text-muted-foreground">تخصيص كيفية إرسال الردود</p>
                  </div>
                </div>
                <div className="p-3 space-y-2">
                  <SettingRow icon={Keyboard} color="text-cyan-400" bg="bg-cyan-500/10"
                    label="مؤشر الكتابة" desc="إظهار 'جاري الكتابة' قبل الرد">
                    <ToggleSwitch checked={form.showTypingIndicator} onChange={v => setForm({ ...form, showTypingIndicator: v })} />
                  </SettingRow>
                  <SettingRow icon={Database} color="text-green-400" bg="bg-green-500/10"
                    label="حفظ المحادثات" desc="حفظ السجل في قاعدة البيانات">
                    <ToggleSwitch checked={form.saveConversations} onChange={v => setForm({ ...form, saveConversations: v })} />
                  </SettingRow>
                  <div className="bg-black/20 border border-white/5 rounded-xl p-3.5">
                    <div className="flex items-center gap-2 mb-2">
                      <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-sm font-medium">تأخير الرد</span>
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
              </motion.div>

              {/* ─── Welcome Message ─── */}
              <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
                className="bg-card/40 border border-white/10 rounded-2xl overflow-hidden">
                <div className="p-4 border-b border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 bg-yellow-500/10 rounded-lg flex items-center justify-center">
                      <BellRing className="w-4 h-4 text-yellow-400" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-sm">رسالة الترحيب</h3>
                      <p className="text-xs text-muted-foreground">تُرسل تلقائياً للأرقام الجديدة</p>
                    </div>
                  </div>
                  <ToggleSwitch checked={form.welcomeEnabled} onChange={v => setForm({ ...form, welcomeEnabled: v })} />
                </div>
                <div className="p-3">
                  <AnimatePresence>
                    {form.welcomeEnabled ? (
                      <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                        <textarea
                          value={form.welcomeMessage || ""}
                          onChange={e => setForm({ ...form, welcomeMessage: e.target.value })}
                          placeholder="مرحباً بك! كيف يمكنني مساعدتك اليوم؟"
                          rows={3}
                          className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm resize-none focus:border-primary/50 focus:outline-none"
                        />
                        {/* Preview */}
                        {form.welcomeMessage && (
                          <div className="mt-2 bg-[#005c4b]/30 border border-green-500/10 rounded-xl p-3">
                            <p className="text-xs text-muted-foreground mb-1">معاينة:</p>
                            <p className="text-sm">{form.welcomeMessage}</p>
                          </div>
                        )}
                      </motion.div>
                    ) : (
                      <div className="py-4 text-center text-xs text-muted-foreground">
                        فعّل رسالة الترحيب لإرسالها تلقائياً للمتواصلين الجدد
                      </div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
