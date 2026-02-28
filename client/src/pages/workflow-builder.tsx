/**
 * Workflow Builder - بناء العمليات
 * صفحة متطورة لإنشاء وإدارة العمليات الآلية
 */

import { useState } from "react";
import { Layout } from "@/components/layout";
import { 
  Workflow, Plus, Trash2, Play, MessageSquare, Send, Settings, X,
  Clock, Image, Bell, Users, CheckCircle, Loader2, AlertCircle,
  GripVertical, Copy, Zap, Target, RotateCcw, Save, Power, PowerOff,
  FileText, Hash, ArrowDown, Share2, MessageCircle, Sparkles, Calendar
} from "lucide-react";
import { motion, AnimatePresence, Reorder } from "framer-motion";

// Action types for workflow
type ActionType = 
  | "whatsapp_message" 
  | "whatsapp_image" 
  | "telegram_alert" 
  | "delay" 
  | "api_call"
  | "log";

// Trigger types
type TriggerType = 
  | "manual" 
  | "new_message" 
  | "keyword" 
  | "schedule"
  | "webhook";

interface WorkflowAction {
  id: string;
  type: ActionType;
  order: number;
  enabled: boolean;
  config: Record<string, any>;
}

interface WorkflowData {
  id: string;
  name: string;
  description: string;
  trigger: {
    type: TriggerType;
    config: Record<string, any>;
  };
  actions: WorkflowAction[];
  isActive: boolean;
  createdAt: Date;
  lastRun?: Date;
  runCount: number;
}

const actionConfig: Record<ActionType, { 
  label: string; 
  icon: any; 
  color: string; 
  bgColor: string;
  description: string;
}> = {
  whatsapp_message: { 
    label: "رسالة واتساب", 
    icon: MessageSquare, 
    color: "text-green-400",
    bgColor: "bg-green-500/20 border-green-500/30",
    description: "إرسال رسالة نصية"
  },
  whatsapp_image: { 
    label: "صورة واتساب", 
    icon: Image, 
    color: "text-blue-400",
    bgColor: "bg-blue-500/20 border-blue-500/30",
    description: "إرسال صورة مع تعليق"
  },
  telegram_alert: { 
    label: "تنبيه تيليجرام", 
    icon: Bell, 
    color: "text-purple-400",
    bgColor: "bg-purple-500/20 border-purple-500/30",
    description: "إشعار لقناة تيليجرام"
  },
  delay: { 
    label: "انتظار", 
    icon: Clock, 
    color: "text-yellow-400",
    bgColor: "bg-yellow-500/20 border-yellow-500/30",
    description: "تأخير بين الخطوات"
  },
  api_call: { 
    label: "طلب API", 
    icon: Share2, 
    color: "text-cyan-400",
    bgColor: "bg-cyan-500/20 border-cyan-500/30",
    description: "استدعاء API خارجي"
  },
  log: { 
    label: "سجل", 
    icon: FileText, 
    color: "text-gray-400",
    bgColor: "bg-gray-500/20 border-gray-500/30",
    description: "تسجيل في السجلات"
  },
};

const triggerConfig: Record<TriggerType, {
  label: string;
  icon: any;
  color: string;
  description: string;
}> = {
  manual: { label: "يدوي", icon: Play, color: "text-blue-400", description: "تشغيل يدوي" },
  new_message: { label: "رسالة جديدة", icon: MessageCircle, color: "text-green-400", description: "عند استلام رسالة" },
  keyword: { label: "كلمة مفتاحية", icon: Hash, color: "text-purple-400", description: "عند ذكر كلمة معينة" },
  schedule: { label: "جدولة", icon: Calendar, color: "text-orange-400", description: "في وقت محدد" },
  webhook: { label: "Webhook", icon: Zap, color: "text-cyan-400", description: "عند استدعاء رابط" },
};

