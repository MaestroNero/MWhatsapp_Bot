import { MoreActions } from "@/components/more-actions";
import { useFormDraft } from "@/hooks/use-form-draft";
import { ResourceError } from "@/components/resource-state";
import { usePermissions } from "@/hooks/use-permissions";
import { useState, useRef, useMemo, useCallback, useEffect } from "react";
import { Layout } from "@/components/layout";
import { useRules, useRuleMutations, useTemplates, useBotSettings, useUpdateBotSettings, useContacts } from "@/hooks/use-api";
import {
  Plus, Edit, Trash2, Zap, TestTube, X, Copy, RotateCcw, Download, Upload,
  Clock, Timer, Shield, ChevronDown, ChevronUp, Search, Filter, SortAsc,
  SortDesc, LayoutGrid, LayoutList, CheckSquare, Square, Power, PowerOff,
  BarChart3, Activity, Target, TrendingUp, Eye, Layers, Users, UserCheck, Globe, Hash
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

// ═══════════════════════════════════════════
// CONSTANTS
// ═══════════════════════════════════════════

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
  { value: "reply_text", label: "رد نصي", icon: "💬", color: "emerald" },
  { value: "reply_template", label: "رد بقالب", icon: "📄", color: "blue" },
  { value: "forward_ai", label: "تحويل للذكاء الاصطناعي", icon: "🤖", color: "violet" },
  { value: "ignore", label: "تجاهل", icon: "🔇", color: "gray" },
  { value: "block", label: "حظر المرسل", icon: "🚫", color: "red" },
  { value: "escalate", label: "تصعيد للإدارة", icon: "🔴", color: "orange" },
  { value: "notify_admin", label: "إشعار المشرف", icon: "📢", color: "amber" },
];

const actionColorMap: Record<string, string> = {
  reply_text: "bg-emerald-500/15 text-emerald-400 border-emerald-500/20",
  reply_template: "bg-blue-500/15 text-blue-400 border-blue-500/20",
  forward_ai: "bg-violet-500/15 text-violet-400 border-violet-500/20",
  ignore: "bg-gray-500/15 text-gray-400 border-gray-500/20",
  block: "bg-red-500/15 text-red-400 border-red-500/20",
  escalate: "bg-orange-500/15 text-orange-400 border-orange-500/20",
  notify_admin: "bg-amber-500/15 text-amber-400 border-amber-500/20",
};

const platforms = [
  { value: "", label: "جميع المنصات" },
  { value: "whatsapp", label: "واتساب" },
  { value: "telegram", label: "تيليغرام" },
];

const dayLabels = ["أحد", "اثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];
const autoMatchTypes = ["contains_number", "contains_link", "contains_phone", "contains_email"];

type SortField = "name" | "priority" | "hitCount" | "createdAt";
type SortDir = "asc" | "desc";
type ViewMode = "list" | "grid";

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

// ═══════════════════════════════════════════
// HELPER: Priority color
// ═══════════════════════════════════════════
function getPriorityColor(p: number) {
  if (p >= 100) return "bg-red-500";
  if (p >= 50) return "bg-orange-500";
  if (p >= 20) return "bg-yellow-500";
  if (p >= 5) return "bg-blue-500";
  return "bg-gray-500";
}

function getPriorityLabel(p: number) {
  if (p >= 100) return "حرجة";
  if (p >= 50) return "عالية";
  if (p >= 20) return "متوسطة";
  if (p >= 5) return "منخفضة";
  return "عادية";
}

// ═══════════════════════════════════════════
// HELPER: Response preview with variables
// ═══════════════════════════════════════════
function previewResponse(text: string) {
  if (!text) return "";
  return text
    .replace(/\{\{name\}\}/g, "أحمد")
    .replace(/\{\{phone\}\}/g, "967777123456")
    .replace(/\{\{time\}\}/g, new Date().toLocaleTimeString("ar-SA"))
    .replace(/\{\{date\}\}/g, new Date().toLocaleDateString("ar-SA"))
    .replace(/\{\{group\}\}/g, "مجموعة التسويق")
    .replace(/\{\{platform\}\}/g, "واتساب");
}

// ═══════════════════════════════════════════
// CONFIRM DIALOG COMPONENT
// ═══════════════════════════════════════════
function ConfirmDialog({
  open, title, message, confirmText, cancelText, variant, onConfirm, onCancel
}: {
  open: boolean; title: string; message: string;
  confirmText?: string; cancelText?: string; variant?: "danger" | "warning" | "info";
  onConfirm: () => void; onCancel: () => void;
}) {
  if (!open) return null;
  const variantStyles = {
    danger: { icon: "🗑️", btn: "bg-red-600 hover:bg-red-700", iconBg: "bg-red-500/10" },
    warning: { icon: "⚠️", btn: "bg-orange-600 hover:bg-orange-700", iconBg: "bg-orange-500/10" },
    info: { icon: "ℹ️", btn: "bg-blue-600 hover:bg-blue-700", iconBg: "bg-blue-500/10" },
  };
  const v = variantStyles[variant || "danger"];
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-[60] p-4" onClick={e => { if (e.target === e.currentTarget) onCancel(); }}>
      <motion.div
        initial={{ scale: 0.9, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.9, opacity: 0 }}
        className="bg-card border border-white/10 rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl"
      >
        <div className="p-6 text-center">
          <div className={`w-16 h-16 mx-auto rounded-full ${v.iconBg} flex items-center justify-center text-3xl mb-4`}>
            {v.icon}
          </div>
          <h3 className="text-lg font-bold mb-2">{title}</h3>
          <p className="text-sm text-muted-foreground">{message}</p>
        </div>
        <div className="flex border-t border-white/10">
          <button onClick={onCancel} className="flex-1 py-3 text-sm font-medium hover:bg-white/5 transition-colors">
            {cancelText || "إلغاء"}
          </button>
          <button onClick={onConfirm} className={`flex-1 py-3 text-sm font-medium text-white ${v.btn} transition-colors`}>
            {confirmText || "تأكيد"}
          </button>
        </div>
      </motion.div>
    </div>
  );
}

