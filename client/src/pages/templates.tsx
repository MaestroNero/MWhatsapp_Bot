import { useFormDraft } from "@/hooks/use-form-draft";
import { ResourceError } from "@/components/resource-state";
import { usePermissions } from "@/hooks/use-permissions";
import { useState, useMemo, useRef } from "react";
import { Layout } from "@/components/layout";
import { useTemplates, useTemplateMutations } from "@/hooks/use-api";
import {
  Plus, Edit, Trash2, X, FileText, Eye, Copy, Search,
  Download, Upload, ToggleLeft, ToggleRight, RotateCcw,
  CheckSquare, Square, Clipboard, AlertTriangle, Zap,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useToast } from "@/hooks/use-toast";

const categories = [
  { value: "general", label: "عام" },
  { value: "welcome", label: "ترحيب" },
  { value: "pricing", label: "أسعار" },
  { value: "faq", label: "أسئلة شائعة" },
  { value: "support", label: "دعم" },
  { value: "closing", label: "إغلاق المحادثة" },
  { value: "promotion", label: "عروض" },
  { value: "notification", label: "إشعارات" },
  { value: "other", label: "أخرى" },
];

const builtinVars = [
  { name: "name", label: "اسم المرسل", example: "محمد" },
  { name: "phone", label: "رقم الهاتف", example: "967779302033" },
  { name: "date", label: "التاريخ", example: new Date().toLocaleDateString("ar-SA") },
  { name: "time", label: "الوقت", example: new Date().toLocaleTimeString("ar-SA") },
  { name: "group", label: "اسم المجموعة", example: "مجموعة الدعم" },
  { name: "platform", label: "المنصة", example: "whatsapp" },
];

type SortField = "newest" | "oldest" | "name" | "most_used" | "least_used";