// Template workflows
const workflowTemplates: Partial<WorkflowData>[] = [
  {
    name: "ترحيب بالعملاء الجدد",
    description: "إرسال رسالة ترحيبية وتنبيه على تيليجرام",
    trigger: { type: "new_message", config: { firstTime: true } },
    actions: [
      { id: "1", type: "whatsapp_message", order: 1, enabled: true, config: { message: "مرحباً! شكراً لتواصلك معنا 🎉" } },
      { id: "2", type: "delay", order: 2, enabled: true, config: { seconds: 3 } },
      { id: "3", type: "telegram_alert", order: 3, enabled: true, config: { message: "📱 عميل جديد تواصل معنا!" } },
    ],
  },
  {
    name: "رد تلقائي على الاستفسارات",
    description: "رد آلي عند ذكر كلمات معينة",
    trigger: { type: "keyword", config: { keywords: ["سعر", "تكلفة", "كم"] } },
    actions: [
      { id: "1", type: "whatsapp_message", order: 1, enabled: true, config: { message: "شكراً لسؤالك! سيتم الرد عليك خلال دقائق 🙏" } },
    ],
  },
  {
    name: "تقرير يومي",
    description: "إرسال ملخص يومي",
    trigger: { type: "schedule", config: { time: "09:00", days: ["Sun", "Mon", "Tue", "Wed", "Thu"] } },
    actions: [
      { id: "1", type: "telegram_alert", order: 1, enabled: true, config: { message: "📊 التقرير اليومي جاهز!" } },
    ],
  },
];

