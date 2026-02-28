import { useState } from "react";
import { Layout } from "@/components/layout";
import { useSimulateWebhook } from "@/hooks/use-messages";
import { v4 as uuidv4 } from "uuid";
import { Send, Zap, Code2, CheckCircle2 } from "lucide-react";
import { motion } from "framer-motion";

export default function Simulator() {
  const { mutate: simulate, isPending } = useSimulateWebhook();
  const [successMsg, setSuccessMsg] = useState(false);

  // Form State
  const [platform, setPlatform] = useState("discord");
  const [senderName, setSenderName] = useState("Alice");
  const [content, setContent] = useState("Hello! Can you help me reset my password?");

  const handleSimulate = (e: React.FormEvent) => {
    e.preventDefault();
    setSuccessMsg(false);

    const payload = {
      webhook_id: `wh_${uuidv4().replace(/-/g, '').substring(0, 16)}`,
      timestamp: new Date().toISOString(),
      sender: {
        id: `usr_${uuidv4().substring(0, 8)}`,
        name: senderName,
        platform: platform,
      },
      message: {
        id: `msg_${uuidv4().substring(0, 12)}`,
        content: content,
        type: "text"
      }
    };

    simulate(payload, {
      onSuccess: () => {
        setSuccessMsg(true);
        setTimeout(() => setSuccessMsg(false), 3000);
      }
    });
  };

  // Generate preview based on current state
  const previewJson = {
    webhook_id: "wh_auto_generated",
    timestamp: "auto_generated",
    sender: {
      id: "usr_auto",
      name: senderName,
      platform: platform,
    },
    message: {
      id: "msg_auto",
      content: content,
      type: "text"
    }
  };

  return (
    <Layout>
      <div className="space-y-8">
        <header>
          <h1 className="text-3xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-primary to-primary/60">
            Event Simulator
          </h1>
          <p className="text-muted-foreground mt-2">
            Manually inject events into the processing pipeline to test AI behaviors.
          </p>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Form Side */}
          <div className="lg:col-span-5 space-y-6">
            <form onSubmit={handleSimulate} className="bg-card/40 backdrop-blur-md border border-white/10 rounded-2xl p-6 shadow-xl space-y-5">
              
              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Source Platform</label>
                <select 
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all appearance-none"
                >
                  <option value="discord">Discord</option>
                  <option value="slack">Slack</option>
                  <option value="intercom">Intercom</option>
                  <option value="custom">Custom Webhook</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Sender Name</label>
                <input 
                  type="text"
                  required
                  value={senderName}
                  onChange={(e) => setSenderName(e.target.value)}
                  placeholder="e.g. Alice"
                  className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-foreground">Message Payload</label>
                <textarea 
                  required
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Enter the message content here..."
                  rows={4}
                  className="w-full bg-black/50 border border-white/10 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all resize-none"
                />
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isPending}
                  className="w-full relative group overflow-hidden bg-primary text-primary-foreground font-semibold rounded-xl px-4 py-3.5 flex items-center justify-center gap-2 hover:bg-primary/90 transition-all active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  <div className="absolute inset-0 w-full h-full bg-white/20 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out" />
                  <span className="relative z-10 flex items-center gap-2">
                    {isPending ? (
                      <>
                        <Zap className="w-5 h-5 animate-pulse" />
                        Injecting Payload...
                      </>
                    ) : successMsg ? (
                      <>
                        <CheckCircle2 className="w-5 h-5" />
                        Sent Successfully
                      </>
                    ) : (
                      <>
                        <Send className="w-5 h-5" />
                        Fire Webhook
                      </>
                    )}
                  </span>
                </button>
              </div>
            </form>
          </div>

          {/* JSON Preview Side */}
          <div className="lg:col-span-7">
            <div className="bg-[#0D0D0D] border border-white/10 rounded-2xl overflow-hidden shadow-2xl h-full flex flex-col">
              <div className="bg-black/40 border-b border-white/5 px-4 py-3 flex items-center gap-2">
                <Code2 className="w-4 h-4 text-muted-foreground" />
                <span className="text-xs font-mono text-muted-foreground font-medium uppercase tracking-wider">
                  Generated JSON Payload
                </span>
              </div>
              <div className="p-6 flex-1 overflow-auto">
                <pre className="font-mono text-sm leading-relaxed text-blue-300/80">
                  <span className="text-white/50">{"{"}</span>
                  {"\n  "}<span className="text-primary/80">"webhook_id"</span>: <span className="text-emerald-400/80">"wh_uuid_v4"</span>,
                  {"\n  "}<span className="text-primary/80">"timestamp"</span>: <span className="text-emerald-400/80">"{new Date().toISOString()}"</span>,
                  {"\n  "}<span className="text-primary/80">"sender"</span>: <span className="text-white/50">{"{"}</span>
                  {"\n    "}<span className="text-primary/80">"id"</span>: <span className="text-emerald-400/80">"usr_uuid"</span>,
                  {"\n    "}<span className="text-primary/80">"name"</span>: <span className="text-emerald-400/80">"{senderName || ' '}"</span>,
                  {"\n    "}<span className="text-primary/80">"platform"</span>: <span className="text-emerald-400/80">"{platform}"</span>
                  {"\n  "}<span className="text-white/50">{"},"}</span>
                  {"\n  "}<span className="text-primary/80">"message"</span>: <span className="text-white/50">{"{"}</span>
                  {"\n    "}<span className="text-primary/80">"id"</span>: <span className="text-emerald-400/80">"msg_uuid"</span>,
                  {"\n    "}<span className="text-primary/80">"content"</span>: <span className="text-amber-400/80">"{content || ' '}"</span>,
                  {"\n    "}<span className="text-primary/80">"type"</span>: <span className="text-emerald-400/80">"text"</span>
                  {"\n  "}<span className="text-white/50">{"}"}</span>
                  {"\n"}<span className="text-white/50">{"}"}</span>
                </pre>
              </div>
              
              <div className="bg-primary/5 border-t border-primary/10 p-4 text-xs text-primary/80 flex items-center justify-between">
                <span>POST /api/v1/webhooks/messages</span>
                <span className="font-mono bg-primary/10 px-2 py-1 rounded">application/json</span>
              </div>
            </div>
          </div>

        </div>
      </div>
    </Layout>
  );
}
