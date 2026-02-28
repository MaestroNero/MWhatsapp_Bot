import { useState } from "react";
import { Layout } from "@/components/layout";
import { useTemplates, useTemplateMutations } from "@/hooks/use-api";
import { Plus, Edit, Trash2, X, FileText, Eye } from "lucide-react";
import { motion } from "framer-motion";

const categories = [
  { value: "welcome", label: "ترحيب" },
  { value: "pricing", label: "أسعار" },
  { value: "faq", label: "أسئلة شائعة" },
  { value: "support", label: "دعم" },
  { value: "closing", label: "إغلاق المحادثة" },
  { value: "other", label: "أخرى" },
];

export default function TemplatesPage() {
  const { data: templates = [], isLoading } = useTemplates();
  const { create, update, remove } = useTemplateMutations();
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [preview, setPreview] = useState<any>(null);
  const [form, setForm] = useState({ name: "", category: "other", content: "", variables: "", isActive: true });

  function openNew() {
    setEditing(null);
    setForm({ name: "", category: "other", content: "", variables: "", isActive: true });
    setShowModal(true);
  }

  function openEdit(t: any) {
    setEditing(t);
    // t.variables is stored as a string in the database
    setForm({ ...t, variables: t.variables || "" });
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (editing) {
      // Strip non-updatable fields before sending
      const { id, createdAt, updatedAt, usageCount, ...rest } = form as any;
      const updateData = { ...rest, variables: rest.variables || "" };
      await update.mutateAsync({ id: editing.id, data: updateData });
    } else {
      const data = { ...form, variables: form.variables || "" };
      await create.mutateAsync(data);
    }
    setShowModal(false);
  }

  function parseVariables(content: string, variables: string | string[]): string {
    let result = content;
    // Handle variables as string (comma-separated) or array
    const varArray = typeof variables === 'string' 
      ? variables.split(',').map(v => v.trim()).filter(Boolean)
      : (variables || []);
    varArray.forEach(v => {
      result = result.replace(new RegExp(`{{${v}}}`, 'g'), `<span class="text-primary">[${v}]</span>`);
    });
    return result;
  }

  return (
    <Layout>
      <div className="space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2"><FileText className="w-6 h-6" /> القوالب</h1>
            <p className="text-muted-foreground">إدارة قوالب الردود الجاهزة</p>
          </div>
          <button onClick={openNew} className="bg-primary text-primary-foreground px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/90">
            <Plus className="w-4 h-4" /> إضافة قالب
          </button>
        </header>

        <p className="text-sm text-muted-foreground bg-card/20 rounded-lg p-3">
          💡 استخدم المتغيرات مثل <code className="text-primary">{"{{name}}"}</code> و <code className="text-primary">{"{{phone}}"}</code> في القوالب ليتم استبدالها تلقائياً
        </p>

        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">{[1,2,3,4].map(i => <div key={i} className="h-32 bg-card/20 animate-pulse rounded-xl" />)}</div>
        ) : templates.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">لا توجد قوالب</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {templates.map((t: any, idx: number) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: idx * 0.05 }}
                className="bg-card/40 border border-white/10 rounded-xl p-4"
              >
                <div className="flex items-start justify-between mb-2">
                  <div>
                    <div className="font-medium flex items-center gap-2">
                      {t.name}
                      <span className="text-xs bg-muted px-2 py-0.5 rounded">{categories.find(c => c.value === t.category)?.label}</span>
                    </div>
                    {t.variables && t.variables.length > 0 && (
                      <div className="text-xs text-muted-foreground mt-1">
                        المتغيرات: {typeof t.variables === 'string' ? t.variables : t.variables.join(", ")}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => setPreview(t)} className="p-1.5 hover:bg-accent rounded-lg"><Eye className="w-4 h-4" /></button>
                    <button onClick={() => openEdit(t)} className="p-1.5 hover:bg-accent rounded-lg"><Edit className="w-4 h-4" /></button>
                    <button onClick={() => remove.mutate(t.id)} className="p-1.5 hover:bg-red-500/20 text-red-400 rounded-lg"><Trash2 className="w-4 h-4" /></button>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground line-clamp-3">{t.content}</p>
                <div className="mt-2 text-xs text-muted-foreground">
                  استخدم {t.usageCount} مرة
                </div>
              </motion.div>
            ))}
          </div>
        )}

        {/* Edit/Create Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
            <div className="bg-card border border-white/10 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
              <div className="p-4 border-b border-white/10 flex items-center justify-between">
                <h3 className="font-semibold">{editing ? "تعديل القالب" : "قالب جديد"}</h3>
                <button onClick={() => setShowModal(false)}><X className="w-5 h-5" /></button>
              </div>
              <form onSubmit={handleSubmit} className="p-4 space-y-4">
                <div>
                  <label className="text-sm font-medium">اسم القالب</label>
                  <input value={form.name} onChange={e => setForm({...form, name: e.target.value})} required className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
                </div>
                <div>
                  <label className="text-sm font-medium">التصنيف</label>
                  <select value={form.category} onChange={e => setForm({...form, category: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                    {categories.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-sm font-medium">المحتوى</label>
                  <textarea value={form.content} onChange={e => setForm({...form, content: e.target.value})} required rows={5} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" placeholder="مرحباً {{name}}، شكراً لتواصلك معنا!" />
                </div>
                <div>
                  <label className="text-sm font-medium">المتغيرات (مفصولة بفاصلة)</label>
                  <input value={form.variables} onChange={e => setForm({...form, variables: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" placeholder="name, phone, product" dir="ltr" />
                </div>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.isActive} onChange={e => setForm({...form, isActive: e.target.checked})} />
                  <span className="text-sm">تفعيل القالب</span>
                </label>
                <button type="submit" className="w-full bg-primary text-primary-foreground py-2 rounded-lg hover:bg-primary/90">حفظ</button>
              </form>
            </div>
          </div>
        )}

        {/* Preview Modal */}
        {preview && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setPreview(null)}>
            <div className="bg-card border border-white/10 rounded-2xl w-full max-w-md p-6" onClick={e => e.stopPropagation()}>
              <h3 className="font-semibold mb-4">{preview.name}</h3>
              <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 whitespace-pre-wrap" dangerouslySetInnerHTML={{ __html: parseVariables(preview.content, preview.variables || []) }} />
              <button onClick={() => setPreview(null)} className="mt-4 w-full bg-white/10 py-2 rounded-lg">إغلاق</button>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