// ═══════════════════════════════════════════
// STAT CARD COMPONENT
// ═══════════════════════════════════════════
function StatCard({ icon: Icon, label, value, color, sub }: {
  icon: any; label: string; value: string | number; color: string; sub?: string;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-card/40 border border-white/10 rounded-xl p-4 hover:border-white/20 transition-all group"
    >
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-lg ${color} flex items-center justify-center`}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-xl font-bold">{value}</p>
          {sub && <p className="text-[10px] text-muted-foreground truncate">{sub}</p>}
        </div>
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════
// TOGGLE SWITCH COMPONENT
// ═══════════════════════════════════════════
function ToggleSwitch({ checked, onChange, disabled }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={(e) => { e.stopPropagation(); if (!disabled) onChange(!checked); }}
      disabled={disabled}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 ${
        checked ? "bg-emerald-500" : "bg-gray-600"
      } ${disabled ? "opacity-50 cursor-not-allowed" : "cursor-pointer"}`}
    >
      <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform duration-200 ${
        checked ? "translate-x-1" : "translate-x-6"
      }`} />
    </button>
  );
}

// ═══════════════════════════════════════════
// MAIN COMPONENT
// ═══════════════════════════════════════════
export default function RulesPage() {
  const { canAdmin, canManage } = usePermissions();

  const { data: rules = [], isLoading, isError, refetch } = useRules();
  const { data: templates = [] } = useTemplates();
  const { data: botSettings } = useBotSettings();
  const updateBotSettings = useUpdateBotSettings();
  const { create, update, remove, test, clone, resetHits, importRules } = useRuleMutations();

  // Modal & form state
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [form, setForm] = useState({ ...defaultForm });
  const [showPreview, setShowPreview] = useState(false);

  // Test state
  const [testContent, setTestContent] = useState("");
  const [testResult, setTestResult] = useState<any>(null);
  const [testIsGroup, setTestIsGroup] = useState(false);
  const [testPlatform, setTestPlatform] = useState("whatsapp");

  // Global delay
  const [globalDelay, setGlobalDelay] = useState<number | null>(null);

  // Import/Export
  const importRef = useRef<HTMLInputElement>(null);

  // UI states
  const [expandedRule, setExpandedRule] = useState<number | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterAction, setFilterAction] = useState<string>("");
  const [filterStatus, setFilterStatus] = useState<string>("");
  const [filterPlatform, setFilterPlatform] = useState<string>("");
  const [sortField, setSortField] = useState<SortField>("priority");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [showFilters, setShowFilters] = useState(false);

  // Bulk selection
  const [selectedRules, setSelectedRules] = useState<Set<number>>(new Set());
  const [showBulkActions, setShowBulkActions] = useState(false);

  // Confirm dialog
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean; title: string; message: string; variant?: "danger" | "warning" | "info";
    confirmText?: string; onConfirm: () => void;
  }>({ open: false, title: "", message: "", onConfirm: () => {} });

  // Contact picker state
  const [contactSearch, setContactSearch] = useState("");
  const [showContactPicker, setShowContactPicker] = useState(false);
  const contactPickerRef = useRef<HTMLDivElement>(null);
  const { data: allContacts = [] } = useContacts();

  // Close contact picker on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (contactPickerRef.current && !contactPickerRef.current.contains(e.target as Node)) {
        setShowContactPicker(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Scope mode: independent state (not derived), so clicking the button works immediately
  const [scopeMode, setScopeModeState] = useState<"all" | "contacts" | "groups">("all");

  function setScopeMode(mode: "all" | "contacts" | "groups") {
    setScopeModeState(mode);
    if (mode === "all") setForm(f => ({ ...f, targetContacts: null, targetGroups: null }));
    else if (mode === "contacts") {
      setForm(f => ({ ...f, targetGroups: null, applyToPrivate: true }));
      setShowAdvanced(true);
    }
    else if (mode === "groups") {
      setForm(f => ({ ...f, targetContacts: null, applyToGroups: true }));
      setShowAdvanced(true);
    }
  }

  // Contacts selected from picker
  const selectedContactPhones = useMemo(() => {
    if (!form.targetContacts) return [];
    return form.targetContacts.split(",").map(s => s.trim()).filter(Boolean);
  }, [form.targetContacts]);

  function addContact(phone: string) {
    const current = selectedContactPhones;
    if (!current.includes(phone)) {
      const updated = [...current, phone];
      setForm(f => ({ ...f, targetContacts: updated.join(", ") }));
    }
    setContactSearch("");
  }

  function removeContact(phone: string) {
    const updated = selectedContactPhones.filter(p => p !== phone);
    setForm(f => ({ ...f, targetContacts: updated.length > 0 ? updated.join(", ") : null }));
  }

  // Filtered contacts for picker dropdown
  const filteredContactSuggestions = useMemo(() => {
    if (!contactSearch.trim()) return (allContacts as any[]).slice(0, 8);
    const q = contactSearch.toLowerCase();
    return (allContacts as any[]).filter((c: any) =>
      (c.name || "").toLowerCase().includes(q) || (c.phone || "").includes(q)
    ).slice(0, 8);
  }, [allContacts, contactSearch]);

  // ═══════════════════════════════════════════
  // COMPUTED: Statistics
  // ═══════════════════════════════════════════
  const stats = useMemo(() => {
    const active = rules.filter((r: any) => r.isActive).length;
    const inactive = rules.length - active;
    const totalHits = rules.reduce((sum: number, r: any) => sum + (r.hitCount || 0), 0);
    const topRule = [...rules].sort((a: any, b: any) => (b.hitCount || 0) - (a.hitCount || 0))[0];
    return { active, inactive, totalHits, topRule };
  }, [rules]);

  // ═══════════════════════════════════════════
  // COMPUTED: Filtered & Sorted Rules
  // ═══════════════════════════════════════════
  const filteredRules = useMemo(() => {
    let result = [...rules];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter((r: any) =>
        (r.name || "").toLowerCase().includes(q) ||
        (r.matchValue || "").toLowerCase().includes(q) ||
        (r.responseText || "").toLowerCase().includes(q)
      );
    }

    if (filterAction) {
      result = result.filter((r: any) => r.action === filterAction);
    }

    if (filterStatus === "active") {
      result = result.filter((r: any) => r.isActive);
    } else if (filterStatus === "inactive") {
      result = result.filter((r: any) => !r.isActive);
    }

    if (filterPlatform) {
      result = result.filter((r: any) => r.platform === filterPlatform);
    }

    result.sort((a: any, b: any) => {
      let cmp = 0;
      switch (sortField) {
        case "name": cmp = (a.name || "").localeCompare(b.name || "", "ar"); break;
        case "priority": cmp = (a.priority || 0) - (b.priority || 0); break;
        case "hitCount": cmp = (a.hitCount || 0) - (b.hitCount || 0); break;
        case "createdAt": cmp = new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime(); break;
      }
      return sortDir === "desc" ? -cmp : cmp;
    });

    return result;
  }, [rules, searchQuery, filterAction, filterStatus, filterPlatform, sortField, sortDir]);

  // ═══════════════════════════════════════════
  // HANDLERS
  // ═══════════════════════════════════════════

  function openNew() {
    setEditing(null);
    setForm({ ...defaultForm });
    setScopeModeState("all");
    setShowAdvanced(false);
    setShowPreview(false);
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
    // Initialize scope mode from saved data
    if (rule.targetContacts) setScopeModeState("contacts");
    else if (rule.targetGroups) setScopeModeState("groups");
    else setScopeModeState("all");
    setShowAdvanced(
      !!(rule.cooldownSeconds || rule.scheduleStart || rule.scheduleEnd || rule.scheduleDays ||
        rule.replyDelay || rule.targetContacts || rule.targetGroups || rule.messageTypeFilter || rule.caseSensitive)
    );
    setShowPreview(false);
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
      // handle silently
    }
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!Array.isArray(data)) return;
      await importRules.mutateAsync(data);
    } catch (err) {
      // handle silently
    }
    if (importRef.current) importRef.current.value = "";
  }

  async function handleGlobalDelaySave() {
    if (globalDelay === null) return;
    await updateBotSettings.mutateAsync({ replyDelay: globalDelay });
    setGlobalDelay(null);
  }

  const handleQuickToggle = useCallback(async (rule: any) => {
    const updateData = { isActive: !rule.isActive };
    await update.mutateAsync({ id: rule.id, data: updateData });
  }, [update]);

  const toggleSelectAll = useCallback(() => {
    if (selectedRules.size === filteredRules.length) {
      setSelectedRules(new Set());
    } else {
      setSelectedRules(new Set(filteredRules.map((r: any) => r.id)));
    }
  }, [filteredRules, selectedRules]);

  const toggleSelectRule = useCallback((id: number) => {
    setSelectedRules(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }, []);

  const handleBulkActivate = useCallback(async () => {
    for (const id of Array.from(selectedRules)) {
      await update.mutateAsync({ id, data: { isActive: true } });
    }
    setSelectedRules(new Set());
  }, [selectedRules, update]);

  const handleBulkDeactivate = useCallback(async () => {
    for (const id of Array.from(selectedRules)) {
      await update.mutateAsync({ id, data: { isActive: false } });
    }
    setSelectedRules(new Set());
  }, [selectedRules, update]);

  const handleBulkDelete = useCallback(async () => {
    setConfirmDialog({
      open: true,
      title: "حذف القواعد المحددة",
      message: `هل تريد حذف ${selectedRules.size} قاعدة؟ لا يمكن التراجع عن هذا الإجراء.`,
      variant: "danger",
      confirmText: "حذف الكل",
      onConfirm: async () => {
        for (const id of Array.from(selectedRules)) {
          await remove.mutateAsync(id);
        }
        setSelectedRules(new Set());
        setConfirmDialog(prev => ({ ...prev, open: false }));
      },
    });
  }, [selectedRules, remove]);

  const handleBulkExport = useCallback(() => {
    const selected = rules.filter((r: any) => selectedRules.has(r.id));
    const blob = new Blob([JSON.stringify(selected, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rules-selected-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, [selectedRules, rules]);

  const handleDeleteRule = useCallback((rule: any) => {
    setConfirmDialog({
      open: true,
      title: "حذف القاعدة",
      message: `هل تريد حذف قاعدة "${rule.name}"؟ لا يمكن التراجع عن هذا الإجراء.`,
      variant: "danger",
      confirmText: "حذف",
      onConfirm: () => {
        remove.mutate(rule.id);
        setConfirmDialog(prev => ({ ...prev, open: false }));
      },
    });
  }, [remove]);

  const toggleSort = useCallback((field: SortField) => {
    if (sortField === field) {
      setSortDir(d => d === "asc" ? "desc" : "asc");
    } else {
      setSortField(field);
      setSortDir("desc");
    }
  }, [sortField]);

  const clearFilters = useCallback(() => {
    setSearchQuery("");
    setFilterAction("");
    setFilterStatus("");
    setFilterPlatform("");
  }, []);

  const hasActiveFilters = searchQuery || filterAction || filterStatus || filterPlatform;
  const currentGlobalDelay = botSettings?.replyDelay ?? 1000;

  const selectedDays = form.scheduleDays ? form.scheduleDays.split(",").map(Number) : [];
  const toggleDay = (day: number) => {
    const newDays = selectedDays.includes(day)
      ? selectedDays.filter(d => d !== day)
      : [...selectedDays, day].sort();
    setForm({ ...form, scheduleDays: newDays.length > 0 ? newDays.join(",") : null });
  };

  // ═══════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════

  const closeDraft = useFormDraft(showModal, form, () => setShowModal(false));
  if (isError) return <Layout><ResourceError retry={() => { void refetch(); }} /></Layout>;

  return (
    <Layout>
      <div className="space-y-5">
        {/* ─── Header ─── */}
        <header className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Layers className="w-7 h-7 text-primary" />
              قواعد الرد التلقائي
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              إدارة الكلمات المفتاحية وقواعد الرد — {rules.length} قاعدة
              {hasActiveFilters && <span className="text-primary mr-1"> (عرض {filteredRules.length})</span>}
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button onClick={handleExport} className="bg-white/5 border border-white/10 text-sm px-3 py-2 rounded-xl flex items-center gap-2 hover:bg-white/10 transition-all hover:border-white/20">
              <Download className="w-4 h-4" /> تصدير
            </button>
            <button onClick={() => importRef.current?.click()} className="bg-white/5 border border-white/10 text-sm px-3 py-2 rounded-xl flex items-center gap-2 hover:bg-white/10 transition-all hover:border-white/20" disabled={!canAdmin}>
              <Upload className="w-4 h-4" /> استيراد
            </button>
            <input ref={importRef} type="file" accept=".json" className="hidden" onChange={handleImport} />
            <button onClick={openNew} className="bg-primary text-primary-foreground px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/90 shadow-lg shadow-primary/20 transition-all hover:shadow-primary/30" disabled={!canAdmin}>
              <Plus className="w-4 h-4" /> إضافة قاعدة
            </button>
          </div>
        </header>

        {/* ─── Statistics Dashboard ─── */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <StatCard
            icon={Layers}
            label="إجمالي القواعد"
            value={rules.length}
            color="bg-primary/10 text-primary"
          />
          <StatCard
            icon={Activity}
            label="قواعد نشطة"
            value={stats.active}
            color="bg-emerald-500/10 text-emerald-400"
            sub={stats.inactive > 0 ? `${stats.inactive} معطلة` : undefined}
          />
          <StatCard
            icon={Target}
            label="إجمالي المطابقات"
            value={stats.totalHits.toLocaleString("ar-SA")}
            color="bg-blue-500/10 text-blue-400"
          />
          <StatCard
            icon={TrendingUp}
            label="الأكثر تفعيلاً"
            value={stats.topRule?.hitCount || 0}
            color="bg-amber-500/10 text-amber-400"
            sub={stats.topRule?.name}
          />
        </div>

        {/* ─── Global Reply Delay ─── */}
        <details className="bg-card/40 border border-white/10 rounded-xl group">
          <summary className="p-4 cursor-pointer flex items-center gap-2 font-semibold list-none select-none">
            <Timer className="w-4 h-4 text-orange-400" />
            مهلة الرد العامة
            <span className="text-xs text-muted-foreground font-normal mr-2">({(currentGlobalDelay / 1000).toFixed(1)} ثانية)</span>
            <ChevronDown className="w-4 h-4 mr-auto text-muted-foreground group-open:rotate-180 transition-transform" />
          </summary>
          <div className="px-4 pb-4 border-t border-white/5 pt-3">
            <p className="text-sm text-muted-foreground mb-3">تأخير عام قبل إرسال أي رد للمشتركين — يجعل الرد يبدو طبيعياً أكثر</p>
            <div className="flex items-center gap-3">
              <input
                type="number"
                min={0}
                max={30000}
                step={500}
                value={globalDelay !== null ? globalDelay : currentGlobalDelay}
                onChange={e => setGlobalDelay(Number(e.target.value))}
                className="w-32 bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-center focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all" disabled={!canAdmin}
              />
              <span className="text-sm text-muted-foreground">ميلي ثانية ({((globalDelay !== null ? globalDelay : currentGlobalDelay) / 1000).toFixed(1)} ثانية)</span>
              {globalDelay !== null && globalDelay !== currentGlobalDelay && (
                <button
                  onClick={handleGlobalDelaySave}
                  disabled={!canAdmin || (updateBotSettings.isPending)}
                  className="bg-primary text-primary-foreground px-4 py-2 rounded-lg text-sm hover:bg-primary/90 transition-colors"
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
                  className={`text-xs px-2 py-1 rounded transition-colors ${(globalDelay !== null ? globalDelay : currentGlobalDelay) === ms ? "bg-primary/30 text-primary" : "bg-white/5 hover:bg-white/10"}`} disabled={!canAdmin}
                >
                  {ms === 0 ? "فوري" : `${ms / 1000}s`}
                </button>
              ))}
            </div>
          </div>
        </details>

        {/* ─── Test Section ─── */}
        <details className="bg-card/40 border border-white/10 rounded-xl group">
          <summary className="p-4 cursor-pointer flex items-center gap-2 font-semibold list-none select-none">
            <TestTube className="w-4 h-4 text-cyan-400" />
            اختبار القواعد
            <ChevronDown className="w-4 h-4 mr-auto text-muted-foreground group-open:rotate-180 transition-transform" />
          </summary>
          <div className="px-4 pb-4 border-t border-white/5 pt-3">
            <div className="flex gap-2 mb-2">
              <input
                value={testContent}
                onChange={(e) => setTestContent(e.target.value)}
                placeholder="اكتب رسالة للاختبار..."
                className="flex-1 bg-black/30 border border-white/10 rounded-lg px-4 py-2 focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
                onKeyDown={e => e.key === "Enter" && handleTest()}
              />
              <button onClick={handleTest} disabled={test.isPending} className="bg-primary/20 text-primary px-4 py-2 rounded-lg hover:bg-primary/30 transition-colors">
                {test.isPending ? "..." : "اختبار"}
              </button>
            </div>
            <div className="flex gap-3 items-center">
              <label className="flex items-center gap-2 text-sm cursor-pointer">
                <input type="checkbox" checked={testIsGroup} onChange={e => setTestIsGroup(e.target.checked)} className="rounded" />
                مجموعة
              </label>
              <select value={testPlatform} onChange={e => setTestPlatform(e.target.value)} className="text-sm bg-black/30 border border-white/10 rounded-lg px-2 py-1">
                <option value="whatsapp">واتساب</option>
                <option value="telegram">تيليغرام</option>
              </select>
            </div>
            <AnimatePresence>
              {testResult && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="mt-3 overflow-hidden"
                >
                  <div className="p-3 bg-black/20 rounded-lg text-sm border border-white/5">
                    {testResult.explanation && <p className="mb-2 text-muted-foreground">{testResult.explanation}</p>}
                    {testResult.keywordMatch?.matched ? (
                      <div>
                        <p className="text-green-400 flex items-center gap-1">✓ تطابق مع القاعدة: <strong>{testResult.keywordMatch.rule?.name}</strong></p>
                        <p className="text-muted-foreground mt-1">الإجراء: {actions.find(a => a.value === testResult.keywordMatch.action)?.label}</p>
                        {testResult.keywordMatch.response && (
                          <p className="text-muted-foreground mt-1">الرد: &quot;{testResult.keywordMatch.response}&quot;</p>
                        )}
                      </div>
                    ) : testResult.blockedWords?.blocked ? (
                      <p className="text-red-400">✗ كلمة محظورة: {testResult.blockedWords.word}</p>
                    ) : (
                      <p className="text-yellow-400">لم تتطابق قاعدة؛ قد يُستخدم الذكاء الاصطناعي حسب الإعدادات</p>
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </details>

        {/* ─── Variables Reference ─── */}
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

        {/* ─── Search, Filter, Sort Bar ─── */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            {/* Search */}
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="بحث في القواعد..."
                className="w-full bg-card/40 border border-white/10 rounded-xl pr-10 pl-4 py-2.5 text-sm focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
              />
              {searchQuery && (
                <button onClick={() => setSearchQuery("")} className="absolute left-3 top-1/2 -translate-y-1/2">
                  <X className="w-3.5 h-3.5 text-muted-foreground hover:text-foreground" />
                </button>
              )}
            </div>

            {/* Filter toggle */}
            <button
              onClick={() => setShowFilters(!showFilters)}
              className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-sm border transition-all ${
                showFilters || hasActiveFilters
                  ? "bg-primary/10 border-primary/30 text-primary"
                  : "bg-card/40 border-white/10 hover:bg-white/10"
              }`}
            >
              <Filter className="w-4 h-4" />
              فلترة
              {hasActiveFilters && (
                <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              )}
            </button>

            {/* Sort */}
            <div className="flex items-center gap-1 bg-card/40 border border-white/10 rounded-xl px-2 py-1">
              {[
                { field: "priority" as SortField, label: "الأولوية" },
                { field: "hitCount" as SortField, label: "المطابقات" },
                { field: "name" as SortField, label: "الاسم" },
                { field: "createdAt" as SortField, label: "التاريخ" },
              ].map(s => (
                <button
                  key={s.field}
                  onClick={() => toggleSort(s.field)}
                  className={`text-xs px-2 py-1.5 rounded-lg transition-colors flex items-center gap-1 ${
                    sortField === s.field ? "bg-primary/20 text-primary" : "hover:bg-white/10"
                  }`}
                >
                  {s.label}
                  {sortField === s.field && (sortDir === "desc" ? <SortDesc className="w-3 h-3" /> : <SortAsc className="w-3 h-3" />)}
                </button>
              ))}
            </div>

            {/* View toggle */}
            <div className="flex items-center bg-card/40 border border-white/10 rounded-xl p-1">
              <button
                onClick={() => setViewMode("list")}
                className={`p-1.5 rounded-lg transition-colors ${viewMode === "list" ? "bg-primary/20 text-primary" : "hover:bg-white/10"}`}
              >
                <LayoutList className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode("grid")}
                className={`p-1.5 rounded-lg transition-colors ${viewMode === "grid" ? "bg-primary/20 text-primary" : "hover:bg-white/10"}`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>

            {/* Bulk select toggle */}
            <button
              onClick={() => { setShowBulkActions(!showBulkActions); setSelectedRules(new Set()); }}
              className={`p-2.5 rounded-xl border transition-all ${
                showBulkActions ? "bg-primary/10 border-primary/30 text-primary" : "bg-card/40 border-white/10 hover:bg-white/10"
              }`}
              title="تحديد متعدد"
            >
              <CheckSquare className="w-4 h-4" />
            </button>
          </div>

          {/* ─── Filter Panel ─── */}
          <AnimatePresence>
            {showFilters && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="bg-card/30 border border-white/10 rounded-xl p-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">الحالة</label>
                    <select
                      value={filterStatus}
                      onChange={e => setFilterStatus(e.target.value)}
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="">الكل</option>
                      <option value="active">نشطة فقط</option>
                      <option value="inactive">معطلة فقط</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">الإجراء</label>
                    <select
                      value={filterAction}
                      onChange={e => setFilterAction(e.target.value)}
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                    >
                      <option value="">جميع الإجراءات</option>
                      {actions.map(a => <option key={a.value} value={a.value}>{a.icon} {a.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs text-muted-foreground mb-1 block">المنصة</label>
                    <select
                      value={filterPlatform}
                      onChange={e => setFilterPlatform(e.target.value)}
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                    >
                      {platforms.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                    </select>
                  </div>
                  {hasActiveFilters && (
                    <div className="md:col-span-3 flex justify-end">
                      <button onClick={clearFilters} className="text-xs text-red-400 hover:text-red-300 flex items-center gap-1 transition-colors">
                        <X className="w-3 h-3" /> مسح جميع الفلاتر
                      </button>
                    </div>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* ─── Bulk Actions Bar ─── */}
          <AnimatePresence>
            {showBulkActions && selectedRules.size > 0 && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden"
              >
                <div className="bg-primary/5 border border-primary/20 rounded-xl p-3 flex items-center gap-3 flex-wrap">
                  <span className="text-sm font-medium">
                    تم تحديد <span className="text-primary">{selectedRules.size}</span> قاعدة
                  </span>
                  <div className="flex items-center gap-2 mr-auto">
                    <button onClick={handleBulkActivate} className="text-xs bg-emerald-500/20 text-emerald-400 px-3 py-1.5 rounded-lg hover:bg-emerald-500/30 transition-colors flex items-center gap-1" disabled={!canAdmin}>
                      <Power className="w-3 h-3" /> تفعيل
                    </button>
                    <button onClick={handleBulkDeactivate} className="text-xs bg-gray-500/20 text-gray-400 px-3 py-1.5 rounded-lg hover:bg-gray-500/30 transition-colors flex items-center gap-1" disabled={!canAdmin}>
                      <PowerOff className="w-3 h-3" /> تعطيل
                    </button>
                    <button onClick={handleBulkExport} className="text-xs bg-blue-500/20 text-blue-400 px-3 py-1.5 rounded-lg hover:bg-blue-500/30 transition-colors flex items-center gap-1" disabled={!canAdmin}>
                      <Download className="w-3 h-3" /> تصدير المحدد
                    </button>
                    <button onClick={handleBulkDelete} className="text-xs bg-red-500/20 text-red-400 px-3 py-1.5 rounded-lg hover:bg-red-500/30 transition-colors flex items-center gap-1" disabled={!canAdmin}>
                      <Trash2 className="w-3 h-3" /> حذف
                    </button>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* ─── Rules List ─── */}
        {isLoading ? (
          <div className={viewMode === "grid" ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3" : "space-y-3"}>
            {[1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} className={`bg-card/20 animate-pulse rounded-xl ${viewMode === "grid" ? "h-40" : "h-20"}`} />
            ))}
          </div>
        ) : filteredRules.length === 0 ? (
          /* ─── Empty State ─── */
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="text-center py-16"
          >
            <div className="w-24 h-24 mx-auto mb-6 rounded-2xl bg-primary/5 border border-primary/10 flex items-center justify-center">
              <Layers className="w-12 h-12 text-primary/30" />
            </div>
            {hasActiveFilters ? (
              <>
                <h3 className="text-lg font-semibold mb-2">لا توجد نتائج</h3>
                <p className="text-muted-foreground text-sm mb-4">لا توجد قواعد تطابق معايير البحث والفلترة الحالية</p>
                <button onClick={clearFilters} className="bg-primary/10 text-primary px-4 py-2 rounded-xl text-sm hover:bg-primary/20 transition-colors">
                  مسح الفلاتر
                </button>
              </>
            ) : (
              <>
                <h3 className="text-lg font-semibold mb-2">لا توجد قواعد بعد</h3>
                <p className="text-muted-foreground text-sm mb-6 max-w-md mx-auto">
                  أنشئ قاعدتك الأولى للرد التلقائي على الرسائل الواردة. يمكنك تحديد الكلمات المفتاحية والإجراء المطلوب.
                </p>
                <div className="flex items-center justify-center gap-3">
                  <button onClick={openNew} className="bg-primary text-primary-foreground px-6 py-2.5 rounded-xl flex items-center gap-2 hover:bg-primary/90 shadow-lg shadow-primary/20 transition-all" disabled={!canAdmin}>
                    <Plus className="w-4 h-4" /> إنشاء قاعدة جديدة
                  </button>
                  <button onClick={() => importRef.current?.click()} className="bg-white/5 border border-white/10 px-4 py-2.5 rounded-xl flex items-center gap-2 hover:bg-white/10 text-sm transition-all" disabled={!canAdmin}>
                    <Upload className="w-4 h-4" /> استيراد قواعد
                  </button>
                </div>
              </>
            )}
          </motion.div>
        ) : (
          <>
            {/* Select All */}
            {showBulkActions && (
              <div className="flex items-center gap-2 px-2">
                <button onClick={toggleSelectAll} className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors">
                  {selectedRules.size === filteredRules.length ? <CheckSquare className="w-4 h-4 text-primary" /> : <Square className="w-4 h-4" />}
                  تحديد الكل ({filteredRules.length})
                </button>
              </div>
            )}

            {/* Rules Container */}
            <div className={viewMode === "grid" ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3" : "space-y-3"}>
              {filteredRules.map((rule: any, idx: number) => (
                <motion.div
                  key={rule.id}
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: idx * 0.02 }}
                  className={`group relative bg-card/40 border rounded-xl overflow-hidden transition-all duration-200 hover:border-white/20 hover:shadow-lg hover:shadow-black/10 ${
                    selectedRules.has(rule.id) ? "border-primary/40 bg-primary/5" : "border-white/10"
                  } ${!rule.isActive ? "opacity-60 hover:opacity-100" : ""}`}
                >
                  {/* Priority Indicator Bar */}
                  <div className={`absolute top-0 right-0 w-1 h-full ${getPriorityColor(rule.priority)} rounded-r`} />

                  {viewMode === "list" ? (
                    /* ── LIST VIEW ── */
                    <>
                      <div className="p-4 pr-3 flex items-center justify-between">
                        <div className="flex items-center gap-3 flex-1 min-w-0">
                          {showBulkActions && (
                            <button onClick={() => toggleSelectRule(rule.id)} className="flex-shrink-0">
                              {selectedRules.has(rule.id)
                                ? <CheckSquare className="w-5 h-5 text-primary" />
                                : <Square className="w-5 h-5 text-muted-foreground hover:text-foreground" />
                              }
                            </button>
                          )}

                          <ToggleSwitch
                            checked={rule.isActive}
                            onChange={() => handleQuickToggle(rule)}
                            disabled={update.isPending}
                          />

                          <div className="min-w-0 flex-1 cursor-pointer" onClick={() => setExpandedRule(expandedRule === rule.id ? null : rule.id)}>
                            <div className="font-medium flex items-center gap-2 flex-wrap">
                              <span className="truncate max-w-[200px]">{rule.name}</span>
                              <span className="text-xs bg-white/10 px-2 py-0.5 rounded-full">{matchTypes.find(m => m.value === rule.matchType)?.label}</span>
                              <span className={`text-xs px-2 py-0.5 rounded-full border ${actionColorMap[rule.action] || "bg-white/10"}`}>
                                {actions.find(a => a.value === rule.action)?.icon} {actions.find(a => a.value === rule.action)?.label}
                              </span>
                              {rule.platform && <span className="text-xs bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded-full">{rule.platform}</span>}
                            </div>
                            <div className="text-sm text-muted-foreground truncate mt-0.5 flex items-center gap-2">
                              {!autoMatchTypes.includes(rule.matchType) && <span>&quot;{rule.matchValue}&quot;</span>}
                              <span className={`text-[10px] px-1.5 py-0.5 rounded ${getPriorityColor(rule.priority)}/20`}>
                                ⚡ {getPriorityLabel(rule.priority)}
                              </span>
                              {rule.cooldownSeconds > 0 && <span className="text-xs bg-orange-500/10 text-orange-400 px-1.5 py-0.5 rounded-full" title={`تهدئة ${rule.cooldownSeconds}ث`}>⏳</span>}
                              {rule.scheduleStart && <span className="text-xs bg-purple-500/10 text-purple-400 px-1.5 py-0.5 rounded-full" title={`${rule.scheduleStart}-${rule.scheduleEnd}`}>📅</span>}
                              {rule.replyDelay > 0 && <span className="text-xs bg-yellow-500/10 text-yellow-400 px-1.5 py-0.5 rounded-full" title={`تأخير ${rule.replyDelay}ms`}>⏱</span>}
                              {rule.randomResponses && <span className="text-xs bg-pink-500/10 text-pink-400 px-1.5 py-0.5 rounded-full" title="ردود عشوائية">🎲</span>}
                              {rule.targetContacts && <span className="text-xs bg-blue-500/10 text-blue-400 px-1.5 py-0.5 rounded-full" title={`مخصص لـ: ${rule.targetContacts}`}><UserCheck className="w-2.5 h-2.5 inline" /> {rule.targetContacts.split(",").length} جهة</span>}
                              {rule.targetGroups && <span className="text-xs bg-purple-500/10 text-purple-400 px-1.5 py-0.5 rounded-full" title={`مجموعات: ${rule.targetGroups}`}><Users className="w-2.5 h-2.5 inline" /> {rule.targetGroups.split(",").length} مج</span>}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 flex-shrink-0 opacity-70 group-hover:opacity-100 transition-opacity">
                          <span className="text-xs text-muted-foreground px-2 flex items-center gap-1">
                            <BarChart3 className="w-3 h-3" /> {rule.hitCount || 0}
                          </span>
                          <MoreActions items={[
                            { label: "نسخ القاعدة", disabled: !canAdmin || clone.isPending, run: () => clone.mutate(rule.id) },
                            { label: "إعادة تعيين العداد", disabled: !canAdmin || resetHits.isPending, run: () => resetHits.mutate(rule.id) },
                          ]} />
                          <button onClick={() => openEdit(rule)} className="p-1.5 hover:bg-white/10 rounded-lg transition-colors" title="تعديل" disabled={!canAdmin}>
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => handleDeleteRule(rule)} className="p-1.5 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors" title="حذف" disabled={!canAdmin}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => setExpandedRule(expandedRule === rule.id ? null : rule.id)} className="p-1.5 hover:bg-white/10 rounded-lg transition-colors">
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
                            transition={{ duration: 0.2 }}
                            className="border-t border-white/5 bg-black/10"
                          >
                            <div className="p-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                              <div className="flex items-center gap-2">
                                <span className={`w-2 h-2 rounded-full ${getPriorityColor(rule.priority)}`} />
                                <span className="text-muted-foreground">الأولوية:</span> {rule.priority} ({getPriorityLabel(rule.priority)})
                              </div>
                              <div><span className="text-muted-foreground">حساسية الأحرف:</span> {rule.caseSensitive ? "نعم" : "لا"}</div>
                              <div><span className="text-muted-foreground">المجموعات:</span> {rule.applyToGroups ? "✓" : "✗"}</div>
                              <div><span className="text-muted-foreground">الخاص:</span> {rule.applyToPrivate ? "✓" : "✗"}</div>
                              {rule.cooldownSeconds > 0 && <div><span className="text-muted-foreground">تهدئة:</span> {rule.cooldownSeconds} ثانية</div>}
                              {rule.scheduleStart && <div><span className="text-muted-foreground">الجدول:</span> {rule.scheduleStart} - {rule.scheduleEnd}</div>}
                              {rule.scheduleDays && <div><span className="text-muted-foreground">الأيام:</span> {rule.scheduleDays.split(",").map((d: string) => dayLabels[parseInt(d)]).join(", ")}</div>}
                              {rule.replyDelay > 0 && <div><span className="text-muted-foreground">تأخير الرد:</span> {rule.replyDelay}ms</div>}
                              {rule.targetContacts && (
                                <div className="col-span-2">
                                  <div className="text-muted-foreground text-xs flex items-center gap-1 mb-1"><UserCheck className="w-3 h-3" /> نطاق الجهات:</div>
                                  <div className="flex flex-wrap gap-1">
                                    {rule.targetContacts.split(",").map((p: string) => p.trim()).filter(Boolean).map((phone: string) => {
                                      const c = (allContacts as any[]).find((x: any) => x.phone === phone);
                                      return (
                                        <span key={phone} className="text-xs bg-blue-500/15 border border-blue-500/20 text-blue-300 px-2 py-0.5 rounded-full">
                                          {c ? (c.name || phone) : phone}
                                        </span>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}
                              {rule.targetGroups && (
                                <div className="col-span-2">
                                  <div className="text-muted-foreground text-xs flex items-center gap-1 mb-1"><Users className="w-3 h-3" /> نطاق المجموعات:</div>
                                  <div className="flex flex-wrap gap-1">
                                    {rule.targetGroups.split(",").map((g: string) => g.trim()).filter(Boolean).map((gid: string) => (
                                      <span key={gid} className="text-xs bg-purple-500/15 border border-purple-500/20 text-purple-300 px-2 py-0.5 rounded-full font-mono max-w-[200px] truncate">
                                        {gid}
                                      </span>
                                    ))}
                                  </div>
                                </div>
                              )}
                              {rule.messageTypeFilter && <div><span className="text-muted-foreground">نوع الرسالة:</span> {rule.messageTypeFilter}</div>}
                              {rule.createdAt && (
                                <div><span className="text-muted-foreground">تاريخ الإنشاء:</span> {new Date(rule.createdAt).toLocaleDateString("ar-SA")}</div>
                              )}
                              {rule.responseText && (
                                <div className="col-span-full bg-black/20 rounded-lg p-3 mt-1">
                                  <span className="text-muted-foreground text-xs block mb-1">الرد:</span>
                                  <span className="text-green-400/80 text-sm">{rule.responseText.substring(0, 300)}{rule.responseText.length > 300 ? "..." : ""}</span>
                                </div>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </>
                  ) : (
                    /* ── GRID VIEW ── */
                    <div className="p-4 pr-3 flex flex-col h-full">
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex items-center gap-2">
                          {showBulkActions && (
                            <button onClick={() => toggleSelectRule(rule.id)} className="flex-shrink-0">
                              {selectedRules.has(rule.id)
                                ? <CheckSquare className="w-4 h-4 text-primary" />
                                : <Square className="w-4 h-4 text-muted-foreground" />
                              }
                            </button>
                          )}
                          <ToggleSwitch
                            checked={rule.isActive}
                            onChange={() => handleQuickToggle(rule)}
                            disabled={update.isPending}
                          />
                        </div>
                        <div className="flex items-center gap-0.5">
                          <button onClick={() => clone.mutate(rule.id)} className="p-1 hover:bg-white/10 rounded transition-colors" disabled={!canAdmin}>
                            <Copy className="w-3 h-3" />
                          </button>
                          <button onClick={() => openEdit(rule)} className="p-1 hover:bg-white/10 rounded transition-colors" disabled={!canAdmin}>
                            <Edit className="w-3 h-3" />
                          </button>
                          <button onClick={() => handleDeleteRule(rule)} className="p-1 hover:bg-red-500/20 text-red-400 rounded transition-colors" disabled={!canAdmin}>
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <h4 className="font-medium text-sm truncate mb-1">{rule.name}</h4>

                      <div className="flex flex-wrap gap-1 mb-2">
                        <span className={`text-[10px] px-1.5 py-0.5 rounded-full border ${actionColorMap[rule.action] || "bg-white/10"}`}>
                          {actions.find(a => a.value === rule.action)?.icon} {actions.find(a => a.value === rule.action)?.label}
                        </span>
                        <span className="text-[10px] bg-white/10 px-1.5 py-0.5 rounded-full">{matchTypes.find(m => m.value === rule.matchType)?.label}</span>
                        {rule.platform && <span className="text-[10px] bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded-full">{rule.platform}</span>}
                      </div>

                      {!autoMatchTypes.includes(rule.matchType) && (
                        <p className="text-xs text-muted-foreground truncate mb-2">&quot;{rule.matchValue}&quot;</p>
                      )}

                      <div className="mt-auto flex items-center justify-between text-[10px] text-muted-foreground pt-2 border-t border-white/5">
                        <span className="flex items-center gap-1">
                          <BarChart3 className="w-3 h-3" /> {rule.hitCount || 0} مطابقة
                        </span>
                        <span className={`px-1.5 py-0.5 rounded ${getPriorityColor(rule.priority)}/15`}>
                          {getPriorityLabel(rule.priority)}
                        </span>
                      </div>
                    </div>
                  )}
                </motion.div>
              ))}
            </div>
          </>
        )}

        {/* ═══════════════════════════════════════════ */}
        {/* MODAL */}
        {/* ═══════════════════════════════════════════ */}
        <AnimatePresence>
          {showModal && (
            <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4" onClick={e => { if (e.target === e.currentTarget) void closeDraft(); }}>
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                transition={{ duration: 0.15 }}
                className="bg-card border border-white/10 rounded-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl"
              >
                <div className="p-4 border-b border-white/10 flex items-center justify-between sticky top-0 bg-card z-10 rounded-t-2xl">
                  <h3 className="font-semibold flex items-center gap-2">
                    {editing ? <Edit className="w-4 h-4 text-primary" /> : <Plus className="w-4 h-4 text-primary" />}
                    {editing ? "تعديل القاعدة" : "قاعدة جديدة"}
                  </h3>
                  <button onClick={() => void closeDraft()} className="p-1 hover:bg-white/10 rounded-lg transition-colors">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <form onSubmit={handleSubmit} className="p-4 space-y-4">
                  <div>
                    <label className="text-sm font-medium">اسم القاعدة</label>
                    <input value={form.name} onChange={e => setForm({...form, name: e.target.value})} required className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all" placeholder="مثال: رد على استفسار السعر" />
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
                      <input value={form.matchValue} onChange={e => setForm({...form, matchValue: e.target.value})} required className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all" placeholder="مثال: سعر, كم السعر, price" />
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
                        <button
                          type="button"
                          onClick={() => setShowPreview(!showPreview)}
                          className={`mr-auto text-xs flex items-center gap-1 transition-colors ${showPreview ? "text-primary" : "text-muted-foreground hover:text-foreground"}`}
                        >
                          <Eye className="w-3 h-3" />
                          معاينة
                        </button>
                      </label>
                      <textarea
                        value={form.responseText || ""}
                        onChange={e => setForm({...form, responseText: e.target.value})}
                        rows={4}
                        className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all"
                        placeholder={form.randomResponses
                          ? "مرحباً {{name}}! كيف يمكنني مساعدتك؟ ||| أهلاً وسهلاً! كيف أقدر أساعدك؟ ||| حياك الله! تفضل بطلبك"
                          : "مرحباً {{name}}! السعر هو..."
                        }
                      />
                      {/* Response Preview */}
                      <AnimatePresence>
                        {showPreview && form.responseText && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }}
                            animate={{ height: "auto", opacity: 1 }}
                            exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="mt-2 bg-emerald-500/5 border border-emerald-500/15 rounded-lg p-3">
                              <p className="text-[10px] text-emerald-400 mb-1.5 font-medium flex items-center gap-1">
                                <Eye className="w-3 h-3" /> معاينة الرد (بيانات تجريبية)
                              </p>
                              {form.randomResponses ? (
                                <div className="space-y-2">
                                  {form.responseText.split("|||").map((part: string, i: number) => (
                                    <div key={i} className="text-sm text-foreground/80 bg-black/20 rounded px-2 py-1.5">
                                      <span className="text-[10px] text-muted-foreground">رد {i + 1}:</span>
                                      <p className="mt-0.5">{previewResponse(part.trim())}</p>
                                    </div>
                                  ))}
                                </div>
                              ) : (
                                <p className="text-sm text-foreground/80">{previewResponse(form.responseText)}</p>
                              )}
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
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
                      <input type="number" min={0} max={999} value={form.priority} onChange={e => setForm({...form, priority: Number(e.target.value)})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary/30 focus:border-primary/50 transition-all" />
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        <span className={`inline-block w-1.5 h-1.5 rounded-full ${getPriorityColor(form.priority)} ml-1`} />
                        {getPriorityLabel(form.priority)}
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium">المنصة</label>
                      <select value={form.platform || ""} onChange={e => setForm({...form, platform: e.target.value || null})} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                        {platforms.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                      </select>
                    </div>
                    <label className="flex items-center gap-2 mt-6 cursor-pointer">
                      <input type="checkbox" checked={form.applyToGroups} onChange={e => setForm({...form, applyToGroups: e.target.checked})} />
                      <span className="text-sm">المجموعات</span>
                    </label>
                    <label className="flex items-center gap-2 mt-6 cursor-pointer">
                      <input type="checkbox" checked={form.applyToPrivate} onChange={e => setForm({...form, applyToPrivate: e.target.checked})} />
                      <span className="text-sm">الخاص</span>
                    </label>
                  </div>

                  <div className="flex gap-6">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input type="checkbox" checked={form.isActive} onChange={e => setForm({...form, isActive: e.target.checked})} />
                      <span className="text-sm">تفعيل القاعدة</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer">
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
                          <input type="number" min={0} max={86400} value={form.cooldownSeconds} onChange={e => setForm({...form, cooldownSeconds: Number(e.target.value)})} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary/30 transition-all" placeholder="0 = بدون تهدئة" />
                          <div className="flex gap-2">
                            {[0, 30, 60, 300, 600, 3600].map(s => (
                              <button type="button" key={s} onClick={() => setForm({...form, cooldownSeconds: s})}
                                className={`text-xs px-2 py-1 rounded transition-colors ${form.cooldownSeconds === s ? "bg-orange-500/30 text-orange-400" : "bg-white/5 hover:bg-white/10"}`}>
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
                              <input type="time" value={form.scheduleStart || ""} onChange={e => setForm({...form, scheduleStart: e.target.value || null})} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary/30 transition-all" />
                            </div>
                            <div>
                              <label className="text-xs text-muted-foreground">إلى</label>
                              <input type="time" value={form.scheduleEnd || ""} onChange={e => setForm({...form, scheduleEnd: e.target.value || null})} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary/30 transition-all" />
                            </div>
                          </div>
                          <div>
                            <label className="text-xs text-muted-foreground">أيام الأسبوع</label>
                            <div className="flex gap-1 mt-1">
                              {dayLabels.map((d, i) => (
                                <button type="button" key={i} onClick={() => toggleDay(i)}
                                  className={`text-xs px-2 py-1.5 rounded flex-1 transition-colors ${selectedDays.includes(i) ? "bg-purple-500/30 text-purple-400" : "bg-white/5 hover:bg-white/10"}`}>
                                  {d}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>

                        <div>
                          <label className="text-sm font-medium flex items-center gap-2"><Timer className="w-4 h-4 text-yellow-400" /> تأخير الرد (ميلي ثانية)</label>
                          <p className="text-xs text-muted-foreground mb-1">تأخير خاص بهذه القاعدة — يتجاوز المهلة العامة (0 = استخدام المهلة العامة)</p>
                          <input type="number" min={0} max={30000} step={500} value={form.replyDelay} onChange={e => setForm({...form, replyDelay: Number(e.target.value)})} className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 focus:ring-2 focus:ring-primary/30 transition-all" />
                        </div>

                        {/* ─── Scope / Targeting Section ─── */}
                        <div className="bg-blue-500/5 border border-blue-500/10 rounded-xl p-4 space-y-4">
                          <div className="flex items-center gap-2">
                            <Target className="w-4 h-4 text-blue-400" />
                            <span className="text-sm font-semibold">نطاق تطبيق القاعدة</span>
                          </div>
                          <p className="text-xs text-muted-foreground -mt-2">حدد أين تُطبَّق هذه القاعدة — على الجميع أم على محادثات/مجموعات بعينها</p>

                          {/* Scope mode radio */}
                          <div className="grid grid-cols-3 gap-2">
                            {[
                              { mode: "all",      icon: <Globe className="w-4 h-4" />,     label: "الجميع",          desc: "كل المحادثات" },
                              { mode: "contacts", icon: <UserCheck className="w-4 h-4" />, label: "جهات محددة",      desc: "أرقام بعينها" },
                              { mode: "groups",   icon: <Users className="w-4 h-4" />,    label: "مجموعات محددة",   desc: "مجموعات بعينها" },
                            ].map(({ mode, icon, label, desc }) => (
                              <button
                                key={mode}
                                type="button"
                                onClick={() => setScopeMode(mode as any)}
                                className={`flex flex-col items-center gap-1 p-2.5 rounded-lg border text-center transition-all ${
                                  scopeMode === mode
                                    ? "bg-blue-500/20 border-blue-500/40 text-blue-400"
                                    : "bg-white/5 border-white/10 hover:bg-white/10 text-muted-foreground"
                                }`}
                              >
                                {icon}
                                <span className="text-xs font-medium">{label}</span>
                                <span className="text-[10px] opacity-70">{desc}</span>
                              </button>
                            ))}
                          </div>

                          {/* Contact Picker */}
                          {scopeMode === "contacts" && (
                            <div className="space-y-2">
                              <label className="text-xs font-medium text-blue-300 flex items-center gap-1.5"><UserCheck className="w-3 h-3" /> جهات الاتصال المستهدفة</label>

                              {/* Selected chips */}
                              {selectedContactPhones.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {selectedContactPhones.map(phone => {
                                    const contact = (allContacts as any[]).find((c: any) => c.phone === phone);
                                    return (
                                      <span key={phone} className="flex items-center gap-1 bg-blue-500/15 border border-blue-500/30 text-blue-300 text-xs px-2 py-1 rounded-full">
                                        <span>{contact ? (contact.name || phone) : phone}</span>
                                        <button type="button" onClick={() => removeContact(phone)} className="hover:text-red-400 transition-colors ml-0.5">
                                          <X className="w-3 h-3" />
                                        </button>
                                      </span>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Search input */}
                              <div className="relative" ref={contactPickerRef}>
                                <div className="flex items-center gap-2 bg-black/30 border border-white/10 rounded-lg px-3 py-2 focus-within:border-blue-500/40 focus-within:ring-1 focus-within:ring-blue-500/20 transition-all">
                                  <Search className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                                  <input
                                    value={contactSearch}
                                    onChange={e => { setContactSearch(e.target.value); setShowContactPicker(true); }}
                                    onFocus={() => setShowContactPicker(true)}
                                    placeholder="ابحث بالاسم أو الرقم..."
                                    className="flex-1 bg-transparent outline-none text-sm placeholder:text-muted-foreground/50"
                                  />
                                </div>

                                {/* Dropdown */}
                                {showContactPicker && (
                                  <div className="absolute z-50 mt-1 w-full bg-card border border-white/10 rounded-lg shadow-xl overflow-hidden">
                                    {filteredContactSuggestions.length > 0 ? (
                                      filteredContactSuggestions.map((c: any) => (
                                        <button
                                          key={c.phone}
                                          type="button"
                                          onClick={() => { addContact(c.phone); setShowContactPicker(false); }}
                                          disabled={selectedContactPhones.includes(c.phone)}
                                          className={`w-full flex items-center gap-3 px-3 py-2.5 hover:bg-white/5 transition-colors text-left ${
                                            selectedContactPhones.includes(c.phone) ? "opacity-40 cursor-not-allowed" : ""
                                          }`}
                                        >
                                          <div className="w-7 h-7 rounded-full bg-blue-500/20 flex items-center justify-center text-xs font-bold text-blue-400 shrink-0">
                                            {(c.name || c.phone)?.[0]?.toUpperCase()}
                                          </div>
                                          <div className="flex-1 min-w-0">
                                            <p className="text-sm font-medium truncate">{c.name || "بدون اسم"}</p>
                                            <p className="text-xs text-muted-foreground">{c.phone}</p>
                                          </div>
                                          {selectedContactPhones.includes(c.phone) && <UserCheck className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
                                        </button>
                                      ))
                                    ) : (
                                      <div className="px-4 py-3 text-sm text-muted-foreground text-center">لا توجد نتائج</div>
                                    )}
                                    {/* Add raw phone option */}
                                    {contactSearch.match(/^\d+$/) && !selectedContactPhones.includes(contactSearch) && (
                                      <button
                                        type="button"
                                        onClick={() => { addContact(contactSearch); setShowContactPicker(false); }}
                                        className="w-full flex items-center gap-3 px-3 py-2.5 hover:bg-white/5 transition-colors text-left border-t border-white/5"
                                      >
                                        <Plus className="w-4 h-4 text-green-400" />
                                        <span className="text-sm text-green-400">إضافة الرقم: {contactSearch}</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Groups input */}
                          {scopeMode === "groups" && (
                            <div className="space-y-2">
                              <label className="text-xs font-medium text-purple-300 flex items-center gap-1.5"><Users className="w-3 h-3" /> معرّفات المجموعات (Group IDs)</label>
                              {/* Group chips */}
                              {(form.targetGroups || "").split(",").map(s => s.trim()).filter(Boolean).length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                  {(form.targetGroups || "").split(",").map(s => s.trim()).filter(Boolean).map(gid => (
                                    <span key={gid} className="flex items-center gap-1 bg-purple-500/15 border border-purple-500/30 text-purple-300 text-xs px-2 py-1 rounded-full font-mono">
                                      <Hash className="w-2.5 h-2.5" />
                                      <span className="max-w-[120px] truncate">{gid}</span>
                                      <button type="button" onClick={() => {
                                        const updated = (form.targetGroups || "").split(",").map(s => s.trim()).filter(g => g !== gid);
                                        setForm(f => ({ ...f, targetGroups: updated.length > 0 ? updated.join(", ") : null }));
                                      }} className="hover:text-red-400 transition-colors">
                                        <X className="w-3 h-3" />
                                      </button>
                                    </span>
                                  ))}
                                </div>
                              )}
                              <input
                                value={form.targetGroups || ""}
                                onChange={e => setForm({...form, targetGroups: e.target.value || null})}
                                className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500/30 focus:border-purple-500/40 transition-all text-sm font-mono"
                                placeholder="120363123456789@g.us, 120363987654321@g.us"
                              />
                              <p className="text-[10px] text-muted-foreground">يمكن الحصول على معرّف المجموعة من لوحة المحادثات</p>
                            </div>
                          )}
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
                                <label key={t} className={`flex items-center gap-1 text-xs px-2 py-1.5 rounded cursor-pointer transition-colors ${isChecked ? "bg-primary/20 text-primary" : "bg-white/5 hover:bg-white/10"}`}>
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

                  <button type="submit" disabled={create.isPending || update.isPending} className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg hover:bg-primary/90 font-medium transition-colors shadow-lg shadow-primary/20">
                    {create.isPending || update.isPending ? "جاري الحفظ..." : editing ? "تحديث القاعدة" : "إنشاء القاعدة"}
                  </button>
                </form>
              </motion.div>
            </div>
          )}
        </AnimatePresence>

        {/* ─── Confirm Dialog ─── */}
        <ConfirmDialog
          open={confirmDialog.open}
          title={confirmDialog.title}
          message={confirmDialog.message}
          variant={confirmDialog.variant}
          confirmText={confirmDialog.confirmText}
          onConfirm={confirmDialog.onConfirm}
          onCancel={() => setConfirmDialog(prev => ({ ...prev, open: false }))}
        />
      </div>
    </Layout>
  );
}