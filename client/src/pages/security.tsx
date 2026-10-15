import { useConfirm } from "@/components/confirm-dialog";
/**
 * Security Page — Professional Enhancement v3
 * الحماية والأمان — تخصيص عالي واحترافي
 * 1. بطاقات إحصائيات متحركة
 * 2. بحث وتصفية متقدمة + ترتيب
 * 3. إعدادات Anti-Spam كاملة مع تخصيص عالي
 * 4. تصدير المخالفات CSV + حذف فردي/جماعي/بالرقم
 * 5. تعديل الكلمات المحظورة + تفعيل/تعطيل
 * 6. رسم بياني + إحصائيات تفصيلية
 * 7. لوحة تفاصيل المخالفة
 * 8. تأكيد عمليات الحذف مع Toast
 */

import { useState, useEffect, useMemo, useCallback } from "react";
import { Layout } from "@/components/layout";
import {
  useBlockedWords, useBlockedWordMutations,
  useViolations, useViolationMutations,
  useAntiSpamConfig, useUpdateAntiSpamConfig,
  usePenalizedContacts, usePenaltyMutations,
} from "@/hooks/use-api";
import {
  Plus, Trash2, Shield, AlertTriangle, X, Save, Search,
  ShieldAlert, ShieldCheck, ShieldX, Ban, Eye, Zap, Timer,
  Check, Download, Link, MessageSquare, Clock, FileText,
  BarChart3, Hash, Copy, RotateCcw, ChevronDown, Filter,
  Globe, Phone, User, ExternalLink, Trash, ArrowUpDown,
  Settings, Activity, TrendingUp, XCircle, CheckCircle,
  Info, MoreVertical, Smartphone, Send, UserX, Unlock,
  RefreshCw, Users, Calendar
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import { useIsMobile } from "@/hooks/use-mobile";
import { useToast } from "@/hooks/use-toast";

/* ─── Skeleton ─── */
function Sk({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse bg-white/5 rounded-xl ${className}`} />;
}

/* ─── Toggle Switch ─── */
function Toggle({ checked, onChange, size = "md" }: { checked: boolean; onChange: (v: boolean) => void; size?: "sm" | "md" }) {
  const w = size === "sm" ? "w-9 h-5" : "w-11 h-6";
  const dot = size === "sm" ? "w-4 h-4" : "w-5 h-5";
  return (
    <button type="button" onClick={() => onChange(!checked)}
      className={`relative ${w} rounded-full transition-colors shrink-0 ${checked ? "bg-primary" : "bg-gray-600"}`}>
      <span className={`absolute top-[2px] ${dot} rounded-full bg-white transition-transform ${checked ? "right-[2px]" : "left-[2px]"}`} />
    </button>
  );
}

/* ─── Animated Number Counter ─── */
function AnimCounter({ value, duration = 700 }: { value: number; duration?: number }) {
  const [display, setDisplay] = useState(0);
  useEffect(() => {
    if (value === 0) { setDisplay(0); return; }
    const start = performance.now();
    let raf: number;
    function tick(now: number) {
      const p = Math.min((now - start) / duration, 1);
      setDisplay(Math.round((1 - Math.pow(1 - p, 3)) * value));
      if (p < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);
  return <>{display.toLocaleString()}</>;
}

/* ─── Mini Bar Chart ─── */
function SeverityChart({ high, medium, low }: { high: number; medium: number; low: number }) {
  const total = high + medium + low || 1;
  const pct = (v: number) => Math.max((v / total) * 100, v > 0 ? 4 : 0);
  return (
    <div className="space-y-2.5">
      {[
        { label: "عالي", value: high, color: "bg-red-500", text: "text-red-400" },
        { label: "متوسط", value: medium, color: "bg-orange-500", text: "text-orange-400" },
        { label: "منخفض", value: low, color: "bg-yellow-500", text: "text-yellow-400" },
      ].map(item => (
        <div key={item.label} className="flex items-center gap-3">
          <span className={`text-xs w-14 ${item.text} font-medium`}>{item.label}</span>
          <div className="flex-1 bg-white/5 rounded-full h-5 overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${pct(item.value)}%` }}
              transition={{ duration: 0.8, ease: "easeOut" }}
              className={`h-full ${item.color}/70 rounded-full flex items-center justify-end px-2`}
            >
              {item.value > 0 && (
                <span className="text-[10px] font-bold text-white">{item.value}</span>
              )}
            </motion.div>
          </div>
          <span className="text-xs text-muted-foreground w-10 text-left">{Math.round(pct(item.value))}%</span>
        </div>
      ))}
    </div>
  );
}

