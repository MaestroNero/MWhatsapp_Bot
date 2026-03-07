import { useState, useCallback, useRef, useEffect } from "react";
import { Layout } from "@/components/layout";
import { 
  ListTodo, Plus, Trash2, Save, Play, MessageSquare, Zap, Send, Settings, X,
  Clock, Image, Bell, Users, GitBranch, CheckCircle, Loader2, AlertCircle,
  ChevronDown, ChevronUp, GripVertical, Copy, MoreVertical
} from "lucide-react";
import { motion, AnimatePresence, Reorder } from "framer-motion";
import { useMutation } from "@tanstack/react-query";

// Task types
type TaskType = "send_message" | "send_image" | "telegram_alert" | "delay" | "condition";

interface TaskStep {
  id: string;
  type: TaskType;
  order: number;
  enabled: boolean;
  config: {
    // send_message
    message?: string;
    phone?: string;
    useContacts?: boolean;
    contactIds?: number[];
    // send_image
    imageUrl?: string;
    caption?: string;
    // telegram_alert
    alertMessage?: string;
    // delay
    delaySeconds?: number;
    // condition
    conditionType?: "contains" | "equals" | "regex";
    conditionValue?: string;
  };
}

interface Workflow {
  id: string;
  name: string;
  description: string;
  steps: TaskStep[];
  isActive: boolean;
  createdAt: Date;
  lastRun?: Date;
}

const taskLabels: Record<TaskType, { label: string; icon: any; color: string; description: string }> = {
  send_message: { 
    label: "إرسال رسالة WhatsApp", 
    icon: MessageSquare, 
    color: "bg-green-500/20 border-green-500/30 text-green-400",
    description: "إرسال رسالة نصية عبر واتساب"
  },
  send_image: { 
    label: "إرسال صورة", 
    icon: Image, 
    color: "bg-blue-500/20 border-blue-500/30 text-blue-400",
    description: "إرسال صورة مع تعليق اختياري"
  },
  telegram_alert: { 
    label: "تنبيه تيليجرام", 
    icon: Bell, 
    color: "bg-purple-500/20 border-purple-500/30 text-purple-400",
    description: "إرسال تنبيه لقناة التيليجرام"
  },
  delay: { 
    label: "تأخير / انتظار", 
    icon: Clock, 
    color: "bg-yellow-500/20 border-yellow-500/30 text-yellow-400",
    description: "انتظار فترة زمنية محددة"
  },
  condition: { 
    label: "شرط", 
    icon: GitBranch, 
    color: "bg-orange-500/20 border-orange-500/30 text-orange-400",
    description: "تنفيذ الخطوات التالية بناءً على شرط"
  },
};

