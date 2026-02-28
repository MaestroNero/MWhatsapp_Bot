import { useState } from "react";
import { Layout } from "@/components/layout";
import { useBlockedWords, useBlockedWordMutations, useViolations, useAntiSpamConfig, useUpdateAntiSpamConfig } from "@/hooks/use-api";
import { Plus, Trash2, Shield, AlertTriangle, X, Save } from "lucide-react";
import { motion } from "framer-motion";
import { format } from "date-fns";

const severities = [
  { value: "low", label: "منخفض", color: "bg-yellow-500" },
  { value: "medium", label: "متوسط", color: "bg-orange-500" },
  { value: "high", label: "عالي", color: "bg-red-500" },
];

const wordActions = [
  { value: "warn", label: "تحذير" },
  { value: "block", label: "حظر تلقائي" },
  { value: "delete", label: "حذف فقط" },
];

export default function SecurityPage() {
  const { data: blockedWords = [], isLoading: loadingWords } = useBlockedWords();
  const { data: violations = [], isLoading: loadingViolations } = useViolations();
  const { data: antiSpam } = useAntiSpamConfig();
  const updateAntiSpam = useUpdateAntiSpamConfig();
  const { create, update, remove } = useBlockedWordMutations();
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ word: "", matchType: "contains", severity: "medium", action: "warn" });
  const [tab, setTab] = useState<"words" | "violations" | "antispam">("words");

  const [spamForm, setSpamForm] = useState<any>(null);

  function openNewWord() {
    setForm({ word: "", matchType: "contains", severity: "medium", action: "warn" });
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await create.mutateAsync(form);
    setShowModal(false);
  }

  async function saveAntiSpam() {
    if (spamForm) await updateAntiSpam.mutateAsync(spamForm);
  }

  return (
    <Layout>
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-bold flex items-center gap-2"><Shield className="w-6 h-6" /> الحماية والأمان</h1>
          <p className="text-muted-foreground">إدارة الكلمات المحظورة ومنع السبام</p>
        </header>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-white/10 pb-3">
          <button onClick={() => setTab("words")} className={`px-4 py-2 rounded-lg ${tab === "words" ? "bg-primary text-primary-foreground" : "hover:bg-white/10"}`}>الكلمات المحظورة</button>
          <button onClick={() => setTab("violations")} className={`px-4 py-2 rounded-lg ${tab === "violations" ? "bg-primary text-primary-foreground" : "hover:bg-white/10"}`}>سجل المخالفات</button>
          <button onClick={() => setTab("antispam")} className={`px-4 py-2 rounded-lg ${tab === "antispam" ? "bg-primary text-primary-foreground" : "hover:bg-white/10"}`}>منع السبام</button>
        </div>

        {/* Blocked Words Tab */}
        {tab === "words" && (
          <div className="space-y-4">
            <div className="flex justify-end">
              <button onClick={openNewWord} className="bg-primary text-primary-foreground px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/90">
                <Plus className="w-4 h-4" /> إضافة كلمة
              </button>
            </div>
            {loadingWords ? (
              <div className="space-y-2">{[1,2,3].map(i => <div key={i} className="h-12 bg-card/20 animate-pulse rounded-lg" />)}</div>
            ) : blockedWords.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">لا توجد كلمات محظورة</div>
            ) : (
              <div className="grid gap-2">
                {blockedWords.map((w: any) => (
                  <div key={w.id} className="bg-card/40 border border-white/10 rounded-lg p-3 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className={`w-2 h-2 rounded-full ${severities.find(s => s.value === w.severity)?.color}`} />
                      <span className="font-mono">{w.word}</span>
                      <span className="text-xs bg-white/10 px-2 py-0.5 rounded">{w.matchType}</span>
                      <span className="text-xs text-muted-foreground">{w.hitCount} مطابقة</span>
                    </div>
                    <button onClick={() => remove.mutate(w.id)} className="p-1 hover:bg-red-500/20 text-red-400 rounded"><Trash2 className="w-4 h-4" /></button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Violations Tab */}
        {tab === "violations" && (
          <div className="space-y-3">
            {loadingViolations ? (
              <div className="space-y-2">{[1,2,3].map(i => <div key={i} className="h-16 bg-card/20 animate-pulse rounded-lg" />)}</div>
            ) : violations.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground">لا توجد مخالفات</div>
            ) : (
              violations.map((v: any, idx: number) => (
                <motion.div
                  key={v.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: idx * 0.02 }}
                  className="bg-card/40 border border-white/10 rounded-lg p-3"
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-sm">
                        <AlertTriangle className={`w-4 h-4 ${v.severity === "high" ? "text-red-400" : v.severity === "medium" ? "text-orange-400" : "text-yellow-400"}`} />
                        <span className="font-medium">{v.contactName || v.contactPhone || "مجهول"}</span>
                        <span className="text-muted-foreground">({v.platform})</span>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1 truncate max-w-md">{v.messageContent}</p>
                      <p className="text-xs text-muted-foreground mt-1">الكلمة: <span className="text-red-400">{v.matchedWord}</span> • الإجراء: {v.actionTaken}</p>
                    </div>
                    <span className="text-xs text-muted-foreground">{format(new Date(v.createdAt), "d/M HH:mm")}</span>
                  </div>
                </motion.div>
              ))
            )}
          </div>
        )}

        {/* Anti-Spam Tab */}
        {tab === "antispam" && antiSpam && (
          <div className="bg-card/40 border border-white/10 rounded-xl p-6 space-y-4">
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={spamForm?.isActive ?? antiSpam.isActive}
                onChange={e => setSpamForm({ ...spamForm ?? antiSpam, isActive: e.target.checked })}
                className="w-5 h-5"
              />
              <span className="font-medium">تفعيل منع السبام</span>
            </label>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm">الحد الأقصى للرسائل/دقيقة</label>
                <input
                  type="number"
                  value={spamForm?.maxMessagesPerMinute ?? antiSpam.maxMessagesPerMinute}
                  onChange={e => setSpamForm({ ...spamForm ?? antiSpam, maxMessagesPerMinute: Number(e.target.value) })}
                  className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="text-sm">الحد الأقصى للرسائل/ساعة</label>
                <input
                  type="number"
                  value={spamForm?.maxMessagesPerHour ?? antiSpam.maxMessagesPerHour}
                  onChange={e => setSpamForm({ ...spamForm ?? antiSpam, maxMessagesPerHour: Number(e.target.value) })}
                  className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="text-sm">تحذيرات قبل الحظر</label>
                <input
                  type="number"
                  value={spamForm?.warningsBeforeBlock ?? antiSpam.warningsBeforeBlock}
                  onChange={e => setSpamForm({ ...spamForm ?? antiSpam, warningsBeforeBlock: Number(e.target.value) })}
                  className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2"
                />
              </div>
              <div>
                <label className="text-sm">مدة الحظر (ثانية)</label>
                <input
                  type="number"
                  value={spamForm?.blockDuration ?? antiSpam.blockDuration}
                  onChange={e => setSpamForm({ ...spamForm ?? antiSpam, blockDuration: Number(e.target.value) })}
                  className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2"
                />
              </div>
            </div>
            <button onClick={saveAntiSpam} disabled={updateAntiSpam.isPending} className="bg-primary text-primary-foreground px-6 py-2 rounded-lg flex items-center gap-2 hover:bg-primary/90">
              <Save className="w-4 h-4" /> حفظ الإعدادات
            </button>
          </div>
        )}

        {/* Add Word Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
            <div className="bg-card border border-white/10 rounded-2xl w-full max-w-md">
              <div className="p-4 border-b border-white/10 flex items-center justify-between">
                <h3 className="font-semibold">إضافة كلمة محظورة</h3>
                <button onClick={() => setShowModal(false)}><X className="w-5 h-5" /></button>
              </div>
              <form onSubmit={handleSubmit} className="p-4 space-y-4">
                <div>
                  <label className="text-sm font-medium">الكلمة</label>
                  <input value={form.word} onChange={e => setForm({...form, word: e.target.value})} required className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="text-sm">المطابقة</label>
                    <select value={form.matchType} onChange={e => setForm({...form, matchType: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                      <option value="contains">يحتوي</option>
                      <option value="exact">تام</option>
                      <option value="regex">Regex</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-sm">الخطورة</label>
                    <select value={form.severity} onChange={e => setForm({...form, severity: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                      {severities.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-sm">الإجراء</label>
                    <select value={form.action} onChange={e => setForm({...form, action: e.target.value})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                      {wordActions.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                    </select>
                  </div>
                </div>
                <button type="submit" className="w-full bg-primary text-primary-foreground py-2 rounded-lg">إضافة</button>
              </form>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