export default function WorkflowBuilderPage() {
  const [workflows, setWorkflows] = useState<WorkflowData[]>([
    {
      id: "1",
      name: "ترحيب العملاء الجدد",
      description: "إرسال رسالة ترحيب وتنبيه",
      trigger: { type: "new_message", config: { firstTime: true } },
      isActive: true,
      createdAt: new Date(),
      runCount: 47,
      actions: [
        { id: "s1", type: "whatsapp_message", order: 1, enabled: true, config: { message: "مرحباً بك! 🎉", to: "" } },
        { id: "s2", type: "delay", order: 2, enabled: true, config: { seconds: 3 } },
        { id: "s3", type: "telegram_alert", order: 3, enabled: true, config: { message: "عميل جديد!" } },
      ],
    },
  ]);
  
  const [selected, setSelected] = useState<WorkflowData | null>(workflows[0]);
  const [activeAction, setActiveAction] = useState<WorkflowAction | null>(null);
  const [showAddAction, setShowAddAction] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runResult, setRunResult] = useState<{ ok: boolean; msg: string } | null>(null);

  // Create new workflow
  function createWorkflow(template?: Partial<WorkflowData>) {
    const newWorkflow: WorkflowData = {
      id: Date.now().toString(),
      name: template?.name || "عملية جديدة",
      description: template?.description || "",
      trigger: template?.trigger || { type: "manual", config: {} },
      isActive: false,
      createdAt: new Date(),
      runCount: 0,
      actions: template?.actions?.map((a, i) => ({ ...a, id: `${Date.now()}-${i}` })) || [],
    };
    setWorkflows([...workflows, newWorkflow]);
    setSelected(newWorkflow);
    setActiveAction(null);
    setShowTemplates(false);
  }

  // Add action to workflow
  function addAction(type: ActionType) {
    if (!selected) return;

    const newAction: WorkflowAction = {
      id: `a-${Date.now()}`,
      type,
      order: selected.actions.length + 1,
      enabled: true,
      config: getDefaultConfig(type),
    };

    const updated = { ...selected, actions: [...selected.actions, newAction] };
    setWorkflows(workflows.map(w => w.id === selected.id ? updated : w));
    setSelected(updated);
    setActiveAction(newAction);
    setShowAddAction(false);
  }

  function getDefaultConfig(type: ActionType): Record<string, any> {
    switch (type) {
      case "whatsapp_message": return { to: "", message: "" };
      case "whatsapp_image": return { to: "", imageUrl: "", caption: "" };
      case "telegram_alert": return { message: "" };
      case "delay": return { seconds: 5 };
      case "api_call": return { url: "", method: "POST", body: "" };
      case "log": return { message: "" };
      default: return {};
    }
  }

  // Delete action
  function deleteAction(actionId: string) {
    if (!selected) return;
    const updated = {
      ...selected,
      actions: selected.actions.filter(a => a.id !== actionId).map((a, i) => ({ ...a, order: i + 1 })),
    };
    setWorkflows(workflows.map(w => w.id === selected.id ? updated : w));
    setSelected(updated);
    setActiveAction(null);
  }

  // Update action config
  function updateActionConfig(actionId: string, config: Record<string, any>) {
    if (!selected) return;
    const updated = {
      ...selected,
      actions: selected.actions.map(a => a.id === actionId ? { ...a, config: { ...a.config, ...config } } : a),
    };
    setWorkflows(workflows.map(w => w.id === selected.id ? updated : w));
    setSelected(updated);
    if (activeAction?.id === actionId) {
      setActiveAction({ ...activeAction, config: { ...activeAction.config, ...config } });
    }
  }

  // Toggle action
  function toggleAction(actionId: string) {
    if (!selected) return;
    const updated = {
      ...selected,
      actions: selected.actions.map(a => a.id === actionId ? { ...a, enabled: !a.enabled } : a),
    };
    setWorkflows(workflows.map(w => w.id === selected.id ? updated : w));
    setSelected(updated);
  }

  // Reorder actions
  function handleReorder(newOrder: WorkflowAction[]) {
    if (!selected) return;
    const updated = { ...selected, actions: newOrder.map((a, i) => ({ ...a, order: i + 1 })) };
    setWorkflows(workflows.map(w => w.id === selected.id ? updated : w));
    setSelected(updated);
  }

  // Update workflow metadata
  function updateMeta(field: keyof WorkflowData, value: any) {
    if (!selected) return;
    const updated = { ...selected, [field]: value };
    setWorkflows(workflows.map(w => w.id === selected.id ? updated : w));
    setSelected(updated);
  }

  // Toggle workflow active state
  function toggleActive() {
    if (!selected) return;
    updateMeta("isActive", !selected.isActive);
  }

  // Run workflow manually
  async function runWorkflow() {
    if (!selected) return;
    setIsRunning(true);
    setRunResult(null);

    try {
      for (const action of selected.actions) {
        if (!action.enabled) continue;

        switch (action.type) {
          case "whatsapp_message":
            if (action.config.message && action.config.to) {
              const res = await fetch("/api/whatsapp/send", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ to: action.config.to, message: action.config.message }),
                credentials: "include",
              });
              if (!res.ok) throw new Error("فشل إرسال الرسالة");
            }
            break;
          case "whatsapp_image":
            if (action.config.imageUrl && action.config.to) {
              await fetch("/api/whatsapp/send", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ 
                  to: action.config.to, 
                  message: action.config.caption || "",
                  mediaUrl: action.config.imageUrl 
                }),
                credentials: "include",
              });
            }
            break;
          case "telegram_alert":
            if (action.config.message) {
              await fetch("/api/telegram/send", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: action.config.message }),
                credentials: "include",
              });
            }
            break;
          case "delay":
            await new Promise(r => setTimeout(r, (action.config.seconds || 1) * 1000));
            break;
          case "api_call":
            if (action.config.url) {
              await fetch(action.config.url, {
                method: action.config.method || "POST",
                headers: { "Content-Type": "application/json" },
                body: action.config.body || "{}",
              });
            }
            break;
        }
      }
      
      setRunResult({ ok: true, msg: "تم تنفيذ العملية بنجاح ✓" });
      updateMeta("lastRun", new Date());
      updateMeta("runCount", (selected.runCount || 0) + 1);
    } catch (error: any) {
      setRunResult({ ok: false, msg: error.message || "حدث خطأ أثناء التنفيذ" });
    }

    setIsRunning(false);
  }

  // Delete workflow
  function deleteWorkflow() {
    if (!selected) return;
    const filtered = workflows.filter(w => w.id !== selected.id);
    setWorkflows(filtered);
    setSelected(filtered[0] || null);
    setActiveAction(null);
  }

  // Duplicate workflow
  function duplicateWorkflow() {
    if (!selected) return;
    const dup: WorkflowData = {
      ...selected,
      id: Date.now().toString(),
      name: `${selected.name} (نسخة)`,
      isActive: false,
      createdAt: new Date(),
      runCount: 0,
      actions: selected.actions.map(a => ({ ...a, id: `${Date.now()}-${a.id}` })),
    };
    setWorkflows([...workflows, dup]);
    setSelected(dup);
  }

  return (
    <Layout>
      <div className="h-[calc(100vh-140px)] flex flex-col pb-20 md:pb-0">
        {/* Header */}
        <header className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h1 className="text-xl md:text-2xl font-bold flex items-center gap-2">
              <Workflow className="w-5 h-5 md:w-6 md:h-6" /> بناء العمليات
            </h1>
            <p className="text-sm text-muted-foreground">أتمتة المهام المتكررة</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowTemplates(true)}
              className="bg-white/5 hover:bg-white/10 px-3 py-2 rounded-lg flex items-center gap-2 text-sm"
            >
              <Sparkles className="w-4 h-4" /> قوالب
            </button>
            <button
              onClick={() => createWorkflow()}
              className="bg-primary text-primary-foreground px-3 py-2 rounded-lg flex items-center gap-2 text-sm"
            >
              <Plus className="w-4 h-4" /> عملية جديدة
            </button>
          </div>
        </header>

        {/* Main Content */}
        <div className="flex-1 grid lg:grid-cols-12 gap-4 min-h-0 overflow-hidden">
          {/* Workflows List */}
          <div className="lg:col-span-3 bg-card/40 border border-white/10 rounded-xl flex flex-col overflow-hidden">
            <div className="p-3 border-b border-white/10">
              <h3 className="font-semibold text-sm">العمليات ({workflows.length})</h3>
            </div>
            <div className="flex-1 overflow-y-auto p-2 space-y-1">
              {workflows.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground text-sm">
                  <Workflow className="w-10 h-10 mx-auto mb-2 opacity-50" />
                  <p>لا توجد عمليات</p>
                </div>
              ) : (
                workflows.map(w => (
                  <button
                    key={w.id}
                    onClick={() => { setSelected(w); setActiveAction(null); }}
                    className={`w-full text-right p-3 rounded-lg transition-all ${
                      selected?.id === w.id ? "bg-primary/20 border border-primary/30" : "bg-white/5 hover:bg-white/10"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <div className={`w-2 h-2 rounded-full ${w.isActive ? "bg-green-400" : "bg-gray-500"}`} />
                      <span className="font-medium text-sm truncate">{w.name}</span>
                    </div>
                    <div className="flex items-center justify-between mt-1 text-xs text-muted-foreground">
                      <span>{w.actions.length} خطوة</span>
                      <span>{w.runCount} تشغيل</span>
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          {/* Workflow Editor */}
          <div className="lg:col-span-5 bg-card/40 border border-white/10 rounded-xl flex flex-col overflow-hidden">
            {selected ? (
              <>
                {/* Workflow Header */}
                <div className="p-4 border-b border-white/10">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <input
                        value={selected.name}
                        onChange={e => updateMeta("name", e.target.value)}
                        className="w-full bg-transparent text-lg font-semibold border-none focus:outline-none focus:bg-white/5 rounded px-1 -mx-1"
                        placeholder="اسم العملية"
                      />
                      <input
                        value={selected.description}
                        onChange={e => updateMeta("description", e.target.value)}
                        className="w-full bg-transparent text-sm text-muted-foreground mt-1 border-none focus:outline-none focus:bg-white/5 rounded px-1 -mx-1"
                        placeholder="وصف مختصر..."
                      />
                    </div>
                    <button
                      onClick={toggleActive}
                      className={`p-2 rounded-lg ${selected.isActive ? "bg-green-500/20 text-green-400" : "bg-gray-500/20 text-gray-400"}`}
                      title={selected.isActive ? "نشط" : "غير نشط"}
                    >
                      {selected.isActive ? <Power className="w-4 h-4" /> : <PowerOff className="w-4 h-4" />}
                    </button>
                  </div>

                  {/* Trigger Selector */}
                  <div className="mt-3 flex items-center gap-2 p-2 bg-black/20 rounded-lg">
                    <Target className="w-4 h-4 text-muted-foreground" />
                    <span className="text-xs text-muted-foreground">المشغل:</span>
                    <select
                      value={selected.trigger.type}
                      onChange={e => updateMeta("trigger", { ...selected.trigger, type: e.target.value as TriggerType })}
                      className="flex-1 bg-transparent text-sm border-none focus:outline-none cursor-pointer"
                    >
                      {Object.entries(triggerConfig).map(([type, cfg]) => (
                        <option key={type} value={type}>{cfg.label}</option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Actions List */}
                <div className="flex-1 overflow-y-auto p-4">
                  {selected.actions.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-muted-foreground">
                      <ArrowDown className="w-8 h-8 mb-2 animate-bounce opacity-50" />
                      <p className="text-sm">أضف خطوات للعملية</p>
                    </div>
                  ) : (
                    <Reorder.Group values={selected.actions} onReorder={handleReorder} className="space-y-2">
                      {selected.actions.map((action, idx) => {
                        const cfg = actionConfig[action.type];
                        const Icon = cfg.icon;
                        return (
                          <Reorder.Item
                            key={action.id}
                            value={action}
                            className={`group flex items-center gap-2 p-3 rounded-lg border transition-all cursor-pointer ${
                              activeAction?.id === action.id
                                ? "bg-primary/10 border-primary/40"
                                : `${cfg.bgColor} hover:brightness-110`
                            } ${!action.enabled ? "opacity-50" : ""}`}
                            onClick={() => setActiveAction(action)}
                          >
                            <GripVertical className="w-4 h-4 text-muted-foreground/50 cursor-grab" />
                            <div className="text-xs text-muted-foreground w-5">{idx + 1}</div>
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${cfg.bgColor}`}>
                              <Icon className={`w-4 h-4 ${cfg.color}`} />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium">{cfg.label}</div>
                              <div className="text-xs text-muted-foreground truncate">
                                {action.type === "whatsapp_message" && (action.config.message || "رسالة فارغة")}
                                {action.type === "delay" && `${action.config.seconds || 0} ثانية`}
                                {action.type === "telegram_alert" && (action.config.message || "تنبيه")}
                                {action.type === "whatsapp_image" && "صورة"}
                                {action.type === "api_call" && (action.config.url || "API")}
                              </div>
                            </div>
                            <button
                              onClick={e => { e.stopPropagation(); toggleAction(action.id); }}
                              className={`w-6 h-6 rounded flex items-center justify-center transition-colors ${
                                action.enabled ? "bg-green-500/30 text-green-400" : "bg-gray-500/30 text-gray-500"
                              }`}
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                            </button>
                          </Reorder.Item>
                        );
                      })}
                    </Reorder.Group>
                  )}
                </div>

                {/* Bottom Actions */}
                <div className="p-3 border-t border-white/10 space-y-2">
                  <AnimatePresence>
                    {showAddAction && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="grid grid-cols-3 gap-2 pb-2"
                      >
                        {Object.entries(actionConfig).map(([type, cfg]) => {
                          const Icon = cfg.icon;
                          return (
                            <button
                              key={type}
                              onClick={() => addAction(type as ActionType)}
                              className={`p-2 rounded-lg flex flex-col items-center gap-1 ${cfg.bgColor} hover:brightness-110 transition-all`}
                            >
                              <Icon className={`w-5 h-5 ${cfg.color}`} />
                              <span className="text-xs">{cfg.label}</span>
                            </button>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                  
                  <div className="flex gap-2">
                    <button
                      onClick={() => setShowAddAction(!showAddAction)}
                      className="flex-1 bg-white/5 hover:bg-white/10 text-sm py-2 rounded-lg flex items-center justify-center gap-2"
                    >
                      {showAddAction ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      {showAddAction ? "إلغاء" : "إضافة خطوة"}
                    </button>
                    <button
                      onClick={runWorkflow}
                      disabled={isRunning || selected.actions.length === 0}
                      className="px-4 py-2 bg-green-500/20 text-green-400 rounded-lg flex items-center gap-2 hover:bg-green-500/30 disabled:opacity-50"
                    >
                      {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                      تشغيل
                    </button>
                  </div>

                  {runResult && (
                    <motion.div
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`p-2 rounded-lg flex items-center gap-2 text-sm ${
                        runResult.ok ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"
                      }`}
                    >
                      {runResult.ok ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                      {runResult.msg}
                    </motion.div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-muted-foreground">
                <p>اختر عملية أو أنشئ واحدة جديدة</p>
              </div>
            )}
          </div>

          {/* Action Config Panel */}
          <div className="lg:col-span-4 bg-card/40 border border-white/10 rounded-xl flex flex-col overflow-hidden">
            <div className="p-3 border-b border-white/10 flex items-center justify-between">
              <h3 className="font-semibold text-sm flex items-center gap-2">
                <Settings className="w-4 h-4" /> إعدادات الخطوة
              </h3>
              {selected && (
                <div className="flex items-center gap-1">
                  <button onClick={duplicateWorkflow} className="p-1.5 hover:bg-white/10 rounded" title="نسخ">
                    <Copy className="w-4 h-4" />
                  </button>
                  <button onClick={deleteWorkflow} className="p-1.5 hover:bg-red-500/20 text-red-400 rounded" title="حذف">
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
            
            <div className="flex-1 overflow-y-auto p-4">
              {activeAction ? (
                <div className="space-y-4">
                  <div className={`p-3 rounded-lg ${actionConfig[activeAction.type].bgColor}`}>
                    <div className="flex items-center gap-2">
                      {(() => { const Icon = actionConfig[activeAction.type].icon; return <Icon className={`w-5 h-5 ${actionConfig[activeAction.type].color}`} />; })()}
                      <span className="font-medium">{actionConfig[activeAction.type].label}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1">{actionConfig[activeAction.type].description}</p>
                  </div>

                  {/* WhatsApp Message Config */}
                  {activeAction.type === "whatsapp_message" && (
                    <>
                      <div>
                        <label className="text-sm text-muted-foreground block mb-1.5">رقم الهاتف</label>
                        <input
                          value={activeAction.config.to || ""}
                          onChange={e => updateActionConfig(activeAction.id, { to: e.target.value })}
                          placeholder="966xxxxxxxxx"
                          className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                        />
                        <p className="text-xs text-muted-foreground mt-1">اترك فارغاً للرد على المرسل</p>
                      </div>
                      <div>
                        <label className="text-sm text-muted-foreground block mb-1.5">الرسالة</label>
                        <textarea
                          value={activeAction.config.message || ""}
                          onChange={e => updateActionConfig(activeAction.id, { message: e.target.value })}
                          rows={4}
                          placeholder="اكتب رسالتك..."
                          className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm resize-none"
                        />
                      </div>
                    </>
                  )}

                  {/* WhatsApp Image Config */}
                  {activeAction.type === "whatsapp_image" && (
                    <>
                      <div>
                        <label className="text-sm text-muted-foreground block mb-1.5">رقم الهاتف</label>
                        <input
                          value={activeAction.config.to || ""}
                          onChange={e => updateActionConfig(activeAction.id, { to: e.target.value })}
                          placeholder="966xxxxxxxxx"
                          className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-sm text-muted-foreground block mb-1.5">رابط الصورة</label>
                        <input
                          value={activeAction.config.imageUrl || ""}
                          onChange={e => updateActionConfig(activeAction.id, { imageUrl: e.target.value })}
                          placeholder="https://..."
                          className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-sm text-muted-foreground block mb-1.5">التعليق</label>
                        <textarea
                          value={activeAction.config.caption || ""}
                          onChange={e => updateActionConfig(activeAction.id, { caption: e.target.value })}
                          rows={2}
                          className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm resize-none"
                        />
                      </div>
                    </>
                  )}

                  {/* Telegram Alert Config */}
                  {activeAction.type === "telegram_alert" && (
                    <div>
                      <label className="text-sm text-muted-foreground block mb-1.5">رسالة التنبيه</label>
                      <textarea
                        value={activeAction.config.message || ""}
                        onChange={e => updateActionConfig(activeAction.id, { message: e.target.value })}
                        rows={4}
                        placeholder="سيتم إرسالها لقناة التيليجرام المحددة"
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm resize-none"
                      />
                    </div>
                  )}

                  {/* Delay Config */}
                  {activeAction.type === "delay" && (
                    <div>
                      <label className="text-sm text-muted-foreground block mb-1.5">مدة الانتظار (ثواني)</label>
                      <input
                        type="number"
                        value={activeAction.config.seconds || 5}
                        onChange={e => updateActionConfig(activeAction.id, { seconds: Number(e.target.value) })}
                        min={1}
                        max={3600}
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                      />
                      <div className="flex gap-2 mt-2">
                        {[3, 5, 10, 30, 60].map(s => (
                          <button
                            key={s}
                            onClick={() => updateActionConfig(activeAction.id, { seconds: s })}
                            className={`px-2 py-1 text-xs rounded ${
                              activeAction.config.seconds === s ? "bg-primary/30 text-primary" : "bg-white/5 hover:bg-white/10"
                            }`}
                          >
                            {s}ث
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* API Call Config */}
                  {activeAction.type === "api_call" && (
                    <>
                      <div>
                        <label className="text-sm text-muted-foreground block mb-1.5">الرابط (URL)</label>
                        <input
                          value={activeAction.config.url || ""}
                          onChange={e => updateActionConfig(activeAction.id, { url: e.target.value })}
                          placeholder="https://api.example.com/webhook"
                          className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="text-sm text-muted-foreground block mb-1.5">الطريقة</label>
                        <select
                          value={activeAction.config.method || "POST"}
                          onChange={e => updateActionConfig(activeAction.id, { method: e.target.value })}
                          className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                        >
                          <option value="GET">GET</option>
                          <option value="POST">POST</option>
                          <option value="PUT">PUT</option>
                        </select>
                      </div>
                      <div>
                        <label className="text-sm text-muted-foreground block mb-1.5">البيانات (JSON)</label>
                        <textarea
                          value={activeAction.config.body || ""}
                          onChange={e => updateActionConfig(activeAction.id, { body: e.target.value })}
                          rows={3}
                          placeholder='{"key": "value"}'
                          className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm font-mono resize-none"
                        />
                      </div>
                    </>
                  )}

                  {/* Log Config */}
                  {activeAction.type === "log" && (
                    <div>
                      <label className="text-sm text-muted-foreground block mb-1.5">رسالة السجل</label>
                      <textarea
                        value={activeAction.config.message || ""}
                        onChange={e => updateActionConfig(activeAction.id, { message: e.target.value })}
                        rows={3}
                        placeholder="سيتم تسجيلها في سجلات النظام"
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm resize-none"
                      />
                    </div>
                  )}

                  <button
                    onClick={() => deleteAction(activeAction.id)}
                    className="w-full bg-red-500/10 text-red-400 py-2 rounded-lg flex items-center justify-center gap-2 hover:bg-red-500/20 text-sm"
                  >
                    <Trash2 className="w-4 h-4" /> حذف هذه الخطوة
                  </button>
                </div>
              ) : selected ? (
                <div className="h-full flex flex-col items-center justify-center text-muted-foreground">
                  <Settings className="w-10 h-10 mb-2 opacity-30" />
                  <p className="text-sm">اختر خطوة لتعديلها</p>
                </div>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-muted-foreground">
                  <Workflow className="w-10 h-10 mb-2 opacity-30" />
                  <p className="text-sm">اختر عملية أولاً</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Templates Modal */}
        <AnimatePresence>
          {showTemplates && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
              onClick={() => setShowTemplates(false)}
            >
              <motion.div
                initial={{ scale: 0.95, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.95, opacity: 0 }}
                className="bg-card border border-white/10 rounded-xl w-full max-w-lg max-h-[80vh] overflow-hidden"
                onClick={e => e.stopPropagation()}
              >
                <div className="p-4 border-b border-white/10 flex items-center justify-between">
                  <h3 className="font-semibold flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-yellow-400" /> قوالب جاهزة
                  </h3>
                  <button onClick={() => setShowTemplates(false)} className="p-1 hover:bg-white/10 rounded">
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <div className="p-4 overflow-y-auto max-h-[60vh] space-y-3">
                  {workflowTemplates.map((template, idx) => (
                    <button
                      key={idx}
                      onClick={() => createWorkflow(template)}
                      className="w-full text-right p-4 bg-white/5 hover:bg-white/10 rounded-lg transition-all"
                    >
                      <div className="font-medium">{template.name}</div>
                      <p className="text-sm text-muted-foreground mt-1">{template.description}</p>
                      <div className="flex items-center gap-2 mt-2 text-xs text-muted-foreground">
                        <span className={triggerConfig[template.trigger?.type || "manual"].color}>
                          {triggerConfig[template.trigger?.type || "manual"].label}
                        </span>
                        <span>•</span>
                        <span>{template.actions?.length || 0} خطوات</span>
                      </div>
                    </button>
                  ))}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </Layout>
  );
}