export default function TemplatesPage() {
  const { canAdmin, canManage } = usePermissions();

  const { data: templates = [], isLoading, isError, refetch } = useTemplates();
  const { create, update, remove, clone, resetUsage, importTemplates, bulk } = useTemplateMutations();
  const { toast } = useToast();

  // UI state
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<any>(null);
  const [preview, setPreview] = useState<any>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState<number | null>(null);
  const [showBulkConfirm, setShowBulkConfirm] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState("all");
  const [filterActive, setFilterActive] = useState<"all" | "active" | "inactive">("all");
  const [sortBy, setSortBy] = useState<SortField>("newest");

  // Bulk selection
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkMode, setBulkMode] = useState(false);

  // Import ref
  const importRef = useRef<HTMLInputElement>(null);

  // Form state
  const [form, setForm] = useState({
    name: "", category: "general", content: "", variables: "",
    tags: "", language: "ar", shortcut: "", isActive: true,
  });

  // Filtered + sorted templates
  const filteredTemplates = useMemo(() => {
    let list = [...templates];

    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((t: any) =>
        t.name?.toLowerCase().includes(q) ||
        t.content?.toLowerCase().includes(q) ||
        t.shortcut?.toLowerCase().includes(q) ||
        t.tags?.toLowerCase().includes(q)
      );
    }

    if (filterCategory !== "all") {
      list = list.filter((t: any) => t.category === filterCategory);
    }

    if (filterActive === "active") list = list.filter((t: any) => t.isActive);
    if (filterActive === "inactive") list = list.filter((t: any) => !t.isActive);

    switch (sortBy) {
      case "newest": list.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()); break;
      case "oldest": list.sort((a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()); break;
      case "name": list.sort((a: any, b: any) => (a.name || "").localeCompare(b.name || "", "ar")); break;
      case "most_used": list.sort((a: any, b: any) => (b.usageCount || 0) - (a.usageCount || 0)); break;
      case "least_used": list.sort((a: any, b: any) => (a.usageCount || 0) - (b.usageCount || 0)); break;
    }

    return list;
  }, [templates, search, filterCategory, filterActive, sortBy]);

  function openNew() {
    setEditing(null);
    setForm({ name: "", category: "general", content: "", variables: "", tags: "", language: "ar", shortcut: "", isActive: true });
    setShowModal(true);
  }

  function openEdit(t: any) {
    setEditing(t);
    setForm({
      name: t.name || "", category: t.category || "general", content: t.content || "",
      variables: t.variables || "", tags: t.tags || "", language: t.language || "ar",
      shortcut: t.shortcut || "", isActive: t.isActive !== false,
    });
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (editing) {
        const { ...rest } = form;
        await update.mutateAsync({ id: editing.id, data: rest });
        toast({ title: "تم تحديث القالب بنجاح" });
      } else {
        await create.mutateAsync(form);
        toast({ title: "تم إنشاء القالب بنجاح" });
      }
      setShowModal(false);
    } catch (err: any) {
      toast({ title: err?.message || "خطأ", variant: "destructive" });
    }
  }

  async function handleDelete(id: number) {
    await remove.mutateAsync(id);
    setShowDeleteConfirm(null);
    toast({ title: "تم حذف القالب" });
  }

  async function handleClone(id: number) {
    try {
      await clone.mutateAsync(id);
      toast({ title: "تم نسخ القالب بنجاح" });
    } catch (err: any) {
      toast({ title: err?.message || "خطأ في النسخ", variant: "destructive" });
    }
  }

  async function handleToggleActive(t: any) {
    await update.mutateAsync({ id: t.id, data: { isActive: !t.isActive } });
  }

  async function handleResetUsage(id: number) {
    await resetUsage.mutateAsync(id);
    toast({ title: "تم إعادة تعيين العداد" });
  }

  function copyContent(content: string) {
    navigator.clipboard.writeText(content);
    toast({ title: "تم نسخ المحتوى" });
  }

  function handleExport() {
    const exportData = templates.map(({ id, usageCount, createdAt, updatedAt, ...rest }: any) => rest);
    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `templates-${new Date().toISOString().split("T")[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: `تم تصدير ${exportData.length} قالب` });
  }

  async function handleImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!Array.isArray(data)) throw new Error("Invalid format");
      await importTemplates.mutateAsync(data);
      toast({ title: `تم استيراد القوالب بنجاح` });
    } catch (err: any) {
      toast({ title: err?.message || "خطأ في الاستيراد", variant: "destructive" });
    }
    if (importRef.current) importRef.current.value = "";
  }

  function toggleSelect(id: number) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  function selectAll() {
    if (selectedIds.size === filteredTemplates.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredTemplates.map((t: any) => t.id)));
    }
  }

  async function handleBulkAction(action: string) {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    try {
      if (action === "delete") {
        await bulk.mutateAsync({ action: "delete", ids });
        toast({ title: `تم حذف ${ids.length} قالب` });
      } else if (action === "activate") {
        await bulk.mutateAsync({ action: "update", ids, data: { isActive: true } });
        toast({ title: `تم تفعيل ${ids.length} قالب` });
      } else if (action === "deactivate") {
        await bulk.mutateAsync({ action: "update", ids, data: { isActive: false } });
        toast({ title: `تم تعطيل ${ids.length} قالب` });
      }
      setSelectedIds(new Set());
      setBulkMode(false);
      setShowBulkConfirm(null);
    } catch {
      toast({ title: "خطأ في العملية الجماعية", variant: "destructive" });
    }
  }

  function insertVariable(varName: string) {
    setForm(prev => ({ ...prev, content: prev.content + `{{${varName}}}` }));
  }

  function renderPreviewContent(content: string) {
    const parts: { type: "text" | "var"; value: string }[] = [];
    const regex = /\{\{(\w+)\}\}/g;
    let lastIndex = 0;
    let match;
    while ((match = regex.exec(content)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: "text", value: content.slice(lastIndex, match.index) });
      }
      const varName = match[1];
      const builtin = builtinVars.find(v => v.name === varName);
      parts.push({ type: "var", value: builtin ? builtin.example : `[${varName}]` });
      lastIndex = regex.lastIndex;
    }
    if (lastIndex < content.length) {
      parts.push({ type: "text", value: content.slice(lastIndex) });
    }
    return parts;
  }

  const getCategoryLabel = (val: string) => categories.find(c => c.value === val)?.label || val;

  const closeDraft = useFormDraft(showModal, form, () => setShowModal(false));
  if (isError) return <Layout><ResourceError retry={() => { void refetch(); }} /></Layout>;

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <FileText className="w-6 h-6" /> القوالب
            </h1>
            <p className="text-muted-foreground">إدارة قوالب الردود الجاهزة — {templates.length} قالب</p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <input type="file" ref={importRef} accept=".json" onChange={handleImport} className="hidden" />
            <button onClick={() => importRef.current?.click()} className="px-3 py-2 rounded-xl border border-white/10 hover:bg-white/5 flex items-center gap-2 text-sm" disabled={!canAdmin}>
              <Upload className="w-4 h-4" /> استيراد
            </button>
            <button onClick={handleExport} disabled={templates.length === 0} className="px-3 py-2 rounded-xl border border-white/10 hover:bg-white/5 flex items-center gap-2 text-sm disabled:opacity-40">
              <Download className="w-4 h-4" /> تصدير
            </button>
            <button onClick={() => { setBulkMode(!bulkMode); setSelectedIds(new Set()); }} className={`px-3 py-2 rounded-xl border flex items-center gap-2 text-sm ${bulkMode ? "border-primary bg-primary/20 text-primary" : "border-white/10 hover:bg-white/5"}`}>
              <CheckSquare className="w-4 h-4" /> تحديد
            </button>
            <button onClick={openNew} className="bg-primary text-primary-foreground px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-primary/90" disabled={!canAdmin}>
              <Plus className="w-4 h-4" /> إضافة قالب
            </button>
          </div>
        </header>

        {/* Variables info */}
        <div className="bg-card/30 border border-white/10 rounded-xl p-4">
          <p className="text-sm text-muted-foreground mb-2 flex items-center gap-2">
            <Zap className="w-4 h-4 text-primary" />
            المتغيرات المدعومة — يتم استبدالها تلقائياً عند الإرسال:
          </p>
          <div className="flex flex-wrap gap-2">
            {builtinVars.map(v => (
              <span key={v.name} className="text-xs bg-primary/10 text-primary px-2 py-1 rounded-lg">
                {`{{${v.name}}}`} = {v.label}
              </span>
            ))}
          </div>
        </div>

        {/* Search + Filters */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="بحث بالاسم، المحتوى، الاختصار..."
              className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2 pr-10"
            />
          </div>
          <select
            value={filterCategory}
            onChange={e => setFilterCategory(e.target.value)}
            className="bg-black/30 border border-white/10 rounded-xl px-3 py-2"
          >
            <option value="all">كل التصنيفات</option>
            {categories.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <select
            value={filterActive}
            onChange={e => setFilterActive(e.target.value as any)}
            className="bg-black/30 border border-white/10 rounded-xl px-3 py-2"
          >
            <option value="all">الكل</option>
            <option value="active">مفعّل</option>
            <option value="inactive">معطّل</option>
          </select>
          <select
            value={sortBy}
            onChange={e => setSortBy(e.target.value as SortField)}
            className="bg-black/30 border border-white/10 rounded-xl px-3 py-2"
          >
            <option value="newest">الأحدث</option>
            <option value="oldest">الأقدم</option>
            <option value="name">الاسم</option>
            <option value="most_used">الأكثر استخداماً</option>
            <option value="least_used">الأقل استخداماً</option>
          </select>
        </div>

        {/* Bulk actions bar */}
        {bulkMode && selectedIds.size > 0 && (
          <div className="bg-primary/10 border border-primary/30 rounded-xl p-3 flex items-center justify-between">
            <span className="text-sm">تم تحديد {selectedIds.size} قالب</span>
            <div className="flex items-center gap-2">
              <button onClick={selectAll} className="px-3 py-1.5 text-xs rounded-lg bg-white/10 hover:bg-white/20">
                {selectedIds.size === filteredTemplates.length ? "إلغاء الكل" : "تحديد الكل"}
              </button>
              <button onClick={() => handleBulkAction("activate")} className="px-3 py-1.5 text-xs rounded-lg bg-green-500/20 text-green-400 hover:bg-green-500/30" disabled={!canAdmin}>
                تفعيل
              </button>
              <button onClick={() => handleBulkAction("deactivate")} className="px-3 py-1.5 text-xs rounded-lg bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30" disabled={!canAdmin}>
                تعطيل
              </button>
              <button onClick={() => setShowBulkConfirm("delete")} disabled={!canAdmin} className="px-3 py-1.5 text-xs rounded-lg bg-red-500/20 text-red-400 hover:bg-red-500/30">
                حذف
              </button>
            </div>
          </div>
        )}

        {/* Template grid */}
        {isLoading ? (
          <div className="grid gap-4 md:grid-cols-2">
            {[1, 2, 3, 4].map(i => (
              <div key={i} className="h-40 bg-card/20 animate-pulse rounded-xl" />
            ))}
          </div>
        ) : filteredTemplates.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <FileText className="w-12 h-12 mx-auto mb-3 opacity-40" />
            <p>{search || filterCategory !== "all" || filterActive !== "all" ? "لا توجد نتائج مطابقة" : "لا توجد قوالب — أنشئ أول قالب"}</p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            <AnimatePresence mode="popLayout">
              {filteredTemplates.map((t: any, idx: number) => (
                <motion.div
                  key={t.id}
                  layout
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ delay: idx * 0.03 }}
                  className={`bg-card/40 border rounded-xl p-4 transition-colors ${
                    !t.isActive ? "opacity-60 border-white/5" : "border-white/10"
                  } ${selectedIds.has(t.id) ? "ring-2 ring-primary border-primary" : ""}`}
                >
                  {/* Card header */}
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex items-start gap-2 flex-1 min-w-0">
                      {bulkMode && (
                        <button onClick={() => toggleSelect(t.id)} className="mt-0.5 shrink-0">
                          {selectedIds.has(t.id)
                            ? <CheckSquare className="w-5 h-5 text-primary" />
                            : <Square className="w-5 h-5 text-muted-foreground" />
                          }
                        </button>
                      )}
                      <div className="min-w-0">
                        <div className="font-medium flex items-center gap-2 flex-wrap">
                          <span className="truncate">{t.name}</span>
                          <span className="text-xs bg-muted px-2 py-0.5 rounded shrink-0">{getCategoryLabel(t.category)}</span>
                          {!t.isActive && <span className="text-xs bg-red-500/20 text-red-400 px-2 py-0.5 rounded">معطّل</span>}
                        </div>
                        {t.shortcut && (
                          <div className="text-xs text-primary/80 mt-0.5 font-mono">/{t.shortcut}</div>
                        )}
                        {t.tags && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {t.tags.split(",").filter(Boolean).map((tag: string, i: number) => (
                              <span key={i} className="text-[10px] bg-blue-500/10 text-blue-400 px-1.5 py-0.5 rounded">{tag.trim()}</span>
                            ))}
                          </div>
                        )}
                        {t.variables && (
                          <div className="text-xs text-muted-foreground mt-1">
                            المتغيرات: {t.variables}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button onClick={() => handleToggleActive(t)} className="p-1.5 hover:bg-accent rounded-lg" title={t.isActive ? "تعطيل" : "تفعيل"} disabled={!canAdmin}>
                        {t.isActive ? <ToggleRight className="w-4 h-4 text-green-400" /> : <ToggleLeft className="w-4 h-4 text-muted-foreground" />}
                      </button>
                      <button onClick={() => copyContent(t.content)} className="p-1.5 hover:bg-accent rounded-lg" title="نسخ المحتوى">
                        <Clipboard className="w-4 h-4" />
                      </button>
                      <button onClick={() => setPreview(t)} className="p-1.5 hover:bg-accent rounded-lg" title="معاينة">
                        <Eye className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleClone(t.id)} disabled={!canAdmin} className="p-1.5 hover:bg-accent rounded-lg" title="نسخ القالب">
                        <Copy className="w-4 h-4" />
                      </button>
                      <button onClick={() => openEdit(t)} className="p-1.5 hover:bg-accent rounded-lg" title="تعديل" disabled={!canAdmin}>
                        <Edit className="w-4 h-4" />
                      </button>
                      <button onClick={() => setShowDeleteConfirm(t.id)} disabled={!canAdmin} className="p-1.5 hover:bg-red-500/20 text-red-400 rounded-lg" title="حذف">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Content preview */}
                  <p className="text-sm text-muted-foreground line-clamp-3 whitespace-pre-wrap">{t.content}</p>

                  {/* Footer */}
                  <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground">
                    <span>استخدم {t.usageCount || 0} مرة</span>
                    <div className="flex items-center gap-2">
                      {(t.usageCount || 0) > 0 && (
                        <button onClick={() => handleResetUsage(t.id)} disabled={!canAdmin} className="hover:text-primary" title="إعادة تعيين العداد">
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      )}
                      <span>{new Date(t.createdAt).toLocaleDateString("ar-SA")}</span>
                    </div>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        )}

        {/* Create/Edit Modal */}
        {showModal && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-card border border-white/10 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto"
            >
              <div className="p-4 border-b border-white/10 flex items-center justify-between sticky top-0 bg-card z-10">
                <h3 className="font-semibold">{editing ? "تعديل القالب" : "قالب جديد"}</h3>
                <button onClick={() => void closeDraft()}><X className="w-5 h-5" /></button>
              </div>
              <form onSubmit={handleSubmit} className="p-4 space-y-4">
                {/* Name */}
                <div>
                  <label className="text-sm font-medium">اسم القالب *</label>
                  <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" placeholder="مثال: ترحيب جديد" />
                </div>

                {/* Category + Language */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-sm font-medium">التصنيف</label>
                    <select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                      {categories.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="text-sm font-medium">اللغة</label>
                    <select value={form.language} onChange={e => setForm({ ...form, language: e.target.value })} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2">
                      <option value="ar">العربية</option>
                      <option value="en">English</option>
                      <option value="both">مختلط</option>
                    </select>
                  </div>
                </div>

                {/* Content */}
                <div>
                  <label className="text-sm font-medium">المحتوى *</label>
                  <textarea
                    value={form.content}
                    onChange={e => setForm({ ...form, content: e.target.value })}
                    required
                    rows={5}
                    className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2"
                    placeholder="مرحباً {{name}}، شكراً لتواصلك معنا!"
                  />
                  {/* Quick variable buttons */}
                  <div className="flex flex-wrap gap-1 mt-2">
                    <span className="text-xs text-muted-foreground ml-1">إدراج:</span>
                    {builtinVars.map(v => (
                      <button
                        type="button"
                        key={v.name}
                        onClick={() => insertVariable(v.name)}
                        className="text-xs bg-primary/10 text-primary px-2 py-0.5 rounded hover:bg-primary/20"
                      >
                        {`{{${v.name}}}`}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Variables */}
                <div>
                  <label className="text-sm font-medium">متغيرات مخصصة <span className="text-muted-foreground">(مفصولة بفاصلة)</span></label>
                  <input value={form.variables} onChange={e => setForm({ ...form, variables: e.target.value })} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" placeholder="product, order_id, amount" dir="ltr" />
                </div>

                {/* Shortcut */}
                <div>
                  <label className="text-sm font-medium">اختصار سريع</label>
                  <div className="flex items-center mt-1 bg-black/30 border border-white/10 rounded-lg overflow-hidden">
                    <span className="px-3 text-muted-foreground">/</span>
                    <input
                      value={form.shortcut}
                      onChange={e => setForm({ ...form, shortcut: e.target.value.replace(/\s/g, "").toLowerCase() })}
                      className="flex-1 bg-transparent py-2 pl-3 outline-none"
                      placeholder="price"
                      dir="ltr"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground mt-1">اختصار للاستخدام السريع في المحادثات</p>
                </div>

                {/* Tags */}
                <div>
                  <label className="text-sm font-medium">وسوم <span className="text-muted-foreground">(مفصولة بفاصلة)</span></label>
                  <input value={form.tags} onChange={e => setForm({ ...form, tags: e.target.value })} className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2" placeholder="مهم, مبيعات, دعم فني" />
                </div>

                {/* Active */}
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={form.isActive} onChange={e => setForm({ ...form, isActive: e.target.checked })} className="w-4 h-4" />
                  <span className="text-sm">تفعيل القالب</span>
                </label>

                <button
                  type="submit"
                  disabled={create.isPending || update.isPending}
                  className="w-full bg-primary text-primary-foreground py-2.5 rounded-lg hover:bg-primary/90 disabled:opacity-50"
                >
                  {create.isPending || update.isPending ? "جاري الحفظ..." : "حفظ"}
                </button>
              </form>
            </motion.div>
          </div>
        )}

        {/* Preview Modal — Safe render without dangerouslySetInnerHTML */}
        {preview && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4" onClick={() => setPreview(null)}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-card border border-white/10 rounded-2xl w-full max-w-md"
              onClick={e => e.stopPropagation()}
            >
              <div className="p-4 border-b border-white/10 flex items-center justify-between">
                <h3 className="font-semibold">{preview.name}</h3>
                <div className="flex items-center gap-2">
                  <span className="text-xs bg-muted px-2 py-0.5 rounded">{getCategoryLabel(preview.category)}</span>
                  <button onClick={() => setPreview(null)}><X className="w-5 h-5" /></button>
                </div>
              </div>
              <div className="p-4">
                <p className="text-xs text-muted-foreground mb-2">معاينة مع بيانات تجريبية:</p>
                <div className="bg-primary/10 border border-primary/20 rounded-xl p-4 whitespace-pre-wrap text-sm">
                  {renderPreviewContent(preview.content).map((part, i) => (
                    part.type === "var"
                      ? <span key={i} className="text-primary font-medium bg-primary/20 px-1 rounded">{part.value}</span>
                      : <span key={i}>{part.value}</span>
                  ))}
                </div>
                {preview.variables && (
                  <div className="mt-3 text-xs text-muted-foreground">
                    <span className="font-medium">المتغيرات:</span> {preview.variables}
                  </div>
                )}
                {preview.shortcut && (
                  <div className="mt-2 text-xs text-muted-foreground">
                    <span className="font-medium">اختصار:</span> <code className="text-primary">/{preview.shortcut}</code>
                  </div>
                )}
                {preview.tags && (
                  <div className="mt-2 flex flex-wrap gap-1">
                    {preview.tags.split(",").filter(Boolean).map((tag: string, i: number) => (
                      <span key={i} className="text-[10px] bg-blue-500/10 text-blue-400 px-1.5 py-0.5 rounded">{tag.trim()}</span>
                    ))}
                  </div>
                )}
                <div className="mt-3 flex items-center gap-3 text-xs text-muted-foreground">
                  <span>استخدم {preview.usageCount || 0} مرة</span>
                  <span>{preview.isActive ? "مفعّل ✅" : "معطّل ⏸"}</span>
                </div>
              </div>
              <div className="p-4 border-t border-white/10 flex gap-2">
                <button onClick={() => copyContent(preview.content)} className="flex-1 bg-white/10 py-2 rounded-lg hover:bg-white/20 flex items-center justify-center gap-2 text-sm">
                  <Clipboard className="w-4 h-4" /> نسخ المحتوى
                </button>
                <button onClick={() => setPreview(null)} className="flex-1 bg-white/10 py-2 rounded-lg hover:bg-white/20 text-sm">
                  إغلاق
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Delete Confirmation Modal */}
        {showDeleteConfirm !== null && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-card border border-white/10 rounded-2xl w-full max-w-sm p-6 text-center"
            >
              <AlertTriangle className="w-12 h-12 text-red-400 mx-auto mb-3" />
              <h3 className="font-semibold text-lg mb-2">تأكيد الحذف</h3>
              <p className="text-muted-foreground text-sm mb-4">هل أنت متأكد من حذف هذا القالب؟ لا يمكن التراجع عن هذا الإجراء.</p>
              <div className="flex gap-2">
                <button onClick={() => setShowDeleteConfirm(null)} className="flex-1 bg-white/10 py-2 rounded-lg hover:bg-white/20">إلغاء</button>
                <button onClick={() => handleDelete(showDeleteConfirm)} className="flex-1 bg-red-500 text-white py-2 rounded-lg hover:bg-red-600" disabled={!canAdmin}>حذف</button>
              </div>
            </motion.div>
          </div>
        )}

        {/* Bulk Delete Confirmation */}
        {showBulkConfirm === "delete" && (
          <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50 p-4">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-card border border-white/10 rounded-2xl w-full max-w-sm p-6 text-center"
            >
              <AlertTriangle className="w-12 h-12 text-red-400 mx-auto mb-3" />
              <h3 className="font-semibold text-lg mb-2">حذف {selectedIds.size} قالب</h3>
              <p className="text-muted-foreground text-sm mb-4">هل أنت متأكد من حذف القوالب المحددة؟</p>
              <div className="flex gap-2">
                <button onClick={() => setShowBulkConfirm(null)} className="flex-1 bg-white/10 py-2 rounded-lg hover:bg-white/20">إلغاء</button>
                <button onClick={() => handleBulkAction("delete")} className="flex-1 bg-red-500 text-white py-2 rounded-lg hover:bg-red-600" disabled={!canAdmin}>حذف الكل</button>
              </div>
            </motion.div>
          </div>
        )}
      </div>
    </Layout>
  );
}
