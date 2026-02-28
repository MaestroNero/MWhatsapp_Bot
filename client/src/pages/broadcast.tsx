/**
 * Broadcast Page - Enhanced Wizard Stepper UI
 * صفحة الرسائل الجماعية - واجهة خطوات محسّنة
 */

import { useState, useMemo, useRef } from "react";
import { Layout } from "@/components/layout";
import { useContacts } from "@/hooks/use-api";
import { useWebSocket } from "@/hooks/use-websocket";
import {
  Send, Users, CheckCircle, XCircle, Loader2, Clock,
  Timer, Shield, AlertTriangle, Search, Pause, Play, StopCircle,
  Eye, Image, X, FileText, Save, Trash2, ChevronLeft, ChevronRight,
  UserCheck, History, MessageCircle,
  CheckCheck, RotateCcw, Sparkles,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { formatDistanceToNow } from "date-fns";
import { ar } from "date-fns/locale";

// ─── Types ───
interface BroadcastResult {
  total: number;
  sent: number;
  failed: number;
  errors: string[];
}

interface BroadcastProgress {
  broadcastId: string;
  status: "started" | "sending" | "paused" | "resumed" | "aborted" | "completed";
  total: number;
  sent: number;
  failed: number;
  current: number;
  currentContact?: string;
}

interface SavedTemplate {
  id: string;
  name: string;
  message: string;
  mediaUrl?: string;
  createdAt: string;
}

interface BroadcastHistoryItem {
  id: string;
  date: string;
  message: string;
  totalContacts: number;
  sent: number;
  failed: number;
  status: "completed" | "aborted";
}

// ─── Helpers ───
const AVATAR_COLORS = [
  "from-violet-500 to-purple-600",
  "from-blue-500 to-cyan-600",
  "from-emerald-500 to-teal-600",
  "from-orange-500 to-amber-600",
  "from-pink-500 to-rose-600",
  "from-indigo-500 to-blue-600",
  "from-teal-500 to-green-600",
  "from-red-500 to-pink-600",
];

function getAvatarColor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

// ─── Storage ───
const TEMPLATES_KEY = "broadcast_templates";
const HISTORY_KEY = "broadcast_history";

function loadTemplates(): SavedTemplate[] {
  try { return JSON.parse(localStorage.getItem(TEMPLATES_KEY) || "[]"); }
  catch { return []; }
}

function saveTemplatesStorage(templates: SavedTemplate[]) {
  localStorage.setItem(TEMPLATES_KEY, JSON.stringify(templates));
}

function loadHistory(): BroadcastHistoryItem[] {
  try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); }
  catch { return []; }
}

function saveHistoryStorage(history: BroadcastHistoryItem[]) {
  localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 50)));
}

// ─── Variables ───
const VARIABLES = [
  { key: "{{name}}", label: "الاسم", icon: "👤" },
  { key: "{{phone}}", label: "الرقم", icon: "📱" },
];

