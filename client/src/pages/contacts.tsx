import { useState } from "react";
import { Layout } from "@/components/layout";
import { useContacts, useContactMutations } from "@/hooks/use-api";
import { Plus, Search, Ban, CheckCircle, Trash2, Edit, X, User, Phone, Users } from "lucide-react";
import { motion } from "framer-motion";
import { format } from "date-fns";

const categories = [
  { value: "normal", label: "عادي", color: "bg-gray-500" },
  { value: "vip", label: "VIP", color: "bg-yellow-500" },
  { value: "blocked", label: "محظور", color: "bg-red-500" },
  { value: "whitelist", label: "القائمة البيضاء", color: "bg-green-500" },
];

export default function ContactsPage() {
  const [search, setSearch] = useState("");
  const [filterBlocked, setFilterBlocked] = useState<string>("");
  const { data: contacts = [], isLoading } = useContacts({ search, blocked: filterBlocked });
  const { create, update, remove, block, unblock } = useContactMutations();
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [form, setForm] = useState({ phone: "", name: "", category: "normal", notes: "", platform: "whatsapp" });

  function openNew() {
    setEditing(null);
    setForm({ phone: "", name: "", category: "normal", notes: "", platform: "whatsapp" });
    setShowModal(true);
  }

  function openEdit(c: any) {
    setEditing(c);
    setForm({ phone: c.phone, name: c.name || "", category: c.category, notes: c.notes || "", platform: c.platform });
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (editing) {
      await update.mutateAsync({ id: editing.id, data: form });
    } else {
      await create.mutateAsync(form);
    }
    setShowModal(false);
  }

  return (
    <Layout>
      <div className="space-y-6">
        <header className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">جهات الاتصال</h1>
            <p className="text-muted-foreground">إدارة جهات الاتصال والقوائم</p>
          </div>
          <button onClick={openNew} className="bg-primary text-primary-foreground px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/90">
            <Plus className="w-4 h-4" /> إضافة جهة اتصال
          </button>
        </header>

        {/* Filters */}
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالاسم أو الرقم..."
              className="w-full bg-card/40 border border-white/10 rounded-xl pr-10 pl-4 py-2"
            />
          </div>
          <select value={filterBlocked} onChange={(e) => setFilterBlocked(e.target.value)} className="bg-card/40 border border-white/10 rounded-xl px-4 py-2">
            <option value="">الكل</option>
            <option value="false">النشطين</option>
            <option value="true">المحظورين</option>
          </select>
        </div>

        {/* Contacts List */}
        {isLoading ? (
          <div className="space-y-3">{[1,2,3,4].map(i => <div key={i} className="h-16 bg-card/20 animate-pulse rounded-xl" />)}</div>
        ) : contacts.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">لا توجد جهات اتصال</div>
        ) : (
          <div className="space-y-2">
            {contacts.map((c: any, idx: number) => (
              <motion.div
                key={c.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.03 }}
                className={`bg-card/40 border rounded-xl p-4 flex items-center justify-between ${c.isBlocked ? "border-red-500/30" : "border-white/10"}`}
              >
                <div className="flex items-center gap-4">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center ${c.isBlocked ? "bg-red-500/20" : c.phone?.includes("-") ? "bg-blue-500/20" : "bg-primary/20"}`}>
                    {c.phone?.includes("-") ? <Users className="w-5 h-5 text-blue-400" /> : <User className={`w-5 h-5 ${c.isBlocked ? "text-red-400" : "text-primary"}`} />}
                  </div>
                  <div>
                    <div className="font-medium flex items-center gap-2">
                      {c.name || "بدون اسم"}
                      <span className={`w-2 h-2 rounded-full ${categories.find(cat => cat.value === c.category)?.color}`} />
                      {c.phone?.includes("-") && <span className="text-xs bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded">مجموعة</span>}
                      {c.isBlocked && <span className="text-xs bg-red-500/20 text-red-400 px-2 py-0.5 rounded">محظور</span>}
                    </div>
                    <div className="text-sm text-muted-foreground flex items-center gap-2">
                      <Phone className="w-3 h-3" /> {c.phone}
                      <span className="text-xs">• {c.platform}</span>
                      <span className="text-xs">• {c.totalMessages} رسالة</span>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {c.lastMessageAt && (
                    <span className="text-xs text-muted-foreground hidden md:block">
                      آخر رسالة: {format(new Date(c.lastMessageAt), "d/M HH:mm")}
                    </span>
                  )}
                  <button onClick={() => openEdit(c)} className="p-2 hover:bg-white/10 rounded-lg"><Edit className="w-4 h-4" /></button>
                  {c.isBlocked ? (
                    <button onClick={() => unblock.mutate(c.id)} className="p-2 hover:bg-green-500/20 text-green-400 rounded-lg"><CheckCircle className="w-4 h-4" /></button>
                  ) : (
                    <button onClick={() => block.mutate({ id: c.id, reason: "حظر يدوي" })} className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg"><Ban className="w-4 h-4" /></button>
                  )}
                  <button onClick={() => remove.mutate(c.id)} className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {/* Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
            <div className="bg-card border border-white/10 rounded-2xl w-full max-w-md">
              <div className="p-4 border-b border-white/10 flex items-center justify-between">
                <h3 className="font-semibold">{editing ? "تعديل جهة الاتصال" : "جهة اتصال جديدة"}</h3>
                <button onClick={() => setShowModal(false)}><X className="w-5 h-5" /></button>
              </div>
              <form onSubmit={handleSubmit} className="p-4 space-y-4">
                <div>
                  <label className="text-sm font-medium">رقم الهاتف</label>
                  <input value={form.phone} onChange={e => setForm({...form, phone: e.target.value})} required disabled={!!editing} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2 disabled:opacity-50" dir="ltr" />
                </div>
                <div>
                  <label className="text-sm font-medium">الاسم</label>
                  <input value={form.name} onChange={e => setForm({...form, name: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">التصنيف</label>
                    <select value={form.category} onChange={e => setForm({...form, category: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                      {categories.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">المنصة</label>
                    <select value={form.platform} onChange={e => setForm({...form, platform: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                      <option value="whatsapp">WhatsApp</option>
                      <option value="telegram">Telegram</option>
                      <option value="other">أخرى</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium">ملاحظات</label>
                  <textarea value={form.notes} onChange={e => setForm({...form, notes: e.target.value})} rows={2} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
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
