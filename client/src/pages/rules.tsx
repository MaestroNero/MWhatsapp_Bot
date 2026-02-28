import { useState } from "react";
import { Layout } from "@/components/layout";
import { useRules, useRuleMutations, useTemplates } from "@/hooks/use-api";
import { Plus, Edit, Trash2, Zap, TestTube, X, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";

const matchTypes = [
  { value: "contains", label: "يحتوي على" },
  { value: "exact", label: "مطابقة تامة" },
  { value: "starts_with", label: "يبدأ بـ" },
  { value: "ends_with", label: "ينتهي بـ" },
  { value: "regex", label: "تعبير منتظم (Regex)" },
  { value: "contains_number", label: "يحتوي رقم" },
  { value: "contains_link", label: "يحتوي رابط" },
  { value: "contains_phone", label: "يحتوي هاتف" },
];

const actions = [
  { value: "reply_text", label: "رد نصي" },
  { value: "reply_template", label: "رد بقالب" },
  { value: "forward_ai", label: "تحويل للذكاء الاصطناعي" },
  { value: "ignore", label: "تجاهل" },
  { value: "block", label: "حظر المرسل" },
  { value: "escalate", label: "تصعيد للإدارة" },
];

export default function RulesPage() {
  const { data: rules = [], isLoading } = useRules();
  const { data: templates = [] } = useTemplates();
  const { create, update, remove, test } = useRuleMutations();
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [testContent, setTestContent] = useState("");
  const [testResult, setTestResult] = useState<any>(null);

  const [form, setForm] = useState({
    name: "",
    matchType: "contains",
    matchValue: "",
    action: "reply_text",
    responseText: "",
    templateId: null as number | null,
    priority: 0,
    isActive: true,
    applyToGroups: true,
    applyToPrivate: true,
  });

  function openNew() {
    setEditing(null);
    setForm({ name: "", matchType: "contains", matchValue: "", action: "reply_text", responseText: "", templateId: null, priority: 0, isActive: true, applyToGroups: true, applyToPrivate: true });
    setShowModal(true);
  }

  function openEdit(rule: any) {
    setEditing(rule);
    setForm({ ...rule, templateId: rule.templateId || null });
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (editing) {
      // Strip non-updatable fields before sending
      const { id, createdAt, updatedAt, hitCount, ...updateData } = form as any;
      await update.mutateAsync({ id: editing.id, data: updateData });
    } else {
      await create.mutateAsync(form);
    }
    setShowModal(false);
  }

  async function handleTest() {
    if (!testContent) return;
    const result = await test.mutateAsync({ content: testContent });
    setTestResult(result);
  }

  return (
    <Layout>
      <div className="space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">قواعد الرد التلقائي</h1>
            <p className="text-muted-foreground">إدارة الكلمات المفتاحية وقواعد الرد</p>
          </div>
          <button onClick={openNew} className="bg-primary text-primary-foreground px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/90">
            <Plus className="w-4 h-4" /> إضافة قاعدة
          </button>
        </header>

        {/* Test Section */}
        <div className="bg-card/40 border border-white/10 rounded-xl p-4">
          <h3 className="font-semibold mb-3 flex items-center gap-2"><TestTube className="w-4 h-4" /> اختبار القواعد</h3>
          <div className="flex gap-2">
            <input
              value={testContent}
              onChange={(e) => setTestContent(e.target.value)}
              placeholder="اكتب رسالة للاختبار..."
              className="flex-1 bg-black/30 border border-white/10 rounded-lg px-4 py-2"
            />
            <button onClick={handleTest} disabled={test.isPending} className="bg-primary/20 text-primary px-4 py-2 rounded-lg hover:bg-primary/30">
              اختبار
            </button>
          </div>
          {testResult && (
            <div className="mt-3 p-3 bg-black/20 rounded-lg text-sm">
              {testResult.keywordMatch?.matched ? (
                <p className="text-green-400">✓ تطابق مع القاعدة: {testResult.keywordMatch.rule?.name}</p>
              ) : testResult.blockedWords?.blocked ? (
                <p className="text-red-400">✗ كلمة محظورة: {testResult.blockedWords.word}</p>
              ) : (
                <p className="text-yellow-400">→ سيتم استخدام AI للرد</p>
              )}
            </div>
          )}
        </div>

        {/* Rules List */}
        {isLoading ? (
          <div className="space-y-3">{[1,2,3].map(i => <div key={i} className="h-20 bg-card/20 animate-pulse rounded-xl" />)}</div>
        ) : rules.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">لا توجد قواعد بعد</div>
        ) : (
          <div className="space-y-3">
            {rules.map((rule: any, idx: number) => (
              <motion.div
                key={rule.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
                className="bg-card/40 border border-white/10 rounded-xl p-4 flex items-center justify-between"
              >
                <div className="flex items-center gap-4">
                  <div className={`w-2 h-2 rounded-full ${rule.isActive ? "bg-green-500" : "bg-gray-500"}`} />
                  <div>
                    <div className="font-medium flex items-center gap-2">
                      {rule.name}
                      <span className="text-xs bg-white/10 px-2 py-0.5 rounded">{matchTypes.find(m => m.value === rule.matchType)?.label}</span>
                    </div>
                    <div className="text-sm text-muted-foreground">
                      "{rule.matchValue}" → {actions.find(a => a.value === rule.action)?.label}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">{rule.hitCount} مطابقة</span>
                  <button onClick={() => openEdit(rule)} className="p-2 hover:bg-white/10 rounded-lg"><Edit className="w-4 h-4" /></button>
                  <button onClick={() => remove.mutate(rule.id)} className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg"><Trash2 className="w-4 h-4" /></button>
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
                <h3 className="font-semibold">{editing ? "تعديل القاعدة" : "قاعدة جديدة"}</h3>
                <button onClick={() => setShowModal(false)}><X className="w-5 h-5" /></button>
              </div>
              <form onSubmit={handleSubmit} className="p-4 space-y-4">
                <div>
                  <label className="text-sm font-medium">اسم القاعدة</label>
                  <input value={form.name} onChange={e => setForm({...form, name: e.target.value})} required className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">نوع المطابقة</label>
                    <select value={form.matchType} onChange={e => setForm({...form, matchType: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                      {matchTypes.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">الإجراء</label>
                    <select value={form.action} onChange={e => setForm({...form, action: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                      {actions.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium">قيمة المطابقة</label>
                  <input value={form.matchValue} onChange={e => setForm({...form, matchValue: e.target.value})} required className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" placeholder="مثال: سعر، مساعدة" />
                </div>
                {form.action === "reply_text" && (
                  <div>
                    <label className="text-sm font-medium">نص الرد</label>
                    <textarea value={form.responseText || ""} onChange={e => setForm({...form, responseText: e.target.value})} rows={3} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
                  </div>
                )}
                {form.action === "reply_template" && (
                  <div>
                    <label className="text-sm font-medium">اختر القالب</label>
                    <select value={form.templateId || ""} onChange={e => setForm({...form, templateId: e.target.value ? Number(e.target.value) : null})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                      <option value="">اختر...</option>
                      {templates.map((t: any) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-sm font-medium">الأولوية</label>
                    <input type="number" value={form.priority} onChange={e => setForm({...form, priority: Number(e.target.value)})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
                  </div>
                  <label className="flex items-center gap-2 mt-6">
                    <input type="checkbox" checked={form.applyToGroups} onChange={e => setForm({...form, applyToGroups: e.target.checked})} />
                    <span className="text-sm">المجموعات</span>
                  </label>
                  <label className="flex items-center gap-2 mt-6">
                    <input type="checkbox" checked={form.applyToPrivate} onChange={e => setForm({...form, applyToPrivate: e.target.checked})} />
                    <span className="text-sm">الخاص</span>
                  </label>
                </div>
                <label className="flex items-center gap-2">
                  <input type="checkbox" checked={form.isActive} onChange={e => setForm({...form, isActive: e.target.checked})} />
                  <span className="text-sm">تفعيل القاعدة</span>
                </label>
                <button type="submit" disabled={create.isPending || update.isPending} className="w-full bg-primary text-primary-foreground py-2 rounded-lg hover:bg-primary/90">
                  {create.isPending || update.isPending ? "جاري الحفظ..." : "حفظ"}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