export default function BroadcastPage() {
  const { data: contacts = [] } = useContacts();

  // ─── Wizard state ───
  const [step, setStep] = useState(1);
  const [activeTab, setActiveTab] = useState<"new" | "history">("new");

  // ─── Contact selection ───
  const [selectedContacts, setSelectedContacts] = useState<string[]>([]);
  const [filter, setFilter] = useState<"all" | "vip" | "normal">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "not-sent">("all");

  // ─── Message ───
  const [message, setMessage] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [showMediaInput, setShowMediaInput] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // ─── Settings ───
  const [scheduled, setScheduled] = useState(false);
  const [scheduleTime, setScheduleTime] = useState("");
  const [delayBetweenMessages, setDelayBetweenMessages] = useState(5);

  // ─── Sending state ───
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<BroadcastResult | null>(null);
  const [progress, setProgress] = useState<BroadcastProgress | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [contactStatus, setContactStatus] = useState<Record<string, "sent" | "failed">>({});

  // ─── Templates ───
  const [templates, setTemplates] = useState<SavedTemplate[]>(loadTemplates);
  const [showTemplates, setShowTemplates] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [showSaveDialog, setShowSaveDialog] = useState(false);

  // ─── History ───
  const [history, setHistory] = useState<BroadcastHistoryItem[]>(loadHistory);

  // ─── WebSocket ───
  useWebSocket({
    onMessage: (msg) => {
      if (msg.type === "broadcast:progress" && msg.data) {
        const p = msg.data as BroadcastProgress;
        setProgress(p);
        if (p.status === "paused") setIsPaused(true);
        if (p.status === "resumed") setIsPaused(false);
        if (p.currentContact) {
          setContactStatus(prev => ({ ...prev, [p.currentContact!]: "sent" }));
        }
        if (p.status === "completed" || p.status === "aborted") {
          setSending(false);
          const item: BroadcastHistoryItem = {
            id: `bh_${Date.now()}`,
            date: new Date().toISOString(),
            message: message.slice(0, 100),
            totalContacts: p.total,
            sent: p.sent,
            failed: p.failed,
            status: p.status as "completed" | "aborted",
          };
          const updated = [item, ...history];
          setHistory(updated);
          saveHistoryStorage(updated);
        }
      }
    },
  });

  // ─── Filtered contacts ───
  const filteredContacts = useMemo(() => {
    let list = contacts.filter((c: any) => {
      if (c.isBlocked) return false;
      const phone = c.phone || "";
      if (phone === "status@broadcast" || phone.includes("@lid") || phone.includes("@broadcast")) return false;
      if (filter === "vip") return c.category === "vip";
      if (filter === "normal") return c.category === "normal";
      return true;
    });
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter((c: any) =>
        (c.name && c.name.toLowerCase().includes(q)) || (c.phone && c.phone.includes(q))
      );
    }
    if (statusFilter === "not-sent") {
      list = list.filter((c: any) => !contactStatus[c.phone]);
    }
    return list;
  }, [contacts, filter, searchQuery, statusFilter, contactStatus]);

  const estimatedTime = Math.ceil((selectedContacts.length * delayBetweenMessages) / 60);
  const progressPercent = progress && progress.total > 0 ? Math.round((progress.current / progress.total) * 100) : 0;

  // ─── Actions ───
  function toggleContact(phone: string) {
    setSelectedContacts(prev => prev.includes(phone) ? prev.filter(p => p !== phone) : [...prev, phone]);
  }
  function selectAll() { setSelectedContacts(filteredContacts.map((c: any) => c.phone)); }
  function deselectAll() { setSelectedContacts([]); }

  function getPreviewMessage(contactPhone?: string) {
    const contact = contacts.find((c: any) => c.phone === contactPhone);
    return message
      .replace(/\{\{name\}\}/g, contact?.name || "أحمد")
      .replace(/\{\{phone\}\}/g, contactPhone || "966500000000");
  }

  function insertVariable(variable: string) {
    const textarea = textareaRef.current;
    if (!textarea) { setMessage(prev => prev + variable); return; }
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const newMsg = message.slice(0, start) + variable + message.slice(end);
    setMessage(newMsg);
    setTimeout(() => {
      textarea.focus();
      textarea.setSelectionRange(start + variable.length, start + variable.length);
    }, 0);
  }

  function handleSaveTemplate() {
    if (!templateName.trim() || !message.trim()) return;
    const tpl: SavedTemplate = {
      id: `tpl_${Date.now()}`, name: templateName.trim(),
      message: message.trim(), mediaUrl: mediaUrl || undefined,
      createdAt: new Date().toISOString(),
    };
    const updated = [...templates, tpl];
    setTemplates(updated);
    saveTemplatesStorage(updated);
    setTemplateName("");
    setShowSaveDialog(false);
  }

  function deleteTemplate(id: string) {
    const updated = templates.filter(t => t.id !== id);
    setTemplates(updated);
    saveTemplatesStorage(updated);
  }

  function loadTemplate(tpl: SavedTemplate) {
    setMessage(tpl.message);
    if (tpl.mediaUrl) { setMediaUrl(tpl.mediaUrl); setShowMediaInput(true); }
    setShowTemplates(false);
  }

  async function pauseBroadcast() { await fetch("/api/whatsapp/broadcast/pause", { method: "POST", credentials: "include" }); }
  async function resumeBroadcast() { await fetch("/api/whatsapp/broadcast/resume", { method: "POST", credentials: "include" }); }
  async function abortBroadcast() { await fetch("/api/whatsapp/broadcast/abort", { method: "POST", credentials: "include" }); }

  async function sendBroadcast() {
    if (selectedContacts.length === 0 || !message.trim()) return;
    setSending(true);
    setResult(null);
    setProgress(null);
    setContactStatus({});

    try {
      const contactIds = contacts.filter((c: any) => selectedContacts.includes(c.phone)).map((c: any) => c.id);

      if (scheduled && scheduleTime) {
        const res = await fetch("/api/queue/schedule-broadcast", {
          method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
          body: JSON.stringify({
            contactIds, content: message.trim(),
            scheduledAt: new Date(scheduleTime).toISOString(),
            delayBetweenMessages: delayBetweenMessages * 1000,
          }),
        });
        const data = await res.json();
        if (data.success) {
          alert(`✅ تمت جدولة الإرسال بنجاح!\nرقم المهمة: ${data.jobId}`);
          setMessage(""); setSelectedContacts([]); setScheduled(false); setScheduleTime("");
          setStep(1);
        } else { alert("فشلت الجدولة: " + (data.message || data.error)); }
        setSending(false);
      } else {
        const res = await fetch("/api/whatsapp/broadcast", {
          method: "POST", headers: { "Content-Type": "application/json" }, credentials: "include",
          body: JSON.stringify({
            contacts: selectedContacts, message: message.trim(),
            mediaUrl: mediaUrl || undefined, delayBetweenMessages: delayBetweenMessages * 1000,
          }),
        });
        const data = await res.json();
        if (data.success) {
          setResult(data.results);
          const statusMap: Record<string, "sent" | "failed"> = {};
          const errorPhones = new Set(data.results.errors?.map((e: string) => e.split(":")[0].trim()) || []);
          selectedContacts.forEach(phone => { statusMap[phone] = errorPhones.has(phone) ? "failed" : "sent"; });
          setContactStatus(statusMap);
          const item: BroadcastHistoryItem = {
            id: `bh_${Date.now()}`, date: new Date().toISOString(),
            message: message.slice(0, 100), totalContacts: data.results.total,
            sent: data.results.sent, failed: data.results.failed, status: "completed",
          };
          const updated = [item, ...history];
          setHistory(updated);
          saveHistoryStorage(updated);
        } else { alert("فشل الإرسال: " + data.error); }
        setSending(false);
      }
    } catch (error: any) {
      alert("خطأ: " + error.message);
      setSending(false);
    }
  }

  function clearHistory() {
    setHistory([]);
    saveHistoryStorage([]);
  }

  function getContactName(phone: string) {
    const c = contacts.find((c: any) => c.phone === phone);
    return c?.name || phone;
  }

  // ════════════════════════════════════════════════════════
  // RENDER
  // ════════════════════════════════════════════════════════
  return (
    <Layout>
      <div className="space-y-5 max-w-6xl mx-auto">
        {/* ─── Header ─── */}
        <header className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Send className="w-6 h-6 text-primary" /> الرسائل الجماعية
            </h1>
            <p className="text-sm text-muted-foreground">إرسال رسالة لعدة جهات اتصال مع متابعة مباشرة</p>
          </div>
          <div className="flex gap-1 bg-muted/50 rounded-xl p-1">
            <button
              onClick={() => setActiveTab("new")}
              className={`flex items-center gap-1.5 px-4 py-2 text-sm rounded-lg transition-all ${activeTab === "new" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Send className="w-4 h-4" /> إرسال جديد
            </button>
            <button
              onClick={() => setActiveTab("history")}
              className={`flex items-center gap-1.5 px-4 py-2 text-sm rounded-lg transition-all ${activeTab === "history" ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"}`}
            >
              <History className="w-4 h-4" /> السجل
              {history.length > 0 && (
                <span className="text-[10px] bg-primary-foreground/20 px-1.5 py-0.5 rounded-full">{history.length}</span>
              )}
            </button>
          </div>
        </header>

        {/* ═══════════════════════════════════════════ */}
        {/* HISTORY TAB                                */}
        {/* ═══════════════════════════════════════════ */}
        {activeTab === "history" && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold flex items-center gap-2">
                <History className="w-5 h-5" /> سجل عمليات البث
              </h2>
              {history.length > 0 && (
                <button onClick={clearHistory} className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1">
                  <Trash2 className="w-3.5 h-3.5" /> مسح السجل
                </button>
              )}
            </div>

            {history.length === 0 ? (
              <div className="bg-card/40 border border-border rounded-2xl p-12 text-center">
                <History className="w-12 h-12 mx-auto text-muted-foreground/20 mb-3" />
                <p className="text-muted-foreground">لا توجد عمليات بث سابقة</p>
                <p className="text-xs text-muted-foreground/60 mt-1">ستظهر هنا بعد أول عملية إرسال</p>
              </div>
            ) : (
              <div className="space-y-3">
                {history.map(item => {
                  const successRate = item.totalContacts > 0 ? Math.round((item.sent / item.totalContacts) * 100) : 0;
                  return (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="bg-card/40 border border-border rounded-xl p-4 hover:bg-card/60 transition-colors"
                    >
                      <div className="flex items-start gap-4">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${item.status === "completed" ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"}`}>
                          {item.status === "completed" ? <CheckCircle className="w-5 h-5" /> : <XCircle className="w-5 h-5" />}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between gap-2 mb-1">
                            <p className="text-sm font-medium truncate">{item.message || "رسالة بدون نص"}{item.message.length >= 100 ? "..." : ""}</p>
                            <span className="text-[11px] text-muted-foreground flex-shrink-0">
                              {formatDistanceToNow(new Date(item.date), { addSuffix: true, locale: ar })}
                            </span>
                          </div>

                          <div className="flex items-center gap-4 text-xs text-muted-foreground mb-2">
                            <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" /> {item.totalContacts} مستلم</span>
                            <span className="flex items-center gap-1 text-green-400"><CheckCircle className="w-3.5 h-3.5" /> {item.sent} نجح</span>
                            {item.failed > 0 && <span className="flex items-center gap-1 text-red-400"><XCircle className="w-3.5 h-3.5" /> {item.failed} فشل</span>}
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                              <div className="h-full bg-gradient-to-r from-green-500 to-emerald-400 rounded-full transition-all" style={{ width: `${successRate}%` }} />
                            </div>
                            <span className="text-[11px] text-muted-foreground w-10 text-left">{successRate}%</span>
                          </div>
                        </div>

                        {item.failed > 0 && (
                          <button
                            onClick={() => { setMessage(item.message); setActiveTab("new"); setStep(1); }}
                            className="p-2 text-primary hover:bg-primary/10 rounded-lg transition-colors flex-shrink-0"
                            title="إعادة الإرسال"
                          >
                            <RotateCcw className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}

        {/* ═══════════════════════════════════════════ */}
        {/* NEW BROADCAST TAB                          */}
        {/* ═══════════════════════════════════════════ */}
        {activeTab === "new" && (
          <div className="space-y-5">
            {/* ─── Live Progress (during send) ─── */}
            <AnimatePresence>
              {sending && progress && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="bg-card/60 border border-border rounded-2xl p-5"
                >
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Loader2 className={`w-5 h-5 ${isPaused ? "text-yellow-400" : "animate-spin text-primary"}`} />
                      <span className="font-semibold">{isPaused ? "متوقف مؤقتاً" : "جاري الإرسال..."}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      {isPaused ? (
                        <button onClick={resumeBroadcast} className="flex items-center gap-1 px-3 py-1.5 text-sm bg-green-500/20 text-green-400 rounded-lg hover:bg-green-500/30 transition-colors">
                          <Play className="w-4 h-4" /> استئناف
                        </button>
                      ) : (
                        <button onClick={pauseBroadcast} className="flex items-center gap-1 px-3 py-1.5 text-sm bg-yellow-500/20 text-yellow-400 rounded-lg hover:bg-yellow-500/30 transition-colors">
                          <Pause className="w-4 h-4" /> إيقاف مؤقت
                        </button>
                      )}
                      <button onClick={abortBroadcast} className="flex items-center gap-1 px-3 py-1.5 text-sm bg-red-500/20 text-red-400 rounded-lg hover:bg-red-500/30 transition-colors">
                        <StopCircle className="w-4 h-4" /> إلغاء
                      </button>
                    </div>
                  </div>
                  <div className="w-full bg-muted rounded-full h-3 mb-3 overflow-hidden">
                    <motion.div className="h-full rounded-full bg-gradient-to-r from-primary to-green-400" initial={{ width: 0 }} animate={{ width: `${progressPercent}%` }} transition={{ duration: 0.3 }} />
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex gap-4">
                      <span className="text-green-400">✓ {progress.sent} نجاح</span>
                      {progress.failed > 0 && <span className="text-red-400">✗ {progress.failed} فشل</span>}
                    </div>
                    <span className="text-muted-foreground">{progress.current} / {progress.total} ({progressPercent}%)</span>
                  </div>
                  {progress.currentContact && (
                    <p className="text-xs text-muted-foreground mt-2" dir="ltr">الحالي: {progress.currentContact}</p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* ─── Stepper Header ─── */}
            <div className="bg-card/40 border border-border rounded-2xl p-4">
              <div className="flex items-center justify-between">
                {[
                  { num: 1, label: "اختر المستلمين", icon: Users },
                  { num: 2, label: "اكتب الرسالة", icon: MessageCircle },
                  { num: 3, label: "مراجعة وإرسال", icon: Send },
                ].map((s, idx) => (
                  <div key={s.num} className="flex items-center flex-1">
                    <button
                      onClick={() => {
                        if (s.num < step) setStep(s.num);
                        if (s.num === 2 && selectedContacts.length > 0) setStep(s.num);
                        if (s.num === 1) setStep(s.num);
                      }}
                      className={`flex items-center gap-2 px-3 py-2 rounded-xl transition-all ${step === s.num ? "bg-primary text-primary-foreground shadow-sm" : step > s.num ? "text-green-400 hover:bg-green-500/10" : "text-muted-foreground"}`}
                    >
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold flex-shrink-0 ${step === s.num ? "bg-primary-foreground/20" : step > s.num ? "bg-green-500/20" : "bg-muted"}`}>
                        {step > s.num ? <CheckCircle className="w-4 h-4" /> : s.num}
                      </div>
                      <div className="hidden sm:block">
                        <p className="text-xs font-medium">{s.label}</p>
                      </div>
                    </button>
                    {idx < 2 && (
                      <div className={`flex-1 h-0.5 mx-2 rounded-full ${step > s.num ? "bg-green-400/50" : "bg-border"}`} />
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* ═══════════ STEP 1: SELECT CONTACTS ═══════════ */}
            {step === 1 && (
              <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }} className="space-y-4">
                {/* Selected Chips */}
                {selectedContacts.length > 0 && (
                  <div className="bg-card/40 border border-border rounded-2xl p-4">
                    <div className="flex items-center justify-between mb-3">
                      <span className="text-sm font-medium flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-primary" />
                        المحددون ({selectedContacts.length})
                      </span>
                      <button onClick={deselectAll} className="text-xs text-red-400 hover:text-red-300 transition-colors">
                        إلغاء الكل
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2 max-h-24 overflow-y-auto">
                      {selectedContacts.map(phone => (
                        <span key={phone} className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-primary/10 border border-primary/20 rounded-full text-xs group">
                          <span className={`w-5 h-5 rounded-full bg-gradient-to-br ${getAvatarColor(getContactName(phone))} flex items-center justify-center text-white text-[8px] font-bold`}>
                            {getInitials(getContactName(phone))}
                          </span>
                          <span className="max-w-[120px] truncate">{getContactName(phone)}</span>
                          <button onClick={() => toggleContact(phone)} className="opacity-50 group-hover:opacity-100 hover:text-red-400 transition-all">
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                <div className="bg-card/40 border border-border rounded-2xl p-5">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-semibold flex items-center gap-2">
                      <Users className="w-5 h-5 text-primary" /> جهات الاتصال
                    </h3>
                    <span className="text-sm text-muted-foreground bg-muted/50 px-2.5 py-1 rounded-lg">
                      {selectedContacts.length} / {filteredContacts.length}
                    </span>
                  </div>

                  {/* Search */}
                  <div className="relative mb-4">
                    <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder="بحث بالاسم أو الرقم..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="w-full bg-muted/50 border-0 rounded-xl pr-10 pl-4 py-2.5 text-sm focus:ring-2 focus:ring-primary/30 outline-none"
                    />
                    {searchQuery && (
                      <button onClick={() => setSearchQuery("")} className="absolute left-3 top-1/2 -translate-y-1/2">
                        <X className="w-4 h-4 text-muted-foreground hover:text-foreground" />
                      </button>
                    )}
                  </div>

                  {/* Filters */}
                  <div className="flex gap-1.5 mb-4 flex-wrap">
                    {(["all", "vip", "normal"] as const).map(f => (
                      <button
                        key={f}
                        onClick={() => setFilter(f)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filter === f
                          ? f === "vip" ? "bg-yellow-500 text-black" : "bg-primary text-primary-foreground"
                          : "bg-muted/50 hover:bg-accent text-muted-foreground"
                        }`}
                      >
                        {f === "all" ? "الكل" : f === "vip" ? "⭐ VIP" : "عادي"}
                      </button>
                    ))}
                    {Object.keys(contactStatus).length > 0 && (
                      <>
                        <span className="border-r border-border mx-1" />
                        <button
                          onClick={() => setStatusFilter(statusFilter === "not-sent" ? "all" : "not-sent")}
                          className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${statusFilter === "not-sent" ? "bg-orange-500/20 text-orange-400 border border-orange-500/30" : "bg-muted/50 hover:bg-accent text-muted-foreground"}`}
                        >
                          لم يُرسل إليهم
                        </button>
                      </>
                    )}
                  </div>

                  {/* Select All */}
                  <div className="flex gap-2 mb-3">
                    <button onClick={selectAll} className="text-xs text-primary hover:underline">
                      تحديد الكل ({filteredContacts.length})
                    </button>
                    <span className="text-muted-foreground text-xs">|</span>
                    <button onClick={deselectAll} className="text-xs text-muted-foreground hover:text-foreground">
                      إلغاء التحديد
                    </button>
                  </div>

                  {/* Contact List */}
                  <div className="max-h-[420px] overflow-y-auto space-y-1.5 pr-1">
                    {filteredContacts.length === 0 ? (
                      <div className="text-center text-muted-foreground py-10">
                        <Search className="w-10 h-10 mx-auto opacity-15 mb-2" />
                        <p className="text-sm">{searchQuery ? "لا نتائج للبحث" : "لا توجد جهات اتصال"}</p>
                      </div>
                    ) : (
                      filteredContacts.map((contact: any) => {
                        const isSelected = selectedContacts.includes(contact.phone);
                        const isGroup = contact.phone?.includes("-");
                        return (
                          <label
                            key={contact.id}
                            className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all ${isSelected
                              ? "bg-primary/10 border border-primary/20 shadow-sm"
                              : "bg-transparent hover:bg-accent/50 border border-transparent"
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => toggleContact(contact.phone)}
                              className="hidden"
                            />
                            {/* Custom checkbox */}
                            <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all ${isSelected ? "bg-primary border-primary" : "border-muted-foreground/30"}`}>
                              {isSelected && <CheckCircle className="w-3.5 h-3.5 text-primary-foreground" />}
                            </div>

                            {/* Avatar */}
                            <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${isGroup ? "from-blue-500 to-indigo-600" : getAvatarColor(contact.name || contact.phone)} flex items-center justify-center text-white font-bold text-xs shadow-sm flex-shrink-0`}>
                              {isGroup ? <Users className="w-4 h-4" /> : getInitials(contact.name || contact.phone)}
                            </div>

                            {/* Info */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-medium text-sm truncate">{contact.name || "بدون اسم"}</span>
                                {isGroup && <span className="text-[10px] bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded flex items-center gap-0.5"><Users className="w-3 h-3" />مجموعة</span>}
                                {contact.category === "vip" && <span className="text-[10px] bg-yellow-500/20 text-yellow-400 px-1.5 py-0.5 rounded">⭐ VIP</span>}
                              </div>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-xs text-muted-foreground" dir="ltr">{contact.phone}</span>
                                {contact.platform && (
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded ${contact.platform === "whatsapp" ? "bg-green-500/10 text-green-400" : "bg-blue-500/10 text-blue-400"}`}>
                                    {contact.platform === "whatsapp" ? "واتساب" : "تيليجرام"}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Status */}
                            <div className="flex-shrink-0">
                              {contactStatus[contact.phone] === "sent" && <CheckCircle className="w-5 h-5 text-green-400" />}
                              {contactStatus[contact.phone] === "failed" && <XCircle className="w-5 h-5 text-red-400" />}
                            </div>
                          </label>
                        );
                      })
                    )}
                  </div>
                </div>

                {/* Next button */}
                <div className="flex justify-end">
                  <button
                    onClick={() => setStep(2)}
                    disabled={selectedContacts.length === 0}
                    className="flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                  >
                    التالي: كتابة الرسالة
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* ═══════════ STEP 2: COMPOSE MESSAGE ═══════════ */}
            {step === 2 && (
              <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }} className="space-y-4">
                <div className="grid lg:grid-cols-5 gap-5">
                  {/* Message Editor - 3 cols */}
                  <div className="lg:col-span-3 space-y-4">
                    <div className="bg-card/40 border border-border rounded-2xl p-5">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-semibold flex items-center gap-2">
                          <MessageCircle className="w-5 h-5 text-primary" /> الرسالة
                        </h3>
                        <div className="flex gap-2">
                          {message.trim() && (
                            <button onClick={() => setShowSaveDialog(!showSaveDialog)} className="flex items-center gap-1 text-xs text-primary hover:text-primary/80 transition-colors">
                              <Save className="w-3.5 h-3.5" /> حفظ كقالب
                            </button>
                          )}
                          <button
                            onClick={() => setShowTemplates(!showTemplates)}
                            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5" /> القوالب
                            {templates.length > 0 && <span className="text-[10px] bg-primary/20 text-primary px-1.5 rounded-full">{templates.length}</span>}
                          </button>
                        </div>
                      </div>

                      {/* Save Template Dialog */}
                      <AnimatePresence>
                        {showSaveDialog && (
                          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden mb-4">
                            <div className="flex gap-2">
                              <input type="text" value={templateName} onChange={(e) => setTemplateName(e.target.value)} placeholder="اسم القالب..." className="flex-1 bg-muted/50 border-0 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30" />
                              <button onClick={handleSaveTemplate} disabled={!templateName.trim()} className="px-3 py-2 bg-primary text-primary-foreground rounded-lg text-sm disabled:opacity-50">حفظ</button>
                              <button onClick={() => { setShowSaveDialog(false); setTemplateName(""); }} className="px-3 py-2 bg-muted/50 rounded-lg text-sm">إلغاء</button>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Templates Panel */}
                      <AnimatePresence>
                        {showTemplates && (
                          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden mb-4">
                            <div className="bg-muted/30 border border-border rounded-xl p-3 space-y-2">
                              {templates.length === 0 ? (
                                <p className="text-xs text-muted-foreground text-center py-3">لا قوالب محفوظة</p>
                              ) : templates.map(tpl => (
                                <div key={tpl.id} className="flex items-center gap-2 p-2 bg-card/50 rounded-lg group">
                                  <div className="flex-1 min-w-0">
                                    <p className="text-sm font-medium truncate">{tpl.name}</p>
                                    <p className="text-xs text-muted-foreground truncate">{tpl.message}</p>
                                  </div>
                                  <button onClick={() => loadTemplate(tpl)} className="text-xs bg-primary/20 text-primary px-2 py-1 rounded hover:bg-primary/30 flex-shrink-0">استخدام</button>
                                  <button onClick={() => deleteTemplate(tpl.id)} className="p-1 text-red-400/50 hover:text-red-400 flex-shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>
                                </div>
                              ))}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>

                      {/* Variable insertion buttons */}
                      <div className="flex items-center gap-2 mb-3">
                        <span className="text-xs text-muted-foreground">إدراج متغير:</span>
                        {VARIABLES.map(v => (
                          <button
                            key={v.key}
                            onClick={() => insertVariable(v.key)}
                            className="flex items-center gap-1 px-2.5 py-1 bg-muted/50 hover:bg-accent border border-border rounded-lg text-xs transition-colors"
                          >
                            <span>{v.icon}</span> {v.label}
                            <code className="text-[10px] text-muted-foreground">{v.key}</code>
                          </button>
                        ))}
                      </div>

                      {/* Textarea */}
                      <textarea
                        ref={textareaRef}
                        value={message}
                        onChange={(e) => setMessage(e.target.value)}
                        placeholder="اكتب رسالتك هنا..."
                        rows={7}
                        className="w-full bg-muted/30 border border-border rounded-xl px-4 py-3 resize-none focus:border-primary/50 focus:ring-2 focus:ring-primary/10 outline-none transition-all text-sm"
                      />

                      {/* Char count + media */}
                      <div className="flex items-center justify-between mt-2">
                        <div className="flex items-center gap-3">
                          <span className="text-xs text-muted-foreground">{message.length} حرف</span>
                          {message.length > 0 && (
                            <span className={`text-[10px] px-2 py-0.5 rounded-full ${message.length > 4096 ? "bg-red-500/10 text-red-400" : message.length > 1000 ? "bg-yellow-500/10 text-yellow-400" : "bg-green-500/10 text-green-400"}`}>
                              {message.length > 4096 ? "طويلة جداً" : message.length > 1000 ? "طويلة" : "مناسبة"}
                            </span>
                          )}
                        </div>
                        <button
                          onClick={() => setShowMediaInput(!showMediaInput)}
                          className={`flex items-center gap-1 text-xs transition-colors ${showMediaInput || mediaUrl ? "text-blue-400" : "text-muted-foreground hover:text-foreground"}`}
                        >
                          <Image className="w-3.5 h-3.5" /> {mediaUrl ? "مرفق ✓" : "إرفاق وسائط"}
                        </button>
                      </div>

                      {/* Media input */}
                      <AnimatePresence>
                        {showMediaInput && (
                          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden mt-3">
                            <div className="flex items-center gap-2">
                              <Image className="w-4 h-4 text-blue-400 flex-shrink-0" />
                              <input type="url" value={mediaUrl} onChange={(e) => setMediaUrl(e.target.value)} placeholder="رابط الصورة أو الفيديو (URL)..." className="flex-1 bg-muted/50 border-0 rounded-lg px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30" dir="ltr" />
                              {mediaUrl && <button onClick={() => { setMediaUrl(""); setShowMediaInput(false); }}><X className="w-4 h-4 text-muted-foreground hover:text-red-400" /></button>}
                            </div>
                            <p className="text-[11px] text-muted-foreground mt-1.5 mr-6">يدعم: صور، فيديو، ملفات PDF</p>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>

                  {/* WhatsApp Preview - 2 cols */}
                  <div className="lg:col-span-2">
                    <div className="bg-card/40 border border-border rounded-2xl p-5 sticky top-4">
                      <h3 className="font-semibold flex items-center gap-2 mb-4">
                        <Eye className="w-5 h-5 text-primary" /> معاينة الرسالة
                      </h3>

                      {/* WhatsApp-style preview */}
                      <div className="bg-[#0b141a] rounded-xl overflow-hidden">
                        {/* Header */}
                        <div className="bg-[#202c33] px-4 py-3 flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-gradient-to-br from-green-500 to-emerald-600 flex items-center justify-center text-white text-xs font-bold">
                            {getInitials(selectedContacts.length > 0 ? getContactName(selectedContacts[0]) : "أحمد")}
                          </div>
                          <div>
                            <p className="text-white text-sm font-medium">
                              {selectedContacts.length > 0 ? getContactName(selectedContacts[0]) : "أحمد"}
                            </p>
                            <p className="text-[11px] text-gray-400">آخر ظهور اليوم {new Date().toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" })}</p>
                          </div>
                        </div>

                        {/* Chat body */}
                        <div className="p-4 min-h-[200px]" style={{ backgroundColor: "#0b141a" }}>
                          {message.trim() ? (
                            <div className="flex justify-start">
                              <div className="bg-[#005c4b] text-white rounded-xl rounded-tr-sm px-3.5 py-2.5 max-w-[85%] shadow-sm">
                                {mediaUrl && (
                                  <div className="bg-[#004a3d] rounded-lg p-6 mb-2 flex items-center justify-center">
                                    <Image className="w-8 h-8 text-white/30" />
                                  </div>
                                )}
                                <p className="text-[13px] whitespace-pre-wrap leading-relaxed">
                                  {getPreviewMessage(selectedContacts[0])}
                                </p>
                                <div className="flex items-center justify-end gap-1 mt-1.5">
                                  <span className="text-[10px] text-white/40">
                                    {new Date().toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" })}
                                  </span>
                                  <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />
                                </div>
                              </div>
                            </div>
                          ) : (
                            <div className="flex items-center justify-center h-[160px]">
                              <p className="text-gray-500 text-sm">اكتب رسالة لترى المعاينة</p>
                            </div>
                          )}
                        </div>
                      </div>

                      {message.includes("{{") && selectedContacts.length > 1 && (
                        <p className="text-[11px] text-muted-foreground mt-3 text-center">
                          ✨ كل رسالة ستكون مخصصة لصاحبها بأسمه ورقمه
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Navigation */}
                <div className="flex justify-between">
                  <button onClick={() => setStep(1)} className="flex items-center gap-2 px-5 py-3 bg-muted/50 hover:bg-accent rounded-xl text-sm transition-colors">
                    <ChevronRight className="w-4 h-4" /> رجوع
                  </button>
                  <button
                    onClick={() => setStep(3)}
                    disabled={!message.trim()}
                    className="flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground rounded-xl font-medium hover:bg-primary/90 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm"
                  >
                    التالي: مراجعة وإرسال
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {/* ═══════════ STEP 3: REVIEW & SEND ═══════════ */}
            {step === 3 && (
              <motion.div initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2 }} className="space-y-4">
                {/* Summary Cards */}
                <div className="grid sm:grid-cols-3 gap-4">
                  <div className="bg-card/40 border border-border rounded-2xl p-5">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center">
                        <Users className="w-5 h-5 text-blue-400" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold">{selectedContacts.length}</p>
                        <p className="text-xs text-muted-foreground">مستلم</p>
                      </div>
                    </div>
                    <button onClick={() => setStep(1)} className="text-xs text-primary hover:underline">تعديل ←</button>
                  </div>

                  <div className="bg-card/40 border border-border rounded-2xl p-5">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-purple-500/10 flex items-center justify-center">
                        <MessageCircle className="w-5 h-5 text-purple-400" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold">{message.length}</p>
                        <p className="text-xs text-muted-foreground">حرف</p>
                      </div>
                    </div>
                    <button onClick={() => setStep(2)} className="text-xs text-primary hover:underline">تعديل ←</button>
                  </div>

                  <div className="bg-card/40 border border-border rounded-2xl p-5">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-green-500/10 flex items-center justify-center">
                        <Timer className="w-5 h-5 text-green-400" />
                      </div>
                      <div>
                        <p className="text-2xl font-bold">~{estimatedTime > 0 ? estimatedTime : "<1"}</p>
                        <p className="text-xs text-muted-foreground">دقيقة</p>
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground">{delayBetweenMessages}ث بين كل رسالة</span>
                  </div>
                </div>

                {/* Message Preview */}
                <div className="bg-card/40 border border-border rounded-2xl p-5">
                  <h3 className="font-semibold flex items-center gap-2 mb-3">
                    <MessageCircle className="w-5 h-5 text-primary" /> نص الرسالة
                  </h3>
                  <div className="bg-muted/30 rounded-xl p-4 text-sm whitespace-pre-wrap leading-relaxed border border-border">
                    {message}
                  </div>
                  {mediaUrl && (
                    <div className="flex items-center gap-2 mt-2 text-xs text-blue-400">
                      <Image className="w-3.5 h-3.5" /> مرفق: <span dir="ltr" className="text-muted-foreground truncate">{mediaUrl}</span>
                    </div>
                  )}
                </div>

                {/* Recipients List */}
                <div className="bg-card/40 border border-border rounded-2xl p-5">
                  <h3 className="font-semibold flex items-center gap-2 mb-3">
                    <Users className="w-5 h-5 text-primary" /> المستلمون ({selectedContacts.length})
                  </h3>
                  <div className="flex flex-wrap gap-2 max-h-28 overflow-y-auto">
                    {selectedContacts.map(phone => (
                      <span key={phone} className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-muted/40 rounded-lg text-xs border border-border">
                        <span className={`w-5 h-5 rounded-full bg-gradient-to-br ${getAvatarColor(getContactName(phone))} flex items-center justify-center text-white text-[8px] font-bold`}>
                          {getInitials(getContactName(phone))}
                        </span>
                        {getContactName(phone)}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Schedule + Protection Settings */}
                <div className="grid sm:grid-cols-2 gap-4">
                  {/* Schedule */}
                  <div className="bg-card/40 border border-border rounded-2xl p-5">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input type="checkbox" checked={scheduled} onChange={(e) => setScheduled(e.target.checked)} className="w-5 h-5 accent-primary" />
                      <div>
                        <div className="font-medium flex items-center gap-2 text-sm">
                          <Clock className="w-4 h-4" /> جدولة الإرسال
                        </div>
                        <p className="text-xs text-muted-foreground">إرسال في وقت محدد</p>
                      </div>
                    </label>
                    {scheduled && (
                      <input
                        type="datetime-local"
                        value={scheduleTime}
                        onChange={(e) => setScheduleTime(e.target.value)}
                        min={new Date().toISOString().slice(0, 16)}
                        className="mt-3 w-full bg-muted/50 border-0 rounded-lg px-4 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30"
                      />
                    )}
                  </div>

                  {/* Protection */}
                  <div className="bg-card/40 border border-border rounded-2xl p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <Shield className="w-5 h-5 text-yellow-400" />
                      <span className="font-medium text-sm">الحماية من الحظر</span>
                    </div>
                    <div>
                      <label className="block text-xs text-muted-foreground mb-2">التأخير بين كل رسالة</label>
                      <div className="flex items-center gap-3">
                        <input type="range" min="1" max="30" value={delayBetweenMessages} onChange={(e) => setDelayBetweenMessages(Number(e.target.value))} className="flex-1 accent-primary" />
                        <span className="w-12 text-center font-mono bg-muted/50 rounded px-2 py-1 text-sm">{delayBetweenMessages}ث</span>
                      </div>
                      <div className="flex justify-between text-[10px] text-muted-foreground mt-1">
                        <span>سريع (خطر)</span>
                        <span>آمن</span>
                      </div>
                    </div>
                    {delayBetweenMessages < 3 && (
                      <div className="mt-3 p-2.5 bg-red-500/10 border border-red-500/20 rounded-lg flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />
                        <p className="text-xs text-red-400">تأخير قصير قد يسبب حظر الرقم!</p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Navigation + Send */}
                <div className="flex justify-between items-center">
                  <button onClick={() => setStep(2)} className="flex items-center gap-2 px-5 py-3 bg-muted/50 hover:bg-accent rounded-xl text-sm transition-colors">
                    <ChevronRight className="w-4 h-4" /> رجوع
                  </button>
                  <button
                    onClick={sendBroadcast}
                    disabled={sending || selectedContacts.length === 0 || !message.trim()}
                    className="flex items-center gap-2 px-8 py-3.5 bg-gradient-to-r from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70 text-primary-foreground rounded-xl font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-lg shadow-primary/20"
                  >
                    {sending ? (
                      <><Loader2 className="w-5 h-5 animate-spin" /> جاري الإرسال...</>
                    ) : (
                      <><Send className="w-5 h-5" /> {scheduled ? "جدولة الإرسال" : `إرسال إلى ${selectedContacts.length} مستلم`}</>
                    )}
                  </button>
                </div>

                {/* Result */}
                <AnimatePresence>
                  {result && !sending && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -10 }}
                      className="bg-card/40 border border-border rounded-2xl p-6"
                    >
                      <h3 className="font-semibold mb-4 flex items-center gap-2">
                        <Sparkles className="w-5 h-5 text-green-400" /> نتيجة الإرسال
                      </h3>
                      <div className="grid grid-cols-3 gap-4 text-center">
                        <div className="bg-muted/30 rounded-xl p-4">
                          <div className="text-3xl font-bold">{result.total}</div>
                          <div className="text-xs text-muted-foreground mt-1">الإجمالي</div>
                        </div>
                        <div className="bg-green-500/10 rounded-xl p-4">
                          <div className="text-3xl font-bold text-green-400 flex items-center justify-center gap-1">
                            <CheckCircle className="w-6 h-6" /> {result.sent}
                          </div>
                          <div className="text-xs text-muted-foreground mt-1">نجاح</div>
                        </div>
                        <div className="bg-red-500/10 rounded-xl p-4">
                          <div className="text-3xl font-bold text-red-400 flex items-center justify-center gap-1">
                            <XCircle className="w-6 h-6" /> {result.failed}
                          </div>
                          <div className="text-xs text-muted-foreground mt-1">فشل</div>
                        </div>
                      </div>

                      {result.total > 0 && (
                        <div className="mt-4">
                          <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
                            <span>نسبة النجاح</span>
                            <span className="font-medium">{Math.round((result.sent / result.total) * 100)}%</span>
                          </div>
                          <div className="w-full bg-muted rounded-full h-2.5 overflow-hidden">
                            <div className="h-full rounded-full bg-gradient-to-r from-green-500 to-emerald-400 transition-all" style={{ width: `${(result.sent / result.total) * 100}%` }} />
                          </div>
                        </div>
                      )}

                      {result.errors.length > 0 && (
                        <div className="mt-4 p-3 bg-red-500/10 border border-red-500/20 rounded-xl">
                          <p className="text-sm font-medium text-red-400 mb-2">الأخطاء:</p>
                          <ul className="text-xs text-muted-foreground space-y-1">
                            {result.errors.slice(0, 5).map((err, idx) => (
                              <li key={idx} className="flex items-start gap-1">
                                <XCircle className="w-3 h-3 text-red-400 mt-0.5 flex-shrink-0" />
                                <span dir="ltr">{err}</span>
                              </li>
                            ))}
                            {result.errors.length > 5 && (
                              <li className="text-muted-foreground">... و {result.errors.length - 5} أخطاء أخرى</li>
                            )}
                          </ul>
                        </div>
                      )}

                      {result.failed > 0 && (
                        <div className="mt-4 flex justify-center">
                          <button
                            onClick={() => { setStatusFilter("not-sent"); setStep(1); }}
                            className="flex items-center gap-2 px-4 py-2 bg-orange-500/10 text-orange-400 border border-orange-500/20 rounded-xl text-sm hover:bg-orange-500/20 transition-colors"
                          >
                            <RotateCcw className="w-4 h-4" /> إعادة الإرسال للفاشلين
                          </button>
                        </div>
                      )}
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}
