// Small presentational pieces of the WhatsApp conversations page.
import { usePermissions } from "@/hooks/use-permissions";
import { useState, useMemo, useEffect } from "react";
import { format } from "date-fns";
import { ar } from "date-fns/locale";
import { Search, Send, Image, Video, FileText, X, RefreshCw, AlertTriangle, CheckCheck, Check, Clock, XCircle, Users, User, ArrowDown, Loader2, Calendar, Info, WifiOff, Wifi, Copy, Reply, Trash2, Download, CheckSquare, Square, Zap, CornerUpRight, MessageSquare, Pencil, Bookmark, BookmarkCheck, Sparkles, Shield, Type } from "lucide-react";
import { motion } from "framer-motion";
import { type Message, type Conversation } from "@/features/conversations";
import { sanitizeContent, maskPhoneForDisplay, formatFileSize } from "../utils/messages";

// ═══════════════════════════════════════════
// QUICK REPLIES (Feature 5)
// ═══════════════════════════════════════════
export const DEFAULT_QUICK_REPLIES = [
  { id: "1", text: "مرحباً! كيف يمكنني مساعدتك؟", label: "ترحيب" },
  { id: "2", text: "شكراً لتواصلك معنا، سنرد عليك قريباً", label: "شكراً" },
  { id: "3", text: "تم استلام طلبك وجاري المعالجة", label: "استلام" },
  { id: "4", text: "هل تحتاج مساعدة إضافية؟", label: "متابعة" },
  { id: "5", text: "شكراً لك! تم حل المشكلة بنجاح", label: "حل" },
  { id: "6", text: "يرجى إرسال رقم الطلب لمتابعة حالته", label: "رقم الطلب" },
];

// ═══════════════════════════════════════════
// IMAGE LIGHTBOX COMPONENT
// ═══════════════════════════════════════════
export function ImageLightbox({ url, onClose }: { url: string; onClose: () => void }) {
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 bg-black/90 flex items-center justify-center z-[100] cursor-pointer"
      onClick={onClose}>
      <button onClick={onClose} className="absolute top-4 left-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors z-10">
        <X className="w-6 h-6" />
      </button>
      <a href={url} download target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}
        className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors z-10" title="تحميل">
        <Download className="w-6 h-6" />
      </a>
      <img src={url} alt="صورة" className="max-w-[90vw] max-h-[90vh] object-contain rounded-lg" onClick={(e) => e.stopPropagation()} />
    </motion.div>
  );
}

export function ErrorBanner({ error, onRetry, onDismiss }: { error: string; onRetry?: () => void; onDismiss?: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -20 }}
      className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 flex items-center gap-3">
      <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0" />
      <span className="text-red-300 text-sm flex-1">{error}</span>
      {onRetry && (
        <button onClick={onRetry} className="px-3 py-1 text-xs bg-red-500/20 hover:bg-red-500/30 text-red-300 rounded-lg transition-colors flex items-center gap-1">
          <RefreshCw className="w-3 h-3" /> إعادة المحاولة
        </button>
      )}
      {onDismiss && (
        <button onClick={onDismiss} className="text-red-400/50 hover:text-red-400 transition-colors"><X className="w-4 h-4" /></button>
      )}
    </motion.div>
  );
}

export function NetworkStatus({ isOnline, wsConnected, waReady }: { isOnline: boolean; wsConnected: boolean; waReady: boolean }) {
  if (isOnline && wsConnected && waReady) return null;
  const msg = !isOnline
    ? { icon: <WifiOff className="w-3.5 h-3.5" />, text: "لا يوجد اتصال بالإنترنت", color: "bg-red-500/10 text-red-400" }
    : !waReady
    ? { icon: <Loader2 className="w-3.5 h-3.5 animate-spin" />, text: "واتساب غير متصل — جاري إعادة الاتصال...", color: "bg-orange-500/10 text-orange-400" }
    : { icon: <Wifi className="w-3.5 h-3.5 animate-pulse" />, text: "جاري إعادة الاتصال...", color: "bg-yellow-500/10 text-yellow-400" };
  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
      className={`flex items-center gap-2 px-4 py-2 text-xs font-medium ${msg.color}`}>
      {msg.icon} {msg.text}
    </motion.div>
  );
}

