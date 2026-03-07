/**
 * Settings Page — Enhanced Professional Design
 * إعدادات النظام مع تبويبات احترافية وتصميم عصري
 */

import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useAiConfig, useUpdateAiConfig, useAutoReplySchedule, useUpdateAutoReplySchedule, useUsers, useUserMutations } from "@/hooks/use-api";
import { exportMessages, exportConversations, exportTrainingData } from "@/hooks/use-api";
import { useAuth } from "@/lib/auth";
import {
  Bot, Clock, Users, Download, Save, Plus, Trash2, X, Image, Video,
  FileText, Music, HardDrive, Settings, Check, Cpu, Timer, Globe,
  MessageSquare, UserPlus, Shield, Sliders, Eye
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useIsMobile } from "@/hooks/use-mobile";

// ─── Skeleton ───
function SkeletonPulse({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-white/5 rounded-xl ${className}`} />;
}

function SettingsSkeleton() {
  return (
    <div className="space-y-4">
      <SkeletonPulse className="h-10 w-full" />
      <SkeletonPulse className="h-10 w-full" />
      <SkeletonPulse className="h-24 w-full" />
      <SkeletonPulse className="h-10 w-40" />
    </div>
  );
}

// ─── Toggle Switch ───
function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${checked ? "bg-primary" : "bg-gray-600"}`}
    >
      <span className={`absolute top-[2px] w-5 h-5 rounded-full bg-white transition-transform ${checked ? "right-[2px]" : "left-[2px]"}`} />
    </button>
  );
}

// ─── Tab Config ───
const tabs = [
  { id: "ai", label: "الذكاء الاصطناعي", icon: Bot },
  { id: "schedule", label: "جدولة الردود", icon: Clock },
  { id: "users", label: "المستخدمين", icon: Users, adminOnly: true },
  { id: "export", label: "التصدير", icon: Download },
  { id: "media", label: "الوسائط", icon: Image },
];