/* ─── Violation Detail Panel ─── */
function ViolationDetailPanel({ violation, onClose, onDelete }: {
  violation: any; onClose: () => void; onDelete: (id: number) => void;
}) {
  const sev = severities.find(s => s.value === violation.severity);
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.9, opacity: 0, y: 20 }}
        animate={{ scale: 1, opacity: 1, y: 0 }}
        exit={{ scale: 0.9, opacity: 0, y: 20 }}
        onClick={e => e.stopPropagation()}
        className="bg-card border border-white/10 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className={`p-5 border-b border-white/10 ${
          violation.severity === "high" ? "bg-gradient-to-r from-red-500/10 to-transparent" :
          violation.severity === "medium" ? "bg-gradient-to-r from-orange-500/10 to-transparent" :
          "bg-gradient-to-r from-yellow-500/10 to-transparent"
        }`}>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className={`w-10 h-10 rounded-xl ${sev?.bg} flex items-center justify-center`}>
                <AlertTriangle className={`w-5 h-5 ${sev?.color}`} />
              </div>
              <div>
                <h3 className="font-semibold">تفاصيل المخالفة</h3>
                <p className="text-xs text-muted-foreground">#{violation.id}</p>
              </div>
            </div>
            <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/10 transition-colors">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4" dir="rtl">
          {/* Contact Info */}
          <div className="bg-black/20 rounded-xl p-4 space-y-2">
            <div className="flex items-center gap-2 text-sm">
              <User className="w-4 h-4 text-muted-foreground" />
              <span className="font-medium">{violation.contactName || "مجهول"}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Phone className="w-4 h-4" />
              <span dir="ltr" className="font-mono">{violation.contactPhone || "—"}</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Globe className="w-4 h-4" />
              <span>{violation.platform || "whatsapp"}</span>
            </div>
          </div>

          {/* Violation Details */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-black/20 rounded-xl p-3 text-center">
              <ShieldX className="w-5 h-5 text-red-400 mx-auto mb-1" />
              <p className="text-sm font-bold text-red-400">{violation.matchedWord}</p>
              <p className="text-[10px] text-muted-foreground">الكلمة المخالفة</p>
            </div>
            <div className="bg-black/20 rounded-xl p-3 text-center">
              <div className={`w-5 h-5 rounded-full ${sev?.dot} mx-auto mb-1`} />
              <p className={`text-sm font-bold ${sev?.color}`}>{sev?.label}</p>
              <p className="text-[10px] text-muted-foreground">مستوى الخطورة</p>
            </div>
          </div>

          {/* Message Content */}
          <div className="bg-black/20 rounded-xl p-4">
            <p className="text-xs text-muted-foreground mb-2 flex items-center gap-1">
              <MessageSquare className="w-3 h-3" /> محتوى الرسالة
            </p>
            <p className="text-sm leading-relaxed break-words">{violation.messageContent || "—"}</p>
          </div>

          {/* Action & Date */}
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2">
              <Ban className="w-4 h-4 text-primary" />
              <span>الإجراء: <span className="text-primary font-medium">
                {violation.actionTaken === "warn" ? "تحذير" :
                 violation.actionTaken === "block" ? "حظر تلقائي" :
                 violation.actionTaken === "delete" ? "حذف الرسالة" :
                 violation.actionTaken}
              </span></span>
            </div>
            <div className="flex items-center gap-1 text-muted-foreground text-xs">
              <Clock className="w-3.5 h-3.5" />
              {format(new Date(violation.createdAt), "d/M/yyyy HH:mm:ss")}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="p-4 border-t border-white/10 flex items-center gap-3" dir="rtl">
          <button
            onClick={() => { onDelete(violation.id); onClose(); }}
            className="flex-1 px-4 py-2.5 bg-red-500/10 text-red-400 hover:bg-red-500/20 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-colors"
          >
            <Trash2 className="w-4 h-4" /> حذف المخالفة
          </button>
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2.5 border border-white/10 hover:bg-white/5 rounded-xl text-sm transition-colors"
          >
            إغلاق
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ─── Config ─── */
const severities = [
  { value: "low", label: "منخفض", color: "text-yellow-400", bg: "bg-yellow-500/15", dot: "bg-yellow-400" },
  { value: "medium", label: "متوسط", color: "text-orange-400", bg: "bg-orange-500/15", dot: "bg-orange-400" },
  { value: "high", label: "عالي", color: "text-red-400", bg: "bg-red-500/15", dot: "bg-red-400" },
];

const wordActions = [
  { value: "warn", label: "تحذير", icon: AlertTriangle, color: "text-yellow-400" },
  { value: "block", label: "حظر تلقائي", icon: Ban, color: "text-red-400" },
  { value: "delete", label: "حذف فقط", icon: Trash2, color: "text-orange-400" },
];

const tabConfig = [
  { id: "words", label: "الكلمات المحظورة", icon: ShieldX },
  { id: "violations", label: "سجل المخالفات", icon: AlertTriangle },
  { id: "penalties", label: "العقوبات", icon: UserX },
  { id: "antispam", label: "منع السبام", icon: Zap },
];

const blockDurationOptions = [
  { value: 300, label: "5 دقائق" },
  { value: 900, label: "15 دقيقة" },
  { value: 1800, label: "30 دقيقة" },
  { value: 3600, label: "ساعة" },
  { value: 7200, label: "ساعتين" },
  { value: 21600, label: "6 ساعات" },
  { value: 43200, label: "12 ساعة" },
  { value: 86400, label: "يوم" },
  { value: 259200, label: "3 أيام" },
  { value: 604800, label: "أسبوع" },
  { value: 2592000, label: "شهر" },
  { value: 0, label: "دائم" },
];

/* ═══════════════════════════════════════════ */
export default function SecurityPage() {
  const confirm = useConfirm();
  const isMobile = useIsMobile();
  const { toast } = useToast();
  const { data: blockedWords = [], isLoading: loadingWords } = useBlockedWords();
  const { data: violations = [], isLoading: loadingViolations } = useViolations();
  const { data: antiSpam, isLoading: loadingSpam } = useAntiSpamConfig();
  const updateAntiSpam = useUpdateAntiSpamConfig();
  const { create, remove: removeWord } = useBlockedWordMutations();
  const { remove: removeViolation, clearAll: clearAllViolations, removeByPhone } = useViolationMutations();
  const { data: penalizedContacts = [], isLoading: loadingPenalties } = usePenalizedContacts();
  const penaltyMuts = usePenaltyMutations();

  const [tab, setTab] = useState("words");
  const [showModal, setShowModal] = useState(false);
  const [showEditWordModal, setShowEditWordModal] = useState(false);
  const [editingWord, setEditingWord] = useState<any>(null);
  const [form, setForm] = useState({ word: "", matchType: "contains", severity: "medium", action: "warn" });
  const [spamForm, setSpamForm] = useState<any>(null);
  const [search, setSearch] = useState("");
  const [filterSeverity, setFilterSeverity] = useState("all");
  const [filterMatch, setFilterMatch] = useState("all");
  const [filterAction, setFilterAction] = useState("all");
  const [sortWords, setSortWords] = useState<"name" | "hits" | "severity">("name");
  const [penaltyFilter, setPenaltyFilter] = useState<"all" | "blocked" | "warned">("all");
  const [penaltySearch, setPenaltySearch] = useState("");
  const [showResetAllConfirm, setShowResetAllConfirm] = useState(false);
  const [showUnblockAllConfirm, setShowUnblockAllConfirm] = useState(false);
  const [sortViolations, setSortViolations] = useState<"newest" | "severity">("newest");
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const [viewingViolation, setViewingViolation] = useState<any>(null);
  const [selectedViolations, setSelectedViolations] = useState<Set<number>>(new Set());
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [page, setPage] = useState(1);
  const perPage = 30;

  useEffect(() => { if (antiSpam && !spamForm) setSpamForm(antiSpam); }, [antiSpam]);
  useEffect(() => { setPage(1); setSelectedViolations(new Set()); }, [search, filterSeverity, filterAction, sortViolations, tab]);

  /* ─── Stats ─── */
  const stats = useMemo(() => {
    const vByS = { high: 0, medium: 0, low: 0 };
    violations.forEach((v: any) => {
      if (vByS[v.severity as keyof typeof vByS] !== undefined) vByS[v.severity as keyof typeof vByS]++;
    });
    const uniquePhones = new Set(violations.map((v: any) => v.contactPhone).filter(Boolean));
    const blockedCount = penalizedContacts.filter((c: any) => c.isBlocked).length;
    const warnedCount = penalizedContacts.filter((c: any) => !c.isBlocked && c.warnings > 0).length;
    const totalWarnings = penalizedContacts.reduce((s: number, c: any) => s + (c.warnings || 0), 0);
    return {
      totalWords: blockedWords.length,
      totalViolations: violations.length,
      highSeverity: blockedWords.filter((w: any) => w.severity === "high").length,
      totalHits: blockedWords.reduce((s: number, w: any) => s + (w.hitCount || 0), 0),
      violationsByS: vByS,
      uniqueViolators: uniquePhones.size,
      activeWords: blockedWords.filter((w: any) => w.isActive !== false).length,
      blockedActions: violations.filter((v: any) => v.actionTaken === "block").length,
      blockedCount, warnedCount, totalWarnings,
      totalPenalized: penalizedContacts.length,
    };
  }, [blockedWords, violations, penalizedContacts]);

  /* ─── Filtered Penalties ─── */
  const filteredPenalties = useMemo(() => {
    let list = [...penalizedContacts];
    if (penaltySearch) list = list.filter((c: any) =>
      (c.name || "").includes(penaltySearch) || (c.phone || "").includes(penaltySearch)
    );
    if (penaltyFilter === "blocked") list = list.filter((c: any) => c.isBlocked);
    else if (penaltyFilter === "warned") list = list.filter((c: any) => !c.isBlocked && c.warnings > 0);
    // Sort: blocked first, then by warnings descending
    list.sort((a: any, b: any) => {
      if (a.isBlocked !== b.isBlocked) return a.isBlocked ? -1 : 1;
      return (b.warnings || 0) - (a.warnings || 0);
    });
    return list;
  }, [penalizedContacts, penaltySearch, penaltyFilter]);

  /* ─── Filtered Words ─── */
  const filteredWords = useMemo(() => {
    let list = [...blockedWords];
    if (search) list = list.filter((w: any) => w.word.includes(search));
    if (filterSeverity !== "all") list = list.filter((w: any) => w.severity === filterSeverity);
    if (filterMatch !== "all") list = list.filter((w: any) => w.matchType === filterMatch);
    if (filterAction !== "all") list = list.filter((w: any) => w.action === filterAction);
    switch (sortWords) {
      case "hits": list.sort((a: any, b: any) => (b.hitCount || 0) - (a.hitCount || 0)); break;
      case "severity": {
        const order: Record<string, number> = { high: 3, medium: 2, low: 1 };
        list.sort((a: any, b: any) => (order[b.severity] || 0) - (order[a.severity] || 0));
        break;
      }
      default: list.sort((a: any, b: any) => (a.word || "").localeCompare(b.word || "", "ar"));
    }
    return list;
  }, [blockedWords, search, filterSeverity, filterMatch, filterAction, sortWords]);

  /* ─── Filtered Violations ─── */
  const filteredViolations = useMemo(() => {
    let list = [...violations];
    if (search) list = list.filter((v: any) =>
      (v.contactName || "").includes(search) || (v.contactPhone || "").includes(search) || (v.matchedWord || "").includes(search)
    );
    if (filterSeverity !== "all") list = list.filter((v: any) => v.severity === filterSeverity);
    if (filterAction !== "all") list = list.filter((v: any) => v.actionTaken === filterAction);
    if (sortViolations === "severity") {
      const order: Record<string, number> = { high: 3, medium: 2, low: 1 };
      list.sort((a: any, b: any) => (order[b.severity] || 0) - (order[a.severity] || 0));
    }
    return list;
  }, [violations, search, filterSeverity, filterAction, sortViolations]);

  const totalViolationPages = Math.ceil(filteredViolations.length / perPage);
  const paginatedViolations = useMemo(() => {
    const start = (page - 1) * perPage;
    return filteredViolations.slice(start, start + perPage);
  }, [filteredViolations, page]);

  /* ─── Grouped by Phone ─── */
  const violationsByPhone = useMemo(() => {
    const map = new Map<string, { name: string; phone: string; count: number }>();
    violations.forEach((v: any) => {
      const phone = v.contactPhone || "unknown";
      const existing = map.get(phone);
      if (existing) {
        existing.count++;
      } else {
        map.set(phone, { name: v.contactName || "مجهول", phone, count: 1 });
      }
    });
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [violations]);

  /* ─── Handlers ─── */
  async function handleAddWord(e: React.FormEvent) {
    e.preventDefault();
    try {
      await create.mutateAsync(form);
      setShowModal(false);
      setForm({ word: "", matchType: "contains", severity: "medium", action: "warn" });
      toast({ title: "تمت الإضافة", description: "تم إضافة كلمة محظورة جديدة" });
    } catch (err: any) {
      toast({ title: "خطأ", description: err?.message || "فشل الإضافة", variant: "destructive" });
    }
  }

  async function handleDeleteWord(w: any) {
    if (!await confirm("حذف كلمة \"" + w.word + "\" نهائيا؟")) return;
    try {
      await removeWord.mutateAsync(w.id);
      toast({ title: "تم الحذف", description: "تم حذف الكلمة المحظورة" });
    } catch {
      toast({ title: "خطأ", description: "فشل حذف الكلمة", variant: "destructive" });
    }
  }

  async function handleDeleteViolation(id: number) {
    try {
      await removeViolation.mutateAsync(id);
      toast({ title: "تم الحذف", description: "تم حذف المخالفة من السجل" });
    } catch {
      toast({ title: "خطأ", description: "فشل حذف المخالفة", variant: "destructive" });
    }
  }

  async function handleDeleteSelectedViolations() {
    if (selectedViolations.size === 0) return;
    if (!await confirm("حذف " + selectedViolations.size + " مخالفة من السجل؟")) return;
    let count = 0;
    for (const id of Array.from(selectedViolations)) {
      try { await removeViolation.mutateAsync(id); count++; } catch {}
    }
    toast({ title: "تم الحذف", description: "تم حذف " + count + " مخالفة" });
    setSelectedViolations(new Set());
  }

  async function handleClearAllViolations() {
    try {
      await clearAllViolations.mutateAsync();
      toast({ title: "تم المسح", description: "تم مسح جميع المخالفات" });
      setShowClearConfirm(false);
    } catch {
      toast({ title: "خطأ", description: "فشل مسح المخالفات", variant: "destructive" });
    }
  }

  async function handleDeleteViolationsByPhone(phone: string) {
    if (!await confirm("حذف جميع مخالفات هذا الرقم؟")) return;
    try {
      await removeByPhone.mutateAsync(phone);
      toast({ title: "تم الحذف", description: "تم حذف مخالفات الرقم" });
    } catch {
      toast({ title: "خطأ", description: "فشل الحذف", variant: "destructive" });
    }
  }

  function toggleSelectViolation(id: number) {
    setSelectedViolations(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  function toggleSelectAllViolations() {
    if (paginatedViolations.every((v: any) => selectedViolations.has(v.id))) {
      setSelectedViolations(new Set());
    } else {
      setSelectedViolations(new Set(paginatedViolations.map((v: any) => v.id)));
    }
  }

  async function saveAntiSpam() {
    if (!spamForm) return;
    setSaveStatus("saving");
    try {
      const { id, createdAt, updatedAt, ...cleanData } = spamForm;
      await updateAntiSpam.mutateAsync(cleanData);
      setSaveStatus("saved");
      toast({ title: "تم الحفظ", description: "تم حفظ إعدادات منع السبام" });
      setTimeout(() => setSaveStatus("idle"), 2000);
    } catch {
      setSaveStatus("idle");
      toast({ title: "خطأ", description: "فشل حفظ الإعدادات", variant: "destructive" });
    }
  }

  function exportViolationsCSV() {
    if (filteredViolations.length === 0) return;
    const header = "التاريخ,الاسم,الرقم,المنصة,الكلمة,الخطورة,الإجراء,المحتوى\n";
    const rows = filteredViolations.map((v: any) =>
      `"${format(new Date(v.createdAt), "yyyy-MM-dd HH:mm")}","${v.contactName || ""}","${v.contactPhone || ""}","${v.platform || ""}","${v.matchedWord || ""}","${v.severity}","${v.actionTaken}","${(v.messageContent || "").replace(/"/g, '""').substring(0, 200)}"`
    ).join("\n");
    const blob = new Blob(["\uFEFF" + header + rows], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `violations_${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click(); URL.revokeObjectURL(url);
    toast({ title: "تم التصدير", description: "تم تصدير " + filteredViolations.length + " مخالفة" });
  }

  function formatDuration(seconds: number): string {
    if (seconds === 0) return "دائم";
    if (seconds >= 86400) return Math.floor(seconds / 86400) + " يوم";
    if (seconds >= 3600) return Math.floor(seconds / 3600) + " ساعة";
    return Math.floor(seconds / 60) + " دقيقة";
  }

  return (
    <Layout>
      <div className="space-y-5 w-full" dir="rtl">

        {/* ════ Header ════ */}
        <header className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
              <Shield className="w-6 h-6 text-primary" />
              الحماية والأمان
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              إدارة الكلمات المحظورة ومنع السبام وسجل المخالفات
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Activity className="w-4 h-4 text-green-400" />
            <span>{stats.activeWords} كلمة نشطة</span>
            <span>&middot;</span>
            <span>{stats.uniqueViolators} مخالف</span>
          </div>
        </header>

        {/* ════ Stats Cards ════ */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[
            { label: "كلمات محظورة", value: stats.totalWords, icon: ShieldX, color: "text-red-400", bg: "bg-red-500/10" },
            { label: "إجمالي المخالفات", value: stats.totalViolations, icon: AlertTriangle, color: "text-orange-400", bg: "bg-orange-500/10" },
            { label: "محظورون حالياً", value: stats.blockedCount, icon: Ban, color: "text-pink-400", bg: "bg-pink-500/10" },
            { label: "تحت التحذير", value: stats.warnedCount, icon: AlertTriangle, color: "text-yellow-400", bg: "bg-yellow-500/10" },
            { label: "إجمالي المطابقات", value: stats.totalHits, icon: Eye, color: "text-blue-400", bg: "bg-blue-500/10" },
          ].map((s, i) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.06 }}
              className="bg-card/40 border border-white/10 rounded-2xl p-4 hover:border-white/20 transition-all"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs text-muted-foreground">{s.label}</span>
                <div className={`w-8 h-8 rounded-lg ${s.bg} flex items-center justify-center`}>
                  <s.icon className={`w-4 h-4 ${s.color}`} />
                </div>
              </div>
              <p className="text-2xl font-bold"><AnimCounter value={s.value} /></p>
            </motion.div>
          ))}
        </div>

        {/* ════ Severity Chart + Top Violators ════ */}
        {stats.totalViolations > 0 && (
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
            className="grid grid-cols-1 lg:grid-cols-2 gap-3"
          >
            <div className="bg-card/40 border border-white/10 rounded-2xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <BarChart3 className="w-4 h-4 text-primary" />
                <span className="text-sm font-semibold">توزيع المخالفات حسب الخطورة</span>
              </div>
              <SeverityChart high={stats.violationsByS.high} medium={stats.violationsByS.medium} low={stats.violationsByS.low} />
            </div>

            <div className="bg-card/40 border border-white/10 rounded-2xl p-4">
              <div className="flex items-center gap-2 mb-3">
                <TrendingUp className="w-4 h-4 text-primary" />
                <span className="text-sm font-semibold">أكثر المخالفين ({stats.uniqueViolators})</span>
              </div>
              <div className="space-y-2 max-h-40 overflow-y-auto scrollbar-hide">
                {violationsByPhone.slice(0, 8).map((vp, idx) => (
                  <div key={vp.phone} className="flex items-center justify-between gap-2 group">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs text-muted-foreground w-4">{idx + 1}</span>
                      <span className="text-sm truncate">{vp.name}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs bg-red-500/10 text-red-400 px-2 py-0.5 rounded-full">{vp.count}</span>
                      <button
                        onClick={() => handleDeleteViolationsByPhone(vp.phone)}
                        className="p-1 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                        title="حذف مخالفات هذا الرقم"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {/* ════ Tabs ════ */}
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
          {tabConfig.map(t => (
            <button
              key={t.id}
              onClick={() => { setTab(t.id); setSearch(""); setFilterSeverity("all"); setFilterMatch("all"); setFilterAction("all"); }}
              className={`px-3 sm:px-4 py-2.5 rounded-xl flex items-center gap-2 text-sm font-medium whitespace-nowrap transition-all ${
                tab === t.id
                  ? "bg-primary text-primary-foreground shadow-lg shadow-primary/20"
                  : "bg-card/40 border border-white/10 hover:border-white/20 text-muted-foreground hover:text-white"
              }`}
            >
              <t.icon className="w-4 h-4" /> {t.label}
              {t.id === "words" && <span className={`text-xs px-1.5 py-0.5 rounded-md ${tab === t.id ? "bg-white/20" : "bg-white/10"}`}>{blockedWords.length}</span>}
              {t.id === "violations" && <span className={`text-xs px-1.5 py-0.5 rounded-md ${tab === t.id ? "bg-white/20" : "bg-white/10"}`}>{violations.length}</span>}
              {t.id === "penalties" && <span className={`text-xs px-1.5 py-0.5 rounded-md ${tab === t.id ? "bg-white/20" : "bg-white/10"}`}>{penalizedContacts.length}</span>}
            </button>
          ))}
        </div>

        {/* ═══════════ WORDS TAB ═══════════ */}
        <AnimatePresence mode="wait">
          {tab === "words" && (
            <motion.div key="words" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-3">
              {/* Toolbar */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="بحث في الكلمات المحظورة..."
                    className="w-full bg-card/40 border border-white/10 rounded-xl pr-10 pl-8 py-2.5 text-sm focus:border-primary/50 focus:outline-none" />
                  {search && (
                    <button onClick={() => setSearch("")} className="absolute left-3 top-1/2 -translate-y-1/2">
                      <X className="w-3.5 h-3.5 text-muted-foreground hover:text-white" />
                    </button>
                  )}
                </div>
                <div className="flex gap-2 flex-wrap">
                  <select value={filterSeverity} onChange={e => setFilterSeverity(e.target.value)}
                    className="bg-card/40 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none">
                    <option value="all">كل المستويات</option>
                    {severities.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                  <select value={filterMatch} onChange={e => setFilterMatch(e.target.value)}
                    className="bg-card/40 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none">
                    <option value="all">كل المطابقات</option>
                    <option value="contains">يحتوي</option>
                    <option value="exact">تام</option>
                    <option value="regex">Regex</option>
                  </select>
                  <select value={filterAction} onChange={e => setFilterAction(e.target.value)}
                    className="bg-card/40 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none">
                    <option value="all">كل الإجراءات</option>
                    {wordActions.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                  </select>
                  <select value={sortWords} onChange={e => setSortWords(e.target.value as any)}
                    className="bg-card/40 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none">
                    <option value="name">أبجدي</option>
                    <option value="hits">الأكثر مطابقة</option>
                    <option value="severity">الخطورة</option>
                  </select>
                  <button onClick={() => { setForm({ word: "", matchType: "contains", severity: "medium", action: "warn" }); setShowModal(true); }}
                    className="bg-primary text-primary-foreground px-4 py-2.5 rounded-xl flex items-center gap-2 text-sm font-medium hover:bg-primary/90 whitespace-nowrap">
                    <Plus className="w-4 h-4" /> إضافة
                  </button>
                </div>
              </div>

              {/* Word List */}
              {loadingWords ? (
                <div className="space-y-2">{[1,2,3,4].map(i => <Sk key={i} className="h-16 w-full" />)}</div>
              ) : filteredWords.length === 0 ? (
                <div className="text-center py-14 text-muted-foreground">
                  <ShieldCheck className="w-14 h-14 mx-auto mb-3 opacity-20" />
                  <p className="font-medium">{search || filterSeverity !== "all" || filterMatch !== "all" || filterAction !== "all" ? "لا توجد نتائج مطابقة" : "لا توجد كلمات محظورة"}</p>
                  <p className="text-xs mt-1 opacity-60">أضف كلمات محظورة لحماية المحادثات تلقائياً</p>
                  {!search && filterSeverity === "all" && (
                    <button onClick={() => setShowModal(true)} className="mt-3 px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm hover:bg-primary/90 inline-flex items-center gap-2">
                      <Plus className="w-4 h-4" /> إضافة كلمة
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground px-1">عرض {filteredWords.length} من {blockedWords.length} كلمة</p>
                  {filteredWords.map((w: any, idx: number) => {
                    const sev = severities.find(s => s.value === w.severity);
                    const act = wordActions.find(a => a.value === w.action);
                    return (
                      <motion.div
                        key={w.id}
                        initial={{ opacity: 0, x: 15 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ delay: idx * 0.02 }}
                        className={`bg-card/40 border rounded-xl p-3 sm:p-4 flex items-center justify-between hover:border-white/20 transition-colors group ${
                          w.isActive === false ? "border-red-500/15 opacity-60" : "border-white/10"
                        }`}
                      >
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${sev?.dot} ${w.isActive === false ? "opacity-40" : ""}`} />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-sm font-medium">{w.word}</span>
                              <span className={`text-[10px] px-1.5 py-0.5 rounded-md ${sev?.bg} ${sev?.color}`}>{sev?.label}</span>
                              <span className="text-[10px] bg-white/5 px-1.5 py-0.5 rounded-md text-muted-foreground">
                                {w.matchType === "contains" ? "يحتوي" : w.matchType === "exact" ? "تام" : "Regex"}
                              </span>
                              {w.isActive === false && <span className="text-[10px] bg-red-500/15 text-red-400 px-1.5 py-0.5 rounded-md">معطل</span>}
                            </div>
                            <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                              <span className="flex items-center gap-1">
                                {act && <act.icon className={`w-3 h-3 ${act.color}`} />} {act?.label}
                              </span>
                              <span className="flex items-center gap-1">
                                <Hash className="w-3 h-3" /> {w.hitCount || 0} مطابقة
                              </span>
                              {w.createdAt && (
                                <span className="hidden sm:flex items-center gap-1">
                                  <Clock className="w-3 h-3" /> {format(new Date(w.createdAt), "d/M/yyyy")}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 opacity-40 group-hover:opacity-100 transition-opacity">
                          <button onClick={() => handleDeleteWord(w)}
                            className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors" title="حذف">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </motion.div>
                    );
                  })}
                </div>
              )}
            </motion.div>
          )}

          {/* ═══════════ VIOLATIONS TAB ═══════════ */}
          {tab === "violations" && (
            <motion.div key="violations" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-3">
              {/* Toolbar */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input value={search} onChange={e => setSearch(e.target.value)} placeholder="بحث بالاسم أو الرقم أو الكلمة..."
                    className="w-full bg-card/40 border border-white/10 rounded-xl pr-10 pl-8 py-2.5 text-sm focus:border-primary/50 focus:outline-none" />
                  {search && (
                    <button onClick={() => setSearch("")} className="absolute left-3 top-1/2 -translate-y-1/2">
                      <X className="w-3.5 h-3.5 text-muted-foreground hover:text-white" />
                    </button>
                  )}
                </div>
                <div className="flex gap-2 flex-wrap">
                  <select value={filterSeverity} onChange={e => setFilterSeverity(e.target.value)}
                    className="bg-card/40 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none">
                    <option value="all">كل المستويات</option>
                    {severities.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                  <select value={filterAction} onChange={e => setFilterAction(e.target.value)}
                    className="bg-card/40 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none">
                    <option value="all">كل الإجراءات</option>
                    <option value="warn">تحذير</option>
                    <option value="block">حظر</option>
                    <option value="delete">حذف</option>
                  </select>
                  <select value={sortViolations} onChange={e => setSortViolations(e.target.value as any)}
                    className="bg-card/40 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none">
                    <option value="newest">الأحدث</option>
                    <option value="severity">الخطورة</option>
                  </select>
                  <button onClick={exportViolationsCSV} disabled={filteredViolations.length === 0}
                    className="bg-green-500/10 border border-green-500/20 text-green-400 px-3 py-2.5 rounded-xl flex items-center gap-1.5 text-sm hover:bg-green-500/20 transition-colors disabled:opacity-40 whitespace-nowrap">
                    <Download className="w-4 h-4" /> {!isMobile && "تصدير"}
                  </button>
                  {violations.length > 0 && (
                    <button onClick={() => setShowClearConfirm(true)}
                      className="bg-red-500/10 border border-red-500/20 text-red-400 px-3 py-2.5 rounded-xl flex items-center gap-1.5 text-sm hover:bg-red-500/20 transition-colors whitespace-nowrap">
                      <Trash className="w-4 h-4" /> {!isMobile && "مسح الكل"}
                    </button>
                  )}
                </div>
              </div>

              {/* Bulk Actions Bar */}
              <AnimatePresence>
                {selectedViolations.size > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: -10, height: 0 }}
                    animate={{ opacity: 1, y: 0, height: "auto" }}
                    exit={{ opacity: 0, y: -10, height: 0 }}
                    className="bg-primary/5 border border-primary/20 rounded-xl p-3 flex items-center justify-between flex-wrap gap-2"
                  >
                    <div className="flex items-center gap-2 text-sm">
                      <div className="w-6 h-6 bg-primary/20 rounded-lg flex items-center justify-center">
                        <Check className="w-3.5 h-3.5 text-primary" />
                      </div>
                      <span>تم تحديد <strong>{selectedViolations.size}</strong> مخالفة</span>
                      <button onClick={() => setSelectedViolations(new Set())} className="text-xs text-muted-foreground hover:text-white underline">إلغاء</button>
                    </div>
                    <button
                      onClick={handleDeleteSelectedViolations}
                      className="px-3 py-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 text-xs font-medium flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> حذف المحدد
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {loadingViolations ? (
                <div className="space-y-2">{[1,2,3].map(i => <Sk key={i} className="h-20 w-full" />)}</div>
              ) : filteredViolations.length === 0 ? (
                <div className="text-center py-14 text-muted-foreground">
                  <ShieldCheck className="w-14 h-14 mx-auto mb-3 opacity-20" />
                  <p className="font-medium">{search || filterSeverity !== "all" || filterAction !== "all" ? "لا توجد نتائج مطابقة" : "لا توجد مخالفات"}</p>
                  <p className="text-xs mt-1 opacity-60">سيتم تسجيل المخالفات هنا تلقائياً عند اكتشاف كلمات محظورة</p>
                </div>
              ) : (
                <>
                  {/* Select all header */}
                  <div className="flex items-center gap-3 px-3 py-1.5 text-xs text-muted-foreground">
                    <button
                      onClick={toggleSelectAllViolations}
                      className={`w-5 h-5 rounded-md border transition-all flex items-center justify-center shrink-0 ${
                        paginatedViolations.every((v: any) => selectedViolations.has(v.id))
                          ? "bg-primary border-primary" : "border-white/20 hover:border-white/40"
                      }`}
                    >
                      {paginatedViolations.every((v: any) => selectedViolations.has(v.id)) && <Check className="w-3 h-3 text-primary-foreground" />}
                    </button>
                    <span>عرض {filteredViolations.length} مخالفة {filteredViolations.length !== violations.length ? `(من ${violations.length})` : ""}</span>
                  </div>

                  <div className="space-y-2">
                    {paginatedViolations.map((v: any, idx: number) => {
                      const sev = severities.find(s => s.value === v.severity);
                      const isSelected = selectedViolations.has(v.id);
                      return (
                        <motion.div
                          key={v.id}
                          initial={{ opacity: 0, x: 15 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: idx * 0.015 }}
                          className={`bg-card/40 border rounded-xl p-3 sm:p-4 hover:border-white/20 transition-colors group ${
                            isSelected ? "border-primary/40 bg-primary/5" : "border-white/10"
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            {/* Checkbox */}
                            <button
                              onClick={() => toggleSelectViolation(v.id)}
                              className={`w-5 h-5 rounded-md border transition-all flex items-center justify-center shrink-0 mt-1 ${
                                isSelected ? "bg-primary border-primary" : "border-white/20 group-hover:border-white/40"
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3 text-primary-foreground" />}
                            </button>

                            {/* Icon */}
                            <div className={`w-9 h-9 rounded-xl ${sev?.bg} flex items-center justify-center shrink-0 mt-0.5`}>
                              <AlertTriangle className={`w-4 h-4 ${sev?.color}`} />
                            </div>

                            {/* Content - clickable for detail */}
                            <div className="min-w-0 flex-1 cursor-pointer" onClick={() => setViewingViolation(v)}>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-medium text-sm">{v.contactName || v.contactPhone || "مجهول"}</span>
                                <span className={`text-[10px] px-1.5 py-0.5 rounded-md ${sev?.bg} ${sev?.color}`}>{sev?.label}</span>
                                <span className="text-[10px] bg-white/5 px-1.5 py-0.5 rounded-md text-muted-foreground">{v.platform || "whatsapp"}</span>
                                <span className="text-[10px] bg-white/5 px-1.5 py-0.5 rounded-md text-muted-foreground">
                                  {v.actionTaken === "warn" ? "تحذير" : v.actionTaken === "block" ? "حظر" : v.actionTaken === "delete" ? "حذف" : v.actionTaken}
                                </span>
                              </div>
                              <p className="text-sm text-muted-foreground mt-1 truncate max-w-lg">{v.messageContent}</p>
                              <div className="flex items-center gap-3 mt-1.5 text-xs text-muted-foreground flex-wrap">
                                <span className="flex items-center gap-1">
                                  <ShieldX className="w-3 h-3 text-red-400" />
                                  <span className="text-red-400 font-medium">{v.matchedWord}</span>
                                </span>
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {format(new Date(v.createdAt), "d/M HH:mm")}
                                </span>
                                {v.contactPhone && (
                                  <span className="flex items-center gap-1 font-mono text-[11px]" dir="ltr">
                                    <Phone className="w-3 h-3" /> {v.contactPhone}
                                  </span>
                                )}
                              </div>
                            </div>

                            {/* Actions */}
                            <div className="flex items-center gap-0.5 shrink-0 opacity-40 group-hover:opacity-100 transition-opacity">
                              <button onClick={() => setViewingViolation(v)}
                                className="p-2 hover:bg-white/10 rounded-lg transition-colors" title="عرض التفاصيل">
                                <Eye className="w-4 h-4" />
                              </button>
                              <button onClick={() => handleDeleteViolation(v.id)}
                                className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors" title="حذف">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>

                  {/* Pagination */}
                  {totalViolationPages > 1 && (
                    <div className="flex items-center justify-center gap-2 pt-2">
                      <button
                        onClick={() => setPage(p => Math.max(1, p - 1))}
                        disabled={page === 1}
                        className="px-3 py-1.5 rounded-lg bg-card/60 border border-white/10 hover:border-white/20 text-sm disabled:opacity-30 transition-colors"
                      >
                        السابق
                      </button>
                      <div className="flex items-center gap-1">
                        {Array.from({ length: Math.min(totalViolationPages, 5) }, (_, i) => {
                          let p: number;
                          if (totalViolationPages <= 5) p = i + 1;
                          else if (page <= 3) p = i + 1;
                          else if (page >= totalViolationPages - 2) p = totalViolationPages - 4 + i;
                          else p = page - 2 + i;
                          return (
                            <button key={p} onClick={() => setPage(p)}
                              className={`w-8 h-8 rounded-lg text-sm font-medium transition-all ${
                                page === p ? "bg-primary text-primary-foreground" : "hover:bg-white/10"
                              }`}
                            >{p}</button>
                          );
                        })}
                      </div>
                      <button
                        onClick={() => setPage(p => Math.min(totalViolationPages, p + 1))}
                        disabled={page === totalViolationPages}
                        className="px-3 py-1.5 rounded-lg bg-card/60 border border-white/10 hover:border-white/20 text-sm disabled:opacity-30 transition-colors"
                      >
                        التالي
                      </button>
                      <span className="text-xs text-muted-foreground mr-2">صفحة {page} من {totalViolationPages}</span>
                    </div>
                  )}
                </>
              )}
            </motion.div>
          )}

          {/* ═══════════ PENALTIES TAB ═══════════ */}
          {tab === "penalties" && (
            <motion.div key="penalties" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="space-y-4">

              {/* ── Summary Cards ── */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "محظور", value: stats.blockedCount, icon: Ban, color: "text-red-400", bg: "bg-red-500/10", filter: "blocked" as const },
                  { label: "تحت التحذير", value: stats.warnedCount, icon: AlertTriangle, color: "text-yellow-400", bg: "bg-yellow-500/10", filter: "warned" as const },
                  { label: "إجمالي التحذيرات", value: stats.totalWarnings, icon: ShieldAlert, color: "text-orange-400", bg: "bg-orange-500/10", filter: "all" as const },
                  { label: "إجمالي المعاقبين", value: stats.totalPenalized, icon: Users, color: "text-purple-400", bg: "bg-purple-500/10", filter: "all" as const },
                ].map((s, i) => (
                  <motion.div key={s.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }}
                    onClick={() => setPenaltyFilter(s.filter)}
                    className={`bg-card/40 border rounded-2xl p-3.5 cursor-pointer transition-all hover:border-white/20 ${
                      penaltyFilter === s.filter ? "border-primary/50 bg-primary/5" : "border-white/10"
                    }`}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-[11px] text-muted-foreground">{s.label}</span>
                      <div className={`w-7 h-7 rounded-lg ${s.bg} flex items-center justify-center`}>
                        <s.icon className={`w-3.5 h-3.5 ${s.color}`} />
                      </div>
                    </div>
                    <p className="text-xl font-bold"><AnimCounter value={s.value} /></p>
                  </motion.div>
                ))}
              </div>

              {/* ── Toolbar ── */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input value={penaltySearch} onChange={e => setPenaltySearch(e.target.value)} placeholder="بحث بالاسم أو الرقم..."
                    className="w-full bg-card/40 border border-white/10 rounded-xl pr-10 pl-8 py-2.5 text-sm focus:border-primary/50 focus:outline-none" />
                  {penaltySearch && (
                    <button onClick={() => setPenaltySearch("")} className="absolute left-3 top-1/2 -translate-y-1/2">
                      <X className="w-3.5 h-3.5 text-muted-foreground hover:text-white" />
                    </button>
                  )}
                </div>
                <div className="flex gap-2 flex-wrap">
                  <select value={penaltyFilter} onChange={e => setPenaltyFilter(e.target.value as any)}
                    className="bg-card/40 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none">
                    <option value="all">الكل</option>
                    <option value="blocked">محظورون</option>
                    <option value="warned">تحت التحذير</option>
                  </select>
                  <button onClick={() => { penaltyMuts.clearExpiredWarnings.mutateAsync().then(() => toast({ title: "تم", description: "تم تنظيف التحذيرات المنتهية" })).catch(() => toast({ title: "خطأ", variant: "destructive" })); }}
                    disabled={penaltyMuts.clearExpiredWarnings.isPending}
                    className="px-3 py-2.5 bg-card/40 border border-white/10 rounded-xl text-sm hover:border-white/20 flex items-center gap-1.5 text-muted-foreground hover:text-white transition-all disabled:opacity-50"
                    title="تنظيف التحذيرات المنتهية">
                    <RefreshCw className={`w-3.5 h-3.5 ${penaltyMuts.clearExpiredWarnings.isPending ? "animate-spin" : ""}`} /> تنظيف
                  </button>
                  {stats.warnedCount > 0 && (
                    <button onClick={() => setShowResetAllConfirm(true)}
                      className="px-3 py-2.5 bg-yellow-500/10 border border-yellow-500/20 rounded-xl text-sm text-yellow-400 hover:bg-yellow-500/20 flex items-center gap-1.5 transition-all">
                      <RotateCcw className="w-3.5 h-3.5" /> إعادة تعيين الكل
                    </button>
                  )}
                  {stats.blockedCount > 0 && (
                    <button onClick={() => setShowUnblockAllConfirm(true)}
                      className="px-3 py-2.5 bg-red-500/10 border border-red-500/20 rounded-xl text-sm text-red-400 hover:bg-red-500/20 flex items-center gap-1.5 transition-all">
                      <Unlock className="w-3.5 h-3.5" /> فك حظر الكل
                    </button>
                  )}
                </div>
              </div>

              {/* ── Penalties List ── */}
              {loadingPenalties ? (
                <div className="space-y-2">{[1,2,3,4].map(i => <Sk key={i} className="h-20 w-full" />)}</div>
              ) : filteredPenalties.length === 0 ? (
                <div className="text-center py-14 text-muted-foreground">
                  <ShieldCheck className="w-14 h-14 mx-auto mb-3 opacity-20" />
                  <p className="font-medium">{penaltySearch || penaltyFilter !== "all" ? "لا توجد نتائج" : "لا يوجد أشخاص معاقبون"}</p>
                  <p className="text-xs mt-1 opacity-60">ممتاز! لا توجد عقوبات نشطة حالياً</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {filteredPenalties.map((c: any) => {
                    const isBlocked = c.isBlocked;
                    const hasExpiry = isBlocked && c.blockExpiresAt;
                    const remaining = hasExpiry ? Math.max(0, Math.ceil((new Date(c.blockExpiresAt).getTime() - Date.now()) / 60000)) : null;
                    const isPermanent = isBlocked && !c.blockExpiresAt;
                    const warningsThreshold = spamForm?.warningsBeforeBlock || 3;

                    return (
                      <motion.div key={c.id} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                        className={`bg-card/40 border rounded-2xl overflow-hidden transition-all hover:border-white/20 ${
                          isBlocked ? "border-red-500/20 bg-red-500/[0.02]" : "border-yellow-500/20 bg-yellow-500/[0.02]"
                        }`}>
                        <div className="p-4 flex items-center gap-3">
                          {/* Avatar */}
                          <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                            isBlocked ? "bg-red-500/15" : "bg-yellow-500/15"
                          }`}>
                            {isBlocked ? <Ban className="w-5 h-5 text-red-400" /> : <AlertTriangle className="w-5 h-5 text-yellow-400" />}
                          </div>

                          {/* Info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-0.5">
                              <span className="font-medium text-sm truncate">{c.name || "مجهول"}</span>
                              <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-medium ${
                                isBlocked ? "bg-red-500/15 text-red-400" : "bg-yellow-500/15 text-yellow-400"
                              }`}>
                                {isBlocked ? "محظور" : "تحت التحذير"}
                              </span>
                            </div>
                            <div className="flex items-center gap-3 text-xs text-muted-foreground">
                              <span dir="ltr" className="font-mono">{c.phone}</span>
                              {c.warnings > 0 && (
                                <span className="flex items-center gap-1">
                                  <AlertTriangle className="w-3 h-3 text-yellow-400" />
                                  {c.warnings}/{warningsThreshold} تحذير
                                </span>
                              )}
                              {isBlocked && (
                                <span className="flex items-center gap-1">
                                  <Clock className="w-3 h-3" />
                                  {isPermanent ? "حظر دائم" : remaining !== null ? `متبقي ${remaining} دقيقة` : ""}
                                </span>
                              )}
                            </div>
                            {c.blockReason && isBlocked && (
                              <p className="text-[11px] text-muted-foreground mt-1 truncate">
                                السبب: <span className="text-red-400">{c.blockReason}</span>
                              </p>
                            )}
                            {c.blockedAt && isBlocked && (
                              <p className="text-[10px] text-muted-foreground mt-0.5">
                                <Calendar className="w-3 h-3 inline ml-1" />
                                تم الحظر: {format(new Date(c.blockedAt), "d/M/yyyy HH:mm")}
                              </p>
                            )}
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            {c.warnings > 0 && (
                              <button
                                onClick={() => {
                                  penaltyMuts.resetWarnings.mutateAsync(c.id)
                                    .then(() => toast({ title: "تم", description: `تم إعادة تعيين تحذيرات ${c.name || c.phone}` }))
                                    .catch(() => toast({ title: "خطأ", variant: "destructive" }));
                                }}
                                disabled={penaltyMuts.resetWarnings.isPending}
                                className="p-2 rounded-lg bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20 transition-colors disabled:opacity-50"
                                title="إعادة تعيين التحذيرات"
                              >
                                <RotateCcw className="w-4 h-4" />
                              </button>
                            )}
                            {isBlocked && (
                              <button
                                onClick={() => {
                                  penaltyMuts.unblock.mutateAsync(c.id)
                                    .then(() => toast({ title: "تم", description: `تم فك حظر ${c.name || c.phone}` }))
                                    .catch(() => toast({ title: "خطأ", variant: "destructive" }));
                                }}
                                disabled={penaltyMuts.unblock.isPending}
                                className="p-2 rounded-lg bg-green-500/10 text-green-400 hover:bg-green-500/20 transition-colors disabled:opacity-50"
                                title="فك الحظر"
                              >
                                <Unlock className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Progress bar for warnings */}
                        {!isBlocked && c.warnings > 0 && (
                          <div className="px-4 pb-3">
                            <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                              <span>مستوى التحذير</span>
                              <span>{Math.round((c.warnings / warningsThreshold) * 100)}%</span>
                            </div>
                            <div className="w-full bg-white/5 rounded-full h-1.5 overflow-hidden">
                              <motion.div
                                initial={{ width: 0 }}
                                animate={{ width: `${Math.min((c.warnings / warningsThreshold) * 100, 100)}%` }}
                                transition={{ duration: 0.6, ease: "easeOut" }}
                                className={`h-full rounded-full ${
                                  c.warnings >= warningsThreshold ? "bg-red-500" :
                                  c.warnings >= warningsThreshold * 0.66 ? "bg-orange-500" :
                                  "bg-yellow-500"
                                }`}
                              />
                            </div>
                          </div>
                        )}

                        {/* Block time remaining bar */}
                        {isBlocked && hasExpiry && remaining !== null && (
                          <div className="px-4 pb-3">
                            <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                              <span>الوقت المتبقي</span>
                              <span>{remaining > 60 ? `${Math.floor(remaining / 60)} ساعة ${remaining % 60} دقيقة` : `${remaining} دقيقة`}</span>
                            </div>
                            <div className="w-full bg-white/5 rounded-full h-1.5 overflow-hidden">
                              <div className="h-full rounded-full bg-red-500/60" style={{
                                width: `${Math.max(5, (() => {
                                  const total = (new Date(c.blockExpiresAt).getTime() - new Date(c.blockedAt || c.updatedAt).getTime()) / 60000;
                                  return (remaining / (total || 1)) * 100;
                                })())}%`
                              }} />
                            </div>
                          </div>
                        )}
                      </motion.div>
                    );
                  })}
                </div>
              )}

              {/* Warning Expiry Info */}
              <div className="bg-card/40 border border-white/10 rounded-2xl p-4">
                <div className="flex items-center gap-2 text-sm mb-2">
                  <Info className="w-4 h-4 text-primary" />
                  <span className="font-medium">تنظيف التحذيرات التلقائي</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  يتم تنظيف التحذيرات تلقائياً للأشخاص غير المحظورين بعد <span className="text-primary font-medium">{spamForm?.warningExpiryDays ?? 7} يوم</span> من آخر تحديث.
                  يمكنك تعديل هذا الإعداد من تبويب <button onClick={() => setTab("antispam")} className="text-primary underline hover:text-primary/80">منع السبام</button>.
                </p>
              </div>
            </motion.div>
          )}

          {/* ═══════════ ANTI-SPAM TAB ═══════════ */}
          {tab === "antispam" && (
            <motion.div key="antispam" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }}>
              {loadingSpam || !spamForm ? (
                <div className="space-y-3">
                  <Sk className="h-16 w-full" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><Sk className="h-28" /><Sk className="h-28" /><Sk className="h-28" /><Sk className="h-28" /></div>
                </div>
              ) : (
                <div className="bg-card/40 border border-white/10 rounded-2xl overflow-hidden">
                  {/* Header */}
                  <div className="p-4 sm:p-6 border-b border-white/10 flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-yellow-500/10 rounded-xl flex items-center justify-center">
                        <Zap className="w-5 h-5 text-yellow-400" />
                      </div>
                      <div>
                        <h3 className="font-semibold">إعدادات منع السبام</h3>
                        <p className="text-xs text-muted-foreground">حماية شاملة ضد الإغراق والرسائل المتكررة</p>
                      </div>
                    </div>
                    <label className="flex items-center gap-2">
                      <Toggle checked={spamForm.isActive} onChange={v => setSpamForm({ ...spamForm, isActive: v })} />
                      <span className={`text-xs font-medium ${spamForm.isActive ? "text-green-400" : "text-red-400"}`}>
                        {spamForm.isActive ? "مفعّل" : "متوقف"}
                      </span>
                    </label>
                  </div>

                  <div className="p-4 sm:p-6 space-y-6">

                    {/* ── Rate Limiting Cards ── */}
                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground mb-3">
                        <Timer className="w-4 h-4" /> حدود الإرسال
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {[
                          { key: "maxMessagesPerMinute", label: "الحد الأقصى / دقيقة", desc: "عدد الرسائل المسموحة كل دقيقة", icon: Timer, color: "text-blue-400", bg: "bg-blue-500/10", min: 1, max: 60, step: 1 },
                          { key: "maxMessagesPerHour", label: "الحد الأقصى / ساعة", desc: "عدد الرسائل المسموحة كل ساعة", icon: Clock, color: "text-green-400", bg: "bg-green-500/10", min: 5, max: 500, step: 5 },
                          { key: "warningsBeforeBlock", label: "تحذيرات قبل الحظر", desc: "عدد التحذيرات قبل الحظر التلقائي", icon: AlertTriangle, color: "text-orange-400", bg: "bg-orange-500/10", min: 1, max: 20, step: 1 },
                        ].map(item => (
                          <div key={item.key} className="bg-black/20 border border-white/5 rounded-xl p-4">
                            <div className="flex items-center gap-2 mb-1.5">
                              <div className={`w-7 h-7 rounded-lg ${item.bg} flex items-center justify-center`}>
                                <item.icon className={`w-3.5 h-3.5 ${item.color}`} />
                              </div>
                              <span className="text-sm font-medium">{item.label}</span>
                            </div>
                            <p className="text-xs text-muted-foreground mb-2">{item.desc}</p>
                            <div className="flex items-center gap-3">
                              <input type="range" min={item.min} max={item.max} step={item.step}
                                value={spamForm[item.key] ?? item.min}
                                onChange={e => setSpamForm({ ...spamForm, [item.key]: Number(e.target.value) })}
                                className="flex-1 accent-primary" />
                              <input type="number" value={spamForm[item.key] ?? item.min}
                                onChange={e => setSpamForm({ ...spamForm, [item.key]: Number(e.target.value) })}
                                className="w-16 bg-black/30 border border-white/10 rounded-lg px-2 py-1.5 text-sm text-center focus:border-primary/50 focus:outline-none" />
                            </div>
                          </div>
                        ))}

                        {/* Block Duration - special card with select */}
                        <div className="bg-black/20 border border-white/5 rounded-xl p-4">
                          <div className="flex items-center gap-2 mb-1.5">
                            <div className="w-7 h-7 rounded-lg bg-red-500/10 flex items-center justify-center">
                              <Ban className="w-3.5 h-3.5 text-red-400" />
                            </div>
                            <span className="text-sm font-medium">مدة الحظر التلقائي</span>
                          </div>
                          <p className="text-xs text-muted-foreground mb-2">المدة الزمنية لحظر المرسل عند تجاوز الحد</p>
                          <select
                            value={spamForm.blockDuration ?? 3600}
                            onChange={e => setSpamForm({ ...spamForm, blockDuration: Number(e.target.value) })}
                            className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none"
                          >
                            {blockDurationOptions.map(opt => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>
                          <p className="text-[10px] text-muted-foreground mt-1.5">
                            القيمة الحالية: {formatDuration(spamForm.blockDuration ?? 3600)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* ── Advanced Settings ── */}
                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground mb-3">
                        <Settings className="w-4 h-4" /> إعدادات متقدمة
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="bg-black/20 border border-white/5 rounded-xl p-4">
                          <div className="flex items-center gap-2 mb-1.5">
                            <div className="w-7 h-7 rounded-lg bg-purple-500/10 flex items-center justify-center">
                              <Copy className="w-3.5 h-3.5 text-purple-400" />
                            </div>
                            <span className="text-sm font-medium">نافذة الرسائل المكررة</span>
                          </div>
                          <p className="text-xs text-muted-foreground mb-2">المدة (بالثواني) لاكتشاف الرسائل المكررة</p>
                          <div className="flex items-center gap-3">
                            <input type="range" min="10" max="600" step="10" value={spamForm.duplicateMessageWindow ?? 60}
                              onChange={e => setSpamForm({ ...spamForm, duplicateMessageWindow: Number(e.target.value) })}
                              className="flex-1 accent-primary" />
                            <input type="number" value={spamForm.duplicateMessageWindow ?? 60}
                              onChange={e => setSpamForm({ ...spamForm, duplicateMessageWindow: Number(e.target.value) })}
                              className="w-16 bg-black/30 border border-white/10 rounded-lg px-2 py-1.5 text-sm text-center focus:border-primary/50 focus:outline-none" />
                          </div>
                          <p className="text-[10px] text-muted-foreground mt-1">= {Math.floor((spamForm.duplicateMessageWindow ?? 60) / 60)} دقيقة و {(spamForm.duplicateMessageWindow ?? 60) % 60} ثانية</p>
                        </div>

                        <div className="bg-black/20 border border-white/5 rounded-xl p-4">
                          <div className="flex items-center gap-2 mb-1.5">
                            <div className="w-7 h-7 rounded-lg bg-cyan-500/10 flex items-center justify-center">
                              <FileText className="w-3.5 h-3.5 text-cyan-400" />
                            </div>
                            <span className="text-sm font-medium">الحد الأقصى لطول الرسالة</span>
                          </div>
                          <p className="text-xs text-muted-foreground mb-2">الرسائل الأطول سيتم رفضها تلقائياً</p>
                          <div className="flex items-center gap-3">
                            <input type="range" min="100" max="10000" step="100" value={spamForm.maxMessageLength ?? 5000}
                              onChange={e => setSpamForm({ ...spamForm, maxMessageLength: Number(e.target.value) })}
                              className="flex-1 accent-primary" />
                            <input type="number" value={spamForm.maxMessageLength ?? 5000}
                              onChange={e => setSpamForm({ ...spamForm, maxMessageLength: Number(e.target.value) })}
                              className="w-20 bg-black/30 border border-white/10 rounded-lg px-2 py-1.5 text-sm text-center focus:border-primary/50 focus:outline-none" />
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* ── Toggle Settings ── */}
                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground mb-3">
                        <Shield className="w-4 h-4" /> تبديلات الحماية
                      </div>
                      <div className="space-y-3">
                        <div className="bg-black/20 border border-white/5 rounded-xl p-4 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg bg-pink-500/10 flex items-center justify-center">
                              <Link className="w-4 h-4 text-pink-400" />
                            </div>
                            <div>
                              <p className="text-sm font-medium">حظر الروابط من المجهولين</p>
                              <p className="text-xs text-muted-foreground">رفض الرسائل التي تحتوي روابط من أرقام غير معروفة</p>
                            </div>
                          </div>
                          <Toggle
                            checked={spamForm.blockLinksFromUnknown ?? false}
                            onChange={v => setSpamForm({ ...spamForm, blockLinksFromUnknown: v })}
                          />
                        </div>
                      </div>
                    </div>

                    {/* ── Block & Notification Settings ── */}
                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground mb-3">
                        <Send className="w-4 h-4" /> إعدادات الحظر والإشعارات
                      </div>
                      <div className="space-y-3">
                        {/* Block Delay */}
                        <div className="bg-black/20 border border-white/5 rounded-xl p-4">
                          <div className="flex items-center gap-2 mb-1.5">
                            <div className="w-7 h-7 rounded-lg bg-amber-500/10 flex items-center justify-center">
                              <Timer className="w-3.5 h-3.5 text-amber-400" />
                            </div>
                            <span className="text-sm font-medium">تأخير الحظر الفعلي (ثواني)</span>
                          </div>
                          <p className="text-xs text-muted-foreground mb-2">المدة بين إرسال إشعار الحظر وتطبيق الحظر الفعلي على واتساب</p>
                          <div className="flex items-center gap-3">
                            <input type="range" min="0" max="30" step="1"
                              value={spamForm.blockDelaySeconds ?? 5}
                              onChange={e => setSpamForm({ ...spamForm, blockDelaySeconds: Number(e.target.value) })}
                              className="flex-1 accent-primary" />
                            <input type="number" value={spamForm.blockDelaySeconds ?? 5}
                              onChange={e => setSpamForm({ ...spamForm, blockDelaySeconds: Number(e.target.value) })}
                              className="w-16 bg-black/30 border border-white/10 rounded-lg px-2 py-1.5 text-sm text-center focus:border-primary/50 focus:outline-none" />
                          </div>
                          <p className="text-[10px] text-muted-foreground mt-1">{(spamForm.blockDelaySeconds ?? 5) === 0 ? "حظر فوري بدون تأخير" : `سيتم الحظر بعد ${spamForm.blockDelaySeconds ?? 5} ثانية من الإشعار`}</p>
                        </div>

                        {/* Send Block Notification Toggle */}
                        <div className="bg-black/20 border border-white/5 rounded-xl p-4 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-9 h-9 rounded-lg bg-indigo-500/10 flex items-center justify-center">
                              <MessageSquare className="w-4 h-4 text-indigo-400" />
                            </div>
                            <div>
                              <p className="text-sm font-medium">إرسال إشعار قبل الحظر</p>
                              <p className="text-xs text-muted-foreground">إبلاغ المستخدم برسالة قبل تطبيق الحظر الفعلي</p>
                            </div>
                          </div>
                          <Toggle
                            checked={spamForm.sendBlockNotification !== false}
                            onChange={v => setSpamForm({ ...spamForm, sendBlockNotification: v })}
                          />
                        </div>

                        {/* Block Notification Message */}
                        {spamForm.sendBlockNotification !== false && (
                          <div className="bg-black/20 border border-white/5 rounded-xl p-4">
                            <div className="flex items-center gap-2 mb-1.5">
                              <div className="w-7 h-7 rounded-lg bg-red-500/10 flex items-center justify-center">
                                <Ban className="w-3.5 h-3.5 text-red-400" />
                              </div>
                              <span className="text-sm font-medium">رسالة إشعار الحظر</span>
                            </div>
                            <p className="text-xs text-muted-foreground mb-2">الرسالة التي ترسل للمستخدم عند حظره. استخدم <code className="bg-black/30 px-1 rounded text-primary">{'{duration}'}</code> للمدة و <code className="bg-black/30 px-1 rounded text-primary">{'{reason}'}</code> للسبب</p>
                            <textarea
                              value={spamForm.blockNotificationMessage ?? ""}
                              onChange={e => setSpamForm({ ...spamForm, blockNotificationMessage: e.target.value || null })}
                              placeholder={`🚫 تم حظرك لمدة {duration} بسبب مخالفة السياسة.\nالسبب: {reason}\n\nسيتم رفع الحظر تلقائياً بعد انتهاء المدة.`}
                              rows={3}
                              className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none resize-none" dir="rtl"
                            />
                            <p className="text-[10px] text-muted-foreground mt-1">اتركه فارغاً لاستخدام الرسالة الافتراضية</p>
                          </div>
                        )}

                        {/* Warning Message */}
                        <div className="bg-black/20 border border-white/5 rounded-xl p-4">
                          <div className="flex items-center gap-2 mb-1.5">
                            <div className="w-7 h-7 rounded-lg bg-orange-500/10 flex items-center justify-center">
                              <AlertTriangle className="w-3.5 h-3.5 text-orange-400" />
                            </div>
                            <span className="text-sm font-medium">رسالة التحذير</span>
                          </div>
                          <p className="text-xs text-muted-foreground mb-2">الرسالة التي ترسل كتحذير. استخدم <code className="bg-black/30 px-1 rounded text-primary">{'{count}'}</code> للعدد و <code className="bg-black/30 px-1 rounded text-primary">{'{max}'}</code> للحد الأقصى و <code className="bg-black/30 px-1 rounded text-primary">{'{word}'}</code> للكلمة</p>
                          <textarea
                            value={spamForm.warningMessage ?? ""}
                            onChange={e => setSpamForm({ ...spamForm, warningMessage: e.target.value || null })}
                            placeholder={`⚠️ تحذير ({count}/{max}): رسالتك تحتوي على محتوى غير مسموح به. عند تجاوز الحد سيتم حظرك تلقائياً.`}
                            rows={3}
                            className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none resize-none" dir="rtl"
                          />
                          <p className="text-[10px] text-muted-foreground mt-1">اتركه فارغاً لاستخدام الرسالة الافتراضية</p>
                        </div>

                        {/* Warning Expiry Days */}
                        <div className="bg-black/20 border border-white/5 rounded-xl p-4">
                          <div className="flex items-center gap-2 mb-1.5">
                            <div className="w-7 h-7 rounded-lg bg-teal-500/10 flex items-center justify-center">
                              <Calendar className="w-3.5 h-3.5 text-teal-400" />
                            </div>
                            <span className="text-sm font-medium">مدة انتهاء التحذيرات (أيام)</span>
                          </div>
                          <p className="text-xs text-muted-foreground mb-2">عدد أيام بعدها تُحذف التحذيرات تلقائياً عن الأشخاص غير المحظورين (0 = معطل)</p>
                          <div className="flex items-center gap-3">
                            <input type="range" min="0" max="90" step="1"
                              value={spamForm.warningExpiryDays ?? 7}
                              onChange={e => setSpamForm({ ...spamForm, warningExpiryDays: Number(e.target.value) })}
                              className="flex-1 accent-primary" />
                            <input type="number" value={spamForm.warningExpiryDays ?? 7}
                              onChange={e => setSpamForm({ ...spamForm, warningExpiryDays: Number(e.target.value) })}
                              className="w-16 bg-black/30 border border-white/10 rounded-lg px-2 py-1.5 text-sm text-center focus:border-primary/50 focus:outline-none" />
                          </div>
                          <p className="text-[10px] text-muted-foreground mt-1">{(spamForm.warningExpiryDays ?? 7) === 0 ? "التنظيف التلقائي معطل — التحذيرات تبقى للأبد" : `سيتم حذف التحذيرات بعد ${spamForm.warningExpiryDays ?? 7} يوم من آخر نشاط`}</p>
                        </div>
                      </div>
                    </div>

                    {/* ── Summary + Save ── */}
                    <div className="bg-black/20 border border-white/5 rounded-xl p-4 text-xs text-muted-foreground space-y-1.5">
                      <p className="font-medium text-foreground text-sm mb-2 flex items-center gap-1.5">
                        <Info className="w-4 h-4 text-primary" /> ملخص الإعدادات
                      </p>
                      <p>• الحد الأقصى: <span className="text-primary font-medium">{spamForm.maxMessagesPerMinute}</span> رسالة/دقيقة، <span className="text-primary font-medium">{spamForm.maxMessagesPerHour}</span> رسالة/ساعة</p>
                      <p>• التحذيرات: <span className="text-orange-400 font-medium">{spamForm.warningsBeforeBlock}</span> تحذيرات قبل الحظر</p>
                      <p>• مدة الحظر: <span className="text-red-400 font-medium">{formatDuration(spamForm.blockDuration ?? 3600)}</span></p>
                      <p>• تأخير الحظر: <span className="text-amber-400 font-medium">{spamForm.blockDelaySeconds ?? 5} ثانية</span></p>
                      <p>• إشعار الحظر: <span className={spamForm.sendBlockNotification !== false ? "text-green-400" : "text-red-400"}>{spamForm.sendBlockNotification !== false ? "مفعّل" : "معطل"}</span></p>
                      <p>• انتهاء التحذيرات: <span className="text-teal-400 font-medium">{(spamForm.warningExpiryDays ?? 7) === 0 ? "معطل" : `${spamForm.warningExpiryDays ?? 7} يوم`}</span></p>
                      <p>• نافذة المكررات: <span className="text-purple-400 font-medium">{spamForm.duplicateMessageWindow ?? 60}s</span></p>
                      <p>• طول الرسالة: <span className="text-cyan-400 font-medium">{(spamForm.maxMessageLength ?? 5000).toLocaleString()}</span> حرف</p>
                      <p>• حظر الروابط: <span className={spamForm.blockLinksFromUnknown ? "text-green-400" : "text-red-400"}>{spamForm.blockLinksFromUnknown ? "مفعّل" : "معطل"}</span></p>
                      <p>• رسالة الحظر: <span className="text-red-400 font-medium">{spamForm.blockNotificationMessage ? "مخصصة" : "افتراضية"}</span></p>
                      <p>• رسالة التحذير: <span className="text-orange-400 font-medium">{spamForm.warningMessage ? "مخصصة" : "افتراضية"}</span></p>
                    </div>

                    <button onClick={saveAntiSpam} disabled={updateAntiSpam.isPending}
                      className={`w-full sm:w-auto px-6 py-3 rounded-xl flex items-center justify-center gap-2 text-sm font-medium transition-all ${
                        saveStatus === "saved" ? "bg-green-600 text-white" : "bg-primary text-primary-foreground hover:bg-primary/90"
                      }`}>
                      {saveStatus === "saving" ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : saveStatus === "saved" ? (
                        <CheckCircle className="w-4 h-4" />
                      ) : (
                        <Save className="w-4 h-4" />
                      )}
                      {saveStatus === "saving" ? "جاري الحفظ..." : saveStatus === "saved" ? "تم الحفظ" : "حفظ الإعدادات"}
                    </button>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ═══════════ ADD WORD MODAL ═══════════ */}
        <AnimatePresence>
          {showModal && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
              onClick={() => setShowModal(false)}>
              <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
                onClick={e => e.stopPropagation()}
                className="bg-card border border-white/10 rounded-2xl w-full max-w-md shadow-2xl">
                <div className="p-4 border-b border-white/10 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-red-500/15 rounded-lg flex items-center justify-center">
                      <ShieldX className="w-4 h-4 text-red-400" />
                    </div>
                    <h3 className="font-semibold">إضافة كلمة محظورة</h3>
                  </div>
                  <button onClick={() => setShowModal(false)} className="p-1.5 rounded-lg hover:bg-white/10">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <form onSubmit={handleAddWord} className="p-4 space-y-4" dir="rtl">
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">الكلمة أو العبارة</label>
                    <input value={form.word} onChange={e => setForm({ ...form, word: e.target.value })} required
                      placeholder="أدخل الكلمة المحظورة..."
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none" />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="text-sm font-medium mb-1.5 block">المطابقة</label>
                      <select value={form.matchType} onChange={e => setForm({ ...form, matchType: e.target.value })}
                        className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none">
                        <option value="contains">يحتوي</option>
                        <option value="exact">تام</option>
                        <option value="regex">Regex</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-sm font-medium mb-1.5 block">الخطورة</label>
                      <select value={form.severity} onChange={e => setForm({ ...form, severity: e.target.value })}
                        className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none">
                        {severities.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-sm font-medium mb-1.5 block">الإجراء</label>
                      <select value={form.action} onChange={e => setForm({ ...form, action: e.target.value })}
                        className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none">
                        {wordActions.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
                      </select>
                    </div>
                  </div>

                  {/* Preview */}
                  <div className="bg-black/20 border border-white/5 rounded-xl p-3 text-xs text-muted-foreground">
                    <p className="mb-1 font-medium text-foreground">معاينة:</p>
                    <p>الكلمة "<span className="text-red-400 font-medium">{form.word || "..."}</span>"
                      {" "}ستتم مطابقتها بنمط <span className="text-primary">{form.matchType === "contains" ? "يحتوي" : form.matchType === "exact" ? "تام" : "Regex"}</span>
                      {" "}وعند الاكتشاف سيتم <span className="text-yellow-400">{wordActions.find(a => a.value === form.action)?.label}</span>
                    </p>
                  </div>

                  <div className="flex gap-3">
                    <button type="button" onClick={() => setShowModal(false)}
                      className="flex-1 py-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-sm transition-colors">
                      إلغاء
                    </button>
                    <button type="submit" disabled={create.isPending}
                      className="flex-1 bg-primary text-primary-foreground py-2.5 rounded-xl hover:bg-primary/90 text-sm font-medium flex items-center justify-center gap-2">
                      {create.isPending ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <><Plus className="w-4 h-4" /> إضافة</>}
                    </button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ═══ Clear All Confirm ═══ */}
        <AnimatePresence>
          {showClearConfirm && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
              onClick={() => setShowClearConfirm(false)}>
              <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
                onClick={e => e.stopPropagation()}
                className="bg-card border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl p-6 text-center" dir="rtl">
                <div className="w-14 h-14 bg-red-500/15 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Trash className="w-7 h-7 text-red-400" />
                </div>
                <h3 className="font-semibold text-lg mb-2">مسح جميع المخالفات</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  هل أنت متأكد من مسح <strong className="text-red-400">{violations.length}</strong> مخالفة؟ لا يمكن التراجع عن هذا الإجراء.
                </p>
                <div className="flex gap-3">
                  <button onClick={() => setShowClearConfirm(false)}
                    className="flex-1 py-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-sm transition-colors">
                    إلغاء
                  </button>
                  <button onClick={handleClearAllViolations} disabled={clearAllViolations.isPending}
                    className="flex-1 bg-red-500 text-white py-2.5 rounded-xl hover:bg-red-600 text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-60">
                    {clearAllViolations.isPending ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <><Trash2 className="w-4 h-4" /> مسح الكل</>
                    )}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ═══ Violation Detail Panel ═══ */}
        <AnimatePresence>
          {viewingViolation && (
            <ViolationDetailPanel
              violation={viewingViolation}
              onClose={() => setViewingViolation(null)}
              onDelete={handleDeleteViolation}
            />
          )}
        </AnimatePresence>

        {/* ═══ Reset All Warnings Confirm ═══ */}
        <AnimatePresence>
          {showResetAllConfirm && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
              onClick={() => setShowResetAllConfirm(false)}>
              <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
                onClick={e => e.stopPropagation()}
                className="bg-card border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl p-6 text-center" dir="rtl">
                <div className="w-14 h-14 bg-yellow-500/15 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <RotateCcw className="w-7 h-7 text-yellow-400" />
                </div>
                <h3 className="font-semibold text-lg mb-2">إعادة تعيين جميع التحذيرات</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  سيتم إعادة تعيين التحذيرات لجميع الأشخاص (<strong className="text-yellow-400">{stats.warnedCount}</strong> شخص). لا يمكن التراجع.
                </p>
                <div className="flex gap-3">
                  <button onClick={() => setShowResetAllConfirm(false)}
                    className="flex-1 py-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-sm transition-colors">
                    إلغاء
                  </button>
                  <button
                    onClick={() => {
                      penaltyMuts.resetAllWarnings.mutateAsync()
                        .then(() => { toast({ title: "تم", description: "تم إعادة تعيين جميع التحذيرات" }); setShowResetAllConfirm(false); })
                        .catch(() => toast({ title: "خطأ", variant: "destructive" }));
                    }}
                    disabled={penaltyMuts.resetAllWarnings.isPending}
                    className="flex-1 bg-yellow-500 text-black py-2.5 rounded-xl hover:bg-yellow-600 text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-60">
                    {penaltyMuts.resetAllWarnings.isPending ? (
                      <div className="w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
                    ) : (
                      <><RotateCcw className="w-4 h-4" /> إعادة تعيين الكل</>
                    )}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ═══ Unblock All Confirm ═══ */}
        <AnimatePresence>
          {showUnblockAllConfirm && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
              onClick={() => setShowUnblockAllConfirm(false)}>
              <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }}
                onClick={e => e.stopPropagation()}
                className="bg-card border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl p-6 text-center" dir="rtl">
                <div className="w-14 h-14 bg-red-500/15 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Unlock className="w-7 h-7 text-green-400" />
                </div>
                <h3 className="font-semibold text-lg mb-2">فك حظر الجميع</h3>
                <p className="text-sm text-muted-foreground mb-4">
                  سيتم فك حظر <strong className="text-red-400">{stats.blockedCount}</strong> جهة اتصال وإلغاء الحظر الفعلي على واتساب. لا يمكن التراجع.
                </p>
                <div className="flex gap-3">
                  <button onClick={() => setShowUnblockAllConfirm(false)}
                    className="flex-1 py-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-sm transition-colors">
                    إلغاء
                  </button>
                  <button
                    onClick={() => {
                      penaltyMuts.unblockAll.mutateAsync()
                        .then(() => { toast({ title: "تم", description: "تم فك حظر الجميع" }); setShowUnblockAllConfirm(false); })
                        .catch(() => toast({ title: "خطأ", variant: "destructive" }));
                    }}
                    disabled={penaltyMuts.unblockAll.isPending}
                    className="flex-1 bg-green-500 text-white py-2.5 rounded-xl hover:bg-green-600 text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-60">
                    {penaltyMuts.unblockAll.isPending ? (
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    ) : (
                      <><Unlock className="w-4 h-4" /> فك حظر الكل</>
                    )}
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </Layout>
  );
}