export function MessageStatusIcon({ status }: { status: string }) {
  switch (status) {
    case "sent": return <Check className="w-3.5 h-3.5 text-muted-foreground/50" />;
    case "delivered": return <CheckCheck className="w-3.5 h-3.5 text-muted-foreground/50" />;
    case "read": return <CheckCheck className="w-3.5 h-3.5 text-blue-400" />;
    case "failed": case "error": return <XCircle className="w-3.5 h-3.5 text-red-400" />;
    case "processing": return <Clock className="w-3.5 h-3.5 text-yellow-400 animate-pulse" />;
    default: return <Clock className="w-3.5 h-3.5 text-muted-foreground/30" />;
  }
}

export function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-[#25d366] text-[var(--wa-panel)] text-[11px] font-bold tabular-nums">
      {count > 99 ? "99+" : count}
    </span>
  );
}

export function FilePreview({ file, onRemove }: { file: File; onRemove: () => void }) {
  const isImage = file.type.startsWith("image/");
  const isVideo = file.type.startsWith("video/");
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (isImage) {
      const url = URL.createObjectURL(file);
      setPreview(url);
      return () => URL.revokeObjectURL(url);
    }
  }, [file, isImage]);

  return (
    <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
      className="relative group bg-white/5 border border-white/10 rounded-xl p-3 flex items-center gap-3">
      {isImage && preview ? (
        <img src={preview} alt="" className="w-12 h-12 rounded-lg object-cover" />
      ) : isVideo ? (
        <div className="w-12 h-12 rounded-lg bg-violet-500/20 flex items-center justify-center"><Video className="w-6 h-6 text-violet-400" /></div>
      ) : (
        <div className="w-12 h-12 rounded-lg bg-blue-500/20 flex items-center justify-center"><FileText className="w-6 h-6 text-blue-400" /></div>
      )}
      <div className="flex-1 min-w-0">
        <p className="text-sm text-foreground truncate">{file.name}</p>
        <p className="text-xs text-muted-foreground">{formatFileSize(file.size)}</p>
      </div>
      <button onClick={onRemove} className="opacity-0 group-hover:opacity-100 transition-opacity p-1 rounded-full bg-red-500/20 hover:bg-red-500/30 text-red-400">
        <X className="w-4 h-4" />
      </button>
    </motion.div>
  );
}

export function EmptyState({ icon: Icon, title, description }: { icon: any; title: string; description: string }) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
      className="flex flex-col items-center justify-center h-full text-center p-8">
      <div className="w-20 h-20 rounded-full bg-white/5 border border-white/10 flex items-center justify-center mb-5">
        <Icon className="w-10 h-10 text-muted-foreground/50" />
      </div>
      <h3 className="text-lg font-semibold text-foreground/70 mb-2">{title}</h3>
      <p className="text-sm text-muted-foreground/60 max-w-sm">{description}</p>
    </motion.div>
  );
}