export default function TaskWorkflowBuilderPage() {
  const [workflows, setWorkflows] = useState<Workflow[]>([
    {
      id: "1",
      name: "ترحيب العملاء الجدد",
      description: "إرسال رسالة ترحيبية وتنبيه على التيليجرام",
      isActive: true,
      createdAt: new Date(),
      steps: [
        { 
          id: "step-1", 
          type: "send_message", 
          order: 1, 
          enabled: true,
          config: { message: "مرحباً بك! شكراً لتواصلك معنا 🎉" }
        },
        { 
          id: "step-2", 
          type: "delay", 
          order: 2, 
          enabled: true,
          config: { delaySeconds: 5 }
        },
        { 
          id: "step-3", 
          type: "telegram_alert", 
          order: 3, 
          enabled: true,
          config: { alertMessage: "عميل جديد تواصل معنا!" }
        },
      ],
    },
  ]);
  
  const [selectedWorkflow, setSelectedWorkflow] = useState<Workflow | null>(workflows[0]);
  const [selectedStep, setSelectedStep] = useState<TaskStep | null>(null);
  const [isAddingTask, setIsAddingTask] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [runResult, setRunResult] = useState<{ success: boolean; message: string } | null>(null);

  // Add new workflow
  function addWorkflow() {
    const newWorkflow: Workflow = {
      id: Date.now().toString(),
      name: "سير عمل جديد",
      description: "",
      isActive: false,
      createdAt: new Date(),
      steps: [],
    };
    setWorkflows([...workflows, newWorkflow]);
    setSelectedWorkflow(newWorkflow);
    setSelectedStep(null);
  }

  // Add new task step
  function addTaskStep(type: TaskType) {
    if (!selectedWorkflow) return;

    const newStep: TaskStep = {
      id: `step-${Date.now()}`,
      type,
      order: selectedWorkflow.steps.length + 1,
      enabled: true,
      config: getDefaultConfig(type),
    };

    const updatedWorkflow = {
      ...selectedWorkflow,
      steps: [...selectedWorkflow.steps, newStep],
    };

    setWorkflows(workflows.map((w) => (w.id === selectedWorkflow.id ? updatedWorkflow : w)));
    setSelectedWorkflow(updatedWorkflow);
    setSelectedStep(newStep);
    setIsAddingTask(false);
  }

  // Get default config for task type
  function getDefaultConfig(type: TaskType): TaskStep["config"] {
    switch (type) {
      case "send_message":
        return { message: "", useContacts: false };
      case "send_image":
        return { imageUrl: "", caption: "" };
      case "telegram_alert":
        return { alertMessage: "" };
      case "delay":
        return { delaySeconds: 5 };
      case "condition":
        return { conditionType: "contains", conditionValue: "" };
      default:
        return {};
    }
  }

  // Delete task step
  function deleteStep(stepId: string) {
    if (!selectedWorkflow) return;

    const updatedSteps = selectedWorkflow.steps
      .filter((s) => s.id !== stepId)
      .map((s, idx) => ({ ...s, order: idx + 1 }));

    const updatedWorkflow = { ...selectedWorkflow, steps: updatedSteps };
    setWorkflows(workflows.map((w) => (w.id === selectedWorkflow.id ? updatedWorkflow : w)));
    setSelectedWorkflow(updatedWorkflow);
    setSelectedStep(null);
  }

  // Update step config
  function updateStepConfig(stepId: string, config: Partial<TaskStep["config"]>) {
    if (!selectedWorkflow) return;

    const updatedSteps = selectedWorkflow.steps.map((s) =>
      s.id === stepId ? { ...s, config: { ...s.config, ...config } } : s
    );

    const updatedWorkflow = { ...selectedWorkflow, steps: updatedSteps };
    setWorkflows(workflows.map((w) => (w.id === selectedWorkflow.id ? updatedWorkflow : w)));
    setSelectedWorkflow(updatedWorkflow);
    
    if (selectedStep?.id === stepId) {
      setSelectedStep({ ...selectedStep, config: { ...selectedStep.config, ...config } });
    }
  }

  // Toggle step enabled
  function toggleStepEnabled(stepId: string) {
    if (!selectedWorkflow) return;

    const updatedSteps = selectedWorkflow.steps.map((s) =>
      s.id === stepId ? { ...s, enabled: !s.enabled } : s
    );

    const updatedWorkflow = { ...selectedWorkflow, steps: updatedSteps };
    setWorkflows(workflows.map((w) => (w.id === selectedWorkflow.id ? updatedWorkflow : w)));
    setSelectedWorkflow(updatedWorkflow);
  }

  // Reorder steps
  function handleReorder(newOrder: TaskStep[]) {
    if (!selectedWorkflow) return;

    const updatedSteps = newOrder.map((s, idx) => ({ ...s, order: idx + 1 }));
    const updatedWorkflow = { ...selectedWorkflow, steps: updatedSteps };
    setWorkflows(workflows.map((w) => (w.id === selectedWorkflow.id ? updatedWorkflow : w)));
    setSelectedWorkflow(updatedWorkflow);
  }

  // Update workflow metadata
  function updateWorkflowMeta(field: "name" | "description", value: string) {
    if (!selectedWorkflow) return;

    const updatedWorkflow = { ...selectedWorkflow, [field]: value };
    setWorkflows(workflows.map((w) => (w.id === selectedWorkflow.id ? updatedWorkflow : w)));
    setSelectedWorkflow(updatedWorkflow);
  }

  // Save workflow
  async function saveWorkflow() {
    if (!selectedWorkflow) return;
    setIsSaving(true);
    // TODO: API call to save workflow
    await new Promise((r) => setTimeout(r, 1000));
    setIsSaving(false);
  }

  // Run workflow
  async function runWorkflow() {
    if (!selectedWorkflow) return;
    setIsRunning(true);
    setRunResult(null);
    
    try {
      // Execute each step
      for (const step of selectedWorkflow.steps) {
        if (!step.enabled) continue;
        
        switch (step.type) {
          case "send_message":
            if (step.config.message && step.config.phone) {
              await fetch("/api/whatsapp/send", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  phone: step.config.phone,
                  message: step.config.message,
                }),
                credentials: "include",
              });
            }
            break;
          case "telegram_alert":
            if (step.config.alertMessage) {
              await fetch("/api/telegram/send", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ message: step.config.alertMessage }),
                credentials: "include",
              });
            }
            break;
          case "delay":
            await new Promise((r) => setTimeout(r, (step.config.delaySeconds || 1) * 1000));
            break;
        }
      }
      
      setRunResult({ success: true, message: "تم تنفيذ سير العمل بنجاح!" });
    } catch (error) {
      setRunResult({ success: false, message: "حدث خطأ أثناء التنفيذ" });
    }
    
    setIsRunning(false);
  }

  return (
    <Layout>
      <div className="space-y-4 md:space-y-6 pb-20 md:pb-6">
        {/* Header */}
        <header className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl md:text-2xl font-bold flex items-center gap-2">
              <ListTodo className="w-5 h-5 md:w-6 md:h-6" /> بناء سير العمل
            </h1>
            <p className="text-sm text-muted-foreground">إنشاء مهام آلية متسلسلة</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={addWorkflow}
              className="bg-primary text-primary-foreground px-3 py-2 rounded-lg flex items-center gap-2 text-sm"
            >
              <Plus className="w-4 h-4" /> سير عمل جديد
            </button>
          </div>
        </header>

        <div className="grid lg:grid-cols-4 gap-4">
          {/* Workflow List */}
          <div className="bg-card/40 border border-white/10 rounded-xl p-3 md:p-4">
            <h3 className="font-semibold mb-3 text-sm md:text-base">سير العمل</h3>
            <div className="space-y-2">
              {workflows.map((workflow) => (
                <button
                  key={workflow.id}
                  onClick={() => {
                    setSelectedWorkflow(workflow);
                    setSelectedStep(null);
                  }}
                  className={`w-full text-right p-3 rounded-lg transition-colors ${
                    selectedWorkflow?.id === workflow.id
                      ? "bg-primary/20 border border-primary/30"
                      : "bg-white/5 hover:bg-white/10"
                  }`}
                >
                  <div className="font-medium text-sm">{workflow.name}</div>
                  <div className="text-xs text-muted-foreground mt-1">
                    {workflow.steps.length} خطوة • {workflow.isActive ? "نشط" : "غير نشط"}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Steps Editor */}
          <div className="lg:col-span-2 bg-card/40 border border-white/10 rounded-xl overflow-hidden">
            {selectedWorkflow ? (
              <>
                {/* Workflow Info */}
                <div className="p-4 border-b border-white/10">
                  <input
                    value={selectedWorkflow.name}
                    onChange={(e) => updateWorkflowMeta("name", e.target.value)}
                    className="w-full bg-transparent text-lg font-semibold border-none focus:outline-none"
                    placeholder="اسم سير العمل"
                  />
                  <input
                    value={selectedWorkflow.description}
                    onChange={(e) => updateWorkflowMeta("description", e.target.value)}
                    className="w-full bg-transparent text-sm text-muted-foreground mt-1 border-none focus:outline-none"
                    placeholder="وصف اختياري..."
                  />
                </div>

                {/* Steps List */}
                <div className="p-4 max-h-[400px] overflow-y-auto">
                  {selectedWorkflow.steps.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      <ListTodo className="w-12 h-12 mx-auto mb-3 opacity-50" />
                      <p>لا توجد خطوات بعد</p>
                      <p className="text-sm">اضغط على "إضافة خطوة" للبدء</p>
                    </div>
                  ) : (
                    <Reorder.Group
                      values={selectedWorkflow.steps}
                      onReorder={handleReorder}
                      className="space-y-2"
                    >
                      {selectedWorkflow.steps.map((step) => {
                        const taskInfo = taskLabels[step.type];
                        const Icon = taskInfo.icon;
                        return (
                          <Reorder.Item
                            key={step.id}
                            value={step}
                            className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-all ${
                              selectedStep?.id === step.id
                                ? "bg-primary/10 border-primary/30"
                                : `${taskInfo.color} hover:bg-white/5`
                            } ${!step.enabled ? "opacity-50" : ""}`}
                            onClick={() => setSelectedStep(step)}
                          >
                            <GripVertical className="w-4 h-4 text-muted-foreground cursor-grab" />
                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${taskInfo.color}`}>
                              <Icon className="w-4 h-4" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="text-sm font-medium truncate">{taskInfo.label}</div>
                              <div className="text-xs text-muted-foreground truncate">
                                {step.type === "send_message" && step.config.message?.slice(0, 30)}
                                {step.type === "delay" && `انتظار ${step.config.delaySeconds} ثانية`}
                                {step.type === "telegram_alert" && step.config.alertMessage?.slice(0, 30)}
                              </div>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                toggleStepEnabled(step.id);
                              }}
                              className={`w-6 h-6 rounded-full flex items-center justify-center ${
                                step.enabled ? "bg-green-500/20 text-green-400" : "bg-gray-500/20 text-gray-400"
                              }`}
                            >
                              <CheckCircle className="w-4 h-4" />
                            </button>
                          </Reorder.Item>
                        );
                      })}
                    </Reorder.Group>
                  )}
                </div>

                {/* Add Step Button */}
                <div className="p-4 border-t border-white/10">
                  <AnimatePresence>
                    {isAddingTask ? (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="grid grid-cols-2 gap-2 mb-3"
                      >
                        {Object.entries(taskLabels).map(([type, info]) => {
                          const Icon = info.icon;
                          return (
                            <button
                              key={type}
                              onClick={() => addTaskStep(type as TaskType)}
                              className={`p-3 rounded-lg text-right flex items-center gap-2 ${info.color} hover:brightness-110 transition-all`}
                            >
                              <Icon className="w-5 h-5 flex-shrink-0" />
                              <div className="min-w-0">
                                <div className="text-sm font-medium truncate">{info.label}</div>
                                <div className="text-xs opacity-70 truncate">{info.description}</div>
                              </div>
                            </button>
                          );
                        })}
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                  
                  <div className="flex gap-2">
                    <button
                      onClick={() => setIsAddingTask(!isAddingTask)}
                      className="flex-1 bg-white/5 hover:bg-white/10 text-sm py-2 rounded-lg flex items-center justify-center gap-2"
                    >
                      {isAddingTask ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                      {isAddingTask ? "إلغاء" : "إضافة خطوة"}
                    </button>
                    <button
                      onClick={runWorkflow}
                      disabled={isRunning || selectedWorkflow.steps.length === 0}
                      className="px-4 py-2 bg-green-500/20 text-green-400 rounded-lg flex items-center gap-2 hover:bg-green-500/30 disabled:opacity-50"
                    >
                      {isRunning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                      تشغيل
                    </button>
                  </div>

                  {runResult && (
                    <motion.div
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      className={`mt-3 p-3 rounded-lg flex items-center gap-2 ${
                        runResult.success
                          ? "bg-green-500/10 text-green-400"
                          : "bg-red-500/10 text-red-400"
                      }`}
                    >
                      {runResult.success ? <CheckCircle className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                      <span className="text-sm">{runResult.message}</span>
                    </motion.div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex items-center justify-center h-64 text-muted-foreground">
                <p>اختر سير عمل للتعديل</p>
              </div>
            )}
          </div>

          {/* Step Properties Panel */}
          <div className="bg-card/40 border border-white/10 rounded-xl p-4 overflow-y-auto">
            <h3 className="font-semibold mb-3 flex items-center gap-2 text-sm md:text-base">
              <Settings className="w-4 h-4" /> إعدادات الخطوة
            </h3>
            
            {selectedStep ? (
              <div className="space-y-4">
                <div className="text-sm text-muted-foreground">
                  {taskLabels[selectedStep.type].label}
                </div>

                {/* send_message config */}
                {selectedStep.type === "send_message" && (
                  <>
                    <div>
                      <label className="text-sm text-muted-foreground block mb-1">رقم الهاتف</label>
                      <input
                        value={selectedStep.config.phone || ""}
                        onChange={(e) => updateStepConfig(selectedStep.id, { phone: e.target.value })}
                        placeholder="966xxxxxxxxx"
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground block mb-1">الرسالة</label>
                      <textarea
                        value={selectedStep.config.message || ""}
                        onChange={(e) => updateStepConfig(selectedStep.id, { message: e.target.value })}
                        rows={4}
                        placeholder="اكتب رسالتك هنا..."
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                  </>
                )}

                {/* send_image config */}
                {selectedStep.type === "send_image" && (
                  <>
                    <div>
                      <label className="text-sm text-muted-foreground block mb-1">رابط الصورة</label>
                      <input
                        value={selectedStep.config.imageUrl || ""}
                        onChange={(e) => updateStepConfig(selectedStep.id, { imageUrl: e.target.value })}
                        placeholder="https://..."
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground block mb-1">التعليق (اختياري)</label>
                      <textarea
                        value={selectedStep.config.caption || ""}
                        onChange={(e) => updateStepConfig(selectedStep.id, { caption: e.target.value })}
                        rows={2}
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                  </>
                )}

                {/* telegram_alert config */}
                {selectedStep.type === "telegram_alert" && (
                  <div>
                    <label className="text-sm text-muted-foreground block mb-1">رسالة التنبيه</label>
                    <textarea
                      value={selectedStep.config.alertMessage || ""}
                      onChange={(e) => updateStepConfig(selectedStep.id, { alertMessage: e.target.value })}
                      rows={3}
                      placeholder="سيتم إرسالها لقناة التيليجرام"
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                )}

                {/* delay config */}
                {selectedStep.type === "delay" && (
                  <div>
                    <label className="text-sm text-muted-foreground block mb-1">مدة الانتظار (بالثواني)</label>
                    <input
                      type="number"
                      value={selectedStep.config.delaySeconds || 5}
                      onChange={(e) => updateStepConfig(selectedStep.id, { delaySeconds: Number(e.target.value) })}
                      min={1}
                      max={3600}
                      className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                )}

                {/* condition config */}
                {selectedStep.type === "condition" && (
                  <>
                    <div>
                      <label className="text-sm text-muted-foreground block mb-1">نوع الشرط</label>
                      <select
                        value={selectedStep.config.conditionType || "contains"}
                        onChange={(e) => updateStepConfig(selectedStep.id, { conditionType: e.target.value as any })}
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                      >
                        <option value="contains">يحتوي على</option>
                        <option value="equals">يساوي</option>
                        <option value="regex">تعبير منتظم</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-sm text-muted-foreground block mb-1">القيمة</label>
                      <input
                        value={selectedStep.config.conditionValue || ""}
                        onChange={(e) => updateStepConfig(selectedStep.id, { conditionValue: e.target.value })}
                        placeholder="مثال: سعر"
                        className="w-full bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                      />
                    </div>
                  </>
                )}

                <button
                  onClick={() => deleteStep(selectedStep.id)}
                  className="w-full bg-red-500/20 text-red-400 py-2 rounded-lg flex items-center justify-center gap-2 hover:bg-red-500/30 text-sm"
                >
                  <Trash2 className="w-4 h-4" /> حذف الخطوة
                </button>
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">اختر خطوة لتعديل إعداداتها</p>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
