import { useState } from "react";
import { Layout } from "@/components/layout";
import { 
  useQueueStats, useQueueJobs, useScheduleMessage, 
  useScheduleBroadcast, useCancelJob, useContacts, useGroups 
} from "@/hooks/use-api";
import { useToast } from "@/hooks/use-toast";
import { 
  Clock, Send, Users, Trash2, Plus, Calendar, 
  MessageSquare, Loader2, RefreshCw, AlertCircle
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface QueuedJob {
  id: string;
  type: string;
  payload: any;
  scheduledAt: string;
  priority: number;
  retries: number;
  createdAt: string;
}

export default function ScheduledMessagesPage() {
  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useQueueStats();
  const { data: jobs = [], isLoading: jobsLoading, refetch: refetchJobs } = useQueueJobs();
  const { data: contacts = [] } = useContacts();
  const { data: groups = [] } = useGroups();
  
  const scheduleMessage = useScheduleMessage();
  const scheduleBroadcast = useScheduleBroadcast();
  const cancelJob = useCancelJob();
  const { toast } = useToast();

  const [showForm, setShowForm] = useState(false);
  const [formType, setFormType] = useState<"message" | "broadcast">("message");
  const [formData, setFormData] = useState({
    contactId: "",
    groupId: "",
    content: "",
    scheduledAt: "",
    priority: 0,
  });

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    
    // Convert datetime-local value to ISO 8601 string
    const isoScheduledAt = formData.scheduledAt
      ? new Date(formData.scheduledAt).toISOString()
      : "";
    
    try {
      if (formType === "message") {
        await scheduleMessage.mutateAsync({
          contactId: formData.contactId ? Number(formData.contactId) : undefined,
          content: formData.content,
          scheduledAt: isoScheduledAt,
          priority: formData.priority,
        });
        toast({ title: "تم جدولة الرسالة بنجاح" });
      } else {
        await scheduleBroadcast.mutateAsync({
          groupIds: formData.groupId ? [formData.groupId] : [],
          content: formData.content,
          scheduledAt: isoScheduledAt,
          priority: formData.priority,
        });
        toast({ title: "تم جدولة البث بنجاح" });
      }
      
      setShowForm(false);
      setFormData({
        contactId: "",
        groupId: "",
        content: "",
        scheduledAt: "",
        priority: 0,
      });
      refetchJobs();
      refetchStats();
    } catch (error: any) {
      toast({ title: error.message || "حدث خطأ", variant: "destructive" });
    }
  }

  async function handleCancel(jobId: string) {
    if (!confirm("هل أنت متأكد من إلغاء هذه الرسالة المجدولة؟")) return;
    
    try {
      await cancelJob.mutateAsync(jobId);
      toast({ title: "تم إلغاء الرسالة المجدولة" });
      refetchJobs();
      refetchStats();
    } catch (error: any) {
      toast({ title: error.message || "حدث خطأ", variant: "destructive" });
    }
  }

  function formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleString("ar-SA", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function getTimeRemaining(dateStr: string) {
    const diff = new Date(dateStr).getTime() - Date.now();
    if (diff <= 0) return "جاهز للإرسال";
    
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    
    if (days > 0) return `${days} يوم`;
    if (hours > 0) return `${hours} ساعة`;
    return `${minutes} دقيقة`;
  }

  const isLoading = statsLoading || jobsLoading;

  return (
    <Layout>
      <div className="space-y-6">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Clock className="w-6 h-6" /> الرسائل المجدولة
            </h1>
            <p className="text-muted-foreground">جدولة وإدارة الرسائل للإرسال لاحقاً</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => { refetchStats(); refetchJobs(); }}
              className="p-2 hover:bg-accent rounded-lg"
            >
              <RefreshCw className={`w-5 h-5 ${isLoading ? "animate-spin" : ""}`} />
            </button>
            <button
              onClick={() => setShowForm(true)}
              className="bg-primary text-primary-foreground px-4 py-2 rounded-xl flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> جدولة رسالة
            </button>
          </div>
        </header>

        {/* Stats Cards */}
        <div className="grid md:grid-cols-4 gap-4">
          <div className="bg-card/40 border border-border rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">إجمالي المجدولة</span>
              <MessageSquare className="w-5 h-5 text-blue-400" />
            </div>
            <div className="text-2xl font-bold mt-2">{stats?.total || 0}</div>
          </div>
          <div className="bg-card/40 border border-border rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">في الانتظار</span>
              <Clock className="w-5 h-5 text-yellow-400" />
            </div>
            <div className="text-2xl font-bold mt-2">{stats?.pending || 0}</div>
          </div>
          <div className="bg-card/40 border border-border rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">جاهزة للإرسال</span>
              <Send className="w-5 h-5 text-green-400" />
            </div>
            <div className="text-2xl font-bold mt-2">{stats?.ready || 0}</div>
          </div>
          <div className="bg-card/40 border border-border rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">بث جماعي</span>
              <Users className="w-5 h-5 text-purple-400" />
            </div>
            <div className="text-2xl font-bold mt-2">{stats?.byType?.broadcast || 0}</div>
          </div>
        </div>

        {/* Jobs List */}
        <div className="bg-card/40 border border-border rounded-xl overflow-hidden">
          <div className="p-4 border-b border-border">
            <h3 className="font-semibold">الرسائل المجدولة</h3>
          </div>
          
          {isLoading ? (
            <div className="p-8 flex justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : (jobs as QueuedJob[]).length === 0 ? (
            <div className="p-8 text-center text-muted-foreground">
              <Calendar className="w-12 h-12 mx-auto mb-3 opacity-50" />
              <p>لا توجد رسائل مجدولة</p>
            </div>
          ) : (
            <div className="divide-y divide-white/5">
              <AnimatePresence>
                {(jobs as QueuedJob[]).map((job) => (
                  <motion.div
                    key={job.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -100 }}
                    className="p-4 flex items-start gap-4 hover:bg-accent/50"
                  >
                    <div className={`p-2 rounded-lg ${
                      job.type === "broadcast" 
                        ? "bg-purple-500/20 text-purple-400"
                        : "bg-blue-500/20 text-blue-400"
                    }`}>
                      {job.type === "broadcast" ? (
                        <Users className="w-5 h-5" />
                      ) : (
                        <MessageSquare className="w-5 h-5" />
                      )}
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="font-medium">
                          {job.type === "broadcast" ? "بث جماعي" : "رسالة فردية"}
                        </span>
                        {job.priority > 0 && (
                          <span className="text-xs bg-yellow-500/20 text-yellow-400 px-2 py-0.5 rounded">
                            أولوية عالية
                          </span>
                        )}
                        {job.retries > 0 && (
                          <span className="text-xs bg-orange-500/20 text-orange-400 px-2 py-0.5 rounded flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" />
                            محاولة {job.retries}
                          </span>
                        )}
                      </div>
                      
                      <p className="text-sm text-muted-foreground truncate">
                        {job.payload?.content || "محتوى الرسالة"}
                      </p>
                      
                      <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {formatDate(job.scheduledAt)}
                        </span>
                        <span className="bg-muted px-2 py-0.5 rounded">
                          {getTimeRemaining(job.scheduledAt)}
                        </span>
                      </div>
                    </div>
                    
                    <button
                      onClick={() => handleCancel(job.id)}
                      className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>

        {/* Schedule Form Modal */}
        <AnimatePresence>
          {showForm && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50 p-4"
              onClick={() => setShowForm(false)}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-card border border-border rounded-xl p-6 w-full max-w-md"
                onClick={(e) => e.stopPropagation()}
              >
                <h3 className="text-lg font-semibold mb-4">جدولة رسالة جديدة</h3>
                
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Type Selection */}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setFormType("message")}
                      className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-2 ${
                        formType === "message"
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted hover:bg-accent"
                      }`}
                    >
                      <MessageSquare className="w-4 h-4" /> رسالة فردية
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormType("broadcast")}
                      className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-2 ${
                        formType === "broadcast"
                          ? "bg-primary text-primary-foreground"
                          : "bg-muted hover:bg-accent"
                      }`}
                    >
                      <Users className="w-4 h-4" /> بث جماعي
                    </button>
                  </div>

                  {/* Contact/Group Selection */}
                  {formType === "message" ? (
                    <div>
                      <label className="text-sm text-muted-foreground">جهة الاتصال</label>
                      <select
                        value={formData.contactId}
                        onChange={(e) => setFormData({ ...formData, contactId: e.target.value })}
                        className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2"
                        required
                      >
                        <option value="">اختر جهة اتصال</option>
                        {(contacts as any[]).map((c) => (
                          <option key={c.id} value={c.id}>{c.name} - {c.phone}</option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div>
                      <label className="text-sm text-muted-foreground">المجموعة</label>
                      <select
                        value={formData.groupId}
                        onChange={(e) => setFormData({ ...formData, groupId: e.target.value })}
                        className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2"
                        required
                      >
                        <option value="">اختر مجموعة</option>
                        {(groups as any[]).map((g) => (
                          <option key={g.id} value={g.id}>{g.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Message Content */}
                  <div>
                    <label className="text-sm text-muted-foreground">محتوى الرسالة</label>
                    <textarea
                      value={formData.content}
                      onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                      rows={4}
                      className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2"
                      placeholder="اكتب رسالتك هنا..."
                      required
                    />
                  </div>

                  {/* Schedule Time */}
                  <div>
                    <label className="text-sm text-muted-foreground">وقت الإرسال</label>
                    <input
                      type="datetime-local"
                      value={formData.scheduledAt}
                      onChange={(e) => setFormData({ ...formData, scheduledAt: e.target.value })}
                      className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2"
                      required
                    />
                  </div>

                  {/* Priority */}
                  <div>
                    <label className="text-sm text-muted-foreground">الأولوية</label>
                    <select
                      value={formData.priority}
                      onChange={(e) => setFormData({ ...formData, priority: parseInt(e.target.value) })}
                      className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2"
                    >
                      <option value={0}>عادي</option>
                      <option value={1}>مهم</option>
                      <option value={2}>عاجل</option>
                    </select>
                  </div>

                  {/* Actions */}
                  <div className="flex gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowForm(false)}
                      className="flex-1 py-2 bg-muted hover:bg-accent rounded-lg"
                    >
                      إلغاء
                    </button>
                    <button
                      type="submit"
                      disabled={scheduleMessage.isPending || scheduleBroadcast.isPending}
                      className="flex-1 py-2 bg-primary text-primary-foreground rounded-lg flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                      {(scheduleMessage.isPending || scheduleBroadcast.isPending) ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        <Calendar className="w-4 h-4" />
                      )}
                      جدولة
                    </button>
                  </div>
                </form>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Layout>
  );
}