export default function SettingsPage() {
  const isMobile = useIsMobile();
  const { isSuperAdmin } = useAuth();
  const { data: aiConfig, isLoading: loadingAi } = useAiConfig();
  const { data: schedule, isLoading: loadingSchedule } = useAutoReplySchedule();
  const { data: users = [], isLoading: loadingUsers } = useUsers();
  const updateAi = useUpdateAiConfig();
  const updateSchedule = useUpdateAutoReplySchedule();
  const { create: createUser, remove: removeUser } = useUserMutations();

  const [tab, setTab] = useState("ai");
  const [aiForm, setAiForm] = useState<any>(null);
  const [scheduleForm, setScheduleForm] = useState<any>(null);
  const [showUserModal, setShowUserModal] = useState(false);
  const [userForm, setUserForm] = useState({ username: "", password: "", displayName: "", role: "viewer" });
  const [exportDates, setExportDates] = useState({ startDate: "", endDate: "" });
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");

  const [mediaSettings, setMediaSettings] = useState(() => {
    try {
      const stored = localStorage.getItem("mediaAutoDownload");
      if (stored) return JSON.parse(stored);
    } catch {}
    return { images: true, videos: true, audio: true, documents: true, maxSizeMB: 50 };
  });

  useEffect(() => { if (aiConfig) setAiForm(aiConfig); }, [aiConfig]);
  useEffect(() => { if (schedule) setScheduleForm(schedule); }, [schedule]);

  async function saveAi() {
    if (!aiForm) return;
    setSaveStatus("saving");
    await updateAi.mutateAsync(aiForm);
    setSaveStatus("saved");
    setTimeout(() => setSaveStatus("idle"), 2000);
  }

  async function saveSchedule() {
    if (!scheduleForm) return;
    setSaveStatus("saving");
    await updateSchedule.mutateAsync(scheduleForm);
    setSaveStatus("saved");
    setTimeout(() => setSaveStatus("idle"), 2000);
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    await createUser.mutateAsync(userForm);
    setShowUserModal(false);
    setUserForm({ username: "", password: "", displayName: "", role: "viewer" });
  }

  function updateMedia(key: string, value: any) {
    const updated = { ...mediaSettings, [key]: value };
    setMediaSettings(updated);
    localStorage.setItem("mediaAutoDownload", JSON.stringify(updated));
  }

  const visibleTabs = tabs.filter(t => !t.adminOnly || isSuperAdmin);

  return (
    <Layout>
      <div className="space-y-5 w-full" dir="rtl">

        {/* ─── Header ─── */}
        <header>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Settings className="w-6 h-6 text-primary" />
            الإعدادات
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">إعدادات النظام والتكوين العام</p>
        </header>

        {/* ─── Tabs ─── */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
          {visibleTabs.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 sm:px-4 py-2.5 rounded-xl flex items-center gap-2 text-sm font-medium whitespace-nowrap transition-all ${
                tab === t.id
                  ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                  : "bg-card/40 border border-white/10 hover:border-white/20 text-muted-foreground hover:text-white"
              }`}
            >
              <t.icon className="w-4 h-4" /> {t.label}
            </button>
          ))}
        </div>

        {/* ─── AI Config ─── */}
        <AnimatePresence mode="wait">
          {tab === "ai" && (
            <motion.div key="ai" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              {loadingAi || !aiForm ? <SettingsSkeleton /> : (
                <div className="bg-card/40 border border-white/10 rounded-2xl overflow-hidden">
                  <div className="p-4 sm:p-6 border-b border-white/10 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-purple-500/10 rounded-xl flex items-center justify-center">
                        <Bot className="w-5 h-5 text-purple-400" />
                      </div>
                      <div>
                        <h3 className="font-semibold">إعدادات الذكاء الاصطناعي</h3>
                        <p className="text-xs text-muted-foreground">تكوين نموذج GPT وسلوك الرد</p>
                      </div>
                    </div>
                    <label className="flex items-center gap-2">
                      <ToggleSwitch checked={aiForm.isActive} onChange={v => setAiForm({ ...aiForm, isActive: v })} />
                      <span className={`text-xs font-medium ${aiForm.isActive ? "text-green-400" : "text-red-400"}`}>
                        {aiForm.isActive ? "مفعّل" : "متوقف"}
                      </span>
                    </label>
                  </div>
                  <div className="p-4 sm:p-6 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                          <Cpu className="w-3.5 h-3.5 text-muted-foreground" /> الموديل
                        </label>
                        <select value={aiForm.model} onChange={e => setAiForm({ ...aiForm, model: e.target.value })}
                          className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none">
                          <option value="gpt-4o-mini">GPT-4o Mini (سريع)</option>
                          <option value="gpt-4o">GPT-4o (دقيق)</option>
                          <option value="gpt-4-turbo">GPT-4 Turbo</option>
                          <option value="gpt-3.5-turbo">GPT-3.5 Turbo</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                          <Sliders className="w-3.5 h-3.5 text-muted-foreground" /> الحد الأقصى للتوكنز
                        </label>
                        <input type="number" value={aiForm.maxTokens} onChange={e => setAiForm({ ...aiForm, maxTokens: Number(e.target.value) })}
                          className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none" />
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-muted-foreground" /> System Prompt
                      </label>
                      <textarea value={aiForm.systemPrompt} onChange={e => setAiForm({ ...aiForm, systemPrompt: e.target.value })} rows={4}
                        className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm resize-none focus:border-primary/50 focus:outline-none" />
                    </div>
                    <div>
                      <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                        <Shield className="w-3.5 h-3.5 text-muted-foreground" /> رسالة الفشل الاحتياطية
                      </label>
                      <input value={aiForm.fallbackResponse} onChange={e => setAiForm({ ...aiForm, fallbackResponse: e.target.value })}
                        className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none" />
                    </div>
                    <button onClick={saveAi} disabled={updateAi.isPending}
                      className={`px-6 py-2.5 rounded-xl flex items-center gap-2 text-sm font-medium transition-all ${
                        saveStatus === "saved" ? "bg-green-600 text-white" : "bg-primary text-primary-foreground hover:bg-primary/90"
                      }`}>
                      {saveStatus === "saving" ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : saveStatus === "saved" ? (
                        <Check className="w-4 h-4" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      {saveStatus === "saving" ? "جاري الحفظ..." : saveStatus === "saved" ? "تم الحفظ!" : "حفظ"}
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* ─── Schedule ─── */}
          {tab === "schedule" && (
            <motion.div key="schedule" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              {loadingSchedule || !scheduleForm ? <SettingsSkeleton /> : (
                <div className="bg-card/40 border border-white/10 rounded-2xl overflow-hidden">
                  <div className="p-4 sm:p-6 border-b border-white/10 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-blue-500/10 rounded-xl flex items-center justify-center">
                        <Clock className="w-5 h-5 text-blue-400" />
                      </div>
                      <div>
                        <h3 className="font-semibold">جدولة ساعات العمل</h3>
                        <p className="text-xs text-muted-foreground">تحديد أوقات الرد التلقائي</p>
                      </div>
                    </div>
                    <label className="flex items-center gap-2">
                      <ToggleSwitch checked={scheduleForm.isActive} onChange={v => setScheduleForm({ ...scheduleForm, isActive: v })} />
                      <span className={`text-xs font-medium ${scheduleForm.isActive ? "text-green-400" : "text-red-400"}`}>
                        {scheduleForm.isActive ? "مفعّل" : "متوقف"}
                      </span>
                    </label>
                  </div>
                  <div className="p-4 sm:p-6 space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                          <Timer className="w-3.5 h-3.5 text-muted-foreground" /> بداية العمل
                        </label>
                        <input type="number" min="0" max="23" value={scheduleForm.workStartHour}
                          onChange={e => setScheduleForm({ ...scheduleForm, workStartHour: Number(e.target.value) })}
                          className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none" />
                      </div>
                      <div>
                        <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                          <Timer className="w-3.5 h-3.5 text-muted-foreground" /> نهاية العمل
                        </label>
                        <input type="number" min="0" max="23" value={scheduleForm.workEndHour}
                          onChange={e => setScheduleForm({ ...scheduleForm, workEndHour: Number(e.target.value) })}
                          className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none" />
                      </div>
                      <div>
                        <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                          <Globe className="w-3.5 h-3.5 text-muted-foreground" /> المنطقة الزمنية
                        </label>
                        <input value={scheduleForm.timezone} onChange={e => setScheduleForm({ ...scheduleForm, timezone: e.target.value })}
                          className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none" />
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-muted-foreground" /> رسالة خارج ساعات العمل
                      </label>
                      <textarea value={scheduleForm.outsideHoursMessage} onChange={e => setScheduleForm({ ...scheduleForm, outsideHoursMessage: e.target.value })}
                        rows={2} className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm resize-none focus:border-primary/50 focus:outline-none" />
                    </div>
                    <button onClick={saveSchedule} disabled={updateSchedule.isPending}
                      className={`px-6 py-2.5 rounded-xl flex items-center gap-2 text-sm font-medium transition-all ${
                        saveStatus === "saved" ? "bg-green-600 text-white" : "bg-primary text-primary-foreground hover:bg-primary/90"
                      }`}>
                      {saveStatus === "saving" ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : saveStatus === "saved" ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                      {saveStatus === "saving" ? "جاري الحفظ..." : saveStatus === "saved" ? "تم الحفظ!" : "حفظ"}
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* ─── Users ─── */}
          {tab === "users" && isSuperAdmin && (
            <motion.div key="users" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <div className="bg-card/40 border border-white/10 rounded-2xl overflow-hidden">
                <div className="p-4 sm:p-6 border-b border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-green-500/10 rounded-xl flex items-center justify-center">
                      <Users className="w-5 h-5 text-green-400" />
                    </div>
                    <div>
                      <h3 className="font-semibold">إدارة المستخدمين</h3>
                      <p className="text-xs text-muted-foreground">{users.length} مستخدم مسجل</p>
                    </div>
                  </div>
                  <button onClick={() => setShowUserModal(true)}
                    className="px-3 py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-sm flex items-center gap-1.5">
                    <Plus className="w-4 h-4" /> إضافة
                  </button>
                </div>
                <div className="p-4 sm:p-6 space-y-2">
                  {loadingUsers ? (
                    <div className="space-y-2">{[1,2,3].map(i => <SkeletonPulse key={i} className="h-14 w-full" />)}</div>
                  ) : users.map((u: any) => (
                    <motion.div
                      key={u.id}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      className="bg-black/20 border border-white/5 rounded-xl p-3 sm:p-4 flex items-center justify-between hover:border-white/10 transition-colors"
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 bg-primary/10 rounded-full flex items-center justify-center">
                          <Users className="w-4 h-4 text-primary" />
                        </div>
                        <div>
                          <div className="font-medium text-sm flex items-center gap-2">
                            {u.displayName}
                            <span className="text-xs text-muted-foreground">@{u.username}</span>
                          </div>
                          <span className={`text-xs px-2 py-0.5 rounded-full ${
                            u.role === "super_admin" ? "bg-red-500/15 text-red-400" :
                            u.role === "admin" ? "bg-yellow-500/15 text-yellow-400" :
                            u.role === "moderator" ? "bg-blue-500/15 text-blue-400" :
                            "bg-gray-500/15 text-gray-400"
                          }`}>
                            {u.role === "super_admin" ? "مدير أعلى" : u.role === "admin" ? "مدير" : u.role === "moderator" ? "مشرف" : "مشاهد"}
                          </span>
                        </div>
                      </div>
                      {u.role !== "super_admin" && (
                        <button onClick={() => removeUser.mutate(u.id)} className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </motion.div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* ─── Export ─── */}
          {tab === "export" && (
            <motion.div key="export" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <div className="bg-card/40 border border-white/10 rounded-2xl overflow-hidden">
                <div className="p-4 sm:p-6 border-b border-white/10">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-cyan-500/10 rounded-xl flex items-center justify-center">
                      <Download className="w-5 h-5 text-cyan-400" />
                    </div>
                    <div>
                      <h3 className="font-semibold">تصدير البيانات</h3>
                      <p className="text-xs text-muted-foreground">تصدير الرسائل والمحادثات وبيانات التدريب</p>
                    </div>
                  </div>
                </div>
                <div className="p-4 sm:p-6 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium mb-1.5 block">من تاريخ</label>
                      <input type="date" value={exportDates.startDate} onChange={e => setExportDates({ ...exportDates, startDate: e.target.value })}
                        className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none" />
                    </div>
                    <div>
                      <label className="text-sm font-medium mb-1.5 block">إلى تاريخ</label>
                      <input type="date" value={exportDates.endDate} onChange={e => setExportDates({ ...exportDates, endDate: e.target.value })}
                        className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none" />
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <button onClick={() => exportMessages(exportDates)}
                      className="bg-blue-500/10 border border-blue-500/20 text-blue-400 px-4 py-3 rounded-xl flex items-center justify-center gap-2 hover:bg-blue-500/20 transition-colors text-sm">
                      <Download className="w-4 h-4" /> الرسائل (JSON)
                    </button>
                    <button onClick={() => exportConversations(exportDates)}
                      className="bg-green-500/10 border border-green-500/20 text-green-400 px-4 py-3 rounded-xl flex items-center justify-center gap-2 hover:bg-green-500/20 transition-colors text-sm">
                      <Download className="w-4 h-4" /> المحادثات (JSON)
                    </button>
                    <button onClick={() => exportTrainingData(exportDates)}
                      className="bg-purple-500/10 border border-purple-500/20 text-purple-400 px-4 py-3 rounded-xl flex items-center justify-center gap-2 hover:bg-purple-500/20 transition-colors text-sm">
                      <Download className="w-4 h-4" /> بيانات التدريب (JSONL)
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground bg-black/20 rounded-lg p-3">
                    💡 بيانات التدريب بصيغة JSONL متوافقة مع OpenAI Fine-tuning
                  </p>
                </div>
              </div>
            </motion.div>
          )}

          {/* ─── Media ─── */}
          {tab === "media" && (
            <motion.div key="media" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              <div className="bg-card/40 border border-white/10 rounded-2xl overflow-hidden">
                <div className="p-4 sm:p-6 border-b border-white/10">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-pink-500/10 rounded-xl flex items-center justify-center">
                      <Image className="w-5 h-5 text-pink-400" />
                    </div>
                    <div>
                      <h3 className="font-semibold">إعدادات التحميل التلقائي</h3>
                      <p className="text-xs text-muted-foreground">تخصيص أنواع الوسائط المحملة تلقائياً</p>
                    </div>
                  </div>
                </div>
                <div className="p-4 sm:p-6 space-y-3">
                  {[
                    { key: "images", label: "الصور", desc: "تحميل الصور والملصقات تلقائياً", icon: Image, color: "text-blue-400", bg: "bg-blue-500/15" },
                    { key: "videos", label: "الفيديو", desc: "تحميل مقاطع الفيديو تلقائياً", icon: Video, color: "text-purple-400", bg: "bg-purple-500/15" },
                    { key: "audio", label: "الصوت", desc: "تحميل الملفات الصوتية والرسائل الصوتية", icon: Music, color: "text-green-400", bg: "bg-green-500/15" },
                    { key: "documents", label: "المستندات", desc: "تحميل الملفات والمستندات (PDF, DOC...)", icon: FileText, color: "text-orange-400", bg: "bg-orange-500/15" },
                  ].map(item => (
                    <label key={item.key} className="flex items-center justify-between bg-black/20 border border-white/5 rounded-xl p-4 cursor-pointer hover:border-white/10 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className={`w-10 h-10 rounded-xl ${item.bg} flex items-center justify-center`}>
                          <item.icon className={`w-5 h-5 ${item.color}`} />
                        </div>
                        <div>
                          <p className="font-medium text-sm">{item.label}</p>
                          <p className="text-xs text-muted-foreground">{item.desc}</p>
                        </div>
                      </div>
                      <ToggleSwitch checked={mediaSettings[item.key]} onChange={v => updateMedia(item.key, v)} />
                    </label>
                  ))}

                  {/* Max file size */}
                  <div className="bg-black/20 border border-white/5 rounded-xl p-4 mt-2">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-yellow-500/15 flex items-center justify-center">
                        <HardDrive className="w-5 h-5 text-yellow-400" />
                      </div>
                      <div>
                        <p className="font-medium text-sm">الحد الأقصى لحجم الملف</p>
                        <p className="text-xs text-muted-foreground">الملفات الأكبر لن تحمل تلقائياً</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <input type="range" min="5" max="200" step="5" value={mediaSettings.maxSizeMB}
                        onChange={e => updateMedia("maxSizeMB", Number(e.target.value))}
                        className="flex-1 accent-primary" />
                      <span className="text-sm font-mono bg-black/30 border border-white/10 px-3 py-1 rounded-lg min-w-[70px] text-center">
                        {mediaSettings.maxSizeMB} MB
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground bg-black/20 rounded-lg p-3">
                    💡 عند إيقاف التحميل التلقائي، ستظهر الوسائط كروابط قابلة للنقر. يتم حفظ الإعدادات محلياً في المتصفح.
                  </p>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ═══ User Modal ═══ */}
        <AnimatePresence>
          {showUserModal && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
              onClick={() => setShowUserModal(false)}>
              <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
                onClick={e => e.stopPropagation()} className="bg-card border border-white/10 rounded-2xl w-full max-w-md shadow-2xl">
                <div className="p-4 border-b border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-primary/15 rounded-lg flex items-center justify-center">
                      <UserPlus className="w-4 h-4 text-primary" />
                    </div>
                    <h3 className="font-semibold">إضافة مستخدم</h3>
                  </div>
                  <button onClick={() => setShowUserModal(false)} className="p-1.5 rounded-lg hover:bg-white/10"><X className="w-5 h-5" /></button>
                </div>
                <form onSubmit={handleCreateUser} className="p-4 space-y-4" dir="rtl">
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">اسم المستخدم</label>
                    <input value={userForm.username} onChange={e => setUserForm({ ...userForm, username: e.target.value })} required
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none" dir="ltr" />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">كلمة المرور</label>
                    <input type="password" value={userForm.password} onChange={e => setUserForm({ ...userForm, password: e.target.value })} required
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none" dir="ltr" />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">الاسم المعروض</label>
                    <input value={userForm.displayName} onChange={e => setUserForm({ ...userForm, displayName: e.target.value })} required
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none" />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">الصلاحية</label>
                    <select value={userForm.role} onChange={e => setUserForm({ ...userForm, role: e.target.value })}
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none">
                      <option value="viewer">مشاهد</option>
                      <option value="moderator">مشرف</option>
                      <option value="admin">مدير</option>
                    </select>
                  </div>
                  <button type="submit" disabled={createUser.isPending}
                    className="w-full bg-primary text-primary-foreground py-2.5 rounded-xl hover:bg-primary/90 text-sm font-medium flex items-center justify-center gap-2">
                    {createUser.isPending ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <><Check className="w-4 h-4" /> إنشاء</>}
                  </button>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Layout>
  );
}
