import { useState, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useAiConfig, useUpdateAiConfig, useAutoReplySchedule, useUpdateAutoReplySchedule, useUsers, useUserMutations } from "@/hooks/use-api";
import { exportMessages, exportConversations, exportTrainingData } from "@/hooks/use-api";
import { useAuth } from "@/lib/auth";
import { Bot, Clock, Users, Download, Save, Plus, Trash2, X } from "lucide-react";

export default function SettingsPage() {
  const { isSuperAdmin } = useAuth();
  const { data: aiConfig } = useAiConfig();
  const { data: schedule } = useAutoReplySchedule();
  const { data: users = [] } = useUsers();
  const updateAi = useUpdateAiConfig();
  const updateSchedule = useUpdateAutoReplySchedule();
  const { create: createUser, remove: removeUser } = useUserMutations();
  
  const [tab, setTab] = useState<"ai" | "schedule" | "users" | "export">("ai");
  const [aiForm, setAiForm] = useState<any>(null);
  const [scheduleForm, setScheduleForm] = useState<any>(null);
  const [showUserModal, setShowUserModal] = useState(false);
  const [userForm, setUserForm] = useState({ username: "", password: "", displayName: "", role: "viewer" });
  const [exportDates, setExportDates] = useState({ startDate: "", endDate: "" });

  useEffect(() => { if (aiConfig) setAiForm(aiConfig); }, [aiConfig]);
  useEffect(() => { if (schedule) setScheduleForm(schedule); }, [schedule]);

  async function saveAi() {
    if (aiForm) await updateAi.mutateAsync(aiForm);
  }

  async function saveSchedule() {
    if (scheduleForm) await updateSchedule.mutateAsync(scheduleForm);
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    await createUser.mutateAsync(userForm);
    setShowUserModal(false);
    setUserForm({ username: "", password: "", displayName: "", role: "viewer" });
  }

  return (
    <Layout>
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-bold">الإعدادات</h1>
          <p className="text-muted-foreground">إعدادات النظام والتكوين</p>
        </header>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-white/10 pb-3">
          <button onClick={() => setTab("ai")} className={`px-4 py-2 rounded-lg flex items-center gap-2 ${tab === "ai" ? "bg-primary text-primary-foreground" : "hover:bg-white/10"}`}>
            <Bot className="w-4 h-4" /> الذكاء الاصطناعي
          </button>
          <button onClick={() => setTab("schedule")} className={`px-4 py-2 rounded-lg flex items-center gap-2 ${tab === "schedule" ? "bg-primary text-primary-foreground" : "hover:bg-white/10"}`}>
            <Clock className="w-4 h-4" /> جدولة الردود
          </button>
          {isSuperAdmin && (
            <button onClick={() => setTab("users")} className={`px-4 py-2 rounded-lg flex items-center gap-2 ${tab === "users" ? "bg-primary text-primary-foreground" : "hover:bg-white/10"}`}>
              <Users className="w-4 h-4" /> المستخدمين
            </button>
          )}
          <button onClick={() => setTab("export")} className={`px-4 py-2 rounded-lg flex items-center gap-2 ${tab === "export" ? "bg-primary text-primary-foreground" : "hover:bg-white/10"}`}>
            <Download className="w-4 h-4" /> التصدير
          </button>
        </div>

        {/* AI Config */}
        {tab === "ai" && aiForm && (
          <div className="bg-card/40 border border-white/10 rounded-xl p-6 space-y-4">
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={aiForm.isActive} onChange={e => setAiForm({...aiForm, isActive: e.target.checked})} className="w-5 h-5" />
              <span className="font-medium">تفعيل الرد بالذكاء الاصطناعي</span>
            </label>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm">الموديل</label>
                <select value={aiForm.model} onChange={e => setAiForm({...aiForm, model: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                  <option value="gpt-4o-mini">GPT-4o Mini (سريع)</option>
                  <option value="gpt-4o">GPT-4o (دقيق)</option>
                  <option value="gpt-4-turbo">GPT-4 Turbo</option>
                  <option value="gpt-3.5-turbo">GPT-3.5 Turbo</option>
                </select>
              </div>
              <div>
                <label className="text-sm">الحد الأقصى للتوكنز</label>
                <input type="number" value={aiForm.maxTokens} onChange={e => setAiForm({...aiForm, maxTokens: Number(e.target.value)})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
              </div>
            </div>
            <div>
              <label className="text-sm">System Prompt</label>
              <textarea value={aiForm.systemPrompt} onChange={e => setAiForm({...aiForm, systemPrompt: e.target.value})} rows={4} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
            </div>
            <div>
              <label className="text-sm">رسالة الفشل الاحتياطية</label>
              <input value={aiForm.fallbackResponse} onChange={e => setAiForm({...aiForm, fallbackResponse: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
            </div>
            <button onClick={saveAi} disabled={updateAi.isPending} className="bg-primary text-primary-foreground px-6 py-2 rounded-lg flex items-center gap-2">
              <Save className="w-4 h-4" /> حفظ
            </button>
          </div>
        )}

        {/* Schedule */}
        {tab === "schedule" && scheduleForm && (
          <div className="bg-card/40 border border-white/10 rounded-xl p-6 space-y-4">
            <label className="flex items-center gap-3">
              <input type="checkbox" checked={scheduleForm.isActive} onChange={e => setScheduleForm({...scheduleForm, isActive: e.target.checked})} className="w-5 h-5" />
              <span className="font-medium">تفعيل جدولة ساعات العمل</span>
            </label>
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="text-sm">بداية العمل</label>
                <input type="number" min="0" max="23" value={scheduleForm.workStartHour} onChange={e => setScheduleForm({...scheduleForm, workStartHour: Number(e.target.value)})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="text-sm">نهاية العمل</label>
                <input type="number" min="0" max="23" value={scheduleForm.workEndHour} onChange={e => setScheduleForm({...scheduleForm, workEndHour: Number(e.target.value)})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="text-sm">المنطقة الزمنية</label>
                <input value={scheduleForm.timezone} onChange={e => setScheduleForm({...scheduleForm, timezone: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
              </div>
            </div>
            <div>
              <label className="text-sm">رسالة خارج ساعات العمل</label>
              <textarea value={scheduleForm.outsideHoursMessage} onChange={e => setScheduleForm({...scheduleForm, outsideHoursMessage: e.target.value})} rows={2} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
            </div>
            <button onClick={saveSchedule} disabled={updateSchedule.isPending} className="bg-primary text-primary-foreground px-6 py-2 rounded-lg flex items-center gap-2">
              <Save className="w-4 h-4" /> حفظ
            </button>
          </div>
        )}

        {/* Users */}
        {tab === "users" && isSuperAdmin && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button onClick={() => setShowUserModal(true)} className="bg-primary text-primary-foreground px-4 py-2 rounded-xl flex items-center gap-2">
                <Plus className="w-4 h-4" /> إضافة مستخدم
              </button>
            </div>
            <div className="space-y-2">
              {users.map((u: any) => (
                <div key={u.id} className="bg-card/40 border border-white/10 rounded-lg p-3 flex items-center justify-between">
                  <div>
                    <span className="font-medium">{u.displayName}</span>
                    <span className="text-sm text-muted-foreground ml-2">@{u.username}</span>
                    <span className={`text-xs ml-2 px-2 py-0.5 rounded ${u.role === "super_admin" ? "bg-red-500/20 text-red-400" : u.role === "admin" ? "bg-yellow-500/20 text-yellow-400" : "bg-gray-500/20"}`}>
                      {u.role}
                    </span>
                  </div>
                  {u.role !== "super_admin" && (
                    <button onClick={() => removeUser.mutate(u.id)} className="p-1 hover:bg-red-500/20 text-red-400 rounded"><Trash2 className="w-4 h-4" /></button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Export */}
        {tab === "export" && (
          <div className="bg-card/40 border border-white/10 rounded-xl p-6 space-y-4">
            <h3 className="font-semibold">تصدير البيانات</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm">من تاريخ</label>
                <input type="date" value={exportDates.startDate} onChange={e => setExportDates({...exportDates, startDate: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
              </div>
              <div>
                <label className="text-sm">إلى تاريخ</label>
                <input type="date" value={exportDates.endDate} onChange={e => setExportDates({...exportDates, endDate: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <button onClick={() => exportMessages(exportDates)} className="bg-blue-500/20 text-blue-400 px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-500/30">
                <Download className="w-4 h-4" /> تصدير الرسائل (JSON)
              </button>
              <button onClick={() => exportConversations(exportDates)} className="bg-green-500/20 text-green-400 px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-green-500/30">
                <Download className="w-4 h-4" /> تصدير المحادثات (JSON)
              </button>
              <button onClick={() => exportTrainingData(exportDates)} className="bg-purple-500/20 text-purple-400 px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-purple-500/30">
                <Download className="w-4 h-4" /> بيانات التدريب (JSONL)
              </button>
            </div>
            <p className="text-xs text-muted-foreground">بيانات التدريب بصيغة JSONL متوافقة مع OpenAI Fine-tuning</p>
          </div>
        )}

        {/* User Modal */}
        {showUserModal && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
            <div className="bg-card border border-white/10 rounded-2xl w-full max-w-md">
              <div className="p-4 border-b border-white/10 flex items-center justify-between">
                <h3 className="font-semibold">إضافة مستخدم</h3>
                <button onClick={() => setShowUserModal(false)}><X className="w-5 h-5" /></button>
              </div>
              <form onSubmit={handleCreateUser} className="p-4 space-y-4">
                <div>
                  <label className="text-sm">اسم المستخدم</label>
                  <input value={userForm.username} onChange={e => setUserForm({...userForm, username: e.target.value})} required className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" dir="ltr" />
                </div>
                <div>
                  <label className="text-sm">كلمة المرور</label>
                  <input type="password" value={userForm.password} onChange={e => setUserForm({...userForm, password: e.target.value})} required className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" dir="ltr" />
                </div>
                <div>
                  <label className="text-sm">الاسم المعروض</label>
                  <input value={userForm.displayName} onChange={e => setUserForm({...userForm, displayName: e.target.value})} required className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="text-sm">الصلاحية</label>
                  <select value={userForm.role} onChange={e => setUserForm({...userForm, role: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                    <option value="viewer">مشاهد</option>
                    <option value="moderator">مشرف</option>
                    <option value="admin">مدير</option>
                  </select>
                </div>
                <button type="submit" className="w-full bg-primary text-primary-foreground py-2 rounded-lg">إنشاء</button>
              </form>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
