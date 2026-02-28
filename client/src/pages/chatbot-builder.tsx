import { useState, useCallback, useRef, useEffect } from "react";
import { Layout } from "@/components/layout";
import { GitBranch, Plus, Trash2, Save, Play, MessageSquare, Zap, ArrowRight, Settings, X } from "lucide-react";
import { motion } from "framer-motion";

// Node types for the chatbot flow
type NodeType = "start" | "message" | "condition" | "action" | "end";

interface FlowNode {
  id: string;
  type: NodeType;
  position: { x: number; y: number };
  data: {
    label: string;
    content?: string;
    condition?: string;
    action?: string;
  };
  connections: string[];
}

interface Flow {
  id: string;
  name: string;
  nodes: FlowNode[];
  isActive: boolean;
}

const nodeColors: Record<NodeType, string> = {
  start: "bg-green-500/20 border-green-500/50",
  message: "bg-blue-500/20 border-blue-500/50",
  condition: "bg-yellow-500/20 border-yellow-500/50",
  action: "bg-purple-500/20 border-purple-500/50",
  end: "bg-red-500/20 border-red-500/50",
};

const nodeIcons: Record<NodeType, any> = {
  start: Play,
  message: MessageSquare,
  condition: GitBranch,
  action: Zap,
  end: X,
};

