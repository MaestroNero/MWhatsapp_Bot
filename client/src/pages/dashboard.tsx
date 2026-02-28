import { Layout } from "@/components/layout";
import { useMessages } from "@/hooks/use-messages";
import { MessageCard } from "@/components/message-card";
import { Activity, Inbox } from "lucide-react";
import { motion } from "framer-motion";

export default function Dashboard() {
  const { data: messages, isLoading, error } = useMessages();

  // Defensive check against malformed data
  const safeMessages = Array.isArray(messages) ? messages : [];

  return (
    <Layout>
      <div className="space-y-8">
        <header className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-white to-white/60">
              Activity Monitor
            </h1>
            <p className="text-muted-foreground mt-2">
              Real-time feed of incoming webhooks and AI resolutions.
            </p>
          </div>
          
          <div className="flex items-center gap-4 bg-secondary/30 border border-white/5 rounded-2xl p-4">
            <div className="flex flex-col">
              <span className="text-xs text-muted-foreground uppercase font-semibold">Total Processed</span>
              <span className="text-2xl font-mono font-bold text-foreground">
                {isLoading ? "-" : safeMessages.length}
              </span>
            </div>
            <div className="h-10 w-px bg-white/10 mx-2" />
            <div className="w-10 h-10 rounded-full bg-primary/20 flex items-center justify-center text-primary">
              <Activity className="w-5 h-5" />
            </div>
          </div>
        </header>

        {isLoading ? (
          <div className="space-y-4">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-64 w-full bg-card/20 animate-pulse rounded-2xl border border-white/5" />
            ))}
          </div>
        ) : error ? (
          <div className="p-8 text-center bg-rose-500/10 border border-rose-500/20 rounded-2xl text-rose-400">
            <p className="font-semibold">Failed to load telemetry data</p>
            <p className="text-sm mt-1 opacity-80">{(error as Error).message}</p>
          </div>
        ) : safeMessages.length === 0 ? (
          <motion.div 
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex flex-col items-center justify-center py-24 px-4 text-center border border-dashed border-white/10 rounded-3xl bg-white/[0.02]"
          >
            <div className="w-16 h-16 bg-white/5 rounded-full flex items-center justify-center mb-4">
              <Inbox className="w-8 h-8 text-muted-foreground" />
            </div>
            <h3 className="text-xl font-semibold mb-2">No messages yet</h3>
            <p className="text-muted-foreground max-w-sm">
              Incoming webhook payloads will appear here automatically. Use the Simulator to send a test event.
            </p>
          </motion.div>
        ) : (
          <div className="space-y-6">
            {safeMessages.map((msg, idx) => (
              <MessageCard key={msg.id || idx} message={msg} index={idx} />
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
