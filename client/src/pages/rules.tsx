import { useState, useRef } from "react";
import { Layout } from "@/components/layout";
import { useRules, useRuleMutations, useTemplates, useBotSettings, useUpdateBotSettings } from "@/hooks/use-api";
import { Plus, Edit, Trash2, Zap, TestTube, X, Copy, RotateCcw, Download, Upload, Clock, Timer, Shield, ChevronDown, ChevronUp } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

const matchTypes = [
  { value: "contains", label: "يحتوي على" },
  { value: "exact", label: "مطابقة تامة" },
  { value: "starts_with", label: "يبدأ بـ" },
  { value: "ends_with", label: "ينتهي بـ" },
  { value: "regex", label: "تعبير منتظم (Regex)" },
  { value: "contains_number", label: "يحتوي رقم" },
  { value: "contains_link", label: "يحتوي رابط" },
  { value: "contains_phone", label: "يحتوي هاتف" },
  { value: "contains_email", label: "يحتوي بريد إلكتروني" },
];

const actions = [
  { value: "reply_text", label: "رد نصي", icon: "💬" },
  { value: "reply_template", label: "رد بقالب", icon: "📄" },
  { value: "forward_ai", label: "تحويل للذكاء الاصطناعي", icon: "🤖" },
  { value: "ignore", label: "تجاهل", icon: "🔇" },
  { value: "block", label: "حظر المرسل", icon: "🚫" },
  { value: "escalate", label: "تصعيد للإدارة", icon: "🔴" },
  { value: "notify_admin", label: "إشعار المشرف", icon: "📢" },
];

const platforms = [
  { value: "", label: "جميع المنصات" },
  { value: "whatsapp", label: "واتساب" },
  { value: "telegram", label: "تيليغرام" },
];

const dayLabels = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];

const autoMatchTypes = ["contains_number", "contains_link", "contains_phone", "contains_email"];

const defaultForm = {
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
  caseSensitive: false,
  platform: null as string | null,
  cooldownSeconds: 0,
  scheduleStart: null as string | null,
  scheduleEnd: null as string | null,
  scheduleDays: null as string | null,
  replyDelay: 0,
  targetContacts: null as string | null,
  targetGroups: null as string | null,
  randomResponses: false,
  messageTypeFilter: null as string | null,
};

