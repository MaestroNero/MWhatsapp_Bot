import { useState } from "react";
import { Layout } from "@/components/layout";
import { useGroups, useGroupMutations } from "@/hooks/use-api";
import { Plus, Edit, Trash2, X, UsersIcon, CheckCircle } from "lucide-react";
import { motion } from "framer-motion";

const replyModes = [
  { value: "all", label: "السماح للجميع" },
  { value: "whitelist", label: "القائمة البيضاء فقط" },
  { value: "admin_only", label: "المدراء فقط" },
  { value: "none", label: "تعطيل الردود" },
];

export default function GroupsPage() {
  const { data: groups = [], isLoading } = useGroups();
  const { create, update, remove } = useGroupMutations();
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({
    groupId: "",
    name: "",
    platform: "whatsapp",
    replyMode: "all",
    whitelistedUsers: "",
    isActive: true,
    aiEnabled: true,
  });

  function openNew() {
    setEditing(null);
    setForm({ groupId: "", name: "", platform: "whatsapp", replyMode: "all", whitelistedUsers: "", isActive: true, aiEnabled: true });
    setShowModal(true);
  }

  function openEdit(g: any) {
    setEditing(g);
    setForm({
      ...g,
      whitelistedUsers: (g.whitelistedUsers || []).join(", "),
    });
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const data = {
      ...form,
      whitelistedUsers: form.whitelistedUsers ? form.whitelistedUsers.split(",").map(u => u.trim()).filter(Boolean) : [],
    };
    if (editing) {
      await update.mutateAsync({ id: editing.id, data });
    } else {
      await create.mutateAsync(data);
    }
    setShowModal(false);
  }

  return (
    <Layout>
      <div className="space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2"><UsersIcon className="w-6 h-6" /> المجموعات</h1>
            <p className="text-muted-foreground">إدارة إعدادات المجموعات والصلاحيات</p>
          </div>
          <button onClick={openNew} className="bg-primary text-primary-foreground px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/90">
            <Plus className="w-4 h-4" /> إضافة مجموعة
          </button>
        </header>

        {isLoading ? (
          <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-20 bg-card/20 animate-pulse rounded-xl" />)}</div>
        ) : groups.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">لا توجد مجموعات مسجلة</div>
        ) : (
          <div className="space-y-3">
            {groups.map((g: any, idx: number) => (
              <motion.div
                key={g.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                className="bg-card/40 border border-white/10 rounded-xl p-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className={`w-2 h-2 rounded-full ${g.isActive ? "bg-green-500" : "bg-gray-500"}`} />
                    <div>
                      <div className="font-medium flex items-center gap-2">
                        {g.name || g.groupId}
                        <span className="text-xs bg-white/10 px-2 py-0.5 rounded">{g.platform}</span>
                      </div>
                      <div className="text-sm text-muted-foreground flex items-center gap-2">
                        <span>{replyModes.find(r => r.value === g.replyMode)?.label}</span>
                        {g.aiEnabled && <span className="text-xs text-primary">• AI مفعل</span>}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {g.whitelistedUsers?.length > 0 && (
                      <span className="text-xs text-muted-foreground">{g.whitelistedUsers.length} مستخدم مسموح</span>
                    )}
                    <button onClick={() => openEdit(g)} className="p-2 hover:bg-white/10 rounded-lg"><Edit className="w-4 h-4" /></button>
                    <button onClick={() => remove.mutate(g.id)} className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {/* Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
            <div className="bg-card border border-white/10 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
              <div className="p-4 border-b border-white/10 flex items-center justify-between">
                <h3 className="font-semibold">{editing ? "تعديل المجموعة" : "إضافة مجموعة"}</h3>
                <button onClick={() => setShowModal(false)}><X className="w-5 h-5" /></button>
              </div>
              <form onSubmit={handleSubmit} className="p-4 space-y-4">
                <div>
                  <label className="text-sm font-medium">معرف المجموعة (Group ID)</label>
                  <input value={form.groupId} onChange={e => setForm({...form, groupId: e.target.value})} required disabled={!!editing} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2 disabled:opacity-50" dir="ltr" />
                </div>
                <div>
                  <label className="text-sm font-medium">اسم المجموعة</label>
                  <input value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">المنصة</label>
                    <select value={form.platform} onChange={e => setForm({...form, platform: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                      <option value="whatsapp">WhatsApp</option>
                      <option value="telegram">Telegram</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">وضع الرد</label>
                    <select value={form.replyMode} onChange={e => setForm({...form, replyMode: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                      {replyModes.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium">المستخدمون المسموح لهم (مفصولة بفاصلة)</label>
                  <textarea value={form.whitelistedUsers} onChange={e => setForm({...form, whitelistedUsers: e.target.value})} rows={2} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" placeholder="+9661234567890, +9660987654321" dir="ltr" />
                  <p className="text-xs text-muted-foreground mt-1">أرقام الهواتف المسموح لها بالتفاعل في وضع القائمة البيضاء</p>
                </div>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={form.isActive} onChange={e => setForm({...form, isActive: e.target.checked})} />
                    <span className="text-sm">تفعيل المجموعة</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={form.aiEnabled} onChange={e => setForm({...form, aiEnabled: e.target.checked})} />
                    <span className="text-sm">تفعيل AI</span>
                  </label>
                </div>
                <button type="submit" className="w-full bg-primary text-primary-foreground py-2 rounded-lg hover:bg-primary/90">حفظ</button>
              </form>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
