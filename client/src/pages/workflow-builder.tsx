/**
 * بناء العمليات - تجربة مبسّطة
 * قوالب جاهزة + جلسات ثابتة + موافقة بأزرار تيليجرام
 */

import { useState, useCallback, useMemo, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Layout } from "@/components/layout";
import {
  useWorkflows, useWorkflowMutations, useWorkflowSessions, useWorkflowSessionMutations,
  useProducts, useProductMutations,
  useOrders, useOrderStats, useOrderMutations,
} from "@/hooks/use-api";
import { useToast } from "@/hooks/use-toast";
import { WORKFLOW_TEMPLATES, type WorkflowTemplate } from "@shared/workflow-templates";
import {
  Workflow, Plus, Trash2, Play, MessageSquare, X,
  Clock, Image, Bell, CheckCircle, Loader2, AlertCircle,
  Save, Power, PowerOff, CreditCard, UserCheck, GitBranch, Pause,
  Variable, Edit, Search, ArrowRight, Check, XCircle,
  ShoppingCart, Package, Users, Layers, ChevronDown, ChevronUp,
  Target, ClipboardList, Share2, ArrowUp, ArrowDown, Sparkles, StopCircle,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

// ========================
// أنواع الخطوات المتاحة - مصنفة
// ========================
type StepType =
  | "send_message" | "send_image" | "wait_for_reply"
  | "collect_input" | "condition" | "admin_approval"
  | "send_payment" | "set_variable" | "delay"
  | "telegram_alert" | "api_call" | "goto_step"
  | "list_products" | "create_order" | "end_flow";

interface StepMeta {
  label: string;
  icon: any;
  color: string;
  bg: string;
  hint: string;
  category: "basic" | "logic" | "advanced";
}

const STEPS: Record<StepType, StepMeta> = {
  send_message:    { label: "إرسال رسالة",      icon: MessageSquare, color: "text-green-400",   bg: "bg-green-500/15 border-green-500/30",  hint: "أرسل رسالة نصية للعميل", category: "basic" },
  send_image:      { label: "إرسال صورة",       icon: Image,         color: "text-blue-400",    bg: "bg-blue-500/15 border-blue-500/30",    hint: "أرسل صورة مع تعليق",     category: "basic" },
  collect_input:   { label: "اسأل العميل",       icon: ClipboardList, color: "text-teal-400",    bg: "bg-teal-500/15 border-teal-500/30",    hint: "اسأل + خيارات + حفظ الرد", category: "basic" },
  wait_for_reply:  { label: "انتظر الرد",        icon: Pause,         color: "text-amber-400",   bg: "bg-amber-500/15 border-amber-500/30",  hint: "انتظر رد العميل",        category: "basic" },
  list_products:   { label: "عرض المنتجات",      icon: Package,       color: "text-sky-400",     bg: "bg-sky-500/15 border-sky-500/30",      hint: "يربط تلقائياً بالسؤال التالي", category: "basic" },
  create_order:    { label: "إنشاء طلب",         icon: ShoppingCart,  color: "text-lime-400",    bg: "bg-lime-500/15 border-lime-500/30",    hint: "أنشئ طلب من الجلسة",     category: "basic" },
  send_payment:    { label: "طلب دفع",          icon: CreditCard,    color: "text-emerald-400", bg: "bg-emerald-500/15 border-emerald-500/30", hint: "أرسل تفاصيل الدفع",   category: "basic" },
  admin_approval:  { label: "موافقة المدير",     icon: UserCheck,     color: "text-orange-400",  bg: "bg-orange-500/15 border-orange-500/30", hint: "أزرار موافقة/رفض في تيليجرام", category: "logic" },
  condition:       { label: "شرط",              icon: GitBranch,     color: "text-violet-400",  bg: "bg-violet-500/15 border-violet-500/30", hint: "تفرع حسب اختيار/موافقة", category: "logic" },
  end_flow:        { label: "إنهاء العملية",     icon: StopCircle,    color: "text-rose-400",    bg: "bg-rose-500/15 border-rose-500/30",    hint: "أرسل رسالة واختم الجلسة", category: "logic" },
  telegram_alert:  { label: "تنبيه تيليجرام",    icon: Bell,          color: "text-purple-400",  bg: "bg-purple-500/15 border-purple-500/30", hint: "أرسل تنبيه عبر تيليجرام", category: "logic" },
  delay:           { label: "انتظار",           icon: Clock,         color: "text-yellow-400",  bg: "bg-yellow-500/15 border-yellow-500/30", hint: "انتظر فترة زمنية",       category: "advanced" },
  set_variable:    { label: "تعيين متغير",       icon: Variable,      color: "text-pink-400",    bg: "bg-pink-500/15 border-pink-500/30",    hint: "احفظ قيمة في متغير",     category: "advanced" },
  goto_step:       { label: "انتقل لخطوة",       icon: ArrowRight,    color: "text-gray-400",    bg: "bg-gray-500/15 border-gray-500/30",    hint: "اقفز لخطوة أخرى",        category: "advanced" },
  api_call:        { label: "طلب API",          icon: Share2,        color: "text-cyan-400",    bg: "bg-cyan-500/15 border-cyan-500/30",    hint: "استدعاء API خارجي",      category: "advanced" },
};

const STEP_CATEGORIES = [
  { key: "basic", label: "أساسي" },
  { key: "logic", label: "منطق" },
  { key: "advanced", label: "متقدم" },
];

// ========================
// حقول المتغيرات المساعدة
// ========================
const VAR_HINT = "💡 متغيرات: {{_name}} اسم العميل، {{_phone}} الهاتف";

// أنماط CSS مشتركة
const INPUT = "w-full bg-gray-900/60 border border-gray-600/60 rounded-xl px-4 py-2.5 text-white text-sm placeholder:text-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all";
const LABEL = "block text-xs font-semibold text-gray-400 mb-1";
const BTN_PRIMARY = "flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50";
const BTN_GHOST = "px-4 py-2.5 bg-gray-700/60 hover:bg-gray-600 text-white rounded-xl text-sm transition-colors";

// ========================
// المكوّن الرئيسي
// ========================
export default function WorkflowBuilder() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  // ---- التاب النشط ----
  const [tab, setTab] = useState<"workflows" | "products" | "orders" | "sessions">("workflows");

  // ---- حالة العمليات ----
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [creating, setCreating] = useState(false);
  const [createMode, setCreateMode] = useState<"blank" | "templates">("templates");
  const [editingName, setEditingName] = useState(false);
  const [newName, setNewName] = useState("");
  const [newKeywords, setNewKeywords] = useState("");
  const [newMatchType, setNewMatchType] = useState<"contains" | "exact" | "starts_with">("contains");
  const [expandedStep, setExpandedStep] = useState<number | null>(null);
  const [addingStep, setAddingStep] = useState(false);
  const [wfSearch, setWfSearch] = useState("");
  const [creatingFromTemplate, setCreatingFromTemplate] = useState(false);

  // ---- حالة المنتجات ----
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [productForm, setProductForm] = useState({ name: "", description: "", price: "", category: "", imageUrl: "", isActive: true });

  // ---- حالة الطلبات ----
  const [orderFilter, setOrderFilter] = useState("");
  const [orderSearch, setOrderSearch] = useState("");

  // ---- تأكيد الحذف ----
  const [deleting, setDeleting] = useState<{ type: string; id: number; name: string } | null>(null);

  // ---- بيانات API ----
  const { data: workflows = [], isLoading: loadingWF } = useWorkflows();
  const wfMut = useWorkflowMutations();
  // Sessions: all (not filtered by selected workflow) for ops clarity
  const { data: sessions = [] } = useWorkflowSessions();
  const sessionMut = useWorkflowSessionMutations();
  const { data: products = [], isLoading: loadingProducts } = useProducts();
  const prodMut = useProductMutations();
  const { data: orders = [], isLoading: loadingOrders } = useOrders(orderFilter ? { status: orderFilter } : undefined);
  const orderStats = useOrderStats();
  const orderMut = useOrderMutations();

  const selected = useMemo(() => workflows.find((w: any) => w.id === selectedId), [workflows, selectedId]);

  const sortedSteps = useMemo(() => {
    return [...(selected?.steps || [])].sort((a: any, b: any) => (a.stepOrder ?? 0) - (b.stepOrder ?? 0));
  }, [selected]);

  const filteredWorkflows = useMemo(() => {
    const q = wfSearch.trim().toLowerCase();
    if (!q) return workflows;
    return workflows.filter((wf: any) => {
      const name = String(wf.name || "").toLowerCase();
      let keywords = "";
      try {
        const c = JSON.parse(wf.triggerConfig || "{}");
        keywords = (Array.isArray(c.keywords) ? c.keywords : []).join(" ").toLowerCase();
      } catch { /* ignore */ }
      return name.includes(q) || keywords.includes(q);
    });
  }, [workflows, wfSearch]);

  const liveSessionCount = useMemo(
    () => sessions.filter((s: any) => ["active", "waiting_reply", "waiting_approval"].includes(s.status)).length,
    [sessions]
  );

  // Normalize legacy 0-based stepOrder → 1-based when opening a workflow
  useEffect(() => {
    if (!selected?.id || !sortedSteps.length) return;
    const min = Math.min(...sortedSteps.map((s: any) => s.stepOrder ?? 0));
    if (min >= 1) return;
    const wfId = selected.id;
    const snapshot = sortedSteps.map((s: any) => s.id);
    let cancelled = false;
    (async () => {
      try {
        await Promise.all(snapshot.map((id, i) =>
          fetch(`/api/workflows/${wfId}/steps/${id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({ stepOrder: i + 1 }),
          })
        ));
        if (!cancelled) queryClient.invalidateQueries({ queryKey: ["workflows"] });
      } catch (e) {
        console.error("Failed to renumber steps", e);
      }
    })();
    return () => { cancelled = true; };
    // Only re-run when workflow id or step count/order signature changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected?.id, sortedSteps.map((s: any) => `${s.id}:${s.stepOrder}`).join(",")]);

  // ========================
  // إجراءات العمليات
  // ========================
  const createWorkflow = useCallback(() => {
    if (!newName.trim()) return;
    const keywords = newKeywords.split(",").map(k => k.trim()).filter(Boolean);
    wfMut.create.mutate({
      name: newName.trim(),
      trigger: "keyword",
      triggerConfig: JSON.stringify({ keywords, matchType: newMatchType }),
    }, {
      onSuccess: (data: any) => {
        setCreating(false);
        setCreateMode("templates");
        setNewName("");
        setNewKeywords("");
        setNewMatchType("contains");
        if (data?.id) setSelectedId(data.id);
        toast({
          title: "تم إنشاء العملية",
          description: "العملية غير مفعّلة — اضغط زر التشغيل لتفعيلها.",
        });
      }
    });
  }, [newName, newKeywords, newMatchType, wfMut.create, toast]);

  const createFromTemplate = useCallback((tpl: WorkflowTemplate) => {
    setCreatingFromTemplate(true);
    wfMut.create.mutate({
      name: tpl.name,
      description: tpl.description,
      trigger: "keyword",
      triggerConfig: JSON.stringify({ keywords: tpl.keywords, matchType: tpl.matchType }),
      steps: tpl.steps.map((s) => ({
        stepOrder: s.stepOrder,
        type: s.type,
        label: s.label,
        config: s.config,
        enabled: true,
      })),
    }, {
      onSuccess: (data: any) => {
        setCreating(false);
        setCreateMode("templates");
        setCreatingFromTemplate(false);
        if (data?.id) setSelectedId(data.id);
        toast({
          title: `تم إنشاء «${tpl.name}»`,
          description: "راجع الخطوات ثم فعّل العملية. العميل يقدر يكتب «إلغاء» للخروج.",
        });
      },
      onError: (e: any) => {
        setCreatingFromTemplate(false);
        toast({ title: "فشل إنشاء القالب", description: e.message, variant: "destructive" });
      },
    });
  }, [wfMut.create, toast]);

  const deleteWorkflow = useCallback((id: number) => {
    wfMut.remove.mutate(id, {
      onSuccess: () => {
        if (selectedId === id) setSelectedId(null);
        setDeleting(null);
      }
    });
  }, [selectedId, wfMut.remove]);

  const updateWorkflowName = useCallback(() => {
    if (!selectedId || !newName.trim()) return;
    const keywords = newKeywords.split(",").map(k => k.trim()).filter(Boolean);
    wfMut.update.mutate({
      id: selectedId,
      data: {
        name: newName.trim(),
        triggerConfig: JSON.stringify({ keywords, matchType: newMatchType }),
      }
    }, { onSuccess: () => setEditingName(false) });
  }, [selectedId, newName, newKeywords, newMatchType, wfMut.update]);

  // ========================
  // إجراءات الخطوات
  // ========================
  const saveStep = useCallback((stepType: StepType, config: any, label: string, stepId?: number) => {
    if (!selectedId) return;
    const url = stepId
      ? `/api/workflows/${selectedId}/steps/${stepId}`
      : `/api/workflows/${selectedId}/steps`;
    const method = stepId ? "PATCH" : "POST";

    // Normalize set_variable value field
    const normalized = { ...config };
    if (stepType === "set_variable") {
      const val = normalized.variableValue ?? normalized.message ?? "";
      normalized.variableValue = val;
      normalized.message = val;
    }

    fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        workflowId: selectedId,
        type: stepType,
        label: label || STEPS[stepType]?.label || stepType,
        config: JSON.stringify(normalized),
        enabled: true,
      }),
    }).then(async (res) => {
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.message || "فشل حفظ الخطوة");
      }
      queryClient.invalidateQueries({ queryKey: ["workflows"] });
      setAddingStep(false);
      toast({ title: "تم حفظ الخطوة ✓" });
    }).catch((e) => {
      console.error(e);
      toast({ title: "فشل حفظ الخطوة", description: e.message, variant: "destructive" });
    });
  }, [selectedId, queryClient, toast]);

  const deleteStep = useCallback((stepId: number) => {
    if (!selectedId) return;
    fetch(`/api/workflows/${selectedId}/steps/${stepId}`, {
      method: "DELETE",
      credentials: "include",
    }).then(async (res) => {
      if (!res.ok) throw new Error("فشل حذف الخطوة");
      queryClient.invalidateQueries({ queryKey: ["workflows"] });
      setDeleting(null);
    }).catch((e) => {
      toast({ title: "فشل حذف الخطوة", description: e.message, variant: "destructive" });
    });
  }, [selectedId, queryClient, toast]);

  const moveStep = useCallback(async (stepId: number, direction: "up" | "down") => {
    if (!selectedId || !sortedSteps.length) return;
    const idx = sortedSteps.findIndex((s: any) => s.id === stepId);
    if (idx < 0) return;
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= sortedSteps.length) return;
    const a = sortedSteps[idx];
    const b = sortedSteps[swapIdx];
    const orderA = a.stepOrder ?? idx + 1;
    const orderB = b.stepOrder ?? swapIdx + 1;
    try {
      await Promise.all([
        fetch(`/api/workflows/${selectedId}/steps/${a.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ stepOrder: orderB }),
        }),
        fetch(`/api/workflows/${selectedId}/steps/${b.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({ stepOrder: orderA }),
        }),
      ]);
      queryClient.invalidateQueries({ queryKey: ["workflows"] });
    } catch (e: any) {
      toast({ title: "فشل إعادة الترتيب", description: e.message, variant: "destructive" });
    }
  }, [selectedId, sortedSteps, queryClient, toast]);

  const toggleStepEnabled = useCallback(async (stepId: number, enabled: boolean) => {
    if (!selectedId) return;
    try {
      const res = await fetch(`/api/workflows/${selectedId}/steps/${stepId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ enabled }),
      });
      if (!res.ok) throw new Error("فشل التحديث");
      queryClient.invalidateQueries({ queryKey: ["workflows"] });
    } catch (e: any) {
      toast({ title: "فشل تحديث الخطوة", description: e.message, variant: "destructive" });
    }
  }, [selectedId, queryClient, toast]);

  // ========================
  // Helper: حالة الطلب
  // ========================
  const statusBadge = (status: string) => {
    const m: Record<string, [string, string]> = {
      active: ["نشط", "bg-green-500/20 text-green-400"],
      inactive: ["غير نشط", "bg-gray-500/20 text-gray-400"],
      waiting_reply: ["انتظار رد", "bg-amber-500/20 text-amber-400"],
      waiting_approval: ["انتظار موافقة", "bg-orange-500/20 text-orange-400"],
      completed: ["مكتمل", "bg-blue-500/20 text-blue-400"],
      cancelled: ["ملغي", "bg-red-500/20 text-red-400"],
      expired: ["منتهي", "bg-gray-500/20 text-gray-400"],
      pending: ["قيد الانتظار", "bg-yellow-500/20 text-yellow-400"],
      admin_review: ["مراجعة المدير", "bg-orange-500/20 text-orange-400"],
      approved: ["موافق", "bg-green-500/20 text-green-400"],
      rejected: ["مرفوض", "bg-red-500/20 text-red-400"],
      payment_received: ["تم الدفع", "bg-emerald-500/20 text-emerald-400"],
    };
    const [label, cls] = m[status] || [status, "bg-gray-500/20 text-gray-400"];
    return <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${cls}`}>{label}</span>;
  };

  // ================================================================
  //  تاب العمليات
  // ================================================================
  const WorkflowsTab = () => (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* ======== القائمة الجانبية ======== */}
      <div className="lg:col-span-4 xl:col-span-3 space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-white">العمليات</h3>
            <p className="text-[10px] text-gray-500 mt-0.5">{workflows.length} عملية · {liveSessionCount} جلسة حية</p>
          </div>
          <button onClick={() => { setCreating(true); setCreateMode("templates"); setNewName(""); setNewKeywords(""); }} className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium transition-colors">
            <Plus className="w-3.5 h-3.5" /> جديد
          </button>
        </div>

        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-gray-500" />
          <input
            value={wfSearch}
            onChange={e => setWfSearch(e.target.value)}
            className={`${INPUT} pr-9`}
            placeholder="بحث بالاسم أو الكلمة المفتاحية..."
          />
        </div>

        {/* نموذج إنشاء: قوالب أو فارغ */}
        <AnimatePresence>
          {creating && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
              <div className="bg-gray-800/60 rounded-xl border border-blue-500/30 p-4 space-y-3">
                <div className="flex gap-1 bg-gray-900/50 rounded-lg p-1">
                  <button
                    onClick={() => setCreateMode("templates")}
                    className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-medium transition-colors ${createMode === "templates" ? "bg-blue-600 text-white" : "text-gray-400 hover:text-white"}`}
                  >
                    <Sparkles className="w-3 h-3" /> قالب جاهز
                  </button>
                  <button
                    onClick={() => setCreateMode("blank")}
                    className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-md text-[11px] font-medium transition-colors ${createMode === "blank" ? "bg-blue-600 text-white" : "text-gray-400 hover:text-white"}`}
                  >
                    <Plus className="w-3 h-3" /> من الصفر
                  </button>
                </div>

                {createMode === "templates" ? (
                  <div className="space-y-2 max-h-80 overflow-y-auto">
                    <p className="text-[11px] text-gray-400">اختر قالب — ينبني المسار كامل بضغطة:</p>
                    {WORKFLOW_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl.id}
                        disabled={creatingFromTemplate || wfMut.create.isPending}
                        onClick={() => createFromTemplate(tpl)}
                        className="w-full text-right p-3 rounded-xl border border-gray-700/50 bg-gray-900/40 hover:border-blue-500/40 hover:bg-blue-500/5 transition-all disabled:opacity-50"
                      >
                        <div className="flex items-start gap-2">
                          <span className="text-lg leading-none">{tpl.icon}</span>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-white">{tpl.name}</p>
                            <p className="text-[11px] text-gray-400 mt-0.5 leading-relaxed">{tpl.description}</p>
                            <p className="text-[10px] text-blue-300/80 mt-1.5">كلمات: {tpl.keywords.join("، ")} · {tpl.steps.length} خطوة</p>
                          </div>
                        </div>
                      </button>
                    ))}
                    {(creatingFromTemplate || wfMut.create.isPending) && (
                      <div className="flex items-center justify-center gap-2 text-xs text-blue-300 py-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" /> جاري إنشاء العملية...
                      </div>
                    )}
                  </div>
                ) : (
                  <>
                    <input value={newName} onChange={e => setNewName(e.target.value)} className={INPUT} placeholder="اسم العملية — مثال: طلب أداة" autoFocus />
                    <div>
                      <input value={newKeywords} onChange={e => setNewKeywords(e.target.value)} className={INPUT} placeholder="الكلمة المفتاحية — مثال: طلب, أداة" />
                      <p className="text-[10px] text-gray-500 mt-1">عند إرسال هذه الكلمة تبدأ العملية تلقائياً — افصل بفاصلة لأكثر من كلمة</p>
                    </div>
                    <div>
                      <label className={LABEL}>نوع المطابقة</label>
                      <select value={newMatchType} onChange={e => setNewMatchType(e.target.value as any)} className={INPUT}>
                        <option value="contains">يحتوي</option>
                        <option value="exact">مطابقة تامة</option>
                        <option value="starts_with">يبدأ بـ</option>
                      </select>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={createWorkflow} disabled={!newName.trim() || wfMut.create.isPending} className={`flex-1 ${BTN_PRIMARY}`}>
                        {wfMut.create.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                        إنشاء
                      </button>
                    </div>
                  </>
                )}
                <button onClick={() => setCreating(false)} className={`${BTN_GHOST} w-full text-center`}>إغلاق</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* قائمة العمليات */}
        {loadingWF ? (
          <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-blue-400" /></div>
        ) : workflows.length === 0 && !creating ? (
          <div className="text-center py-10 text-gray-500">
            <Sparkles className="w-10 h-10 mx-auto mb-2 opacity-30" />
            <p className="text-sm">لا توجد عمليات بعد</p>
            <p className="text-xs mt-1 mb-3">ابدأ بقالب جاهز خلال ثوانٍ</p>
            <button onClick={() => { setCreating(true); setCreateMode("templates"); }} className={BTN_PRIMARY}>
              <Sparkles className="w-4 h-4" /> اختر قالب
            </button>
          </div>
        ) : filteredWorkflows.length === 0 ? (
          <div className="text-center py-8 text-gray-500 text-sm">لا نتائج لـ «{wfSearch}»</div>
        ) : (
          <div className="space-y-1.5">
            {filteredWorkflows.map((wf: any) => {
              const isActive = selectedId === wf.id;
              return (
                <div
                  key={wf.id}
                  onClick={() => { setSelectedId(wf.id); setEditingName(false); setAddingStep(false); setExpandedStep(null); }}
                  className={`p-3 rounded-xl border cursor-pointer transition-all group ${
                    isActive ? "bg-blue-500/10 border-blue-500/40" : "bg-gray-800/40 border-gray-700/40 hover:bg-gray-800/70"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${wf.isActive ? "bg-green-400" : "bg-gray-500"}`} />
                      <span className="text-sm font-semibold text-white truncate">{wf.name}</span>
                    </div>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={e => { e.stopPropagation(); wfMut.toggle.mutate(wf.id); }}
                        className={`p-1 rounded ${wf.isActive ? "text-green-400" : "text-gray-500"} hover:bg-gray-700`}
                        title={wf.isActive ? "إيقاف" : "تشغيل"}
                      >
                        {wf.isActive ? <Power className="w-3.5 h-3.5" /> : <PowerOff className="w-3.5 h-3.5" />}
                      </button>
                      <button
                        onClick={e => { e.stopPropagation(); setDeleting({ type: "workflow", id: wf.id, name: wf.name }); }}
                        className="p-1 rounded text-gray-500 hover:text-red-400 hover:bg-red-500/10"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex items-center gap-3 mt-1.5 text-[11px] text-gray-500">
                    <span className="flex items-center gap-1"><Play className="w-3 h-3" />{wf.runCount || 0} تشغيل</span>
                    <span className="flex items-center gap-1"><Layers className="w-3 h-3" />{wf.steps?.length || 0} خطوة</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ======== محرر العملية ======== */}
      <div className="lg:col-span-8 xl:col-span-9">
        {!selected ? (
          <div className="flex flex-col items-center justify-center py-20 text-gray-500">
            <Workflow className="w-14 h-14 mb-3 opacity-20" />
            <p className="text-base font-medium">اختر عملية من القائمة</p>
            <p className="text-xs mt-1">أو أنشئ واحدة جديدة</p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* ---- رأس العملية ---- */}
            <div className="bg-gray-800/50 rounded-2xl border border-gray-700/50 p-4">
              {editingName ? (
                <div className="space-y-3">
                  <input value={newName} onChange={e => setNewName(e.target.value)} className={INPUT} placeholder="اسم العملية" autoFocus />
                  <div>
                    <input value={newKeywords} onChange={e => setNewKeywords(e.target.value)} className={INPUT} placeholder="الكلمات المفتاحية (مفصولة بفاصلة)" />
                    <p className="text-[10px] text-gray-500 mt-1">عند إرسال أي من هذه الكلمات تبدأ العملية</p>
                  </div>
                  <div>
                    <label className={LABEL}>نوع المطابقة</label>
                    <select value={newMatchType} onChange={e => setNewMatchType(e.target.value as any)} className={INPUT}>
                      <option value="contains">يحتوي</option>
                      <option value="exact">مطابقة تامة</option>
                      <option value="starts_with">يبدأ بـ</option>
                    </select>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={updateWorkflowName} disabled={!newName.trim()} className={BTN_PRIMARY}><Save className="w-4 h-4" /> حفظ</button>
                    <button onClick={() => setEditingName(false)} className={BTN_GHOST}>إلغاء</button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-bold text-white">{selected.name}</h3>
                      {statusBadge(selected.isActive ? "active" : "inactive")}
                    </div>
                    <div className="flex items-center gap-3 mt-1.5 text-xs text-gray-500">
                      <span className="flex items-center gap-1">
                        <Target className="w-3.5 h-3.5" />
                        الكلمات: {(() => { try { const c = JSON.parse(selected.triggerConfig || "{}"); return (Array.isArray(c.keywords) ? c.keywords : []).join("، ") || "—"; } catch { return "—"; } })()}
                      </span>
                      <span><Play className="w-3.5 h-3.5 inline" /> {selected.runCount || 0} تشغيل</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        setEditingName(true);
                        setNewName(selected.name);
                        try {
                          const c = JSON.parse(selected.triggerConfig || "{}");
                          setNewKeywords((Array.isArray(c.keywords) ? c.keywords : []).join(", "));
                          setNewMatchType(c.matchType || "contains");
                        } catch { setNewKeywords(""); setNewMatchType("contains"); }
                      }}
                      className="p-2 rounded-lg text-gray-400 hover:text-white hover:bg-gray-700 transition-colors"
                      title="تعديل"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => wfMut.toggle.mutate(selected.id)}
                      className={`p-2 rounded-lg transition-colors ${selected.isActive ? "text-green-400 hover:bg-green-500/20" : "text-gray-500 hover:bg-gray-700"}`}
                      title={selected.isActive ? "إيقاف" : "تفعيل"}
                    >
                      {selected.isActive ? <Power className="w-4 h-4" /> : <PowerOff className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {!selected.isActive && !editingName && (
              <div className="flex items-center justify-between gap-3 bg-amber-500/10 border border-amber-500/30 rounded-xl px-4 py-3">
                <p className="text-sm text-amber-200">العملية غير مفعّلة ولن تُشغَّل عند وصول رسائل.</p>
                <button onClick={() => wfMut.toggle.mutate(selected.id)} className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-medium whitespace-nowrap">
                  <Power className="w-3.5 h-3.5" /> فعّل العملية
                </button>
              </div>
            )}

            {/* ---- مسار العميل المختصر ---- */}
            {sortedSteps.length > 0 && (
              <div className="bg-gradient-to-l from-blue-500/10 to-teal-500/5 rounded-2xl border border-blue-500/20 p-4">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold text-blue-200 flex items-center gap-1.5">
                    <ArrowRight className="w-3.5 h-3.5" /> مسار العميل
                  </h4>
                  <span className="text-[10px] text-gray-500">الجلسة تتابع ردوده تلقائياً · «إلغاء» للخروج</span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {sortedSteps.map((step: any, idx: number) => {
                    const meta = STEPS[step.type as StepType] || STEPS.send_message;
                    return (
                      <div key={step.id} className="flex items-center gap-1.5">
                        {idx > 0 && <span className="text-gray-600 text-[10px]">←</span>}
                        <button
                          onClick={() => setExpandedStep(step.id)}
                          className={`px-2 py-1 rounded-lg border text-[10px] font-medium transition-colors ${meta.bg} ${meta.color} hover:opacity-90`}
                        >
                          {step.stepOrder ?? idx + 1}. {step.label || meta.label}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ---- الخطوات ---- */}
            <div className="bg-gray-800/50 rounded-2xl border border-gray-700/50 p-4">
              <div className="flex items-center justify-between mb-3">
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Layers className="w-4 h-4 text-blue-400" />
                  خطوات العملية ({sortedSteps.length})
                </h4>
                <span className="text-[10px] text-gray-500 hidden sm:inline">كل رد للعميل يُوجَّه لنفس الجلسة</span>
              </div>

              {sortedSteps.length === 0 && !addingStep ? (
                <div className="text-center py-8 text-gray-500">
                  <Layers className="w-8 h-8 mx-auto mb-2 opacity-20" />
                  <p className="text-sm">لا توجد خطوات</p>
                  <p className="text-xs mt-1 mb-3">أضف أول خطوة لبدء بناء المحادثة</p>
                  <button onClick={() => setAddingStep(true)} className={BTN_PRIMARY}>
                    <Plus className="w-4 h-4" /> إضافة أول خطوة
                  </button>
                </div>
              ) : (
                <div className="space-y-1.5">
                  {sortedSteps.map((step: any, idx: number) => (
                      <StepCard
                        key={step.id}
                        step={step}
                        index={idx}
                        displayNumber={step.stepOrder ?? idx + 1}
                        allSteps={sortedSteps}
                        isExpanded={expandedStep === step.id}
                        onToggle={() => setExpandedStep(expandedStep === step.id ? null : step.id)}
                        onSave={(type, config, label) => saveStep(type, config, label, step.id)}
                        onDelete={() => setDeleting({ type: "step", id: step.id, name: step.label || STEPS[step.type as StepType]?.label || "" })}
                        onMoveUp={() => moveStep(step.id, "up")}
                        onMoveDown={() => moveStep(step.id, "down")}
                        onToggleEnabled={() => toggleStepEnabled(step.id, !step.enabled)}
                        canMoveUp={idx > 0}
                        canMoveDown={idx < sortedSteps.length - 1}
                      />
                    ))}

                  {/* زر إضافة خطوة */}
                  {!addingStep && (
                    <button
                      onClick={() => setAddingStep(true)}
                      className="w-full py-2.5 border-2 border-dashed border-gray-600/50 rounded-xl text-gray-500 hover:text-blue-400 hover:border-blue-500/40 transition-all flex items-center justify-center gap-2 text-sm"
                    >
                      <Plus className="w-4 h-4" /> إضافة خطوة
                    </button>
                  )}
                </div>
              )}

              {/* نموذج إضافة خطوة جديدة */}
              <AnimatePresence>
                {addingStep && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <NewStepPicker
                      allSteps={sortedSteps}
                      onSelect={(type, config, label) => { saveStep(type, config, label); }}
                      onCancel={() => setAddingStep(false)}
                    />
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>
    </div>
  );

  // ================================================================
  //  تاب المنتجات
  // ================================================================
  const resetPF = () => setProductForm({ name: "", description: "", price: "", category: "", imageUrl: "", isActive: true });

  const saveProduct = useCallback(() => {
    const d = { name: productForm.name, description: productForm.description || null, price: productForm.price || null, category: productForm.category || null, imageUrl: productForm.imageUrl || null, isActive: productForm.isActive };
    if (editingProduct) {
      prodMut.update.mutate({ id: editingProduct.id, data: d }, { onSuccess: () => { setShowProductForm(false); setEditingProduct(null); resetPF(); } });
    } else {
      prodMut.create.mutate(d, { onSuccess: () => { setShowProductForm(false); resetPF(); } });
    }
  }, [productForm, editingProduct, prodMut]);

  const ProductsTab = () => (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-white flex items-center gap-2"><Package className="w-5 h-5 text-emerald-400" /> المنتجات</h3>
        <button onClick={() => { setShowProductForm(true); setEditingProduct(null); resetPF(); }} className="flex items-center gap-1 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-medium transition-colors"><Plus className="w-3.5 h-3.5" /> إضافة</button>
      </div>
      {loadingProducts ? <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-emerald-400" /></div>
        : products.length === 0 ? (
          <div className="text-center py-14 text-gray-500"><Package className="w-12 h-12 mx-auto mb-2 opacity-20" /><p className="text-sm">لا توجد منتجات</p></div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {products.map((p: any) => (
              <div key={p.id} className={`bg-gray-800/50 rounded-xl border border-gray-700/50 p-4 transition-all hover:bg-gray-800/70 ${!p.isActive ? "opacity-50" : ""}`}>
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1 min-w-0">
                    <h4 className="text-sm font-bold text-white truncate">{p.name}</h4>
                    {p.category && <span className="text-[10px] bg-gray-700/50 text-gray-300 px-1.5 py-0.5 rounded-full">{p.category}</span>}
                  </div>
                  <div className="flex gap-0.5">
                    <button onClick={() => { setEditingProduct(p); setProductForm({ name: p.name, description: p.description||"", price: p.price||"", category: p.category||"", imageUrl: p.imageUrl||"", isActive: p.isActive }); setShowProductForm(true); }} className="p-1 text-gray-500 hover:text-blue-400"><Edit className="w-3.5 h-3.5" /></button>
                    <button onClick={() => setDeleting({ type: "product", id: p.id, name: p.name })} className="p-1 text-gray-500 hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                </div>
                {p.description && <p className="text-xs text-gray-400 mb-2 line-clamp-2">{p.description}</p>}
                {p.price && <span className="text-lg font-bold text-emerald-400">{p.price}</span>}
              </div>
            ))}
          </div>
        )}
      {showProductForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) { setShowProductForm(false); setEditingProduct(null); } }}>
          <div className="bg-gray-900 rounded-2xl border border-gray-700 p-5 w-full max-w-md mx-4 space-y-3">
            <div className="flex items-center justify-between mb-1">
              <h3 className="text-base font-bold text-white">{editingProduct ? "تعديل المنتج" : "إضافة منتج"}</h3>
              <button onClick={() => { setShowProductForm(false); setEditingProduct(null); }} className="text-gray-400 hover:text-white"><X className="w-5 h-5" /></button>
            </div>
            <input value={productForm.name} onChange={e => setProductForm(p => ({ ...p, name: e.target.value }))} className={INPUT} placeholder="اسم المنتج *" />
            <textarea value={productForm.description} onChange={e => setProductForm(p => ({ ...p, description: e.target.value }))} className={`${INPUT} resize-none`} rows={2} placeholder="وصف" />
            <div className="grid grid-cols-2 gap-2">
              <input value={productForm.price} onChange={e => setProductForm(p => ({ ...p, price: e.target.value }))} className={INPUT} placeholder="السعر" />
              <input value={productForm.category} onChange={e => setProductForm(p => ({ ...p, category: e.target.value }))} className={INPUT} placeholder="التصنيف" />
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={saveProduct} disabled={!productForm.name.trim()} className={`flex-1 ${BTN_PRIMARY}`}>
                {(prodMut.create.isPending || prodMut.update.isPending) ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {editingProduct ? "حفظ" : "إضافة"}
              </button>
              <button onClick={() => { setShowProductForm(false); setEditingProduct(null); }} className={BTN_GHOST}>إلغاء</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  // ================================================================
  //  تاب الطلبات
  // ================================================================
  const OrdersTab = () => {
    const stats = orderStats?.data;
    const filtered = orders.filter((o: any) => {
      if (!orderSearch) return true;
      const q = orderSearch.toLowerCase();
      return [o.orderNumber, o.customerName, o.phone, o.productName].some(f => (f || "").toLowerCase().includes(q));
    });
    return (
      <div className="space-y-4">
        {stats && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
            {[
              { label: "إجمالي", value: stats.total || 0, icon: ShoppingCart, cls: "text-blue-400 bg-blue-500/10" },
              { label: "انتظار", value: stats.pending || 0, icon: Clock, cls: "text-amber-400 bg-amber-500/10" },
              { label: "موافق", value: stats.approved || 0, icon: CheckCircle, cls: "text-green-400 bg-green-500/10" },
              { label: "مرفوض", value: stats.rejected || 0, icon: XCircle, cls: "text-red-400 bg-red-500/10" },
            ].map((s, i) => (
              <div key={i} className={`rounded-xl border border-gray-700/50 p-3 ${s.cls.split(" ")[1]}`}>
                <div className="flex items-center gap-2"><s.icon className={`w-4 h-4 ${s.cls.split(" ")[0]}`} /><span className="text-xl font-bold text-white">{s.value}</span></div>
                <p className="text-[10px] text-gray-400 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        )}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 max-w-[200px]">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-500" />
            <input value={orderSearch} onChange={e => setOrderSearch(e.target.value)} className={`${INPUT} pr-9`} placeholder="بحث..." />
          </div>
          <div className="flex gap-1 flex-wrap">
            {[{ v: "", l: "الكل" }, { v: "pending", l: "انتظار" }, { v: "admin_review", l: "مراجعة" }, { v: "approved", l: "موافق" }, { v: "rejected", l: "مرفوض" }, { v: "completed", l: "مكتمل" }].map(f => (
              <button key={f.v} onClick={() => setOrderFilter(f.v)} className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors ${orderFilter === f.v ? "bg-blue-600 text-white" : "bg-gray-800 text-gray-400 hover:bg-gray-700"}`}>{f.l}</button>
            ))}
          </div>
        </div>
        {loadingOrders ? <div className="flex justify-center py-10"><Loader2 className="w-5 h-5 animate-spin" /></div>
          : filtered.length === 0 ? (
            <div className="text-center py-14 text-gray-500"><ShoppingCart className="w-12 h-12 mx-auto mb-2 opacity-20" /><p className="text-sm">لا توجد طلبات</p></div>
          ) : (
            <div className="space-y-2">
              {filtered.map((o: any) => (
                <div key={o.id} className="bg-gray-800/50 rounded-xl border border-gray-700/50 p-3">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-1.5">
                        <span className="text-xs font-mono font-bold text-white">#{o.orderNumber}</span>
                        {statusBadge(o.status)}
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-1.5 text-xs">
                        <div><span className="text-gray-500">العميل</span><p className="text-white truncate">{o.customerName || o.phone || "—"}</p></div>
                        <div><span className="text-gray-500">المنتج</span><p className="text-white truncate">{o.productName || "—"}</p></div>
                        <div><span className="text-gray-500">المبلغ</span><p className="text-emerald-400 font-semibold">{o.totalPrice || "—"}</p></div>
                        <div><span className="text-gray-500">التاريخ</span><p className="text-gray-300">{o.createdAt ? new Date(o.createdAt).toLocaleDateString("ar-SA") : "—"}</p></div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 mr-2">
                      {["pending", "admin_review", "payment_received"].includes(o.status) && (
                        <>
                          <button onClick={() => orderMut.action.mutate({ id: o.id, action: "approve" })} className="px-2 py-1 bg-green-600 hover:bg-green-700 text-white rounded-lg text-[10px]"><Check className="w-3 h-3 inline" /> موافقة</button>
                          <button onClick={() => orderMut.action.mutate({ id: o.id, action: "reject" })} className="px-2 py-1 bg-red-600 hover:bg-red-700 text-white rounded-lg text-[10px]"><XCircle className="w-3 h-3 inline" /> رفض</button>
                        </>
                      )}
                      <button onClick={() => setDeleting({ type: "order", id: o.id, name: o.orderNumber })} className="p-1 text-gray-500 hover:text-red-400"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
      </div>
    );
  };

  // ================================================================
  //  تاب الجلسات
  // ================================================================
  const SessionsTab = () => {
    const liveStatuses = ["active", "waiting_reply", "waiting_approval"];
    const live = sessions.filter((s: any) => liveStatuses.includes(s.status));
    const shown = live.length > 0 ? live : sessions;

    return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-base font-bold text-white flex items-center gap-2"><Users className="w-5 h-5 text-purple-400" /> الجلسات</h3>
        <span className="text-xs text-gray-500">{live.length} نشطة</span>
      </div>
      {shown.length === 0 ? (
        <div className="text-center py-14 text-gray-500"><Users className="w-12 h-12 mx-auto mb-2 opacity-20" /><p className="text-sm">لا توجد جلسات</p></div>
      ) : (
        <div className="space-y-2">
          {shown.map((s: any) => {
            let v: Record<string, string> = {};
            try { v = typeof s.variables === "string" ? JSON.parse(s.variables) : (s.variables || {}); } catch {}
            const canCancel = liveStatuses.includes(s.status);
            return (
              <div key={s.id} className="bg-gray-800/50 rounded-xl border border-gray-700/50 p-3">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-sm font-semibold text-white truncate">{s.phone}</span>
                    {statusBadge(s.status)}
                  </div>
                  {canCancel && (
                    <button
                      onClick={() => sessionMut.cancel.mutate(s.id, {
                        onSuccess: () => toast({ title: "تم إلغاء الجلسة" }),
                        onError: (e: any) => toast({ title: "فشل الإلغاء", description: e.message, variant: "destructive" }),
                      })}
                      disabled={sessionMut.cancel.isPending}
                      className="px-2 py-1 text-[10px] bg-red-600/80 hover:bg-red-600 text-white rounded-lg flex items-center gap-1"
                    >
                      <XCircle className="w-3 h-3" /> إلغاء
                    </button>
                  )}
                </div>
                <div className="text-[11px] text-gray-400">
                  <p>العملية: {workflows.find((w: any) => w.id === s.workflowId)?.name || `#${s.workflowId}`}</p>
                  <p>بدأت: {s.startedAt ? new Date(s.startedAt).toLocaleString("ar-SA") : "—"}</p>
                </div>
                {Object.keys(v).length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">{Object.entries(v).filter(([k]) => !k.startsWith("_") || k === "_name" || k === "_phone").map(([k, val]) => (
                    <span key={k} className="text-[10px] bg-gray-700/50 text-gray-300 px-1.5 py-0.5 rounded-full">{k}: {String(val).substring(0, 25)}</span>
                  ))}</div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
    );
  };

  // ================================================================
  //  العرض الرئيسي
  // ================================================================
  return (
    <Layout>
      <div className="p-4 md:p-6 w-full" dir="rtl">
        {/* العنوان */}
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl flex items-center justify-center">
            <Workflow className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-white">بناء العمليات</h1>
            <p className="text-xs text-gray-400">قوالب جاهزة · جلسة تتبع العميل · موافقة بأزرار تيليجرام</p>
          </div>
        </div>

        {/* التابات */}
        <div className="flex items-center gap-1 mb-5 bg-gray-800/30 rounded-xl p-1 w-fit">
          {([
            { key: "workflows" as const, label: "العمليات", icon: Workflow },
            { key: "products" as const, label: "المنتجات", icon: Package },
            { key: "orders" as const, label: "الطلبات", icon: ShoppingCart },
            { key: "sessions" as const, label: "الجلسات", icon: Users },
          ]).map(t => (
            <button key={t.key} onClick={() => setTab(t.key)} className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${tab === t.key ? "bg-blue-600 text-white shadow-lg" : "text-gray-400 hover:text-white hover:bg-gray-700/50"}`}>
              <t.icon className="w-3.5 h-3.5" />{t.label}
            </button>
          ))}
        </div>

        {/* المحتوى */}
        <div>
          {tab === "workflows" && WorkflowsTab()}
          {tab === "products" && ProductsTab()}
          {tab === "orders" && OrdersTab()}
          {tab === "sessions" && SessionsTab()}
        </div>

        {/* نافذة تأكيد الحذف */}
        <AnimatePresence>
          {deleting && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={() => setDeleting(null)}>
              <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }} className="bg-gray-900 rounded-2xl border border-gray-700 p-5 w-full max-w-xs mx-4 text-center" onClick={e => e.stopPropagation()}>
                <div className="w-10 h-10 bg-red-500/10 rounded-full flex items-center justify-center mx-auto mb-3"><AlertCircle className="w-5 h-5 text-red-400" /></div>
                <h3 className="text-base font-bold text-white mb-1">تأكيد الحذف</h3>
                <p className="text-sm text-gray-400 mb-5">حذف <span className="text-white font-medium">"{deleting.name}"</span>؟</p>
                <div className="flex gap-2">
                  <button onClick={() => {
                    if (deleting.type === "workflow") deleteWorkflow(deleting.id);
                    else if (deleting.type === "product") prodMut.remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) });
                    else if (deleting.type === "step") deleteStep(deleting.id);
                    else if (deleting.type === "order") orderMut.remove.mutate(deleting.id, { onSuccess: () => setDeleting(null) });
                  }} className="flex-1 px-3 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-medium transition-colors">حذف</button>
                  <button onClick={() => setDeleting(null)} className="flex-1 px-3 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-xl text-sm transition-colors">إلغاء</button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Layout>
  );
}

function StepGotoSelect({
  label,
  value,
  onChange,
  allSteps,
  placeholder = "الخطوة التالية (بدون قفز)",
}: {
  label: string;
  value: number | string | null | undefined;
  onChange: (v: number | null) => void;
  allSteps: any[];
  placeholder?: string;
}) {
  return (
    <div>
      <label className={LABEL}>{label}</label>
      <select
        value={value ?? ""}
        onChange={e => onChange(e.target.value === "" ? null : Number(e.target.value))}
        className={INPUT}
      >
        <option value="">{placeholder}</option>
        {allSteps.map((s: any, idx: number) => {
          const num = s.stepOrder ?? idx + 1;
          const name = s.label || STEPS[s.type as StepType]?.label || s.type;
          return (
            <option key={s.id} value={num}>
              {num}. {name}
            </option>
          );
        })}
      </select>
    </div>
  );
}

// ================================================================
//  مكوّن اختيار خطوة جديدة (مبسط)
// ================================================================
function NewStepPicker({ onSelect, onCancel, allSteps = [] }: {
  onSelect: (type: StepType, config: any, label: string) => void;
  onCancel: () => void;
  allSteps?: any[];
}) {
  const [phase, setPhase] = useState<"pick" | "config">("pick");
  const [type, setType] = useState<StepType>("send_message");
  const [config, setConfig] = useState<any>({});
  const [label, setLabel] = useState("");

  const upd = (k: string, v: any) => setConfig((c: any) => ({ ...c, [k]: v }));

  if (phase === "pick") {
    return (
      <div className="mt-3 bg-gray-900/60 rounded-xl border border-gray-600/50 p-4">
        <p className="text-xs font-bold text-gray-300 mb-3">اختر نوع الخطوة:</p>
        {STEP_CATEGORIES.map(cat => {
          const items = Object.entries(STEPS).filter(([, m]) => m.category === cat.key);
          return (
            <div key={cat.key} className="mb-3">
              <p className="text-[10px] text-gray-500 font-bold uppercase mb-1.5">{cat.label}</p>
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-1.5">
                {items.map(([key, meta]) => {
                  const Icon = meta.icon;
                  return (
                    <button
                      key={key}
                      onClick={() => { setType(key as StepType); setConfig({}); setLabel(""); setPhase("config"); }}
                      className={`flex items-center gap-2 p-2.5 rounded-lg border text-right transition-all bg-gray-800/40 border-gray-700/40 hover:bg-gray-800 hover:border-gray-600 group`}
                    >
                      <Icon className={`w-4 h-4 flex-shrink-0 ${meta.color}`} />
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-white truncate">{meta.label}</p>
                        <p className="text-[10px] text-gray-500 truncate">{meta.hint}</p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
        <button onClick={onCancel} className={`mt-2 ${BTN_GHOST} w-full text-center`}>إلغاء</button>
      </div>
    );
  }

  // ---- مرحلة الإعدادات ----
  const meta = STEPS[type];
  const Icon = meta.icon;

  return (
    <div className="mt-3 bg-gray-900/60 rounded-xl border border-gray-600/50 p-4 space-y-3">
      <div className="flex items-center gap-2 mb-1">
        <Icon className={`w-4 h-4 ${meta.color}`} />
        <span className="text-sm font-bold text-white">{meta.label}</span>
        <button onClick={() => setPhase("pick")} className="text-[10px] text-blue-400 hover:underline mr-auto">تغيير النوع</button>
      </div>

      {/* تسمية (اختياري) */}
      <div>
        <label className={LABEL}>تسمية (اختياري)</label>
        <input value={label} onChange={e => setLabel(e.target.value)} className={INPUT} placeholder={meta.label} />
      </div>

      {/* حقول حسب النوع */}
      <StepConfigFields type={type} config={config} upd={upd} allSteps={allSteps} />

      <div className="flex gap-2 pt-1">
        <button onClick={() => onSelect(type, config, label || meta.label)} className={`flex-1 ${BTN_PRIMARY}`}>
          <Plus className="w-4 h-4" /> إضافة الخطوة
        </button>
        <button onClick={onCancel} className={BTN_GHOST}>إلغاء</button>
      </div>
    </div>
  );
}

// ================================================================
//  بطاقة خطوة (قابلة للتوسيع للتعديل)
// ================================================================
function StepCard({
  step, index, displayNumber, allSteps, isExpanded, onToggle, onSave, onDelete,
  onMoveUp, onMoveDown, onToggleEnabled, canMoveUp, canMoveDown,
}: {
  step: any; index: number; displayNumber: number; allSteps: any[]; isExpanded: boolean;
  onToggle: () => void;
  onSave: (type: StepType, config: any, label: string) => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onToggleEnabled: () => void;
  canMoveUp: boolean;
  canMoveDown: boolean;
}) {
  const [config, setConfig] = useState<any>(() => {
    try { return typeof step.config === "string" ? JSON.parse(step.config) : (step.config || {}); } catch { return {}; }
  });
  const [label, setLabel] = useState(step.label || "");
  const type = step.type as StepType;
  const meta = STEPS[type] || STEPS.send_message;
  const Icon = meta.icon;
  const upd = (k: string, v: any) => setConfig((c: any) => ({ ...c, [k]: v }));

  useEffect(() => {
    try {
      setConfig(typeof step.config === "string" ? JSON.parse(step.config) : (step.config || {}));
    } catch { setConfig({}); }
    setLabel(step.label || "");
  }, [step.id, step.config, step.label]);

  // ملخص خطوة مختصر
  const summary = useMemo(() => {
    if (type === "send_message" && config.message) return config.message.substring(0, 50);
    if (type === "collect_input" && config.variableName) return `اسأل → {{${config.variableName}}}`;
    if (type === "condition") return `${config.conditionVariable || "?"} ${config.conditionOperator || "="} ${config.conditionValue || "?"}`;
    if (type === "send_payment" && config.paymentAmount) return `${config.paymentAmount} ${config.currency || ""}`;
    if (type === "telegram_alert" && config.telegramMessage) return config.telegramMessage.substring(0, 40);
    if (type === "delay") return config.delayMs ? `${config.delayMs / 1000} ثانية` : "";
    if (type === "goto_step") return `→ خطوة ${config.gotoStep ?? "?"}`;
    if (type === "wait_for_reply") return config.message ? config.message.substring(0, 40) : "انتظار رد";
    if (type === "set_variable") return `${config.variableName || "?"} = ${config.variableValue || config.message || "?"}`;
    if (type === "list_products") return config.productCategory || "كل المنتجات → السؤال التالي يلتقطها";
    if (type === "create_order") return config.message ? config.message.substring(0, 40) : "إنشاء طلب";
    if (type === "end_flow") return config.message ? config.message.substring(0, 40) : "إنهاء الجلسة";
    if (type === "admin_approval") return "أزرار موافقة/رفض في تيليجرام";
    return "";
  }, [type, config]);

  return (
    <div className={`rounded-xl border transition-all ${meta.bg} ${!step.enabled ? "opacity-40" : ""}`}>
      {/* الرأس */}
      <div className="flex items-center gap-2 p-3 cursor-pointer" onClick={onToggle}>
        <div className="w-7 h-7 flex items-center justify-center bg-gray-900/80 rounded-lg text-[10px] font-bold text-gray-300 flex-shrink-0">{displayNumber}</div>
        <Icon className={`w-4 h-4 flex-shrink-0 ${meta.color}`} />
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-white truncate">{step.label || meta.label}</p>
          {summary && !isExpanded && <p className="text-[11px] text-gray-400 truncate mt-0.5">{summary}</p>}
        </div>
        <div className="flex items-center gap-0.5">
          <button
            onClick={e => { e.stopPropagation(); onMoveUp(); }}
            disabled={!canMoveUp}
            className="p-1 text-gray-500 hover:text-white disabled:opacity-30 transition-colors"
            title="تحريك لأعلى"
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={e => { e.stopPropagation(); onMoveDown(); }}
            disabled={!canMoveDown}
            className="p-1 text-gray-500 hover:text-white disabled:opacity-30 transition-colors"
            title="تحريك لأسفل"
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={e => { e.stopPropagation(); onToggleEnabled(); }}
            className={`p-1 transition-colors ${step.enabled ? "text-green-400 hover:text-green-300" : "text-gray-500 hover:text-white"}`}
            title={step.enabled ? "تعطيل" : "تفعيل"}
          >
            {step.enabled ? <Power className="w-3.5 h-3.5" /> : <PowerOff className="w-3.5 h-3.5" />}
          </button>
          <button onClick={e => { e.stopPropagation(); onDelete(); }} className="p-1 text-gray-500 hover:text-red-400 transition-colors"><Trash2 className="w-3.5 h-3.5" /></button>
          {isExpanded ? <ChevronUp className="w-4 h-4 text-gray-500" /> : <ChevronDown className="w-4 h-4 text-gray-500" />}
        </div>
      </div>

      {/* التوسيع للتعديل */}
      <AnimatePresence>
        {isExpanded && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="px-3 pb-3 space-y-3 border-t border-gray-700/30 pt-3">
              <div>
                <label className={LABEL}>تسمية</label>
                <input value={label} onChange={e => setLabel(e.target.value)} className={INPUT} placeholder={meta.label} />
              </div>
              <StepConfigFields type={type} config={config} upd={upd} allSteps={allSteps} />
              <button onClick={() => onSave(type, config, label || meta.label)} className={`w-full ${BTN_PRIMARY}`}>
                <Save className="w-4 h-4" /> حفظ التعديلات
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ================================================================
//  حقول إعدادات الخطوة (مشتركة بين الإضافة والتعديل)
// ================================================================
function StepConfigFields({ type, config, upd, allSteps = [] }: {
  type: StepType; config: any; upd: (k: string, v: any) => void; allSteps?: any[];
}) {
  switch (type) {
    case "send_message":
      return (
        <div>
          <label className={LABEL}>نص الرسالة *</label>
          <textarea value={config.message || ""} onChange={e => upd("message", e.target.value)} className={`${INPUT} resize-none`} rows={3} placeholder="مرحباً {{_name}}! كيف يمكننا مساعدتك؟" />
          <p className="text-[10px] text-gray-500 mt-1">{VAR_HINT}</p>
        </div>
      );

    case "send_image":
      return (
        <div className="space-y-2">
          <div><label className={LABEL}>رابط الصورة *</label><input value={config.imageUrl || ""} onChange={e => upd("imageUrl", e.target.value)} className={INPUT} placeholder="https://example.com/image.jpg" /></div>
          <div><label className={LABEL}>تعليق</label><input value={config.caption || ""} onChange={e => upd("caption", e.target.value)} className={INPUT} placeholder="تعليق الصورة" /></div>
        </div>
      );

    case "collect_input":
      return (
        <div className="space-y-2">
          <div><label className={LABEL}>السؤال للعميل *</label><textarea value={config.message || ""} onChange={e => upd("message", e.target.value)} className={`${INPUT} resize-none`} rows={2} placeholder="ما هي الأداة التي تريدها؟" /></div>
          <div>
            <label className={LABEL}>احفظ الجواب في متغير *</label>
            <input value={config.variableName || ""} onChange={e => upd("variableName", e.target.value)} className={INPUT} placeholder="مثال: selectedProduct" />
            <p className="text-[10px] text-gray-500 mt-1">{"يُحفظ رد العميل للاستخدام لاحقاً: {{selectedProduct}}"}</p>
          </div>
          <div>
            <label className={LABEL}>خيارات محددة (سطر لكل خيار)</label>
            <textarea value={(config.options || []).join("\n")} onChange={e => upd("options", e.target.value.split("\n").filter(Boolean))} className={`${INPUT} resize-none`} rows={3} placeholder={"أداة 1\nأداة 2\nأداة 3"} />
            <p className="text-[10px] text-teal-400/80 mt-1">اتركها فارغة بعد «عرض المنتجات» — القائمة تُربط تلقائياً. العميل يرد برقم أو نص، و«إلغاء» يوقف الجلسة.</p>
          </div>
          <div>
            <label className={LABEL}>رسالة عند اختيار خاطئ</label>
            <input value={config.invalidMessage || ""} onChange={e => upd("invalidMessage", e.target.value)} className={INPUT} placeholder="اختيار غير صحيح — أرسل رقم من القائمة" />
          </div>
        </div>
      );

    case "end_flow":
      return (
        <div>
          <label className={LABEL}>رسالة الختام (اختياري)</label>
          <textarea value={config.message || ""} onChange={e => upd("message", e.target.value)} className={`${INPUT} resize-none`} rows={2} placeholder="شكراً لك! انتهت العملية." />
          <p className="text-[10px] text-gray-500 mt-1">تُغلق جلسة العميل فوراً بعد هذه الرسالة — مفيدة بعد فرع الموافقة/الرفض</p>
        </div>
      );

    case "wait_for_reply":
      return (
        <div className="space-y-2">
          <div>
            <label className={LABEL}>رسالة (اختياري)</label>
            <textarea value={config.message || ""} onChange={e => upd("message", e.target.value)} className={`${INPUT} resize-none`} rows={2} placeholder="أرسل ردك..." />
          </div>
          <div>
            <label className={LABEL}>مهلة الانتظار (ثواني) — تنتهي الجلسة بعدها</label>
            <input type="number" value={config.timeoutMs ? config.timeoutMs / 1000 : 86400} onChange={e => upd("timeoutMs", Number(e.target.value) * 1000)} className={INPUT} min={10} />
          </div>
        </div>
      );

    case "list_products":
      return (
        <div className="space-y-2">
          <div className="rounded-lg bg-sky-500/10 border border-sky-500/20 px-3 py-2 text-[11px] text-sky-200">
            بعد هذه الخطوة ضع «اسأل العميل» بمتغير <code className="text-white">selectedProduct</code> بدون خيارات — القائمة تُمرَّر تلقائياً ويُحفظ السعر إن وُجد.
          </div>
          <div>
            <label className={LABEL}>رسالة ترحيبية</label>
            <input value={config.message || ""} onChange={e => upd("message", e.target.value)} className={INPUT} placeholder="📋 المنتجات المتاحة:" />
          </div>
          <div>
            <label className={LABEL}>تصنيف (اختياري)</label>
            <input value={config.productCategory || ""} onChange={e => upd("productCategory", e.target.value)} className={INPUT} placeholder="اتركه فارغاً لكل المنتجات" />
          </div>
        </div>
      );

    case "create_order":
      return (
        <div className="space-y-2">
          <div>
            <label className={LABEL}>رسالة التأكيد</label>
            <input value={config.message || ""} onChange={e => upd("message", e.target.value)} className={INPUT} placeholder="✅ تم إنشاء طلبك رقم: {{_orderNumber}}" />
          </div>
          <p className="text-[10px] text-gray-500">يستخدم متغيرات مثل selectedProduct / product و totalPrice إن وُجدت</p>
        </div>
      );

    case "condition":
      return (
        <div className="space-y-2">
          <div>
            <label className={LABEL}>المتغير المراد فحصه</label>
            <input value={config.conditionVariable || ""} onChange={e => upd("conditionVariable", e.target.value)} className={INPUT} placeholder="product_choice" />
          </div>
          <div>
            <label className={LABEL}>نوع المقارنة</label>
            <select value={config.conditionOperator || "equals"} onChange={e => upd("conditionOperator", e.target.value)} className={INPUT}>
              <option value="equals">يساوي</option>
              <option value="not_equals">لا يساوي</option>
              <option value="contains">يحتوي</option>
              <option value="gt">أكبر من</option>
              <option value="lt">أصغر من</option>
              <option value="exists">موجود (أي قيمة)</option>
            </select>
          </div>
          <div>
            <label className={LABEL}>القيمة</label>
            <input value={config.conditionValue || ""} onChange={e => upd("conditionValue", e.target.value)} className={INPUT} placeholder="approve" />
            <p className="text-[10px] text-gray-500 mt-1">بعد موافقة المدير استخدم المتغير <code className="text-violet-300">_approvalResult</code> والقيمة <code className="text-green-300">approve</code> أو <code className="text-red-300">reject</code></p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <StepGotoSelect label="إذا صحيح ←" value={config.trueGotoStep} onChange={v => upd("trueGotoStep", v)} allSteps={allSteps} />
            <StepGotoSelect label="إذا خطأ ←" value={config.falseGotoStep} onChange={v => upd("falseGotoStep", v)} allSteps={allSteps} />
          </div>
        </div>
      );

    case "send_payment":
      return (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <div><label className={LABEL}>المبلغ</label><input value={config.paymentAmount || ""} onChange={e => upd("paymentAmount", e.target.value)} className={INPUT} placeholder="16100" /></div>
            <div><label className={LABEL}>العملة</label><input value={config.currency || ""} onChange={e => upd("currency", e.target.value)} className={INPUT} placeholder="ريال يمني" /></div>
          </div>
          <div><label className={LABEL}>تفاصيل الدفع</label><textarea value={config.paymentDetails || ""} onChange={e => upd("paymentDetails", e.target.value)} className={`${INPUT} resize-none`} rows={3} placeholder={"يرجى التحويل إلى:\nالحساب: 771040719\nجيب كاش"} /></div>
          <div>
            <label className={LABEL}>رسالة إثبات الدفع (توقف وتنتظر الرد إن وُجدت)</label>
            <input value={config.proofMessage || ""} onChange={e => upd("proofMessage", e.target.value)} className={INPUT} placeholder="أرسل صورة إثبات الدفع" />
          </div>
        </div>
      );

    case "admin_approval":
      return (
        <div className="space-y-2">
          <div className="rounded-lg bg-orange-500/10 border border-orange-500/20 px-3 py-2 text-[11px] text-orange-200">
            يصل المدير إشعار في تيليجرام مع زرّي <strong>موافقة</strong> و<strong>رفض</strong> — بعد الضغط يكمل المسار ويُبلَّغ العميل تلقائياً.
          </div>
          <div><label className={LABEL}>رسالة للمدير (تيليجرام)</label><textarea value={config.approvalMessage || ""} onChange={e => upd("approvalMessage", e.target.value)} className={`${INPUT} resize-none`} rows={2} placeholder={"طلب جديد من {{_name}} ({{_phone}})"} /></div>
          <div><label className={LABEL}>رسالة للعميل أثناء الانتظار</label><input value={config.message || ""} onChange={e => upd("message", e.target.value)} className={INPUT} placeholder="تم رفع طلبك وهو قيد المراجعة" /></div>
          <p className="text-[10px] text-gray-500">بعدها أضف شرط على المتغير <code className="text-violet-300">_approvalResult</code> (= approve أو reject) ثم خطوتي إنهاء.</p>
        </div>
      );

    case "telegram_alert":
      return (
        <div>
          <label className={LABEL}>نص التنبيه *</label>
          <textarea value={config.telegramMessage || config.message || ""} onChange={e => upd("telegramMessage", e.target.value)} className={`${INPUT} resize-none`} rows={3} placeholder={"إشعار: {{_name}} — {{_phone}}"} />
          <p className="text-[10px] text-gray-500 mt-1">{VAR_HINT}</p>
        </div>
      );

    case "delay":
      return (
        <div>
          <label className={LABEL}>مدة الانتظار (ثواني)</label>
          <input type="number" value={config.delayMs ? config.delayMs / 1000 : 5} onChange={e => upd("delayMs", Number(e.target.value) * 1000)} className={INPUT} min={1} max={86400} />
        </div>
      );

    case "set_variable":
      return (
        <div className="space-y-2">
          <div><label className={LABEL}>اسم المتغير *</label><input value={config.variableName || ""} onChange={e => upd("variableName", e.target.value)} className={INPUT} placeholder="order_status" /></div>
          <div>
            <label className={LABEL}>القيمة *</label>
            <input
              value={config.variableValue ?? config.message ?? ""}
              onChange={e => {
                upd("variableValue", e.target.value);
                upd("message", e.target.value);
              }}
              className={INPUT}
              placeholder="confirmed"
            />
          </div>
        </div>
      );

    case "goto_step":
      return (
        <StepGotoSelect
          label="الخطوة للانتقال إليها"
          value={config.gotoStep}
          onChange={v => upd("gotoStep", v)}
          allSteps={allSteps}
          placeholder="اختر خطوة"
        />
      );

    case "api_call":
      return (
        <div className="space-y-2">
          <div><label className={LABEL}>رابط API *</label><input value={config.apiUrl || ""} onChange={e => upd("apiUrl", e.target.value)} className={INPUT} placeholder="https://api.example.com/webhook" /></div>
          <div>
            <label className={LABEL}>الطريقة</label>
            <select value={config.apiMethod || "POST"} onChange={e => upd("apiMethod", e.target.value)} className={INPUT}><option value="GET">GET</option><option value="POST">POST</option><option value="PUT">PUT</option></select>
          </div>
          <div><label className={LABEL}>البيانات (JSON)</label><textarea value={config.apiBody || ""} onChange={e => upd("apiBody", e.target.value)} className={`${INPUT} resize-none font-mono text-xs`} rows={2} placeholder={'{"phone":"{{_phone}}"}'} /></div>
        </div>
      );

    default:
      return null;
  }
}