// ═══════════════════════════════════════════
// TYPING INDICATOR (Feature 1)
// ═══════════════════════════════════════════
export function TypingIndicator() {
  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
      className="flex justify-end mb-1">
      <div className="bg-white/[0.07] border border-white/10 rounded-2xl px-4 py-3 flex items-center gap-1.5">
        <div className="flex gap-1">
          {[0, 1, 2].map(i => (
            <motion.div key={i}
              className="w-2 h-2 rounded-full bg-muted-foreground/40"
              animate={{ y: [0, -4, 0] }}
              transition={{ duration: 0.6, repeat: Infinity, delay: i * 0.15 }} />
          ))}
        </div>
        <span className="text-[10px] text-muted-foreground/50 mr-1">يكتب...</span>
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════
// QUICK REPLIES PANEL (Feature 5)
// ═══════════════════════════════════════════
export function QuickRepliesPanel({ onSelect, onClose }: { onSelect: (text: string) => void; onClose: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}
      className="absolute bottom-full left-0 right-0 mb-2 mx-4 bg-card border border-white/10 rounded-xl shadow-xl overflow-hidden z-20">
      <div className="flex items-center justify-between px-3 py-2 border-b border-white/5">
        <span className="text-xs font-semibold text-foreground/70 flex items-center gap-1.5">
          <Zap className="w-3.5 h-3.5 text-yellow-400" /> الردود السريعة
        </span>
        <button onClick={onClose} className="text-muted-foreground hover:text-foreground"><X className="w-3.5 h-3.5" /></button>
      </div>
      <div className="max-h-48 overflow-y-auto p-1.5">
        {DEFAULT_QUICK_REPLIES.map(qr => (
          <button key={qr.id} onClick={() => { onSelect(qr.text); onClose(); }}
            className="w-full text-right px-3 py-2 rounded-lg hover:bg-white/5 transition-colors group">
            <span className="text-[10px] text-primary/60 font-semibold">{qr.label}</span>
            <p className="text-xs text-foreground/80 truncate">{qr.text}</p>
          </button>
        ))}
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════
// CONTACT INFO PANEL (Feature 10)
// ═══════════════════════════════════════════
export function ContactInfoPanel({ conversation, onClose, showPhoneNumbers, notes, onSaveNote }: { conversation: Conversation; onClose: () => void; showPhoneNumbers: boolean; notes?: string; onSaveNote?: (note: string) => Promise<void> }) {
  const totalMessages = conversation.messages.length;
  const inbound = conversation.messages.filter(m => m.direction === "inbound").length;
  const outbound = conversation.messages.filter(m => m.direction === "outbound").length;
  const mediaMessages = conversation.messages.filter(m => m.messageType !== "text");
  const firstMsg = conversation.messages[0];
  const lastMsg = conversation.messages[conversation.messages.length - 1];
  const [noteText, setNoteText] = useState(notes || "");
  const [noteBusy, setNoteBusy] = useState(false);
  const { canManage } = usePermissions();
  const [editingNote, setEditingNote] = useState(false);
  useEffect(() => { if (!editingNote) setNoteText(notes || ""); }, [notes, editingNote]);

  // Response rate
  const responseRate = outbound > 0 && inbound > 0 ? Math.round((outbound / inbound) * 100) : 0;
  // Average response time (simplified)
  const avgResponseLabel = outbound > 0 ? "نشط" : "لم يتم الرد بعد";

  return (
    <motion.div initial={{ x: -300, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -300, opacity: 0 }}
      transition={{ type: "spring", damping: 25 }}
      className="absolute inset-y-0 left-0 z-30 w-full sm:w-[320px] xl:static border-l border-white/5 bg-card flex flex-col overflow-hidden flex-shrink-0">
      {/* Header */}
      <div className="p-4 border-b border-white/5 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">معلومات جهة الاتصال</h3>
        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-white/5 text-muted-foreground"><X className="w-4 h-4" /></button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Avatar + Name */}
        <div className="text-center">
          <div className={`w-20 h-20 rounded-full mx-auto flex items-center justify-center mb-3 relative ${
            conversation.isGroup ? "bg-blue-500/20 text-blue-400" : "bg-primary/20 text-primary"
          }`}>
            {conversation.isGroup ? <Users className="w-10 h-10" /> : <User className="w-10 h-10" />}
            <div className={`absolute bottom-0 right-0 w-5 h-5 rounded-full border-2 border-card flex items-center justify-center ${
              conversation.status === "success" ? "bg-green-500" : conversation.status === "failed" ? "bg-red-500" : "bg-gray-500"
            }`}>
              {conversation.status === "success" ? <Check className="w-3 h-3 text-white" /> : <Clock className="w-3 h-3 text-white" />}
            </div>
          </div>
          <h4 className="text-base font-bold text-foreground">{conversation.name}</h4>
          <p className="text-xs text-muted-foreground/60 font-mono mt-1">
            {showPhoneNumbers ? conversation.phone : maskPhoneForDisplay(conversation.phone)}
          </p>
          {conversation.isGroup && <p className="text-[10px] text-blue-400 mt-1">مجموعة</p>}
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 gap-2">
          <div className="bg-white/[0.03] rounded-xl p-3 text-center border border-white/5">
            <p className="text-lg font-bold text-foreground">{totalMessages}</p>
            <p className="text-[10px] text-muted-foreground/60">إجمالي الرسائل</p>
          </div>
          <div className="bg-white/[0.03] rounded-xl p-3 text-center border border-white/5">
            <p className="text-lg font-bold text-primary">{responseRate}%</p>
            <p className="text-[10px] text-muted-foreground/60">معدل الرد</p>
          </div>
        </div>

        {/* Quick Info */}
        <div className="space-y-2">
          <h5 className="text-[10px] text-muted-foreground/50 uppercase tracking-wider flex items-center gap-1.5">
            <MessageSquare className="w-3 h-3" /> الإحصائيات
          </h5>
          <InfoRow icon={<ArrowDown className="w-3.5 h-3.5 text-green-400" />} label="رسائل واردة" value={String(inbound)} />
          <InfoRow icon={<Send className="w-3.5 h-3.5 text-blue-400 rotate-180" />} label="رسائل صادرة" value={String(outbound)} />
          {mediaMessages.length > 0 && (
            <InfoRow icon={<Image className="w-3.5 h-3.5 text-purple-400" />} label="وسائط" value={String(mediaMessages.length)} />
          )}
          <InfoRow icon={<Sparkles className="w-3.5 h-3.5 text-yellow-400" />} label="الحالة" value={avgResponseLabel} />
        </div>

        {/* Timeline */}
        <div className="space-y-2">
          <h5 className="text-[10px] text-muted-foreground/50 uppercase tracking-wider flex items-center gap-1.5">
            <Calendar className="w-3 h-3" /> النشاط
          </h5>
          {firstMsg && (
            <InfoRow icon={<Calendar className="w-3.5 h-3.5" />} label="أول رسالة"
              value={(() => { try { return format(new Date(firstMsg.createdAt), "d MMM yyyy", { locale: ar }); } catch { return "-"; } })()} />
          )}
          {lastMsg && (
            <InfoRow icon={<Clock className="w-3.5 h-3.5" />} label="آخر رسالة"
              value={(() => { try { return format(new Date(lastMsg.createdAt), "d MMM yyyy h:mm a", { locale: ar }); } catch { return "-"; } })()} />
          )}
        </div>

        {/* Status Tags */}
        <div className="space-y-2">
          <h5 className="text-[10px] text-muted-foreground/50 uppercase tracking-wider flex items-center gap-1.5">
            <Shield className="w-3 h-3" /> الحالة
          </h5>
          <div className="flex flex-wrap gap-1.5">
            {conversation.isStarred && <StatusTag color="yellow" label="مميز" />}
            {conversation.isPinned && <StatusTag color="blue" label="مثبت" />}
            {conversation.isMuted && <StatusTag color="gray" label="مكتوم" />}
            {conversation.hasFailedMessages && <StatusTag color="red" label="رسائل فاشلة" />}
            {conversation.unreadCount > 0 && <StatusTag color="green" label={`${conversation.unreadCount} غير مقروءة`} />}
          </div>
        </div>

        {/* Contact Notes */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h5 className="text-[10px] text-muted-foreground/50 uppercase tracking-wider flex items-center gap-1.5">
              <Type className="w-3 h-3" /> ملاحظات
            </h5>
            <button disabled={!canManage || noteBusy} onClick={() => setEditingNote(!editingNote)}
              className="text-[10px] text-primary hover:text-primary/80 transition-colors">
              {editingNote ? "إلغاء" : noteText ? "تعديل" : "إضافة"}
            </button>
          </div>
          {editingNote ? (
            <div className="space-y-2">
              <textarea value={noteText} onChange={(e) => setNoteText(e.target.value)}
                placeholder="أضف ملاحظة عن جهة الاتصال..."
                className="w-full px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-xs text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/40 resize-none"
                rows={3} />
              <button disabled={noteBusy || !canManage} onClick={async () => { setNoteBusy(true); try { await onSaveNote?.(noteText); setEditingNote(false); } catch {} finally { setNoteBusy(false); } }}
                className="w-full py-1.5 rounded-lg bg-primary/20 text-primary text-xs font-medium hover:bg-primary/30 transition-colors">
                حفظ
              </button>
            </div>
          ) : noteText ? (
            <p className="text-xs text-foreground/70 bg-white/[0.03] rounded-lg p-2.5 border border-white/5 whitespace-pre-wrap">{noteText}</p>
          ) : (
            <p className="text-[10px] text-muted-foreground/40 italic">لا توجد ملاحظات</p>
          )}
        </div>
      </div>
    </motion.div>
  );
}

export function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center justify-between py-1.5 px-2 rounded-lg bg-white/[0.02]">
      <div className="flex items-center gap-2 text-muted-foreground/60">
        {icon}
        <span className="text-xs">{label}</span>
      </div>
      <span className="text-xs text-foreground/80 font-medium">{value}</span>
    </div>
  );
}

export function StatusTag({ color, label }: { color: string; label: string }) {
  const colors: Record<string, string> = {
    yellow: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
    blue: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    gray: "bg-gray-500/10 text-gray-400 border-gray-500/20",
    red: "bg-red-500/10 text-red-400 border-red-500/20",
    green: "bg-green-500/10 text-green-400 border-green-500/20",
  };
  return (
    <span className={`text-[10px] px-2 py-0.5 rounded-full border ${colors[color] || colors.gray}`}>{label}</span>
  );
}

// ═══════════════════════════════════════════
// MESSAGE CONTEXT MENU (Features 4, 3, 14)
// ═══════════════════════════════════════════
export function MessageContextMenu({
  msg, position, onClose, onCopy, onReply, onForward, onDelete, onSelect, isSelected, onEdit, onBookmark, isBookmarked
}: {
  msg: Message;
  position: { x: number; y: number };
  onClose: () => void;
  onCopy: () => void;
  onReply: () => void;
  onForward: () => void;
  onDelete: () => void;
  onSelect: () => void;
  isSelected: boolean;
  onEdit?: () => void;
  onBookmark?: () => void;
  isBookmarked?: boolean;
}) {
  useEffect(() => {
    const handler = () => onClose();
    window.addEventListener("click", handler);
    return () => window.removeEventListener("click", handler);
  }, [onClose]);

  return (
    <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }}
      className="fixed z-50 bg-card border border-white/10 rounded-xl shadow-2xl py-1 min-w-[180px] overflow-hidden backdrop-blur-md"
      style={{ top: position.y, left: position.x }}
      onClick={e => e.stopPropagation()}>
      <ContextMenuItem icon={<Copy className="w-3.5 h-3.5" />} label="نسخ" onClick={onCopy} />
      <ContextMenuItem icon={<Reply className="w-3.5 h-3.5" />} label="رد" onClick={onReply} />
      {onEdit && <ContextMenuItem icon={<Pencil className="w-3.5 h-3.5" />} label="تعديل" onClick={onEdit} />}
      <ContextMenuItem icon={<CornerUpRight className="w-3.5 h-3.5" />} label="تحويل" onClick={onForward} />
      {onBookmark && (
        <ContextMenuItem icon={isBookmarked ? <BookmarkCheck className="w-3.5 h-3.5 text-yellow-400" /> : <Bookmark className="w-3.5 h-3.5" />}
          label={isBookmarked ? "إزالة العلامة" : "وضع علامة"} onClick={onBookmark} />
      )}
      <ContextMenuItem icon={isSelected ? <CheckSquare className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
        label={isSelected ? "إلغاء التحديد" : "تحديد"} onClick={onSelect} />
      <div className="border-t border-white/5 my-1" />
      <ContextMenuItem icon={<Trash2 className="w-3.5 h-3.5" />} label="حذف" onClick={onDelete} danger />
    </motion.div>
  );
}