export default function ChatbotBuilderPage() {
  const [flows, setFlows] = useState<Flow[]>([
    {
      id: "1",
      name: "ترحيب العملاء",
      isActive: true,
      nodes: [
        { id: "start-1", type: "start", position: { x: 50, y: 50 }, data: { label: "البداية" }, connections: ["msg-1"] },
        { id: "msg-1", type: "message", position: { x: 50, y: 150 }, data: { label: "رسالة ترحيب", content: "مرحباً بك! كيف يمكنني مساعدتك؟" }, connections: ["cond-1"] },
        { id: "cond-1", type: "condition", position: { x: 50, y: 250 }, data: { label: "تحقق من الرسالة", condition: "يحتوي على 'سعر'" }, connections: ["msg-2", "msg-3"] },
        { id: "msg-2", type: "message", position: { x: -100, y: 350 }, data: { label: "رد الأسعار", content: "الأسعار تبدأ من 100 ريال" }, connections: ["end-1"] },
        { id: "msg-3", type: "message", position: { x: 200, y: 350 }, data: { label: "رد عام", content: "سأحولك للدعم الفني" }, connections: ["end-1"] },
        { id: "end-1", type: "end", position: { x: 50, y: 450 }, data: { label: "النهاية" }, connections: [] },
      ],
    },
  ]);
  const [selectedFlow, setSelectedFlow] = useState<Flow | null>(flows[0]);
  const [selectedNode, setSelectedNode] = useState<FlowNode | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const canvasRef = useRef<HTMLDivElement>(null);

  // Add new flow
  function addFlow() {
    const newFlow: Flow = {
      id: Date.now().toString(),
      name: "مسار جديد",
      isActive: false,
      nodes: [
        { id: `start-${Date.now()}`, type: "start", position: { x: 200, y: 50 }, data: { label: "البداية" }, connections: [] },
      ],
    };
    setFlows([...flows, newFlow]);
    setSelectedFlow(newFlow);
  }

  // Add new node
  function addNode(type: NodeType) {
    if (!selectedFlow) return;

    const newNode: FlowNode = {
      id: `${type}-${Date.now()}`,
      type,
      position: { x: 200, y: 200 },
      data: {
        label: type === "message" ? "رسالة جديدة" : type === "condition" ? "شرط جديد" : type === "action" ? "إجراء جديد" : "نهاية",
        content: type === "message" ? "محتوى الرسالة" : undefined,
        condition: type === "condition" ? "الشرط" : undefined,
      },
      connections: [],
    };

    const updatedFlow = {
      ...selectedFlow,
      nodes: [...selectedFlow.nodes, newNode],
    };

    setFlows(flows.map((f) => (f.id === selectedFlow.id ? updatedFlow : f)));
    setSelectedFlow(updatedFlow);
    setSelectedNode(newNode);
  }

  // Delete node
  function deleteNode(nodeId: string) {
    if (!selectedFlow) return;

    const updatedNodes = selectedFlow.nodes
      .filter((n) => n.id !== nodeId)
      .map((n) => ({
        ...n,
        connections: n.connections.filter((c) => c !== nodeId),
      }));

    const updatedFlow = { ...selectedFlow, nodes: updatedNodes };
    setFlows(flows.map((f) => (f.id === selectedFlow.id ? updatedFlow : f)));
    setSelectedFlow(updatedFlow);
    setSelectedNode(null);
  }

  // Update node
  function updateNode(nodeId: string, data: Partial<FlowNode["data"]>) {
    if (!selectedFlow) return;

    const updatedNodes = selectedFlow.nodes.map((n) =>
      n.id === nodeId ? { ...n, data: { ...n.data, ...data } } : n
    );

    const updatedFlow = { ...selectedFlow, nodes: updatedNodes };
    setFlows(flows.map((f) => (f.id === selectedFlow.id ? updatedFlow : f)));
    setSelectedFlow(updatedFlow);
  }

  // Handle node drag
  const handleMouseDown = (e: React.MouseEvent, node: FlowNode) => {
    e.preventDefault();
    setSelectedNode(node);
    setIsDragging(true);
    const rect = (e.target as HTMLElement).getBoundingClientRect();
    setDragOffset({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  };

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging || !selectedNode || !selectedFlow || !canvasRef.current) return;

      const canvasRect = canvasRef.current.getBoundingClientRect();
      const x = e.clientX - canvasRect.left - dragOffset.x;
      const y = e.clientY - canvasRect.top - dragOffset.y;

      const updatedNodes = selectedFlow.nodes.map((n) =>
        n.id === selectedNode.id ? { ...n, position: { x, y } } : n
      );

      const updatedFlow = { ...selectedFlow, nodes: updatedNodes };
      setFlows(flows.map((f) => (f.id === selectedFlow.id ? updatedFlow : f)));
      setSelectedFlow(updatedFlow);
    },
    [isDragging, selectedNode, selectedFlow, flows, dragOffset]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [handleMouseMove, handleMouseUp]);

  return (
    <Layout>
      <div className="space-y-6 h-[calc(100vh-8rem)]">
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <GitBranch className="w-6 h-6" /> بناء المحادثات
            </h1>
            <p className="text-muted-foreground">إنشاء مسارات محادثة تفاعلية</p>
          </div>
          <button
            onClick={addFlow}
            className="bg-primary text-primary-foreground px-4 py-2 rounded-xl flex items-center gap-2"
          >
            <Plus className="w-4 h-4" /> مسار جديد
          </button>
        </header>

        <div className="grid lg:grid-cols-4 gap-4 h-[calc(100%-5rem)]">
          {/* Flow List */}
          <div className="bg-card/40 border border-white/10 rounded-xl p-4 overflow-y-auto">
            <h3 className="font-semibold mb-3">المسارات</h3>
            <div className="space-y-2">
              {flows.map((flow) => (
                <button
                  key={flow.id}
                  onClick={() => {
                    setSelectedFlow(flow);
                    setSelectedNode(null);
                  }}
                  className={`w-full text-right p-3 rounded-lg transition-colors ${
                    selectedFlow?.id === flow.id
                      ? "bg-primary/20 border border-primary/30"
                      : "bg-white/5 hover:bg-white/10"
                  }`}
                >
                  <div className="font-medium">{flow.name}</div>
                  <div className="text-xs text-muted-foreground">
                    {flow.nodes.length} خطوة • {flow.isActive ? "نشط" : "غير نشط"}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Canvas */}
          <div className="lg:col-span-2 bg-card/40 border border-white/10 rounded-xl overflow-hidden relative">
            {/* Toolbar */}
            <div className="absolute top-4 left-4 z-10 flex gap-2 bg-black/50 rounded-lg p-2">
              <button
                onClick={() => addNode("message")}
                className="p-2 hover:bg-white/10 rounded-lg"
                title="إضافة رسالة"
              >
                <MessageSquare className="w-4 h-4 text-blue-400" />
              </button>
              <button
                onClick={() => addNode("condition")}
                className="p-2 hover:bg-white/10 rounded-lg"
                title="إضافة شرط"
              >
                <GitBranch className="w-4 h-4 text-yellow-400" />
              </button>
              <button
                onClick={() => addNode("action")}
                className="p-2 hover:bg-white/10 rounded-lg"
                title="إضافة إجراء"
              >
                <Zap className="w-4 h-4 text-purple-400" />
              </button>
              <button
                onClick={() => addNode("end")}
                className="p-2 hover:bg-white/10 rounded-lg"
                title="إضافة نهاية"
              >
                <X className="w-4 h-4 text-red-400" />
              </button>
            </div>

            {/* Nodes */}
            <div
              ref={canvasRef}
              className="w-full h-full p-4 overflow-auto"
              style={{ minHeight: 500 }}
            >
              {/* Connection Lines */}
              <svg className="absolute inset-0 pointer-events-none" style={{ width: "100%", height: "100%" }}>
                {selectedFlow?.nodes.map((node) =>
                  node.connections.map((targetId) => {
                    const target = selectedFlow.nodes.find((n) => n.id === targetId);
                    if (!target) return null;
                    return (
                      <line
                        key={`${node.id}-${targetId}`}
                        x1={node.position.x + 75}
                        y1={node.position.y + 40}
                        x2={target.position.x + 75}
                        y2={target.position.y}
                        stroke="rgba(255,255,255,0.2)"
                        strokeWidth="2"
                        markerEnd="url(#arrowhead)"
                      />
                    );
                  })
                )}
                <defs>
                  <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
                    <polygon points="0 0, 10 3.5, 0 7" fill="rgba(255,255,255,0.3)" />
                  </marker>
                </defs>
              </svg>

              {/* Nodes */}
              {selectedFlow?.nodes.map((node) => {
                const Icon = nodeIcons[node.type];
                return (
                  <motion.div
                    key={node.id}
                    className={`absolute w-[150px] p-3 rounded-xl border-2 cursor-move select-none ${nodeColors[node.type]} ${
                      selectedNode?.id === node.id ? "ring-2 ring-primary" : ""
                    }`}
                    style={{ left: node.position.x, top: node.position.y }}
                    onMouseDown={(e) => handleMouseDown(e, node)}
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                  >
                    <div className="flex items-center gap-2 mb-1">
                      <Icon className="w-4 h-4" />
                      <span className="text-sm font-medium truncate">{node.data.label}</span>
                    </div>
                    {node.data.content && (
                      <p className="text-xs text-muted-foreground truncate">{node.data.content}</p>
                    )}
                    {node.type !== "start" && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteNode(node.id);
                        }}
                        className="absolute -top-2 -left-2 w-5 h-5 bg-red-500 rounded-full flex items-center justify-center opacity-0 hover:opacity-100 transition-opacity"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </div>

          {/* Properties Panel */}
          <div className="bg-card/40 border border-white/10 rounded-xl p-4 overflow-y-auto">
            <h3 className="font-semibold mb-3 flex items-center gap-2">
              <Settings className="w-4 h-4" /> الخصائص
            </h3>
            {selectedNode ? (
              <div className="space-y-4">
                <div>
                  <label className="text-sm text-muted-foreground">النوع</label>
                  <div className="mt-1 text-sm">{selectedNode.type}</div>
                </div>
                <div>
                  <label className="text-sm text-muted-foreground">العنوان</label>
                  <input
                    value={selectedNode.data.label}
                    onChange={(e) => updateNode(selectedNode.id, { label: e.target.value })}
                    className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                  />
                </div>
                {selectedNode.type === "message" && (
                  <div>
                    <label className="text-sm text-muted-foreground">محتوى الرسالة</label>
                    <textarea
                      value={selectedNode.data.content || ""}
                      onChange={(e) => updateNode(selectedNode.id, { content: e.target.value })}
                      rows={4}
                      className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                )}
                {selectedNode.type === "condition" && (
                  <div>
                    <label className="text-sm text-muted-foreground">الشرط</label>
                    <input
                      value={selectedNode.data.condition || ""}
                      onChange={(e) => updateNode(selectedNode.id, { condition: e.target.value })}
                      placeholder="مثال: يحتوي على 'سعر'"
                      className="w-full mt-1 bg-black/30 border border-white/10 rounded-lg px-3 py-2 text-sm"
                    />
                  </div>
                )}
                <button
                  onClick={() => deleteNode(selectedNode.id)}
                  className="w-full bg-red-500/20 text-red-400 py-2 rounded-lg flex items-center justify-center gap-2 hover:bg-red-500/30"
                >
                  <Trash2 className="w-4 h-4" /> حذف العنصر
                </button>
              </div>
            ) : (
              <p className="text-muted-foreground text-sm">اختر عنصراً لتعديل خصائصه</p>
            )}
          </div>
        </div>
      </div>
    </Layout>
  );
}