export default function RulesPage() {
  const { data: rules = [], isLoading } = useRules();
  const { data: templates = [] } = useTemplates();
  const { data: botSettings } = useBotSettings();
  const updateBotSettings = useUpdateBotSettings();
  const { create, update, remove, test, clone, resetHits, importRules } = useRuleMutations();
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [testContent, setTestContent] = useState("");
  const [testResult, setTestResult] = useState<any>(null);
  const [testIsGroup, setTestIsGroup] = useState(false);
  const [testPlatform, setTestPlatform] = useState("whatsapp");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [globalDelay, setGlobalDelay] = useState<number | null>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const [expandedRule, setExpandedRule] = useState<number | null>(null);

  const [form, setForm] = useState({ ...defaultForm });

  function openNew() {
    setEditing(null);
    setForm({ ...defaultForm });
    setShowAdvanced(false);
    setShowModal(true);
  }

  function openEdit(rule: any) {
    setEditing(rule);
    setForm({
      name: rule.name || "",
      matchType: rule.matchType || "contains",
      matchValue: rule.matchValue || "",
      action: rule.action || "reply_text",
      responseText: rule.responseText || "",
      templateId: rule.templateId || null,
      priority: rule.priority || 0,
      isActive: rule.isActive ?? true,
      applyToGroups: rule.applyToGroups ?? true,
      applyToPrivate: rule.applyToPrivate ?? true,
      caseSensitive: rule.caseSensitive ?? false,
      platform: rule.platform || null,
      cooldownSeconds: rule.cooldownSeconds || 0,
      scheduleStart: rule.scheduleStart || null,
      scheduleEnd: rule.scheduleEnd || null,
      scheduleDays: rule.scheduleDays || null,
      replyDelay: rule.replyDelay || 0,
      targetContacts: rule.targetContacts || null,
      targetGroups: rule.targetGroups || null,
      randomResponses: rule.randomResponses ?? false,
      messageTypeFilter: rule.messageTypeFilter || null,
    });
    setShowAdvanced(
      !!(rule.cooldownSeconds || rule.scheduleStart || rule.scheduleEnd || rule.scheduleDays ||
        rule.replyDelay || rule.targetContacts || rule.targetGroups || rule.messageTypeFilter || rule.caseSensitive)
    );
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const submitData = { ...form };
    if (!submitData.platform) submitData.platform = null;
    if (!submitData.scheduleStart) submitData.scheduleStart = null;
    if (!submitData.scheduleEnd) submitData.scheduleEnd = null;
    if (!submitData.scheduleDays) submitData.scheduleDays = null;
    if (!submitData.targetContacts) submitData.targetContacts = null;
    if (!submitData.targetGroups) submitData.targetGroups = null;
    if (!submitData.messageTypeFilter) submitData.messageTypeFilter = null;
    if (!submitData.responseText) (submitData as any).responseText = null;
    if (autoMatchTypes.includes(submitData.matchType) && !submitData.matchValue) {
      submitData.matchValue = "*";
    }
    if (editing) {
      const updateData = { ...submitData } as any;
      delete updateData.id;
      delete updateData.createdAt;
      delete updateData.updatedAt;
      delete updateData.hitCount;
      await update.mutateAsync({ id: editing.id, data: updateData });
    } else {
      await create.mutateAsync(submitData);
    }
    setShowModal(false);
  }

  async function handleTest() {
    if (!testContent) return;
    const result = await test.mutateAsync({ content: testContent, isGroup: testIsGroup, platform: testPlatform });
    setTestResult(result);
  }

  async function handleExport() {
    try {
      const response = await fetch("/api/rules/export/all", { credentials: "include" });
      const data = await response.json();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `rules-export-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert("خطأ في تصدير القواعد");
    }
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!Array.isArray(data)) { alert("الملف يجب أن يحتوي على مصفوفة من القواعد"); return; }
      await importRules.mutateAsync(data);
      alert(`تم استيراد ${data.length} قاعدة بنجاح`);
    } catch (err) {
      alert("خطأ في قراءة الملف أو استيراد القواعد");
    }
    if (importRef.current) importRef.current.value = "";
  }

  async function handleGlobalDelaySave() {
    if (globalDelay === null) return;
    await updateBotSettings.mutateAsync({ replyDelay: globalDelay });
    setGlobalDelay(null);
  }

  const currentGlobalDelay = botSettings?.replyDelay ?? 1000;

  const selectedDays = form.scheduleDays ? form.scheduleDays.split(",").map(Number) : [];
  const toggleDay = (day: number) => {
    const newDays = selectedDays.includes(day)
      ? selectedDays.filter(d => d !== day)
      : [...selectedDays, day].sort();
    setForm({ ...form, scheduleDays: newDays.length > 0 ? newDays.join(",") : null });
  };

  return (
    <Layout>
      <div className="space-y-6">
        <header className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold">قواعد الرد التلقائي</h1>
            <p className="text-muted-foreground">إدارة الكلمات المفتاحية وقواعد الرد — {rules.length} قاعدة</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={handleExport} className="bg-white/5 border border-white/10 text-sm px-3 py-2 rounded-xl flex items-center gap-2 hover:bg-white/10">
              <Download className="w-4 h-4" /> تصدير
            </button>
            <button onClick={() => importRef.current?.click()} className="bg-white/5 border border-white/10 text-sm px-3 py-2 rounded-xl flex items-center gap-2 hover:bg-white/10">
              <Upload className="w-4 h-4" /> استيراد
            </button>
            <input ref={importRef} type="file" accept=".json" className="hidden" onChange={handleImport} />
            <button onClick={openNew} className="bg-primary text-primary-foreground px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/90">
              <Plus className="w-4 h-4" /> إضافة قاعدة
            </button>
          </div>
        </header>

        {/* Global Reply Delay */}
        <div className="bg-card/40 border border-white/10 rounded-xl p-4">
          <h3 className="font-semibold mb-3 flex items-center gap-2"><Timer className="w-4 h-4 text-orange-400" /> مهلة الرد العامة</h3>
          <p className="text-sm text-muted-foreground mb-3">تأخير عام قبل إرسال أي رد للمشتركين — يجعل الرد يبدو طبيعياً أكثر</p>
          <div className="flex items-center gap-3">
            <input
              type="number"
              min={0}
              max={30000}
              step={500}
              value={globalDelay !== null ? globalDelay : currentGlobalDelay}
              onChange={e => setGlobalDelay(Number(e.target.value))}
              className="w-32 bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-center"
            />
            <span className="text-sm text-muted-foreground">ميلي ثانية ({((globalDelay !== null ? globalDelay : currentGlobalDelay) / 1000).toFixed(1)} ثانية)</span>
            {globalDelay !== null && globalDelay !== currentGlobalDelay && (
              <button
                onClick={handleGlobalDelaySave}
                disabled={updateBotSettings.isPending}
                className="bg-primary text-primary-foreground px-4 py-2 rounded-lg text-sm hover:bg-primary/90"
              >
                {updateBotSettings.isPending ? "جاري الحفظ..." : "حفظ"}
              </button>
            )}
          </div>
          <div className="flex gap-2 mt-2">
            {[0, 500, 1000, 2000, 3000, 5000].map(ms => (
              <button
                key={ms}
                onClick={() => setGlobalDelay(ms)}
                className={`text-xs px-2 py-1 rounded ${(globalDelay !== null ? globalDelay : currentGlobalDelay) === ms ? "bg-primary/30 text-primary" : "bg-white/5 hover:bg-white/10"}`}
              >
                {ms === 0 ? "فوري" : `${ms / 1000}s`}
              </button>
            ))}
          </div>
        </div>

        {/* Test Section */}
        <div className="bg-card/40 border border-white/10 rounded-xl p-4">
          <h3 className="font-semibold mb-3 flex items-center gap-2"><TestTube className="w-4 h-4" /> اختبار القواعد</h3>
          <div className="flex gap-2 mb-2">
            <input
              value={testContent}
              onChange={(e) => setTestContent(e.target.value)}
              placeholder="اكتب رسالة للاختبار..."
              className="flex-1 bg-black/30 border border-white/10 rounded-lg px-4 py-2"
              onKeyDown={e => e.key === "Enter" && handleTest()}
            />
            <button onClick={handleTest} disabled={test.isPending} className="bg-primary/20 text-primary px-4 py-2 rounded-lg hover:bg-primary/30">
              اختبار
            </button>
          </div>
          <div className="flex gap-3 items-center">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={testIsGroup} onChange={e => setTestIsGroup(e.target.checked)} />
              مجموعة
            </label>
            <select value={testPlatform} onChange={e => setTestPlatform(e.target.value)} className="text-sm bg-black/30 border border-white/10 rounded-lg px-2 py-1">
              <option value="whatsapp">واتساب</option>
              <option value="telegram">تيليغرام</option>
            </select>
          </div>
          {testResult && (
            <div className="mt-3 p-3 bg-black/20 rounded-lg text-sm">
              {testResult.keywordMatch?.matched ? (
                <div>
                  <p className="text-green-400">✓ تطابق مع القاعدة: <strong>{testResult.keywordMatch.rule?.name}</strong></p>
                  <p className="text-muted-foreground mt-1">الإجراء: {actions.find(a => a.value === testResult.keywordMatch.action)?.label}</p>
                  {testResult.keywordMatch.response && (
                    <p className="text-muted-foreground mt-1">الرد: "{testResult.keywordMatch.response}"</p>
                  )}
                </div>
              ) : testResult.blockedWords?.blocked ? (
                <p className="text-red-400">✗ كلمة محظورة: {testResult.blockedWords.word}</p>
              ) : (
                <p className="text-yellow-400">→ سيتم استخدام AI للرد</p>
              )}
            </div>
          )}
        </div>

        {/* Variables Reference */}
        <div className="bg-card/20 border border-white/5 rounded-xl p-3">
          <p className="text-xs text-muted-foreground">
            <strong>متغيرات الرد:</strong>{" "}
            <code className="bg-black/30 px-1 rounded">{"{{name}}"}</code> اسم المرسل |{" "}
            <code className="bg-black/30 px-1 rounded">{"{{phone}}"}</code> الرقم |{" "}
            <code className="bg-black/30 px-1 rounded">{"{{time}}"}</code> الوقت |{" "}
            <code className="bg-black/30 px-1 rounded">{"{{date}}"}</code> التاريخ |{" "}
            <code className="bg-black/30 px-1 rounded">{"{{group}}"}</code> المجموعة |{" "}
            <code className="bg-black/30 px-1 rounded">{"{{platform}}"}</code> المنصة
            &nbsp;•&nbsp; للردود العشوائية: افصل بـ <code className="bg-black/30 px-1 rounded">|||</code>
          </p>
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
                transition={{ delay: idx * 0.03 }}
                className="bg-card/40 border border-white/10 rounded-xl overflow-hidden"
              >
                <div className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-4 flex-1 min-w-0 cursor-pointer" onClick={() => setExpandedRule(expandedRule === rule.id ? null : rule.id)}>
                    <div className={`w-2 h-2 rounded-full flex-shrink-0 ${rule.isActive ? "bg-green-500" : "bg-gray-500"}`} />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium flex items-center gap-2 flex-wrap">
                        {rule.name}
                        <span className="text-xs bg-white/10 px-2 py-0.5 rounded">{matchTypes.find(m => m.value === rule.matchType)?.label}</span>
                        {rule.platform && <span className="text-xs bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded">{rule.platform}</span>}
                        {rule.cooldownSeconds > 0 && <span className="text-xs bg-orange-500/20 text-orange-400 px-1.5 py-0.5 rounded" title={`تهدئة ${rule.cooldownSeconds}ث`}>⏳</span>}
                        {rule.scheduleStart && <span className="text-xs bg-purple-500/20 text-purple-400 px-1.5 py-0.5 rounded" title={`${rule.scheduleStart}-${rule.scheduleEnd}`}>📅</span>}
                        {rule.replyDelay > 0 && <span className="text-xs bg-yellow-500/20 text-yellow-400 px-1.5 py-0.5 rounded" title={`تأخير ${rule.replyDelay}ms`}>⏱</span>}
                        {rule.randomResponses && <span className="text-xs bg-pink-500/20 text-pink-400 px-1.5 py-0.5 rounded" title="ردود عشوائية">🎲</span>}
                      </div>
                      <div className="text-sm text-muted-foreground truncate">
                        {!autoMatchTypes.includes(rule.matchType) && <>&quot;{rule.matchValue}&quot; → </>}
                        {actions.find(a => a.value === rule.action)?.icon} {actions.find(a => a.value === rule.action)?.label}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <span className="text-xs text-muted-foreground px-2">{rule.hitCount} مطابقة</span>
                    <button onClick={() => resetHits.mutate(rule.id)} className="p-1.5 hover:bg-white/10 rounded-lg" title="إعادة تعيين العداد">
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => clone.mutate(rule.id)} className="p-1.5 hover:bg-white/10 rounded-lg" title="نسخ القاعدة">
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => openEdit(rule)} className="p-1.5 hover:bg-white/10 rounded-lg" title="تعديل">
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => { if (confirm("حذف هذه القاعدة؟")) remove.mutate(rule.id); }} className="p-1.5 hover:bg-red-500/20 text-red-400 rounded-lg" title="حذف">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => setExpandedRule(expandedRule === rule.id ? null : rule.id)} className="p-1.5 hover:bg-white/10 rounded-lg">
                      {expandedRule === rule.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <AnimatePresence>
                  {expandedRule === rule.id && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="border-t border-white/5 bg-black/10"
                    >
                      <div className="p-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                        <div><span className="text-muted-foreground">الأولوية:</span> {rule.priority}</div>
                        <div><span className="text-muted-foreground">حساسية الأحرف:</span> {rule.caseSensitive ? "نعم" : "لا"}</div>
                        <div><span className="text-muted-foreground">المجموعات:</span> {rule.applyToGroups ? "✓" : "✗"}</div>
                        <div><span className="text-muted-foreground">الخاص:</span> {rule.applyToPrivate ? "✓" : "✗"}</div>
                        {rule.cooldownSeconds > 0 && <div><span className="text-muted-foreground">تهدئة:</span> {rule.cooldownSeconds} ثانية</div>}
                        {rule.scheduleStart && <div><span className="text-muted-foreground">الجدول:</span> {rule.scheduleStart} - {rule.scheduleEnd}</div>}
                        {rule.scheduleDays && <div><span className="text-muted-foreground">الأيام:</span> {rule.scheduleDays.split(",").map((d: string) => dayLabels[parseInt(d)]).join(", ")}</div>}
                        {rule.replyDelay > 0 && <div><span className="text-muted-foreground">تأخير الرد:</span> {rule.replyDelay}ms</div>}
                        {rule.targetContacts && <div className="col-span-2"><span className="text-muted-foreground">جهات محددة:</span> {rule.targetContacts}</div>}
                        {rule.targetGroups && <div className="col-span-2"><span className="text-muted-foreground">مجموعات محددة:</span> {rule.targetGroups}</div>}
                        {rule.messageTypeFilter && <div><span className="text-muted-foreground">نوع الرسالة:</span> {rule.messageTypeFilter}</div>}
                        {rule.responseText && (
                          <div className="col-span-full">
                            <span className="text-muted-foreground">الرد:</span> <span className="text-green-400/80">{rule.responseText.substring(0, 200)}{rule.responseText.length > 200 ? "..." : ""}</span>
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </div>
        )}

        {/* Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={e => { if (e.target === e.currentTarget) setShowModal(false); }}>
            <div className="bg-card border border-white/10 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
              <div className="p-4 border-b border-white/10 flex items-center justify-between sticky top-0 bg-card z-10 rounded-t-2xl">
                <h3 className="font-semibold">{editing ? "تعديل القاعدة" : "قاعدة جديدة"}</h3>
                <button onClick={() => setShowModal(false)}><X className="w-5 h-5" /></button>
              </div>
              <form onSubmit={handleSubmit} className="p-4 space-y-4">
                <div>
                  <label className="text-sm font-medium">اسم القاعدة</label>
                  <input value={form.name} onChange={e => setForm({...form, name: e.target.value})} required className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" placeholder="مثال: رد على استفسار السعر" />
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
                      {actions.map(a => <option key={a.value} value={a.value}>{a.icon} {a.label}</option>)}
                    </select>
                  </div>
                </div>

                {!autoMatchTypes.includes(form.matchType) && (
                  <div>
                    <label className="text-sm font-medium">قيمة المطابقة <span className="text-muted-foreground font-normal">(افصل بفاصلة للتعدد)</span></label>
                    <input value={form.matchValue} onChange={e => setForm({...form, matchValue: e.target.value})} required className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" placeholder="مثال: سعر, كم السعر, price" />
                  </div>
                )}
                {autoMatchTypes.includes(form.matchType) && (
                  <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3 text-sm text-blue-400">
                    ℹ️ هذا النوع يكتشف النمط تلقائياً — لا حاجة لتحديد قيمة
                  </div>
                )}

                {(form.action === "reply_text" || form.action === "escalate" || form.action === "notify_admin") && (
                  <div>
                    <label className="text-sm font-medium flex items-center gap-2">
                      نص الرد
                      <label className="flex items-center gap-1 text-xs text-muted-foreground font-normal cursor-pointer">
                        <input type="checkbox" checked={form.randomResponses} onChange={e => setForm({...form, randomResponses: e.target.checked})} />
                        ردود عشوائية (افصل بـ |||)
                      </label>
                    </label>
                    <textarea
                      value={form.responseText || ""}
                      onChange={e => setForm({...form, responseText: e.target.value})}
                      rows={4}
                      className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2"
                      placeholder={form.randomResponses
                        ? "مرحباً {{name}}! كيف يمكنني مساعدتك؟ ||| أهلاً وسهلاً! كيف أقدر أساعدك؟ ||| حياك الله! تفضل بطلبك"
                        : "مرحباً {{name}}! السعر هو..."
                      }
                    />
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

                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className="text-sm font-medium">الأولوية</label>
                    <input type="number" min={0} max={999} value={form.priority} onChange={e => setForm({...form, priority: Number(e.target.value)})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
                  </div>
                  <div>
                    <label className="text-sm font-medium">المنصة</label>
                    <select value={form.platform || ""} onChange={e => setForm({...form, platform: e.target.value || null})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                      {platforms.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                    </select>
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

                <div className="flex gap-6">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={form.isActive} onChange={e => setForm({...form, isActive: e.target.checked})} />
                    <span className="text-sm">تفعيل القاعدة</span>
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={form.caseSensitive} onChange={e => setForm({...form, caseSensitive: e.target.checked})} />
                    <span className="text-sm">حساسية الأحرف (Case Sensitive)</span>
                  </label>
                </div>

                <button type="button" onClick={() => setShowAdvanced(!showAdvanced)} className="w-full flex items-center justify-center gap-2 text-sm text-muted-foreground hover:text-foreground py-2 border border-dashed border-white/10 rounded-lg hover:border-white/20 transition-colors">
                  <Zap className="w-4 h-4" />
                  {showAdvanced ? "إخفاء الإعدادات المتقدمة" : "إظهار الإعدادات المتقدمة"}
                  {showAdvanced ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>

                <AnimatePresence>
                  {showAdvanced && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="space-y-4 overflow-hidden"
                    >
                      <div className="bg-orange-500/5 border border-orange-500/10 rounded-lg p-3 space-y-2">
                        <label className="text-sm font-medium flex items-center gap-2"><Clock className="w-4 h-4 text-orange-400" /> فترة التهدئة (ثواني)</label>
                        <p className="text-xs text-muted-foreground">الحد الأدنى بين تشغيل القاعدة لنفس المرسل — يمنع السبام</p>
                        <input type="number" min={0} max={86400} value={form.cooldownSeconds} onChange={e => setForm({...form, cooldownSeconds: Number(e.target.value)})} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2" placeholder="0 = بدون تهدئة" />
                        <div className="flex gap-2">
                          {[0, 30, 60, 300, 600, 3600].map(s => (
                            <button type="button" key={s} onClick={() => setForm({...form, cooldownSeconds: s})}
                              className={`text-xs px-2 py-1 rounded ${form.cooldownSeconds === s ? "bg-orange-500/30 text-orange-400" : "bg-white/5 hover:bg-white/10"}`}>
                              {s === 0 ? "بدون" : s < 60 ? `${s}ث` : s < 3600 ? `${s/60}د` : `${s/3600}س`}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="bg-purple-500/5 border border-purple-500/10 rounded-lg p-3 space-y-2">
                        <label className="text-sm font-medium flex items-center gap-2"><Clock className="w-4 h-4 text-purple-400" /> الجدول الزمني</label>
                        <p className="text-xs text-muted-foreground">فعّل القاعدة في أوقات محددة فقط (توقيت الرياض)</p>
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="text-xs text-muted-foreground">من</label>
                            <input type="time" value={form.scheduleStart || ""} onChange={e => setForm({...form, scheduleStart: e.target.value || null})} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
                          </div>
                          <div>
                            <label className="text-xs text-muted-foreground">إلى</label>
                            <input type="time" value={form.scheduleEnd || ""} onChange={e => setForm({...form, scheduleEnd: e.target.value || null})} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
                          </div>
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground">أيام الأسبوع</label>
                          <div className="flex gap-1 mt-1">
                            {dayLabels.map((d, i) => (
                              <button type="button" key={i} onClick={() => toggleDay(i)}
                                className={`text-xs px-2 py-1.5 rounded flex-1 ${selectedDays.includes(i) ? "bg-purple-500/30 text-purple-400" : "bg-white/5 hover:bg-white/10"}`}>
                                {d}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div>
                        <label className="text-sm font-medium flex items-center gap-2"><Timer className="w-4 h-4 text-yellow-400" /> تأخير الرد (ميلي ثانية)</label>
                        <p className="text-xs text-muted-foreground mb-1">تأخير خاص بهذه القاعدة — يتجاوز المهلة العامة (0 = استخدام المهلة العامة)</p>
                        <input type="number" min={0} max={30000} step={500} value={form.replyDelay} onChange={e => setForm({...form, replyDelay: Number(e.target.value)})} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
                      </div>

                      <div className="bg-blue-500/5 border border-blue-500/10 rounded-lg p-3 space-y-2">
                        <label className="text-sm font-medium flex items-center gap-2"><Shield className="w-4 h-4 text-blue-400" /> استهداف محدد</label>
                        <p className="text-xs text-muted-foreground">طبّق القاعدة فقط على أرقام أو مجموعات محددة (افصل بفاصلة)</p>
                        <div>
                          <label className="text-xs text-muted-foreground">أرقام محددة</label>
                          <input value={form.targetContacts || ""} onChange={e => setForm({...form, targetContacts: e.target.value || null})} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2" placeholder="967777123456, 967778654321" />
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground">مجموعات محددة (Group IDs)</label>
                          <input value={form.targetGroups || ""} onChange={e => setForm({...form, targetGroups: e.target.value || null})} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2" placeholder="120363123456@g.us" />
                        </div>
                      </div>

                      <div>
                        <label className="text-sm font-medium">فلتر نوع الرسالة</label>
                        <p className="text-xs text-muted-foreground mb-1">طبّق فقط على أنواع محددة (اتركه فارغ للكل)</p>
                        <div className="flex gap-2 flex-wrap">
                          {["text", "image", "video", "audio", "document", "sticker"].map(t => {
                            const current = (form.messageTypeFilter || "").split(",").map(s => s.trim()).filter(Boolean);
                            const isChecked = current.includes(t);
                            const icons: Record<string, string> = { text: "📝", image: "🖼", video: "🎬", audio: "🎵", document: "📎", sticker: "😀" };
                            return (
                              <label key={t} className={`flex items-center gap-1 text-xs px-2 py-1.5 rounded cursor-pointer ${isChecked ? "bg-primary/20 text-primary" : "bg-white/5 hover:bg-white/10"}`}>
                                <input type="checkbox" className="hidden" checked={isChecked} onChange={() => {
                                  const newTypes = isChecked ? current.filter(x => x !== t) : [...current, t];
                                  setForm({...form, messageTypeFilter: newTypes.length > 0 ? newTypes.join(",") : null });
                                }} />
                                {icons[t]} {t}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <button type="submit" disabled={create.isPending || update.isPending} className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg hover:bg-primary/90 font-medium">
                  {create.isPending || update.isPending ? "جاري الحفظ..." : editing ? "تحديث القاعدة" : "إنشاء القاعدة"}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
