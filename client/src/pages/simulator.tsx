/**
 * Simulator Page — Enhanced Professional Design
 * محاكي الأحداث مع واجهة واتساب وتصميم عصري
 */

import { useState } from "react";
import { Layout } from "@/components/layout";
import { useSimulateWebhook } from "@/hooks/use-messages";
import { v4 as uuidv4 } from "uuid";
import {
  Send, Zap, Code2, CheckCircle2, MessageSquare, User, Globe, Smartphone,
  Play, RotateCcw, Copy, Check, Terminal
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useIsMobile } from "@/hooks/use-mobile";

// ─── Message Time ───
function currentTime() {
  return new Date().toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit", hour12: true });
}

export default function Simulator() {
  const isMobile = useIsMobile();
  const { mutate: simulate, isPending } = useSimulateWebhook();
  const [successMsg, setSuccessMsg] = useState(false);
  const [copied, setCopied] = useState(false);

  const [platform, setPlatform] = useState("whatsapp");
  const [senderName, setSenderName] = useState("أحمد");
  const [content, setContent] = useState("مرحباً! أحتاج مساعدة في إعادة تعيين كلمة المرور");

  const [sentMessages, setSentMessages] = useState<Array<{ id: string; content: string; time: string; status: "sending" | "sent" | "delivered" }>>([]);

  const handleSimulate = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(false);

    const msgId = uuidv4().substring(0, 8);

    // Add to chat preview
    setSentMessages(prev => [...prev, { id: msgId, content, time: currentTime(), status: "sending" }]);

    const payload = {
      webhook_id: `wh_${uuidv4().replace(/-/g, "").substring(0, 16)}`,
      timestamp: new Date().toISOString(),
      sender: {
        id: `usr_${uuidv4().substring(0, 8)}`,
        name: senderName,
        platform,
      },
      message: {
        id: `msg_${uuidv4().substring(0, 12)}`,
        content,
        type: "text",
      },
    };

    simulate(payload, {
      onSuccess: () => {
        setSuccessMsg(true);
        setSentMessages(prev =>
          prev.map(m => m.id === msgId ? { ...m, status: "delivered" as const } : m)
        );
        setTimeout(() => setSuccessMsg(false), 3000);
      },
    });
  };

  function clearChat() {
    setSentMessages([]);
  }

  function copyPayload() {
    const payload = {
      webhook_id: "wh_auto_generated",
      timestamp: new Date().toISOString(),
      sender: { id: "usr_auto", name: senderName, platform },
      message: { id: "msg_auto", content, type: "text" },
    };
    navigator.clipboard.writeText(JSON.stringify(payload, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <Layout>
      <div className="space-y-5 w-full" dir="rtl">

        {/* ─── Header ─── */}
        <header>
          <h1 className="text-xl sm:text-2xl font-bold flex items-center gap-2">
            <Zap className="w-6 h-6 text-primary" />
            محاكي الأحداث
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">إرسال أحداث تجريبية لاختبار سلوك البوت والذكاء الاصطناعي</p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">

          {/* ═══ Form Side ═══ */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="lg:col-span-5 space-y-4">
            <form onSubmit={handleSimulate} className="bg-card/40 border border-white/10 rounded-2xl overflow-hidden">
              <div className="p-4 border-b border-white/10 flex items-center gap-3">
                <div className="w-10 h-10 bg-primary/10 rounded-xl flex items-center justify-center">
                  <Send className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-sm">إعداد الرسالة</h3>
                  <p className="text-xs text-muted-foreground">تكوين بيانات الحدث التجريبي</p>
                </div>
              </div>

              <div className="p-4 space-y-4">
                <div>
                  <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                    <Globe className="w-3.5 h-3.5 text-muted-foreground" /> المنصة
                  </label>
                  <select value={platform} onChange={e => setPlatform(e.target.value)}
                    className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none">
                    <option value="whatsapp">واتساب</option>
                    <option value="telegram">تيليجرام</option>
                    <option value="discord">Discord</option>
                    <option value="slack">Slack</option>
                    <option value="custom">Webhook مخصص</option>
                  </select>
                </div>

                <div>
                  <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                    <User className="w-3.5 h-3.5 text-muted-foreground" /> اسم المرسل
                  </label>
                  <input type="text" required value={senderName} onChange={e => setSenderName(e.target.value)}
                    placeholder="أدخل اسم المرسل"
                    className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm focus:border-primary/50 focus:outline-none" />
                </div>

                <div>
                  <label className="text-sm font-medium flex items-center gap-1.5 mb-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-muted-foreground" /> محتوى الرسالة
                  </label>
                  <textarea required value={content} onChange={e => setContent(e.target.value)}
                    placeholder="اكتب الرسالة التجريبية..."
                    rows={3} className="w-full bg-black/20 border border-white/10 rounded-xl px-3 py-2.5 text-sm resize-none focus:border-primary/50 focus:outline-none" />
                </div>

                <div className="flex gap-2">
                  <button type="submit" disabled={isPending}
                    className={`flex-1 py-2.5 rounded-xl flex items-center justify-center gap-2 text-sm font-medium transition-all ${
                      successMsg
                        ? "bg-green-600 text-white"
                        : "bg-primary text-primary-foreground hover:bg-primary/90"
                    }`}>
                    {isPending ? (
                      <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> جاري الإرسال...</>
                    ) : successMsg ? (
                      <><CheckCircle2 className="w-4 h-4" /> تم الإرسال!</>
                    ) : (
                      <><Play className="w-4 h-4" /> إرسال حدث</>
                    )}
                  </button>
                  <button type="button" onClick={clearChat}
                    className="px-3 py-2.5 rounded-xl bg-card/60 border border-white/10 hover:border-white/20 text-sm transition-colors"
                    title="مسح المحادثة">
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </form>

            {/* ─── JSON Preview ─── */}
            <div className="bg-[#0D0D0D] border border-white/10 rounded-2xl overflow-hidden">
              <div className="bg-black/40 border-b border-white/5 px-4 py-2.5 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-muted-foreground" />
                  <span className="text-xs font-mono text-muted-foreground">JSON Payload</span>
                </div>
                <button onClick={copyPayload}
                  className="text-xs flex items-center gap-1 text-muted-foreground hover:text-white transition-colors px-2 py-1 rounded-lg hover:bg-white/5">
                  {copied ? <><Check className="w-3 h-3 text-green-400" /> تم النسخ</> : <><Copy className="w-3 h-3" /> نسخ</>}
                </button>
              </div>
              <div className="p-4 overflow-auto max-h-[200px]">
                <pre className="font-mono text-xs leading-relaxed" dir="ltr">
                  <span className="text-white/40">{"{"}</span>
                  {"\n  "}<span className="text-primary/80">"sender"</span>: <span className="text-white/40">{"{"}</span>
                  {"\n    "}<span className="text-primary/80">"name"</span>: <span className="text-emerald-400/80">"{senderName}"</span>,
                  {"\n    "}<span className="text-primary/80">"platform"</span>: <span className="text-emerald-400/80">"{platform}"</span>
                  {"\n  "}<span className="text-white/40">{"},"}</span>
                  {"\n  "}<span className="text-primary/80">"message"</span>: <span className="text-white/40">{"{"}</span>
                  {"\n    "}<span className="text-primary/80">"content"</span>: <span className="text-amber-400/80">"{content}"</span>,
                  {"\n    "}<span className="text-primary/80">"type"</span>: <span className="text-emerald-400/80">"text"</span>
                  {"\n  "}<span className="text-white/40">{"}"}</span>
                  {"\n"}<span className="text-white/40">{"}"}</span>
                </pre>
              </div>
              <div className="bg-primary/5 border-t border-primary/10 px-4 py-2 text-[10px] text-primary/60 flex items-center justify-between">
                <span>POST /api/v1/webhooks/messages</span>
                <span className="font-mono bg-primary/10 px-2 py-0.5 rounded">application/json</span>
              </div>
            </div>
          </motion.div>

          {/* ═══ Chat Preview Side ═══ */}
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="lg:col-span-7">
            <div className="bg-card/40 border border-white/10 rounded-2xl overflow-hidden h-full flex flex-col">

              {/* WhatsApp-style header */}
              <div className="bg-[#1f2937]/80 border-b border-white/10 px-4 py-3 flex items-center gap-3">
                <div className="w-10 h-10 bg-green-500/20 rounded-full flex items-center justify-center">
                  <Smartphone className="w-5 h-5 text-green-400" />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">{senderName || "مرسل"}</p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <span className="w-1.5 h-1.5 bg-green-400 rounded-full" /> متصل •
                    <span className="capitalize">{platform}</span>
                  </p>
                </div>
                <div className="text-xs text-muted-foreground bg-white/5 px-2 py-1 rounded-lg">
                  {sentMessages.length} رسالة
                </div>
              </div>

              {/* Chat messages area */}
              <div className="flex-1 min-h-[350px] sm:min-h-[450px] p-4 overflow-y-auto space-y-2"
                style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='0.02'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E\")" }}>

                {sentMessages.length === 0 ? (
                  <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                    <div className="w-16 h-16 bg-primary/5 rounded-full flex items-center justify-center mb-4">
                      <MessageSquare className="w-8 h-8 opacity-30" />
                    </div>
                    <p className="text-sm">لم يتم إرسال أي رسائل بعد</p>
                    <p className="text-xs mt-1 opacity-60">أرسل حدثاً تجريبياً من النموذج لرؤية المحادثة</p>
                  </div>
                ) : (
                  <AnimatePresence>
                    {sentMessages.map((msg, i) => (
                      <motion.div
                        key={msg.id}
                        initial={{ opacity: 0, y: 10, scale: 0.95 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        className="flex justify-end"
                      >
                        <div className="max-w-[85%] sm:max-w-[70%] bg-[#005c4b]/60 border border-green-500/10 rounded-2xl rounded-bl-md px-3.5 py-2.5 shadow-lg">
                          <p className="text-sm leading-relaxed">{msg.content}</p>
                          <div className="flex items-center justify-end gap-1.5 mt-1">
                            <span className="text-[10px] text-white/40">{msg.time}</span>
                            {msg.status === "sending" ? (
                              <div className="w-3 h-3 border border-white/30 border-t-white/60 rounded-full animate-spin" />
                            ) : (
                              <CheckCircle2 className="w-3.5 h-3.5 text-blue-400" />
                            )}
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </AnimatePresence>
                )}
              </div>

              {/* Bottom bar */}
              <div className="bg-black/20 border-t border-white/5 px-4 py-3 flex items-center gap-3 text-xs text-muted-foreground">
                <Zap className="w-4 h-4 text-yellow-400" />
                <span>الرسائل المرسلة تعالج عبر محرك القواعد والذكاء الاصطناعي</span>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </Layout>
  );
}
