import { useState, useMemo } from "react";
import { Layout } from "@/components/layout";
import { 
  useQueueStats, useQueueJobs, useScheduleMessage, 
  useScheduleBroadcast, useCancelJob, useContacts, useGroups,
  useQueueHistory, useEditJob, useBulkCancelJobs, useRetryJob,
  usePauseQueue, useResumeQueue, useTemplates,
} from "@/hooks/use-api";
import { useToast } from "@/hooks/use-toast";
import { 
  Clock, Send, Users, Trash2, Plus, Calendar, 
  MessageSquare, Loader2, RefreshCw, AlertCircle,
  RotateCcw, Pause, Play, Pencil, Search, CheckSquare,
  History, Copy, Phone, FileText, Repeat, X,
  CheckCircle2, XCircle, Ban
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

interface QueuedJob {
  id: string;
  dbId?: number;
  type: string;
  payload: any;
  scheduledAt: string;
  priority: number;
  retries: number;
  maxRetries: number;
  createdAt: string;
  status: string;
  lastError?: string;
  label?: string;
  recurringPattern?: string | null;
}

interface HistoryItem {
  id: number;
  jobId: string;
  type: string;
  content: string;
  status: string;
  error?: string;
  sentAt?: string;
  completedAt?: string;
  createdAt?: string;
  recipientPhone?: string;
  label?: string;
  recurringPattern?: string;
}

type TabType = "pending" | "history";

export default function ScheduledMessagesPage() {
  const { data: stats, isLoading: statsLoading, refetch: refetchStats } = useQueueStats();
  const { data: jobs = [], isLoading: jobsLoading, refetch: refetchJobs } = useQueueJobs();
  const { data: history = [], isLoading: historyLoading, refetch: refetchHistory } = useQueueHistory();
  const { data: contacts = [] } = useContacts();
  const { data: groups = [] } = useGroups();
  const { data: templates = [] } = useTemplates();
  
  const scheduleMessage = useScheduleMessage();
  const scheduleBroadcast = useScheduleBroadcast();
  const cancelJob = useCancelJob();
  const editJob = useEditJob();
  const bulkCancel = useBulkCancelJobs();
  const retryJob = useRetryJob();
  const pauseQueue = usePauseQueue();
  const resumeQueue = useResumeQueue();
  const { toast } = useToast();

  const [activeTab, setActiveTab] = useState<TabType>("pending");
  const [showForm, setShowForm] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [editingJob, setEditingJob] = useState<QueuedJob | null>(null);
  const [showConfirmCancel, setShowConfirmCancel] = useState<string | null>(null);
  const [formType, setFormType] = useState<"message" | "broadcast">("message");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<string>("all");
  const [historyFilter, setHistoryFilter] = useState<string>("all");
  const [selectedJobs, setSelectedJobs] = useState<Set<string>>(new Set());
  const [phoneInput, setPhoneInput] = useState(false);
  const [formData, setFormData] = useState({
    contactId: "",
    phone: "",
    groupId: "",
    content: "",
    scheduledAt: "",
    priority: 0,
    label: "",
    recurringPattern: "none" as string,
    recurringEnd: "",
    templateId: "",
  });
  const [editData, setEditData] = useState({
    content: "",
    scheduledAt: "",
    priority: 0,
    label: "",
    recurringPattern: "none" as string,
    recurringEnd: "",
  });

  // Filter and search jobs
  const filteredJobs = useMemo(() => {
    let filtered = jobs as QueuedJob[];
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      filtered = filtered.filter(j =>
        j.payload?.content?.toLowerCase().includes(q) ||
        j.label?.toLowerCase().includes(q) ||
        j.id.toLowerCase().includes(q)
      );
    }
    if (filterType !== "all") {
      filtered = filtered.filter(j => j.type === filterType);
    }
    return filtered;
  }, [jobs, searchQuery, filterType]);

  // Filter history
  const filteredHistory = useMemo(() => {
    let filtered = history as HistoryItem[];
    if (historyFilter !== "all") {
      filtered = filtered.filter(h => h.status === historyFilter);
    }
    return filtered;
  }, [history, historyFilter]);

  // Template selection handler
  function handleTemplateSelect(tid: string) {
    setFormData(prev => ({ ...prev, templateId: tid }));
    const t = (templates as any[]).find(t => t.id === Number(tid));
    if (t?.content) {
      setFormData(prev => ({ ...prev, content: t.content, templateId: tid }));
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const isoScheduledAt = formData.scheduledAt ? new Date(formData.scheduledAt).toISOString() : "";
    
    try {
      if (formType === "message") {
        await scheduleMessage.mutateAsync({
          contactId: formData.contactId ? Number(formData.contactId) : undefined,
          phone: formData.phone || undefined,
          content: formData.content,
          scheduledAt: isoScheduledAt,
          priority: formData.priority,
          label: formData.label || undefined,
          recurringPattern: formData.recurringPattern !== "none" ? formData.recurringPattern : undefined,
          recurringEnd: formData.recurringEnd ? new Date(formData.recurringEnd).toISOString() : undefined,
        });
        toast({ title: "تم جدولة الرسالة بنجاح" });
      } else {
        await scheduleBroadcast.mutateAsync({
          groupIds: formData.groupId ? [formData.groupId] : [],
          content: formData.content,
          scheduledAt: isoScheduledAt,
          priority: formData.priority,
          label: formData.label || undefined,
          recurringPattern: formData.recurringPattern !== "none" ? formData.recurringPattern : undefined,
          recurringEnd: formData.recurringEnd ? new Date(formData.recurringEnd).toISOString() : undefined,
        });
        toast({ title: "تم جدولة البث بنجاح" });
      }
      
      setShowForm(false);
      setFormData({ contactId: "", phone: "", groupId: "", content: "", scheduledAt: "", priority: 0, label: "", recurringPattern: "none", recurringEnd: "", templateId: "" });
      refetchJobs(); refetchStats();
    } catch (error: any) {
      toast({ title: error.message || "حدث خطأ", variant: "destructive" });
    }
  }

  function openEditForm(job: QueuedJob) {
    setEditingJob(job);
    const scheduledDate = new Date(job.scheduledAt);
    const localDt = new Date(scheduledDate.getTime() - scheduledDate.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    setEditData({
      content: job.payload?.content || "",
      scheduledAt: localDt,
      priority: job.priority,
      label: job.label || "",
      recurringPattern: job.recurringPattern || "none",
      recurringEnd: "",
    });
    setShowEditForm(true);
  }

  async function handleEdit(e: React.FormEvent) {
    e.preventDefault();
    if (!editingJob) return;
    try {
      await editJob.mutateAsync({
        jobId: editingJob.id,
        content: editData.content,
        scheduledAt: editData.scheduledAt ? new Date(editData.scheduledAt).toISOString() : undefined,
        priority: editData.priority,
        label: editData.label || undefined,
        recurringPattern: editData.recurringPattern !== "none" ? editData.recurringPattern : undefined,
        recurringEnd: editData.recurringEnd ? new Date(editData.recurringEnd).toISOString() : undefined,
      });
      toast({ title: "تم تحديث المهمة بنجاح" });
      setShowEditForm(false);
      setEditingJob(null);
      refetchJobs(); refetchStats();
    } catch (error: any) {
      toast({ title: error.message || "حدث خطأ", variant: "destructive" });
    }
  }

  async function handleCancel(jobId: string) {
    try {
      await cancelJob.mutateAsync(jobId);
      toast({ title: "تم إلغاء الرسالة المجدولة" });
      setShowConfirmCancel(null);
      refetchJobs(); refetchStats();
    } catch (error: any) {
      toast({ title: error.message || "حدث خطأ", variant: "destructive" });
    }
  }

  async function handleBulkCancel() {
    if (selectedJobs.size === 0) return;
    try {
      await bulkCancel.mutateAsync(Array.from(selectedJobs));
      toast({ title: `تم إلغاء ${selectedJobs.size} مهمة` });
      setSelectedJobs(new Set());
      refetchJobs(); refetchStats();
    } catch (error: any) {
      toast({ title: error.message || "حدث خطأ", variant: "destructive" });
    }
  }

  async function handleRetry(dbId: number) {
    try {
      await retryJob.mutateAsync(dbId);
      toast({ title: "تم إعادة جدولة المهمة" });
      refetchJobs(); refetchStats(); refetchHistory();
    } catch (error: any) {
      toast({ title: error.message || "حدث خطأ", variant: "destructive" });
    }
  }

  async function handlePauseResume() {
    try {
      if (stats?.paused) {
        await resumeQueue.mutateAsync();
        toast({ title: "تم استئناف معالجة المهام" });
      } else {
        await pauseQueue.mutateAsync();
        toast({ title: "تم إيقاف معالجة المهام مؤقتاً" });
      }
      refetchStats();
    } catch (error: any) {
      toast({ title: error.message || "حدث خطأ", variant: "destructive" });
    }
  }

  function toggleSelectJob(jobId: string) {
    setSelectedJobs(prev => {
      const next = new Set(prev);
      if (next.has(jobId)) next.delete(jobId); else next.add(jobId);
      return next;
    });
  }

  function selectAllJobs() {
    if (selectedJobs.size === filteredJobs.length) {
      setSelectedJobs(new Set());
    } else {
      setSelectedJobs(new Set(filteredJobs.map(j => j.id)));
    }
  }

  function formatDate(dateStr: string) {
    return new Date(dateStr).toLocaleString("ar-SA", {
      year: "numeric", month: "short", day: "numeric",
      hour: "2-digit", minute: "2-digit",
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

  const priorityLabels: Record<number, { text: string; class: string }> = {
    0: { text: "عادي", class: "bg-muted text-muted-foreground" },
    1: { text: "مهم", class: "bg-yellow-500/20 text-yellow-400" },
    2: { text: "عاجل", class: "bg-red-500/20 text-red-400" },
  };

  const recurringLabels: Record<string, string> = {
    daily: "يومي", weekly: "أسبوعي", monthly: "شهري",
  };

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
            {/* Pause/Resume */}
            <button
              onClick={handlePauseResume}
              className={`p-2 rounded-lg flex items-center gap-1 text-sm ${
                stats?.paused ? "bg-green-500/20 text-green-400 hover:bg-green-500/30" : "bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30"
              }`}
              title={stats?.paused ? "استئناف" : "إيقاف مؤقت"}
            >
              {stats?.paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
              <span className="hidden sm:inline">{stats?.paused ? "استئناف" : "إيقاف"}</span>
            </button>
            <button
              onClick={() => { refetchStats(); refetchJobs(); refetchHistory(); }}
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

        {/* Paused Banner */}
        {stats?.paused && (
          <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-3 flex items-center gap-2 text-yellow-400">
            <Pause className="w-5 h-5" />
            <span>المعالجة متوقفة مؤقتاً — لن يتم إرسال الرسائل المجدولة حتى الاستئناف</span>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
          <div className="bg-card/40 border border-border rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground text-xs">إجمالي</span>
              <MessageSquare className="w-4 h-4 text-blue-400" />
            </div>
            <div className="text-2xl font-bold mt-1">{stats?.total || 0}</div>
          </div>
          <div className="bg-card/40 border border-border rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground text-xs">في الانتظار</span>
              <Clock className="w-4 h-4 text-yellow-400" />
            </div>
            <div className="text-2xl font-bold mt-1">{stats?.pending || 0}</div>
          </div>
          <div className="bg-card/40 border border-border rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground text-xs">جاهزة</span>
              <Send className="w-4 h-4 text-green-400" />
            </div>
            <div className="text-2xl font-bold mt-1">{stats?.ready || 0}</div>
          </div>
          <div className="bg-card/40 border border-border rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground text-xs">مكتملة</span>
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            </div>
            <div className="text-2xl font-bold mt-1">{stats?.history?.completed || 0}</div>
          </div>
          <div className="bg-card/40 border border-border rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground text-xs">فاشلة</span>
              <XCircle className="w-4 h-4 text-red-400" />
            </div>
            <div className="text-2xl font-bold mt-1">{stats?.history?.failed || 0}</div>
          </div>
          <div className="bg-card/40 border border-border rounded-xl p-4">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground text-xs">ملغية</span>
              <Ban className="w-4 h-4 text-gray-400" />
            </div>
            <div className="text-2xl font-bold mt-1">{stats?.history?.cancelled || 0}</div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-2 border-b border-border pb-2">
          <button
            onClick={() => setActiveTab("pending")}
            className={`px-4 py-2 rounded-t-lg flex items-center gap-2 text-sm font-medium transition-colors ${
              activeTab === "pending" ? "bg-primary/10 text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Clock className="w-4 h-4" /> المجدولة ({(jobs as any[]).length})
          </button>
          <button
            onClick={() => setActiveTab("history")}
            className={`px-4 py-2 rounded-t-lg flex items-center gap-2 text-sm font-medium transition-colors ${
              activeTab === "history" ? "bg-primary/10 text-primary border-b-2 border-primary" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <History className="w-4 h-4" /> السجل ({(history as any[]).length})
          </button>
        </div>

        {/* Pending Jobs Tab */}
        {activeTab === "pending" && (
          <div className="bg-card/40 border border-border rounded-xl overflow-hidden">
            {/* Search, Filter, Bulk Actions */}
            <div className="p-4 border-b border-border flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="بحث في المحتوى أو التسمية..."
                  className="w-full bg-input border border-border rounded-lg pl-10 pr-3 py-2 text-sm"
                />
              </div>
              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value)}
                className="bg-input border border-border rounded-lg px-3 py-2 text-sm"
              >
                <option value="all">كل الأنواع</option>
                <option value="scheduled_message">رسالة فردية</option>
                <option value="send_message">رسالة فردية</option>
                <option value="broadcast">بث جماعي</option>
                <option value="reminder">تذكير</option>
              </select>
              
              {filteredJobs.length > 0 && (
                <div className="flex items-center gap-2">
                  <button
                    onClick={selectAllJobs}
                    className="text-xs px-3 py-2 bg-muted hover:bg-accent rounded-lg flex items-center gap-1"
                  >
                    <CheckSquare className="w-3 h-3" />
                    {selectedJobs.size === filteredJobs.length ? "إلغاء التحديد" : "تحديد الكل"}
                  </button>
                  {selectedJobs.size > 0 && (
                    <button
                      onClick={handleBulkCancel}
                      disabled={bulkCancel.isPending}
                      className="text-xs px-3 py-2 bg-red-500/20 text-red-400 hover:bg-red-500/30 rounded-lg flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" />
                      إلغاء المحدد ({selectedJobs.size})
                    </button>
                  )}
                </div>
              )}
            </div>
            
            {isLoading ? (
              <div className="p-8 flex justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
              </div>
            ) : filteredJobs.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                <Calendar className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>لا توجد رسائل مجدولة</p>
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                <AnimatePresence>
                  {filteredJobs.map((job) => (
                    <motion.div
                      key={job.id}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -100 }}
                      className={`p-4 flex items-start gap-3 hover:bg-accent/50 transition-colors ${
                        selectedJobs.has(job.id) ? "bg-primary/5" : ""
                      }`}
                    >
                      {/* Checkbox */}
                      <label className="mt-1 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedJobs.has(job.id)}
                          onChange={() => toggleSelectJob(job.id)}
                          className="w-4 h-4 rounded border-border"
                        />
                      </label>

                      {/* Type Icon */}
                      <div className={`p-2 rounded-lg shrink-0 ${
                        job.type === "broadcast" ? "bg-purple-500/20 text-purple-400"
                        : job.type === "reminder" ? "bg-orange-500/20 text-orange-400"
                        : "bg-blue-500/20 text-blue-400"
                      }`}>
                        {job.type === "broadcast" ? <Users className="w-5 h-5" />
                          : job.type === "reminder" ? <Clock className="w-5 h-5" />
                          : <MessageSquare className="w-5 h-5" />}
                      </div>
                      
                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center flex-wrap gap-2 mb-1">
                          <span className="font-medium text-sm">
                            {job.type === "broadcast" ? "بث جماعي" : job.type === "reminder" ? "تذكير" : "رسالة فردية"}
                          </span>
                          {job.label && (
                            <span className="text-xs bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded">
                              {job.label}
                            </span>
                          )}
                          {job.priority > 0 && (
                            <span className={`text-xs px-2 py-0.5 rounded ${priorityLabels[job.priority]?.class || ""}`}>
                              {priorityLabels[job.priority]?.text || ""}
                            </span>
                          )}
                          {job.recurringPattern && job.recurringPattern !== "none" && (
                            <span className="text-xs bg-emerald-500/20 text-emerald-400 px-2 py-0.5 rounded flex items-center gap-1">
                              <Repeat className="w-3 h-3" />
                              {recurringLabels[job.recurringPattern] || job.recurringPattern}
                            </span>
                          )}
                          {job.retries > 0 && (
                            <span className="text-xs bg-orange-500/20 text-orange-400 px-2 py-0.5 rounded flex items-center gap-1">
                              <AlertCircle className="w-3 h-3" /> محاولة {job.retries}/{job.maxRetries}
                            </span>
                          )}
                        </div>
                        
                        <p className="text-sm text-muted-foreground truncate">
                          {job.payload?.content || "—"}
                        </p>
                        
                        <div className="flex items-center flex-wrap gap-3 mt-2 text-xs text-muted-foreground">
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3" /> {formatDate(job.scheduledAt)}
                          </span>
                          <span className="bg-muted px-2 py-0.5 rounded">
                            {getTimeRemaining(job.scheduledAt)}
                          </span>
                          {/* Variables hint */}
                          {job.payload?.content?.includes("{{") && (
                            <span className="text-blue-400 flex items-center gap-1">
                              <Copy className="w-3 h-3" /> متغيرات
                            </span>
                          )}
                        </div>
                      </div>
                      
                      {/* Actions */}
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => openEditForm(job)}
                          className="p-2 hover:bg-blue-500/20 text-blue-400 rounded-lg"
                          title="تعديل"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setShowConfirmCancel(job.id)}
                          className="p-2 hover:bg-red-500/20 text-red-400 rounded-lg"
                          title="إلغاء"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}
          </div>
        )}

        {/* History Tab */}
        {activeTab === "history" && (
          <div className="bg-card/40 border border-border rounded-xl overflow-hidden">
            <div className="p-4 border-b border-border flex items-center gap-3">
              <h3 className="font-semibold">سجل المهام</h3>
              <select
                value={historyFilter}
                onChange={(e) => setHistoryFilter(e.target.value)}
                className="bg-input border border-border rounded-lg px-3 py-2 text-sm mr-auto"
              >
                <option value="all">الكل</option>
                <option value="completed">مكتملة</option>
                <option value="failed">فاشلة</option>
                <option value="cancelled">ملغية</option>
              </select>
            </div>

            {historyLoading ? (
              <div className="p-8 flex justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-primary" />
              </div>
            ) : filteredHistory.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                <History className="w-12 h-12 mx-auto mb-3 opacity-50" />
                <p>لا يوجد سجل</p>
              </div>
            ) : (
              <div className="divide-y divide-white/5">
                {filteredHistory.map((item) => (
                  <div key={item.id} className="p-4 flex items-start gap-3 hover:bg-accent/50">
                    <div className={`p-2 rounded-lg shrink-0 ${
                      item.status === "completed" ? "bg-emerald-500/20 text-emerald-400"
                      : item.status === "failed" ? "bg-red-500/20 text-red-400"
                      : "bg-gray-500/20 text-gray-400"
                    }`}>
                      {item.status === "completed" ? <CheckCircle2 className="w-5 h-5" />
                        : item.status === "failed" ? <XCircle className="w-5 h-5" />
                        : <Ban className="w-5 h-5" />}
                    </div>
                    
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center flex-wrap gap-2 mb-1">
                        <span className={`text-xs px-2 py-0.5 rounded font-medium ${
                          item.status === "completed" ? "bg-emerald-500/20 text-emerald-400"
                          : item.status === "failed" ? "bg-red-500/20 text-red-400"
                          : "bg-gray-500/20 text-gray-400"
                        }`}>
                          {item.status === "completed" ? "مكتمل" : item.status === "failed" ? "فشل" : "ملغي"}
                        </span>
                        {item.label && (
                          <span className="text-xs bg-blue-500/10 text-blue-400 px-2 py-0.5 rounded">{item.label}</span>
                        )}
                        {item.recipientPhone && (
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Phone className="w-3 h-3" /> {item.recipientPhone}
                          </span>
                        )}
                      </div>
                      <p className="text-sm text-muted-foreground truncate">{item.content || "—"}</p>
                      {item.error && (
                        <p className="text-xs text-red-400 mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" /> {item.error}
                        </p>
                      )}
                      <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                        {item.completedAt && <span>{formatDate(item.completedAt)}</span>}
                        {item.createdAt && <span>أُنشئت: {formatDate(item.createdAt)}</span>}
                      </div>
                    </div>

                    {/* Retry button for failed */}
                    {item.status === "failed" && (
                      <button
                        onClick={() => handleRetry(item.id)}
                        disabled={retryJob.isPending}
                        className="p-2 hover:bg-blue-500/20 text-blue-400 rounded-lg shrink-0"
                        title="إعادة المحاولة"
                      >
                        <RotateCcw className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Confirm Cancel Dialog */}
        <AnimatePresence>
          {showConfirmCancel && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50 p-4"
              onClick={() => setShowConfirmCancel(null)}
            >
              <motion.div
                initial={{ scale: 0.9 }}
                animate={{ scale: 1 }}
                exit={{ scale: 0.9 }}
                className="bg-card border border-border rounded-xl p-6 w-full max-w-sm"
                onClick={(e) => e.stopPropagation()}
              >
                <h3 className="text-lg font-semibold mb-2">تأكيد الإلغاء</h3>
                <p className="text-muted-foreground mb-4">هل أنت متأكد من إلغاء هذه الرسالة المجدولة؟</p>
                <div className="flex gap-2">
                  <button onClick={() => setShowConfirmCancel(null)} className="flex-1 py-2 bg-muted hover:bg-accent rounded-lg">لا</button>
                  <button
                    onClick={() => handleCancel(showConfirmCancel)}
                    disabled={cancelJob.isPending}
                    className="flex-1 py-2 bg-red-600 text-white hover:bg-red-700 rounded-lg flex items-center justify-center gap-2"
                  >
                    {cancelJob.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                    نعم، إلغاء
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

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
                className="bg-card border border-border rounded-xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold">جدولة رسالة جديدة</h3>
                  <button onClick={() => setShowForm(false)} className="p-1 hover:bg-accent rounded"><X className="w-5 h-5" /></button>
                </div>
                
                <form onSubmit={handleSubmit} className="space-y-4">
                  {/* Type Selection */}
                  <div className="flex gap-2">
                    <button type="button" onClick={() => setFormType("message")}
                      className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-2 ${formType === "message" ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-accent"}`}>
                      <MessageSquare className="w-4 h-4" /> رسالة فردية
                    </button>
                    <button type="button" onClick={() => setFormType("broadcast")}
                      className={`flex-1 py-2 rounded-lg flex items-center justify-center gap-2 ${formType === "broadcast" ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-accent"}`}>
                      <Users className="w-4 h-4" /> بث جماعي
                    </button>
                  </div>

                  {/* Label */}
                  <div>
                    <label className="text-sm text-muted-foreground">تسمية (اختياري)</label>
                    <input type="text" value={formData.label}
                      onChange={(e) => setFormData({ ...formData, label: e.target.value })}
                      className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2"
                      placeholder="مثال: رسالة ترحيبية أسبوعية"
                    />
                  </div>

                  {/* Contact/Group Selection */}
                  {formType === "message" ? (
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-sm text-muted-foreground">جهة الاتصال</label>
                        <button type="button" onClick={() => setPhoneInput(!phoneInput)}
                          className="text-xs text-primary flex items-center gap-1 hover:underline">
                          <Phone className="w-3 h-3" /> {phoneInput ? "اختيار من جهات الاتصال" : "إدخال رقم مباشر"}
                        </button>
                      </div>
                      {phoneInput ? (
                        <input type="tel" value={formData.phone}
                          onChange={(e) => setFormData({ ...formData, phone: e.target.value, contactId: "" })}
                          className="w-full bg-input border border-border rounded-lg px-3 py-2"
                          placeholder="مثال: 967700000001"
                          required dir="ltr"
                        />
                      ) : (
                        <select value={formData.contactId}
                          onChange={(e) => setFormData({ ...formData, contactId: e.target.value, phone: "" })}
                          className="w-full bg-input border border-border rounded-lg px-3 py-2" required>
                          <option value="">اختر جهة اتصال</option>
                          {(contacts as any[]).map((c) => (
                            <option key={c.id} value={c.id}>{c.name} - {c.phone}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  ) : (
                    <div>
                      <label className="text-sm text-muted-foreground">المجموعة</label>
                      <select value={formData.groupId}
                        onChange={(e) => setFormData({ ...formData, groupId: e.target.value })}
                        className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2" required>
                        <option value="">اختر مجموعة</option>
                        {(groups as any[]).map((g) => (
                          <option key={g.id} value={g.id}>{g.name}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Template Selection */}
                  {(templates as any[]).length > 0 && (
                    <div>
                      <label className="text-sm text-muted-foreground flex items-center gap-1">
                        <FileText className="w-3 h-3" /> اختيار قالب (اختياري)
                      </label>
                      <select value={formData.templateId}
                        onChange={(e) => handleTemplateSelect(e.target.value)}
                        className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2">
                        <option value="">— بدون قالب —</option>
                        {(templates as any[]).map((t) => (
                          <option key={t.id} value={t.id}>{t.name}{t.shortcut ? ` (/${t.shortcut})` : ""}</option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Message Content */}
                  <div>
                    <label className="text-sm text-muted-foreground">محتوى الرسالة</label>
                    <textarea value={formData.content}
                      onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                      rows={4}
                      className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2"
                      placeholder="اكتب رسالتك... يدعم المتغيرات: {{name}} {{phone}} {{date}} {{time}}"
                      required
                    />
                    <p className="text-xs text-muted-foreground mt-1">متغيرات: {"{{name}}"} {"{{phone}}"} {"{{date}}"} {"{{time}}"}</p>
                  </div>

                  {/* Schedule Time */}
                  <div>
                    <label className="text-sm text-muted-foreground">وقت الإرسال</label>
                    <input type="datetime-local" value={formData.scheduledAt}
                      onChange={(e) => setFormData({ ...formData, scheduledAt: e.target.value })}
                      className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2" required
                    />
                  </div>

                  {/* Priority + Recurring in row */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm text-muted-foreground">الأولوية</label>
                      <select value={formData.priority}
                        onChange={(e) => setFormData({ ...formData, priority: parseInt(e.target.value) })}
                        className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2">
                        <option value={0}>عادي</option>
                        <option value={1}>مهم</option>
                        <option value={2}>عاجل</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground flex items-center gap-1">
                        <Repeat className="w-3 h-3" /> التكرار
                      </label>
                      <select value={formData.recurringPattern}
                        onChange={(e) => setFormData({ ...formData, recurringPattern: e.target.value })}
                        className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2">
                        <option value="none">بدون تكرار</option>
                        <option value="daily">يومي</option>
                        <option value="weekly">أسبوعي</option>
                        <option value="monthly">شهري</option>
                      </select>
                    </div>
                  </div>

                  {/* Recurring End Date */}
                  {formData.recurringPattern !== "none" && (
                    <div>
                      <label className="text-sm text-muted-foreground">نهاية التكرار (اختياري)</label>
                      <input type="datetime-local" value={formData.recurringEnd}
                        onChange={(e) => setFormData({ ...formData, recurringEnd: e.target.value })}
                        className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2"
                      />
                    </div>
                  )}

                  {/* Actions */}
                  <div className="flex gap-2 pt-2">
                    <button type="button" onClick={() => setShowForm(false)}
                      className="flex-1 py-2 bg-muted hover:bg-accent rounded-lg">إلغاء</button>
                    <button type="submit"
                      disabled={scheduleMessage.isPending || scheduleBroadcast.isPending}
                      className="flex-1 py-2 bg-primary text-primary-foreground rounded-lg flex items-center justify-center gap-2 disabled:opacity-50">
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

        {/* Edit Form Modal */}
        <AnimatePresence>
          {showEditForm && editingJob && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-background/80 backdrop-blur-sm flex items-center justify-center z-50 p-4"
              onClick={() => setShowEditForm(false)}
            >
              <motion.div
                initial={{ scale: 0.9, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.9, opacity: 0 }}
                className="bg-card border border-border rounded-xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-lg font-semibold">تعديل المهمة المجدولة</h3>
                  <button onClick={() => setShowEditForm(false)} className="p-1 hover:bg-accent rounded"><X className="w-5 h-5" /></button>
                </div>
                
                <form onSubmit={handleEdit} className="space-y-4">
                  <div>
                    <label className="text-sm text-muted-foreground">تسمية</label>
                    <input type="text" value={editData.label}
                      onChange={(e) => setEditData({ ...editData, label: e.target.value })}
                      className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2"
                    />
                  </div>

                  <div>
                    <label className="text-sm text-muted-foreground">محتوى الرسالة</label>
                    <textarea value={editData.content}
                      onChange={(e) => setEditData({ ...editData, content: e.target.value })}
                      rows={4}
                      className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2"
                      required
                    />
                  </div>

                  <div>
                    <label className="text-sm text-muted-foreground">وقت الإرسال</label>
                    <input type="datetime-local" value={editData.scheduledAt}
                      onChange={(e) => setEditData({ ...editData, scheduledAt: e.target.value })}
                      className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2" required
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-sm text-muted-foreground">الأولوية</label>
                      <select value={editData.priority}
                        onChange={(e) => setEditData({ ...editData, priority: parseInt(e.target.value) })}
                        className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2">
                        <option value={0}>عادي</option>
                        <option value={1}>مهم</option>
                        <option value={2}>عاجل</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground">التكرار</label>
                      <select value={editData.recurringPattern}
                        onChange={(e) => setEditData({ ...editData, recurringPattern: e.target.value })}
                        className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2">
                        <option value="none">بدون تكرار</option>
                        <option value="daily">يومي</option>
                        <option value="weekly">أسبوعي</option>
                        <option value="monthly">شهري</option>
                      </select>
                    </div>
                  </div>

                  {editData.recurringPattern !== "none" && (
                    <div>
                      <label className="text-sm text-muted-foreground">نهاية التكرار</label>
                      <input type="datetime-local" value={editData.recurringEnd}
                        onChange={(e) => setEditData({ ...editData, recurringEnd: e.target.value })}
                        className="w-full mt-1 bg-input border border-border rounded-lg px-3 py-2"
                      />
                    </div>
                  )}

                  <div className="flex gap-2 pt-2">
                    <button type="button" onClick={() => setShowEditForm(false)}
                      className="flex-1 py-2 bg-muted hover:bg-accent rounded-lg">إلغاء</button>
                    <button type="submit" disabled={editJob.isPending}
                      className="flex-1 py-2 bg-primary text-primary-foreground rounded-lg flex items-center justify-center gap-2 disabled:opacity-50">
                      {editJob.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Pencil className="w-4 h-4" />}
                      حفظ التعديلات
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