export function ContextMenuItem({ icon, label, onClick, danger }: { icon: React.ReactNode; label: string; onClick: () => void; danger?: boolean }) {
  return (
    <button onClick={onClick}
      className={`w-full flex items-center gap-2.5 px-3 py-2 text-xs transition-colors ${
        danger ? "text-red-400 hover:bg-red-500/10" : "text-foreground/80 hover:bg-white/5"
      }`}>
      {icon}
      {label}
    </button>
  );
}

// ═══════════════════════════════════════════
// REPLY PREVIEW (Feature 3)
// ═══════════════════════════════════════════
export function ReplyPreview({ msg, onCancel }: { msg: Message; onCancel: () => void }) {
  return (
    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
      className="px-4 py-2 border-t border-white/5 bg-primary/5">
      <div className="flex items-center gap-3">
        <div className="w-1 h-8 rounded-full bg-primary flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <p className="text-[10px] text-primary font-semibold">{msg.senderName || "أنت"}</p>
          <p className="text-xs text-foreground/60 truncate">{sanitizeContent(msg.content || "")}</p>
        </div>
        <button onClick={onCancel} className="p-1 rounded-full hover:bg-white/5 text-muted-foreground"><X className="w-3.5 h-3.5" /></button>
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════
// FORWARD DIALOG (Feature 14)
// ═══════════════════════════════════════════
export function ForwardDialog({ conversations, onForward, onClose }: {
  conversations: Conversation[];
  onForward: (phone: string) => void;
  onClose: () => void;
}) {
  const [fwdSearch, setFwdSearch] = useState("");
  const filtered = useMemo(() => {
    if (!fwdSearch.trim()) return conversations.slice(0, 20);
    const q = fwdSearch.toLowerCase();
    return conversations.filter(c => c.name.toLowerCase().includes(q) || c.phone.includes(q)).slice(0, 20);
  }, [conversations, fwdSearch]);

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm" onClick={onClose}>
      <motion.div initial={{ scale: 0.9 }} animate={{ scale: 1 }} exit={{ scale: 0.9 }}
        className="bg-card border border-white/10 rounded-2xl shadow-2xl w-[380px] max-h-[500px] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}>
        <div className="p-4 border-b border-white/5">
          <h3 className="text-sm font-bold text-foreground mb-3 flex items-center gap-2">
            <CornerUpRight className="w-4 h-4 text-primary" /> تحويل الرسالة إلى
          </h3>
          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <input type="text" placeholder="بحث..." value={fwdSearch} onChange={e => setFwdSearch(e.target.value)}
              className="w-full pr-9 pl-3 py-2 rounded-lg bg-white/5 border border-white/10 text-xs text-foreground focus:outline-none focus:border-primary/40" />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {filtered.map(c => (
            <button key={c.phone} onClick={() => onForward(c.phone)}
              className="w-full flex items-center gap-3 p-3 hover:bg-white/5 transition-colors text-right">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${c.isGroup ? "bg-blue-500/20 text-blue-400" : "bg-primary/20 text-primary"}`}>
                {c.isGroup ? <Users className="w-4 h-4" /> : <User className="w-4 h-4" />}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-foreground truncate">{c.name}</p>
                <p className="text-[10px] text-muted-foreground/50">{c.phone}</p>
              </div>
            </button>
          ))}
        </div>
        <div className="p-3 border-t border-white/5">
          <button onClick={onClose} className="w-full py-2 text-xs text-muted-foreground hover:text-foreground transition-colors">إلغاء</button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════
// MULTI-SELECT TOOLBAR (Feature 15)
// ═══════════════════════════════════════════
export function MultiSelectToolbar({ count, onDelete, onForward, onClear }: {
  count: number; onDelete: () => void; onForward: () => void; onClear: () => void;
}) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 20 }}
      className="absolute bottom-20 left-1/2 -translate-x-1/2 z-30 bg-card border border-white/10 rounded-2xl shadow-2xl px-4 py-3 flex items-center gap-4">
      <span className="text-xs text-foreground/80 font-medium">{count} رسالة محددة</span>
      <div className="flex items-center gap-1">
        <button onClick={onForward} className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground hover:text-foreground transition-colors" title="تحويل">
          <CornerUpRight className="w-4 h-4" />
        </button>
        <button onClick={onDelete} className="p-2 rounded-lg hover:bg-red-500/10 text-muted-foreground hover:text-red-400 transition-colors" title="حذف">
          <Trash2 className="w-4 h-4" />
        </button>
        <button onClick={onClear} className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground hover:text-foreground transition-colors" title="إلغاء">
          <X className="w-4 h-4" />
        </button>
      </div>
    </motion.div>
  );
}

// ═══════════════════════════════════════════
// EXPORT CONVERSATION (Feature 12)
// ═══════════════════════════════════════════
export function exportConversation(conversation: Conversation) {
  const lines = [
    `محادثة: ${conversation.name}`,
    `الهاتف: ${conversation.phone}`,
    `النوع: ${conversation.isGroup ? "مجموعة" : "خاص"}`,
    `عدد الرسائل: ${conversation.messages.length}`,
    "═".repeat(50),
    "",
  ];

  for (const msg of conversation.messages) {
    const time = (() => { try { return format(new Date(msg.createdAt), "yyyy/MM/dd h:mm a", { locale: ar }); } catch { return msg.createdAt; } })();
    const sender = msg.direction === "outbound" ? "أنت" : (msg.senderName || msg.senderPhone);
    lines.push(`[${time}] ${sender}: ${msg.content || ""}`);
    if (msg.aiResponse) {
      lines.push(`  🤖 رد آلي: ${msg.aiResponse}`);
    }
  }

  const blob = new Blob([lines.join("\n")], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `محادثة-${conversation.name}-${format(new Date(), "yyyy-MM-dd")}.txt`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
