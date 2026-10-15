import { useFormDraft } from "@/hooks/use-form-draft";
import { ResourceError } from "@/components/resource-state";
import { usePermissions } from "@/hooks/use-permissions";
import { useConfirm } from "@/components/confirm-dialog";
/**
 * Contacts Page — Enhanced Professional Design v2
 * إدارة جهات الاتصال مع إحصائيات، فلاتر، عرض متنوع، استيراد/تصدير، وإجراءات جماعية
 */

import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { Layout } from "@/components/layout";
import { useContacts, useContactMutations } from "@/hooks/use-api";
import {
  Plus, Search, Ban, CheckCircle, Trash2, Edit, X, User, Phone, Users,
  Download, Upload, LayoutGrid, LayoutList, Check, ChevronDown,
  MessageSquare, Shield, Star, UserPlus, Filter, Clock, AlertTriangle,
  Crown, UserCheck, UserX, Hash, FileText, ArrowUpDown, Eye,
  RotateCcw, Send, Copy, MoreVertical, Tag, Info, Globe, Smartphone,
  Facebook, Camera,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { format } from "date-fns";
import { useIsMobile } from "@/hooks/use-mobile";
import { useToast } from "@/hooks/use-toast";

// ─── Categories ───
const categories = [
  { value: "normal", label: "عادي", color: "bg-gray-500", textColor: "text-gray-400", bgLight: "bg-gray-500/10", icon: User },
  { value: "vip", label: "VIP", color: "bg-yellow-500", textColor: "text-yellow-400", bgLight: "bg-yellow-500/10", icon: Crown },
  { value: "blocked", label: "محظور", color: "bg-red-500", textColor: "text-red-400", bgLight: "bg-red-500/10", icon: Ban },
  { value: "whitelist", label: "القائمة البيضاء", color: "bg-green-500", textColor: "text-green-400", bgLight: "bg-green-500/10", icon: Shield },
];

const platformIcons: Record<string, { icon: any; label: string; color: string }> = {
  whatsapp: { icon: Smartphone, label: "واتساب", color: "text-green-400" },
  telegram: { icon: Send, label: "تليجرام", color: "text-sky-500" },
  messenger: { icon: Facebook, label: "ماسنجر", color: "text-blue-600" },
  instagram: { icon: Camera, label: "إنستقرام", color: "text-pink-600" },
  other: { icon: Globe, label: "أخرى", color: "text-gray-400" },
};

// ─── Animated Counter Hook ───
function useAnimatedCounter(target: number, duration = 800) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (target === 0) { setCount(0); return; }
    const start = performance.now();
    let raf: number;
    function tick(now: number) {
      const elapsed = now - start;
      const progress = Math.min(elapsed / duration, 1);
      const eased = 1 - Math.pow(1 - progress, 4);
      setCount(Math.round(eased * target));
      if (progress < 1) raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return count;
}

// ─── Skeleton Components ───
function SkeletonPulse({ className }: { className?: string }) {
  return <div className={`animate-pulse bg-white/5 rounded-xl ${className}`} />;
}

function StatCardSkeleton() {
  return (
    <div className="bg-card/40 border border-white/10 rounded-2xl p-4">
      <div className="flex items-center gap-3">
        <SkeletonPulse className="w-10 h-10 rounded-xl" />
        <div className="flex-1 space-y-2">
          <SkeletonPulse className="h-3 w-16" />
          <SkeletonPulse className="h-6 w-10" />
        </div>
      </div>
    </div>
  );
}

function ContactCardSkeleton() {
  return (
    <div className="bg-card/40 border border-white/10 rounded-2xl p-4 space-y-3">
      <div className="flex items-center gap-3">
        <SkeletonPulse className="w-12 h-12 rounded-full" />
        <div className="flex-1 space-y-2">
          <SkeletonPulse className="h-4 w-24" />
          <SkeletonPulse className="h-3 w-32" />
        </div>
      </div>
      <div className="flex gap-2">
        <SkeletonPulse className="h-6 w-14 rounded-full" />
        <SkeletonPulse className="h-6 w-20 rounded-full" />
      </div>
    </div>
  );
}

function ContactRowSkeleton() {
  return (
    <div className="bg-card/40 border border-white/10 rounded-xl p-3 sm:p-4 flex items-center gap-3">
      <SkeletonPulse className="w-5 h-5 rounded" />
      <SkeletonPulse className="w-10 h-10 rounded-full" />
      <div className="flex-1 space-y-2">
        <SkeletonPulse className="h-4 w-28" />
        <SkeletonPulse className="h-3 w-40" />
      </div>
      <SkeletonPulse className="h-8 w-20 rounded-lg" />
    </div>
  );
}

// ─── Stat Card ───
function StatCard({ icon: Icon, label, value, color, bgColor }: {
  icon: any; label: string; value: number; color: string; bgColor: string;
}) {
  const animatedValue = useAnimatedCounter(value);
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-card/40 border border-white/10 rounded-2xl p-4 hover:border-white/20 transition-all"
    >
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 ${bgColor} rounded-xl flex items-center justify-center`}>
          <Icon className={`w-5 h-5 ${color}`} />
        </div>
        <div>
          <p className="text-xs text-muted-foreground">{label}</p>
          <p className="text-xl font-bold">{animatedValue}</p>
        </div>
      </div>
    </motion.div>
  );
}

// ─── Contact Detail Panel ───
function ContactDetailPanel({ contact, onClose, onEdit, onBlock, onUnblock, onSetWarnings }: {
  contact: any;
  onClose: () => void;
  onEdit: (c: any) => void;
  onBlock: (c: any) => void;
  onUnblock: (id: number) => void;
  onSetWarnings: (c: any, value: number) => void;
}) {
  const { canAdmin, canManage } = usePermissions();

  const { toast } = useToast();
  const [editingWarnings, setEditingWarnings] = useState(false);
  const [warningValue, setWarningValue] = useState(contact.warnings || 0);
  const cat = categories.find(c => c.value === contact.category);
  const plat = platformIcons[contact.platform] || platformIcons.other;
  const PlatIcon = plat.icon;
  const isGroup = contact.phone?.includes("-");

  function copyPhone() {
    navigator.clipboard.writeText(contact.phone);
    toast({ title: "تم النسخ", description: "تم نسخ رقم الهاتف" });
  }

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
        {/* Header with gradient */}
        <div className={`relative p-6 pb-16 ${
          contact.isBlocked ? "bg-gradient-to-br from-red-500/20 to-red-900/10" :
          contact.category === "vip" ? "bg-gradient-to-br from-yellow-500/20 to-amber-900/10" :
          "bg-gradient-to-br from-primary/20 to-primary/5"
        }`}>
          <button onClick={onClose} className="absolute top-3 left-3 p-1.5 rounded-lg bg-black/20 hover:bg-black/40 transition-colors">
            <X className="w-5 h-5" />
          </button>
          <div className="flex items-end gap-4">
            <div className={`w-20 h-20 rounded-2xl flex items-center justify-center shadow-lg ${
              contact.isBlocked ? "bg-red-500/20" : isGroup ? "bg-blue-500/20" : cat?.bgLight || "bg-primary/20"
            }`}>
              {isGroup ? (
                <Users className="w-10 h-10 text-blue-400" />
              ) : (
                <User className={`w-10 h-10 ${contact.isBlocked ? "text-red-400" : cat?.textColor || "text-primary"}`} />
              )}
            </div>
          </div>
        </div>

        {/* Info */}
        <div className="px-6 -mt-10 relative" dir="rtl">
          <div className="bg-card border border-white/10 rounded-xl p-4 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <h2 className="text-lg font-bold">{contact.name || "بدون اسم"}</h2>
                <div className="flex items-center gap-2 mt-1">
                  <button onClick={copyPhone} className="text-sm text-muted-foreground font-mono hover:text-white transition-colors flex items-center gap-1" dir="ltr">
                    {contact.phone}
                    <Copy className="w-3 h-3" />
                  </button>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <span className={`w-2.5 h-2.5 rounded-full ${cat?.color}`} />
                <span className="text-sm font-medium">{cat?.label}</span>
              </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-black/20 rounded-lg p-2.5 text-center">
                <MessageSquare className="w-4 h-4 text-blue-400 mx-auto mb-1" />
                <p className="text-lg font-bold">{contact.totalMessages || 0}</p>
                <p className="text-[10px] text-muted-foreground">الرسائل</p>
              </div>
              <div className="bg-black/20 rounded-lg p-2.5 text-center group/warn relative">
                <AlertTriangle className="w-4 h-4 text-yellow-400 mx-auto mb-1" />
                {editingWarnings ? (
                  <div className="flex items-center justify-center gap-1">
                    <button onClick={() => setWarningValue(Math.max(0, warningValue - 1))} className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center text-xs">-</button>
                    <input type="number" value={warningValue} onChange={e => setWarningValue(Math.max(0, Number(e.target.value)))}
                      className="w-10 bg-black/30 border border-white/10 rounded text-center text-sm py-0.5 focus:outline-none focus:border-primary/50" min="0" />
                    <button onClick={() => setWarningValue(warningValue + 1)} className="w-5 h-5 rounded bg-white/10 hover:bg-white/20 flex items-center justify-center text-xs">+</button>
                  </div>
                ) : (
                  <p className="text-lg font-bold">{contact.warnings || 0}</p>
                )}
                <p className="text-[10px] text-muted-foreground">التحذيرات</p>
                {editingWarnings ? (
                  <div className="flex items-center justify-center gap-1 mt-1">
                    <button onClick={() => { onSetWarnings(contact, warningValue); setEditingWarnings(false); }}
                      className="text-[9px] bg-green-500/20 text-green-400 px-1.5 py-0.5 rounded hover:bg-green-500/30 transition-colors" disabled={!canManage}>حفظ</button>
                    <button onClick={() => { setEditingWarnings(false); setWarningValue(contact.warnings || 0); }}
                      className="text-[9px] bg-white/10 text-muted-foreground px-1.5 py-0.5 rounded hover:bg-white/20 transition-colors">إلغاء</button>
                  </div>
                ) : (
                  <button onClick={() => setEditingWarnings(true)}
                    className="absolute top-1 left-1 p-0.5 rounded opacity-0 group-hover/warn:opacity-100 hover:bg-white/10 transition-all" title="تعديل التحذيرات">
                    <Edit className="w-2.5 h-2.5 text-muted-foreground" />
                  </button>
                )}
              </div>
              <div className="bg-black/20 rounded-lg p-2.5 text-center">
                <PlatIcon className={`w-4 h-4 ${plat.color} mx-auto mb-1`} />
                <p className="text-sm font-bold">{plat.label}</p>
                <p className="text-[10px] text-muted-foreground">المنصة</p>
              </div>
            </div>

            {/* Block info */}
            {contact.isBlocked && (
              <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3">
                <div className="flex items-center gap-2 text-red-400 text-sm font-medium">
                  <Ban className="w-4 h-4" /> محظور
                </div>
                {contact.blockReason && (
                  <p className="text-xs text-muted-foreground mt-1">السبب: {contact.blockReason}</p>
                )}
                {contact.blockedAt && (
                  <p className="text-xs text-muted-foreground">منذ: {format(new Date(contact.blockedAt), "d/M/yyyy HH:mm")}</p>
                )}
                {contact.blockExpiresAt && (
                  <p className="text-xs text-muted-foreground">ينتهي: {format(new Date(contact.blockExpiresAt), "d/M/yyyy HH:mm")}</p>
                )}
              </div>
            )}

            {/* Notes */}
            {contact.notes && (
              <div className="bg-black/10 rounded-lg p-3">
                <p className="text-xs text-muted-foreground mb-1 flex items-center gap-1"><FileText className="w-3 h-3" /> ملاحظات</p>
                <p className="text-sm">{contact.notes}</p>
              </div>
            )}

            {/* Tags */}
            {contact.tags && (
              <div className="flex items-center gap-1.5 flex-wrap">
                <Tag className="w-3 h-3 text-muted-foreground" />
                {contact.tags.split(",").map((tag: string, i: number) => (
                  <span key={i} className="text-[11px] bg-primary/10 text-primary px-2 py-0.5 rounded-full">{tag.trim()}</span>
                ))}
              </div>
            )}

            {/* Dates */}
            <div className="text-xs text-muted-foreground space-y-1 pt-2 border-t border-white/5">
              {contact.lastMessageAt && (
                <p className="flex items-center gap-1.5">
                  <Clock className="w-3 h-3" /> آخر رسالة: {format(new Date(contact.lastMessageAt), "d/M/yyyy HH:mm")}
                </p>
              )}
              {contact.createdAt && (
                <p className="flex items-center gap-1.5">
                  <UserPlus className="w-3 h-3" /> تاريخ الإضافة: {format(new Date(contact.createdAt), "d/M/yyyy")}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="p-4 flex items-center gap-2 flex-wrap" dir="rtl">
          <button
            onClick={() => { onClose(); onEdit(contact); }}
            className="flex-1 px-4 py-2.5 bg-primary/10 text-primary hover:bg-primary/20 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-colors" disabled={!canManage}
          >
            <Edit className="w-4 h-4" /> تعديل
          </button>
          {contact.isBlocked ? (
            <button
              onClick={() => { onUnblock(contact.id); onClose(); }}
              className="flex-1 px-4 py-2.5 bg-green-500/10 text-green-400 hover:bg-green-500/20 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-colors" disabled={!canManage}
            >
              <CheckCircle className="w-4 h-4" /> فك الحظر
            </button>
          ) : (
            <button
              onClick={() => { onClose(); onBlock(contact); }}
              className="flex-1 px-4 py-2.5 bg-red-500/10 text-red-400 hover:bg-red-500/20 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-colors" disabled={!canManage}
            >
              <Ban className="w-4 h-4" /> حظر
            </button>
          )}
          {contact.warnings > 0 && (
            <button
              onClick={() => { onSetWarnings(contact, 0); onClose(); }}
              className="px-4 py-2.5 bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20 rounded-xl text-sm font-medium flex items-center justify-center gap-2 transition-colors"
              title="إعادة تعيين التحذيرات" disabled={!canManage}
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════════════════════
// MAIN PAGE
// ═══════════════════════════════════════════════════════════
export default function ContactsPage() {
  const { canAdmin, canManage } = usePermissions();

  const confirm = useConfirm();
  const isMobile = useIsMobile();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [filterCategory, setFilterCategory] = useState<string>("");
  const [filterBlocked, setFilterBlocked] = useState<string>("");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [showModal, setShowModal] = useState(false);
  const [showBlockModal, setShowBlockModal] = useState(false);
  const [blockTarget, setBlockTarget] = useState<any>(null);
  const [blockForm, setBlockForm] = useState({ reason: "", duration: 3600 });
  const [editing, setEditing] = useState<any>(null);
  const [viewingContact, setViewingContact] = useState<any>(null);
  const [sortBy, setSortBy] = useState<"newest" | "name" | "messages">("newest");
  const [form, setForm] = useState({ phone: "", name: "", category: "normal", notes: "", platform: "whatsapp", tags: "" });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [page, setPage] = useState(1);
  const perPage = 50;

  const { data: contacts = [], isLoading, isError, refetch } = useContacts({ search, category: filterCategory, blocked: filterBlocked });
  const { create, update, remove, block, unblock } = useContactMutations();

  // ─── Computed Stats ───
  const stats = useMemo(() => {
    const all = contacts as any[];
    return {
      total: all.length,
      active: all.filter((c: any) => !c.isBlocked).length,
      blocked: all.filter((c: any) => c.isBlocked).length,
      vip: all.filter((c: any) => c.category === "vip").length,
      whatsapp: all.filter((c: any) => c.platform === "whatsapp").length,
      telegram: all.filter((c: any) => c.platform === "telegram").length,
      totalMessages: all.reduce((sum: number, c: any) => sum + (c.totalMessages || 0), 0),
      withWarnings: all.filter((c: any) => (c.warnings || 0) > 0).length,
    };
  }, [contacts]);

  // ─── Sorted contacts ───
  const sortedContacts = useMemo(() => {
    const list = [...(contacts as any[])];
    switch (sortBy) {
      case "name":
        return list.sort((a, b) => (a.name || "").localeCompare(b.name || "", "ar"));
      case "messages":
        return list.sort((a, b) => (b.totalMessages || 0) - (a.totalMessages || 0));
      default:
        return list;
    }
  }, [contacts, sortBy]);

  // ─── Paginated contacts ───
  const totalPages = Math.ceil(sortedContacts.length / perPage);
  const paginatedContacts = useMemo(() => {
    const start = (page - 1) * perPage;
    return sortedContacts.slice(start, start + perPage);
  }, [sortedContacts, page]);

  // Reset page when filters change
  useEffect(() => { setPage(1); }, [search, filterCategory, filterBlocked, sortBy]);

  // ─── Selection ───
  const isAllSelected = paginatedContacts.length > 0 && paginatedContacts.every((c: any) => selectedIds.has(c.id));
  const toggleSelectAll = useCallback(() => {
    if (isAllSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(paginatedContacts.map((c: any) => c.id)));
    }
  }, [paginatedContacts, isAllSelected]);

  const toggleSelect = useCallback((id: number) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }, []);

  // ─── Modal ───
  function openNew() {
    setEditing(null);
    setForm({ phone: "", name: "", category: "normal", notes: "", platform: "whatsapp", tags: "" });
    setShowModal(true);
  }

  function openEdit(c: any) {
    setEditing(c);
    setForm({
      phone: c.phone || "",
      name: c.name || "",
      category: c.category || "normal",
      notes: c.notes || "",
      platform: c.platform || "whatsapp",
      tags: c.tags || "",
    });
    setShowModal(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    try {
      if (editing) {
        // Only send fields that updateContactSchema accepts (no phone)
        await update.mutateAsync({
          id: editing.id,
          data: {
            name: form.name || null,
            category: form.category,
            notes: form.notes || null,
            platform: form.platform,
            tags: form.tags || null,
          },
        });
        toast({ title: "تم الحفظ", description: "تم تحديث جهة الاتصال بنجاح" });
      } else {
        await create.mutateAsync({
          phone: form.phone,
          name: form.name || null,
          category: form.category,
          notes: form.notes || null,
          platform: form.platform,
          tags: form.tags || null,
        });
        toast({ title: "تمت الإضافة", description: "تم إضافة جهة الاتصال بنجاح" });
      }
      setShowModal(false);
    } catch (err: any) {
      const msg = err?.message || "حدث خطأ";
      toast({ title: "خطأ", description: msg, variant: "destructive" });
    }
  }

  // ─── Block with dialog ───
  function openBlockDialog(c: any) {
    setBlockTarget(c);
    setBlockForm({ reason: "", duration: 3600 });
    setShowBlockModal(true);
  }

  async function handleBlock(e: React.FormEvent) {
    e.preventDefault();
    if (!blockTarget) return;
    try {
      await block.mutateAsync({
        id: blockTarget.id,
        reason: blockForm.reason || "حظر يدوي",
        duration: blockForm.duration,
      });
      toast({ title: "تم الحظر", description: "تم حظر " + (blockTarget.name || blockTarget.phone) });
      setShowBlockModal(false);
    } catch (err: any) {
      toast({ title: "خطأ", description: err?.message || "فشل الحظر", variant: "destructive" });
    }
  }

  // ─── Set warnings to specific value ───
  async function setWarnings(c: any, value: number) {
    try {
      await update.mutateAsync({ id: c.id, data: { warnings: value } });
      if (value === 0) {
        toast({ title: "تم", description: "تم إعادة تعيين التحذيرات" });
      } else {
        toast({ title: "تم", description: "تم تحديث التحذيرات إلى " + value });
      }
    } catch {
      toast({ title: "خطأ", description: "فشل تحديث التحذيرات", variant: "destructive" });
    }
  }

  // ─── Bulk Actions ───
  async function bulkDelete() {
    if (!await confirm("حذف " + selectedIds.size + " جهة اتصال نهائيا؟")) return;
    let count = 0;
    for (const id of Array.from(selectedIds)) {
      try { await remove.mutateAsync(id); count++; } catch {}
    }
    toast({ title: "تم الحذف", description: "تم حذف " + count + " جهة اتصال" });
    setSelectedIds(new Set());
  }

  async function bulkBlock() {
    if (!await confirm("حظر " + selectedIds.size + " جهة اتصال؟")) return;
    let count = 0;
    for (const id of Array.from(selectedIds)) {
      try { await block.mutateAsync({ id, reason: "حظر جماعي" }); count++; } catch {}
    }
    toast({ title: "تم الحظر", description: "تم حظر " + count + " جهة اتصال" });
    setSelectedIds(new Set());
  }

  async function bulkUnblock() {
    let count = 0;
    for (const id of Array.from(selectedIds)) {
      try { await unblock.mutateAsync(id); count++; } catch {}
    }
    toast({ title: "تم فك الحظر", description: "تم فك حظر " + count + " جهة اتصال" });
    setSelectedIds(new Set());
  }

  async function handleUnblock(id: number) {
    try {
      await unblock.mutateAsync(id);
      toast({ title: "تم فك الحظر", description: "تم فك الحظر بنجاح" });
    } catch {
      toast({ title: "خطأ", description: "فشل فك الحظر", variant: "destructive" });
    }
  }

  async function handleDelete(c: any) {
    if (!await confirm("حذف \"" + (c.name || c.phone) + "\" نهائيا؟")) return;
    try {
      await remove.mutateAsync(c.id);
      toast({ title: "تم الحذف", description: "تم حذف جهة الاتصال" });
    } catch {
      toast({ title: "خطأ", description: "فشل الحذف", variant: "destructive" });
    }
  }

  // ─── CSV Export ───
  function exportCSV() {
    const rows = (contacts as any[]).map((c: any) => ({
      phone: c.phone,
      name: c.name || "",
      category: categories.find(cat => cat.value === c.category)?.label || c.category,
      platform: c.platform,
      messages: c.totalMessages,
      blocked: c.isBlocked ? "نعم" : "لا",
      warnings: c.warnings || 0,
      notes: c.notes || "",
      tags: c.tags || "",
    }));
    if (rows.length === 0) return;
    const headers = ["الهاتف", "الاسم", "التصنيف", "المنصة", "الرسائل", "محظور", "التحذيرات", "ملاحظات", "الوسوم"];
    const keys = ["phone", "name", "category", "platform", "messages", "blocked", "warnings", "notes", "tags"] as const;
    const csv = [
      headers.join(","),
      ...rows.map(r => keys.map(k => "\"" + (r as any)[k] + "\"").join(","))
    ].join("\n");
    const BOM = "\uFEFF";
    const blob = new Blob([BOM + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "contacts_" + format(new Date(), "yyyy-MM-dd") + ".csv";
    a.click();
    URL.revokeObjectURL(url);
    toast({ title: "تم التصدير", description: "تم تصدير " + rows.length + " جهة اتصال" });
  }

  // ─── CSV Import ───
  function handleImportCSV(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const text = ev.target?.result as string;
      const lines = text.split("\n").filter(l => l.trim());
      if (lines.length < 2) return;
      let imported = 0;
      for (let i = 1; i < lines.length; i++) {
        const cols = lines[i].split(",").map(c => c.replace(/^"|"$/g, "").trim());
        if (cols[0]) {
          const catValue = categories.find(c => c.label === cols[2])?.value || "normal";
          try {
            await create.mutateAsync({
              phone: cols[0],
              name: cols[1] || "",
              category: catValue,
              platform: cols[3] || "whatsapp",
              notes: cols[7] || "",
            });
            imported++;
          } catch { /* skip duplicates */ }
        }
      }
      toast({ title: "تم الاستيراد", description: "تم استيراد " + imported + " جهة اتصال" });
    };
    reader.readAsText(file);
    e.target.value = "";
  }

  // ═══════════════════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════════════════
  const closeDraft = useFormDraft(showModal, form, () => setShowModal(false));
  if (isError) return <Layout><ResourceError retry={() => { void refetch(); }} /></Layout>;

  return (
    <Layout>
      <div className="space-y-5 w-full" dir="rtl">

        {/* ─── Header ─── */}
        <header className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
              <Users className="w-6 h-6 text-primary" />
              جهات الاتصال
            </h1>
            <p className="text-sm text-muted-foreground mt-0.5">
              {stats.total} جهة اتصال &middot; {stats.totalMessages.toLocaleString()} رسالة
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <input ref={fileInputRef} type="file" accept=".csv" className="hidden" onChange={handleImportCSV} />
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-3 py-2 rounded-xl bg-card/60 border border-white/10 hover:border-white/20 text-sm flex items-center gap-1.5 transition-colors" disabled={!canManage}
            >
              <Upload className="w-4 h-4" /> {!isMobile && "استيراد"}
            </button>
            <button
              onClick={exportCSV}
              className="px-3 py-2 rounded-xl bg-card/60 border border-white/10 hover:border-white/20 text-sm flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-4 h-4" /> {!isMobile && "تصدير"}
            </button>
            <button
              onClick={openNew}
              className="px-3 py-2 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-sm flex items-center gap-1.5 transition-colors" disabled={!canManage}
            >
              <Plus className="w-4 h-4" /> إضافة
            </button>
          </div>
        </header>

        {/* ─── Stats Cards ─── */}
        {isLoading ? (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[1, 2, 3, 4].map(i => <StatCardSkeleton key={i} />)}
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard icon={Users} label="الإجمالي" value={stats.total} color="text-blue-400" bgColor="bg-blue-500/10" />
            <StatCard icon={UserCheck} label="النشطين" value={stats.active} color="text-green-400" bgColor="bg-green-500/10" />
            <StatCard icon={UserX} label="المحظورين" value={stats.blocked} color="text-red-400" bgColor="bg-red-500/10" />
            <StatCard icon={Crown} label="VIP" value={stats.vip} color="text-yellow-400" bgColor="bg-yellow-500/10" />
          </div>
        )}

        {/* ─── Filters & Controls ─── */}
        <div className="bg-card/30 border border-white/10 rounded-2xl p-3 sm:p-4 space-y-3">
          <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="بحث بالاسم أو الرقم..."
                className="w-full bg-black/20 border border-white/10 rounded-xl pr-10 pl-9 py-2.5 text-sm focus:border-primary/50 focus:outline-none transition-colors"
              />
              {search && (
                <button onClick={() => setSearch("")} className="absolute left-3 top-1/2 -translate-y-1/2">
                  <X className="w-3.5 h-3.5 text-muted-foreground hover:text-white" />
                </button>
              )}
            </div>
            <select
              value={sortBy}
              onChange={e => setSortBy(e.target.value as any)}
              className="bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm"
            >
              <option value="newest">الأحدث</option>
              <option value="name">الاسم</option>
              <option value="messages">الرسائل</option>
            </select>
            <div className="flex rounded-xl border border-white/10 overflow-hidden">
              <button
                onClick={() => setViewMode("list")}
                className={`p-2.5 transition-colors ${viewMode === "list" ? "bg-primary/20 text-primary" : "hover:bg-white/5"}`}
              >
                <LayoutList className="w-4 h-4" />
              </button>
              <button
                onClick={() => setViewMode("grid")}
                className={`p-2.5 transition-colors ${viewMode === "grid" ? "bg-primary/20 text-primary" : "hover:bg-white/5"}`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              onClick={() => { setFilterCategory(""); setFilterBlocked(""); }}
              className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                !filterCategory && !filterBlocked
                  ? "bg-primary/20 text-primary border border-primary/30"
                  : "bg-white/5 text-muted-foreground border border-transparent hover:bg-white/10"
              }`}
            >
              الكل ({stats.total})
            </button>
            {categories.map(cat => {
              const count = cat.value === "blocked"
                ? stats.blocked
                : (contacts as any[]).filter((c: any) => c.category === cat.value).length;
              return (
                <button
                  key={cat.value}
                  onClick={() => {
                    if (cat.value === "blocked") {
                      setFilterCategory("");
                      setFilterBlocked(filterBlocked === "true" ? "" : "true");
                    } else {
                      setFilterBlocked("");
                      setFilterCategory(filterCategory === cat.value ? "" : cat.value);
                    }
                  }}
                  className={`px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 transition-all ${
                    (cat.value === "blocked" ? filterBlocked === "true" : filterCategory === cat.value)
                      ? cat.bgLight + " " + cat.textColor + " border border-current/30"
                      : "bg-white/5 text-muted-foreground border border-transparent hover:bg-white/10"
                  }`}
                >
                  <span className={"w-2 h-2 rounded-full " + cat.color} />
                  {cat.label} ({count})
                </button>
              );
            })}
            {stats.withWarnings > 0 && (
              <span className="px-3 py-1.5 rounded-full text-xs font-medium flex items-center gap-1.5 bg-yellow-500/5 text-yellow-400 border border-transparent">
                <AlertTriangle className="w-3 h-3" /> بتحذيرات ({stats.withWarnings})
              </span>
            )}
          </div>
        </div>

        {/* ─── Bulk Actions Bar ─── */}
        <AnimatePresence>
          {selectedIds.size > 0 && (
            <motion.div
              initial={{ opacity: 0, y: -10, height: 0 }}
              animate={{ opacity: 1, y: 0, height: "auto" }}
              exit={{ opacity: 0, y: -10, height: 0 }}
              className="bg-primary/5 border border-primary/20 rounded-2xl p-3 flex items-center justify-between flex-wrap gap-2"
            >
              <div className="flex items-center gap-2 text-sm">
                <div className="w-7 h-7 bg-primary/20 rounded-lg flex items-center justify-center">
                  <Check className="w-4 h-4 text-primary" />
                </div>
                <span>تم تحديد <strong>{selectedIds.size}</strong> جهة اتصال</span>
                <button onClick={() => setSelectedIds(new Set())} className="text-xs text-muted-foreground hover:text-white underline">إلغاء التحديد</button>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={bulkUnblock}
                  className="px-3 py-1.5 rounded-lg bg-green-500/10 text-green-400 hover:bg-green-500/20 text-xs font-medium flex items-center gap-1" disabled={!canManage}
                >
                  <CheckCircle className="w-3.5 h-3.5" /> فك الحظر
                </button>
                <button
                  onClick={bulkBlock}
                  className="px-3 py-1.5 rounded-lg bg-orange-500/10 text-orange-400 hover:bg-orange-500/20 text-xs font-medium flex items-center gap-1" disabled={!canManage}
                >
                  <Ban className="w-3.5 h-3.5" /> حظر
                </button>
                <button
                  onClick={bulkDelete}
                  className="px-3 py-1.5 rounded-lg bg-red-500/10 text-red-400 hover:bg-red-500/20 text-xs font-medium flex items-center gap-1" disabled={!canAdmin}
                >
                  <Trash2 className="w-3.5 h-3.5" /> حذف
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ─── Contacts Display ─── */}
        {isLoading ? (
          viewMode === "grid" ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {[1, 2, 3, 4, 5, 6, 7, 8].map(i => <ContactCardSkeleton key={i} />)}
            </div>
          ) : (
            <div className="space-y-2">
              {[1, 2, 3, 4, 5, 6].map(i => <ContactRowSkeleton key={i} />)}
            </div>
          )
        ) : sortedContacts.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-16"
          >
            <div className="w-16 h-16 bg-card/40 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Users className="w-8 h-8 text-muted-foreground/30" />
            </div>
            <p className="text-muted-foreground font-medium">لا توجد جهات اتصال</p>
            <p className="text-sm text-muted-foreground/60 mt-1">أضف جهة اتصال جديدة أو استورد من ملف CSV</p>
            <button onClick={openNew} className="mt-4 px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm hover:bg-primary/90 inline-flex items-center gap-2" disabled={!canManage}>
              <Plus className="w-4 h-4" /> إضافة جهة اتصال
            </button>
          </motion.div>
        ) : viewMode === "grid" ? (
          /* ═══ Grid View ═══ */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
            {paginatedContacts.map((c: any, idx: number) => {
              const cat = categories.find(cat => cat.value === c.category);
              const plat = platformIcons[c.platform] || platformIcons.other;
              const PlatIcon = plat.icon;
              const isGroup = c.phone?.includes("-");
              const isSelected = selectedIds.has(c.id);
              return (
                <motion.div
                  key={c.id}
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: idx * 0.02 }}
                  className={"bg-card/40 border rounded-2xl p-4 group hover:border-white/20 transition-all relative " +
                    (c.isBlocked ? "border-red-500/20" : isSelected ? "border-primary/40 bg-primary/5" : "border-white/10")
                  }
                >
                  {/* Selection checkbox */}
                  <button
                    onClick={() => toggleSelect(c.id)}
                    className={"absolute top-3 left-3 w-5 h-5 rounded-md border transition-all flex items-center justify-center z-10 " +
                      (isSelected ? "bg-primary border-primary" : "border-white/20 group-hover:border-white/40")
                    }
                  >
                    {isSelected && <Check className="w-3 h-3 text-primary-foreground" />}
                  </button>

                  {/* Clickable card body */}
                  <div className="cursor-pointer" onClick={() => setViewingContact(c)}>
                    <div className="flex flex-col items-center text-center">
                      {/* Avatar */}
                      <div className={"w-14 h-14 rounded-full flex items-center justify-center mb-3 " +
                        (c.isBlocked ? "bg-red-500/15" : isGroup ? "bg-blue-500/15" : cat?.bgLight || "bg-primary/15")
                      }>
                        {isGroup ? (
                          <Users className="w-7 h-7 text-blue-400" />
                        ) : (
                          <User className={"w-7 h-7 " + (c.isBlocked ? "text-red-400" : cat?.textColor || "text-primary")} />
                        )}
                      </div>

                      {/* Name & Badge */}
                      <h3 className="font-semibold text-sm truncate w-full">{c.name || "بدون اسم"}</h3>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className={"w-2 h-2 rounded-full " + cat?.color} />
                        <span className="text-xs text-muted-foreground">{cat?.label}</span>
                      </div>

                      {/* Phone */}
                      <p className="text-xs text-muted-foreground mt-2 font-mono" dir="ltr">{c.phone}</p>

                      {/* Stats row */}
                      <div className="flex items-center justify-center gap-3 mt-3 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <MessageSquare className="w-3 h-3" /> {c.totalMessages || 0}
                        </span>
                        <span className="flex items-center gap-1">
                          <PlatIcon className={"w-3 h-3 " + plat.color} />
                          {plat.label}
                        </span>
                      </div>

                      {/* Tags */}
                      <div className="flex items-center gap-1.5 mt-3 flex-wrap justify-center">
                        {isGroup && (
                          <span className="text-[10px] bg-blue-500/15 text-blue-400 px-2 py-0.5 rounded-full">مجموعة</span>
                        )}
                        {c.isBlocked && (
                          <span className="text-[10px] bg-red-500/15 text-red-400 px-2 py-0.5 rounded-full">محظور</span>
                        )}
                        {c.warnings > 0 && (
                          <span className="text-[10px] bg-yellow-500/15 text-yellow-400 px-2 py-0.5 rounded-full flex items-center gap-0.5">
                            <AlertTriangle className="w-2.5 h-2.5" /> {c.warnings}
                          </span>
                        )}
                      </div>

                      {/* Last message */}
                      {c.lastMessageAt && (
                        <p className="text-[10px] text-muted-foreground/60 mt-2 flex items-center gap-1">
                          <Clock className="w-2.5 h-2.5" />
                          {format(new Date(c.lastMessageAt), "d/M/yyyy HH:mm")}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Action buttons */}
                  <div className="flex items-center justify-center gap-1 mt-3 pt-3 border-t border-white/5">
                    <button
                      onClick={(e) => { e.stopPropagation(); setViewingContact(c); }}
                      className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                      title="عرض التفاصيل"
                    >
                      <Eye className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); openEdit(c); }}
                      className="p-2 hover:bg-white/10 rounded-lg transition-colors"
                      title="تعديل" disabled={!canManage}
                    >
                      <Edit className="w-3.5 h-3.5" />
                    </button>
                    {c.isBlocked ? (
                      <button
                        onClick={(e) => { e.stopPropagation(); handleUnblock(c.id); }}
                        className="p-2 hover:bg-green-500/20 text-green-400 rounded-lg transition-colors"
                        title="فك الحظر" disabled={!canManage}
                      >
                        <CheckCircle className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <button
                        onClick={(e) => { e.stopPropagation(); openBlockDialog(c); }}
                        className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors"
                        title="حظر" disabled={!canManage}
                      >
                        <Ban className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      onClick={(e) => { e.stopPropagation(); handleDelete(c); }}
                      className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors"
                      title="حذف" disabled={!canAdmin}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        ) : (
          /* ═══ List View ═══ */
          <div className="space-y-1.5">
            {/* Select All header */}
            <div className="flex items-center gap-3 px-3 sm:px-4 py-2 text-xs text-muted-foreground">
              <button
                onClick={toggleSelectAll}
                className={"w-5 h-5 rounded-md border transition-all flex items-center justify-center shrink-0 " +
                  (isAllSelected ? "bg-primary border-primary" : "border-white/20 hover:border-white/40")
                }
              >
                {isAllSelected && <Check className="w-3 h-3 text-primary-foreground" />}
              </button>
              <span className="flex-1">تحديد الكل</span>
              <span className="hidden sm:block w-24 text-center">التصنيف</span>
              <span className="hidden sm:block w-20 text-center">الرسائل</span>
              <span className="hidden md:block w-28 text-center">آخر رسالة</span>
              <span className="w-32 text-center">إجراءات</span>
            </div>

            {paginatedContacts.map((c: any, idx: number) => {
              const cat = categories.find(cat => cat.value === c.category);
              const plat = platformIcons[c.platform] || platformIcons.other;
              const PlatIcon = plat.icon;
              const isGroup = c.phone?.includes("-");
              const isSelected = selectedIds.has(c.id);
              return (
                <motion.div
                  key={c.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.015 }}
                  className={"bg-card/40 border rounded-xl p-3 sm:p-4 flex items-center gap-3 group hover:border-white/20 transition-all " +
                    (c.isBlocked ? "border-red-500/20" : isSelected ? "border-primary/40 bg-primary/5" : "border-white/10")
                  }
                >
                  {/* Checkbox */}
                  <button
                    onClick={() => toggleSelect(c.id)}
                    className={"w-5 h-5 rounded-md border transition-all flex items-center justify-center shrink-0 " +
                      (isSelected ? "bg-primary border-primary" : "border-white/20 group-hover:border-white/40")
                    }
                  >
                    {isSelected && <Check className="w-3 h-3 text-primary-foreground" />}
                  </button>

                  {/* Avatar — clickable for detail */}
                  <button
                    onClick={() => setViewingContact(c)}
                    className={"w-10 h-10 rounded-full flex items-center justify-center shrink-0 hover:ring-2 hover:ring-primary/30 transition-all " +
                      (c.isBlocked ? "bg-red-500/15" : isGroup ? "bg-blue-500/15" : cat?.bgLight || "bg-primary/15")
                    }
                  >
                    {isGroup ? (
                      <Users className="w-5 h-5 text-blue-400" />
                    ) : (
                      <User className={"w-5 h-5 " + (c.isBlocked ? "text-red-400" : cat?.textColor || "text-primary")} />
                    )}
                  </button>

                  {/* Info */}
                  <div className="flex-1 min-w-0 cursor-pointer" onClick={() => setViewingContact(c)}>
                    <div className="font-medium text-sm flex items-center gap-2 flex-wrap">
                      <span className="truncate">{c.name || "بدون اسم"}</span>
                      {isGroup && <span className="text-[10px] bg-blue-500/15 text-blue-400 px-1.5 py-0.5 rounded-full shrink-0">مجموعة</span>}
                      {c.isBlocked && <span className="text-[10px] bg-red-500/15 text-red-400 px-1.5 py-0.5 rounded-full shrink-0">محظور</span>}
                      {c.warnings > 0 && (
                        <span className="text-[10px] bg-yellow-500/15 text-yellow-400 px-1.5 py-0.5 rounded-full shrink-0 flex items-center gap-0.5">
                          <AlertTriangle className="w-2.5 h-2.5" /> {c.warnings}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-muted-foreground flex items-center gap-2 mt-0.5">
                      <span dir="ltr" className="font-mono">{c.phone}</span>
                      <span>•</span>
                      <span className="flex items-center gap-1">
                        <PlatIcon className={"w-3 h-3 " + plat.color} />
                        {plat.label}
                      </span>
                    </div>
                  </div>

                  {/* Category badge */}
                  <div className="hidden sm:flex items-center gap-1.5 w-24 justify-center">
                    <span className={"w-2 h-2 rounded-full " + cat?.color} />
                    <span className="text-xs">{cat?.label}</span>
                  </div>

                  {/* Messages count */}
                  <div className="hidden sm:flex items-center gap-1 w-20 justify-center text-xs text-muted-foreground">
                    <MessageSquare className="w-3 h-3" />
                    <span>{c.totalMessages || 0}</span>
                  </div>

                  {/* Last message */}
                  {c.lastMessageAt ? (
                    <span className="hidden md:block text-xs text-muted-foreground w-28 text-center">
                      {format(new Date(c.lastMessageAt), "d/M HH:mm")}
                    </span>
                  ) : (
                    <span className="hidden md:block text-xs text-muted-foreground/40 w-28 text-center">—</span>
                  )}

                  {/* Actions */}
                  <div className="flex items-center gap-0.5 w-32 justify-center shrink-0">
                    <button onClick={() => setViewingContact(c)} className="p-2 hover:bg-white/10 rounded-lg transition-colors" title="عرض">
                      <Eye className="w-4 h-4" />
                    </button>
                    <button onClick={() => openEdit(c)} className="p-2 hover:bg-white/10 rounded-lg transition-colors" title="تعديل" disabled={!canManage}>
                      <Edit className="w-4 h-4" />
                    </button>
                    {c.isBlocked ? (
                      <button onClick={() => handleUnblock(c.id)} className="p-2 hover:bg-green-500/20 text-green-400 rounded-lg transition-colors" title="فك الحظر" disabled={!canManage}>
                        <CheckCircle className="w-4 h-4" />
                      </button>
                    ) : (
                      <button onClick={() => openBlockDialog(c)} className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors" title="حظر" disabled={!canManage}>
                        <Ban className="w-4 h-4" />
                      </button>
                    )}
                    <button onClick={() => handleDelete(c)} className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg transition-colors" title="حذف" disabled={!canAdmin}>
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* ─── Pagination ─── */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-2">
            <button
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={page === 1}
              className="px-3 py-1.5 rounded-lg bg-card/60 border border-white/10 hover:border-white/20 text-sm disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              السابق
            </button>
            <div className="flex items-center gap-1">
              {Array.from({ length: Math.min(totalPages, 7) }, (_, i) => {
                let p: number;
                if (totalPages <= 7) {
                  p = i + 1;
                } else if (page <= 4) {
                  p = i + 1;
                } else if (page >= totalPages - 3) {
                  p = totalPages - 6 + i;
                } else {
                  p = page - 3 + i;
                }
                return (
                  <button
                    key={p}
                    onClick={() => setPage(p)}
                    className={"w-8 h-8 rounded-lg text-sm font-medium transition-all " +
                      (page === p ? "bg-primary text-primary-foreground" : "hover:bg-white/10")
                    }
                  >
                    {p}
                  </button>
                );
              })}
            </div>
            <button
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
              className="px-3 py-1.5 rounded-lg bg-card/60 border border-white/10 hover:border-white/20 text-sm disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
            >
              التالي
            </button>
            <span className="text-xs text-muted-foreground mr-2">
              صفحة {page} من {totalPages}
            </span>
          </div>
        )}

        {/* ═══ Edit/Create Modal ═══ */}
        <AnimatePresence>
          {showModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
              onClick={() => void closeDraft()}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                onClick={e => e.stopPropagation()}
                className="bg-card border border-white/10 rounded-2xl w-full max-w-md shadow-2xl max-h-[90vh] overflow-y-auto"
              >
                {/* Modal Header */}
                <div className="p-4 border-b border-white/10 flex items-center justify-between sticky top-0 bg-card z-10">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 bg-primary/15 rounded-lg flex items-center justify-center">
                      {editing ? <Edit className="w-4 h-4 text-primary" /> : <UserPlus className="w-4 h-4 text-primary" />}
                    </div>
                    <h3 className="font-semibold">{editing ? "تعديل جهة الاتصال" : "جهة اتصال جديدة"}</h3>
                  </div>
                  <button onClick={() => void closeDraft()} className="p-1.5 rounded-lg hover:bg-white/10 transition-colors">
                    <X className="w-5 h-5" />
                  </button>
                </div>

                {/* Modal Form */}
                <form onSubmit={handleSubmit} className="p-4 space-y-4" dir="rtl">
                  <div>
                    <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                      <Phone className="w-3.5 h-3.5 text-muted-foreground" /> رقم الهاتف
                    </label>
                    <input
                      value={form.phone}
                      onChange={e => setForm({ ...form, phone: e.target.value })}
                      required={!editing}
                      disabled={!!editing}
                      placeholder="966512345678"
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm disabled:opacity-50 disabled:cursor-not-allowed focus:border-primary/50 focus:outline-none transition-colors"
                      dir="ltr"
                    />
                    {editing && (
                      <p className="text-[10px] text-muted-foreground mt-1">لا يمكن تغيير الرقم بعد الإنشاء</p>
                    )}
                  </div>
                  <div>
                    <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                      <User className="w-3.5 h-3.5 text-muted-foreground" /> الاسم
                    </label>
                    <input
                      value={form.name}
                      onChange={e => setForm({ ...form, name: e.target.value })}
                      placeholder="اسم جهة الاتصال"
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none transition-colors"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                        <Star className="w-3.5 h-3.5 text-muted-foreground" /> التصنيف
                      </label>
                      <select
                        value={form.category}
                        onChange={e => setForm({ ...form, category: e.target.value })}
                        className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none transition-colors"
                      >
                        {categories.filter(c => c.value !== "blocked").map(c => (
                          <option key={c.value} value={c.value}>{c.label}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                        <Globe className="w-3.5 h-3.5 text-muted-foreground" /> المنصة
                      </label>
                      <select
                        value={form.platform}
                        onChange={e => setForm({ ...form, platform: e.target.value })}
                        className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none transition-colors"
                      >
                        <option value="whatsapp">WhatsApp</option>
                        <option value="telegram">Telegram</option>
                        <option value="messenger">Messenger</option>
                        <option value="instagram">Instagram</option>
                        <option value="other">أخرى</option>
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                      <Tag className="w-3.5 h-3.5 text-muted-foreground" /> الوسوم
                    </label>
                    <input
                      value={form.tags}
                      onChange={e => setForm({ ...form, tags: e.target.value })}
                      placeholder="مثال: عميل, دفع, مهم (مفصولة بفواصل)"
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                      <FileText className="w-3.5 h-3.5 text-muted-foreground" /> ملاحظات
                    </label>
                    <textarea
                      value={form.notes}
                      onChange={e => setForm({ ...form, notes: e.target.value })}
                      rows={2}
                      placeholder="ملاحظات اختيارية..."
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm resize-none focus:border-primary/50 focus:outline-none transition-colors"
                    />
                  </div>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => void closeDraft()}
                      className="flex-1 py-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-sm transition-colors"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={create.isPending || update.isPending}
                      className="flex-1 bg-primary text-primary-foreground py-2.5 rounded-xl hover:bg-primary/90 text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                    >
                      {(create.isPending || update.isPending) ? (
                        <div className="w-4 h-4 border-2 border-primary-foreground/30 border-t-primary-foreground rounded-full animate-spin" />
                      ) : (
                        <>
                          <Check className="w-4 h-4" /> {editing ? "حفظ التعديلات" : "إضافة"}
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ═══ Block Modal ═══ */}
        <AnimatePresence>
          {showBlockModal && blockTarget && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4"
              onClick={() => setShowBlockModal(false)}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                onClick={e => e.stopPropagation()}
                className="bg-card border border-white/10 rounded-2xl w-full max-w-sm shadow-2xl"
              >
                <div className="p-4 border-b border-white/10 flex items-center gap-3" dir="rtl">
                  <div className="w-8 h-8 bg-red-500/15 rounded-lg flex items-center justify-center">
                    <Ban className="w-4 h-4 text-red-400" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-sm">حظر جهة الاتصال</h3>
                    <p className="text-xs text-muted-foreground">{blockTarget.name || blockTarget.phone}</p>
                  </div>
                  <button onClick={() => setShowBlockModal(false)} className="p-1.5 rounded-lg hover:bg-white/10 transition-colors mr-auto">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <form onSubmit={handleBlock} className="p-4 space-y-4" dir="rtl">
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">سبب الحظر</label>
                    <input
                      value={blockForm.reason}
                      onChange={e => setBlockForm({ ...blockForm, reason: e.target.value })}
                      placeholder="حظر يدوي"
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-red-500/50 focus:outline-none transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium mb-1.5 block">مدة الحظر</label>
                    <select
                      value={blockForm.duration}
                      onChange={e => setBlockForm({ ...blockForm, duration: Number(e.target.value) })}
                      className="w-full bg-black/30 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-red-500/50 focus:outline-none transition-colors"
                    >
                      <option value={300}>5 دقائق</option>
                      <option value={900}>15 دقيقة</option>
                      <option value={1800}>30 دقيقة</option>
                      <option value={3600}>ساعة واحدة</option>
                      <option value={7200}>ساعتين</option>
                      <option value={21600}>6 ساعات</option>
                      <option value={43200}>12 ساعة</option>
                      <option value={86400}>يوم واحد</option>
                      <option value={259200}>3 أيام</option>
                      <option value={604800}>أسبوع</option>
                      <option value={2592000}>شهر</option>
                      <option value={0}>دائم</option>
                    </select>
                  </div>
                  <div className="bg-red-500/5 border border-red-500/10 rounded-lg p-3 text-xs text-muted-foreground">
                    <p>سيتم حظر هذا الشخص على واتساب فعليا ولن يستطيع إرسال رسائل.</p>
                    {blockForm.duration > 0 && (
                      <p className="mt-1 text-red-400">
                        {"سيتم فك الحظر تلقائيا بعد " + (blockForm.duration >= 86400 ? Math.floor(blockForm.duration / 86400) + " يوم" : blockForm.duration >= 3600 ? Math.floor(blockForm.duration / 3600) + " ساعة" : Math.floor(blockForm.duration / 60) + " دقيقة") + "."}
                      </p>
                    )}
                    {blockForm.duration === 0 && (
                      <p className="mt-1 text-red-400 font-medium">حظر دائم - يجب فكه يدويا.</p>
                    )}
                  </div>
                  <div className="flex gap-3">
                    <button
                      type="button"
                      onClick={() => setShowBlockModal(false)}
                      className="flex-1 py-2.5 rounded-xl border border-white/10 hover:bg-white/5 text-sm transition-colors"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={block.isPending}
                      className="flex-1 bg-red-500 text-white py-2.5 rounded-xl hover:bg-red-600 text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                    >
                      {block.isPending ? (
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      ) : (
                        <>
                          <Ban className="w-4 h-4" /> حظر
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* ═══ Contact Detail Panel ═══ */}
        <AnimatePresence>
          {viewingContact && (
            <ContactDetailPanel
              contact={viewingContact}
              onClose={() => setViewingContact(null)}
              onEdit={openEdit}
              onBlock={openBlockDialog}
              onUnblock={handleUnblock}
              onSetWarnings={setWarnings}
            />
          )}
        </AnimatePresence>

      </div>
    </Layout>
  );
}
