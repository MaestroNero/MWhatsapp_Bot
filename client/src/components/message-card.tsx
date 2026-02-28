import { format } from "date-fns";
import { ar } from "date-fns/locale";
import { MessageSquare, Bot, Hash, Clock, ArrowLeft } from "lucide-react";
import { StatusBadge } from "./status-badge";
import { motion } from "framer-motion";

type MessageData = {
  id: number;
  messageId: string;
  webhookId: string;
  senderName: string | null;
  senderPlatform: string;
  content: string;
  status: string;
  aiResponse: string | null;
  createdAt: string | Date | null;
};

export function MessageCard({ message, index }: { message: MessageData; index: number }) {
  const dateStr = message.createdAt ? new Date(message.createdAt) : new Date();
  const formattedDate = isNaN(dateStr.getTime()) ? "غير معروف" : format(dateStr, "d MMM, h:mm a", { locale: ar });

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: Math.min(index * 0.05, 0.3) }}
      className="group relative bg-card/40 backdrop-blur-sm border border-white/5 rounded-2xl overflow-hidden hover:border-primary/30 transition-all duration-300 shadow-lg hover:shadow-primary/5"
    >
      <div className="p-5 md:p-6 flex flex-col gap-4">
        
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-sm">
            <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-foreground">
              <span className="w-2 h-2 rounded-full bg-primary" />
              <span className="font-medium capitalize">{message.senderPlatform}</span>
            </div>
            {message.senderName && (
              <span className="text-muted-foreground font-medium flex items-center gap-1.5">
                <span className="w-1 h-1 rounded-full bg-muted-foreground/50" />
                {message.senderName}
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-mono bg-black/20 px-2 py-1 rounded-md">
              <Hash className="w-3 h-3" />
              {message.webhookId.substring(0, 8)}...
            </div>
            <StatusBadge status={message.status} />
          </div>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 lg:gap-6 mt-2 relative">
          
          {/* الرسالة الواردة */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              <MessageSquare className="w-3.5 h-3.5" />
              الرسالة الواردة
            </div>
            <div className="bg-black/40 border border-white/5 rounded-xl p-4 min-h-[100px]">
              <p className="text-foreground/90 leading-relaxed whitespace-pre-wrap text-sm">
                {message.content}
              </p>
            </div>
          </div>

          {/* Divider - ArrowLeft for RTL */}
          <div className="hidden lg:flex absolute left-1/2 top-[60%] -translate-x-1/2 -translate-y-1/2 w-8 h-8 bg-background border border-white/10 rounded-full items-center justify-center z-10 text-muted-foreground">
            <ArrowLeft className="w-4 h-4" />
          </div>

          {/* رد الذكاء الاصطناعي */}
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-primary uppercase tracking-wider">
              <Bot className="w-3.5 h-3.5" />
              رد الذكاء الاصطناعي
            </div>
            <div className="bg-primary/5 border border-primary/10 rounded-xl p-4 min-h-[100px] h-full">
              {message.status === 'processing' ? (
                <div className="flex items-center h-full gap-2 text-muted-foreground/70 text-sm">
                  <div className="flex space-x-1">
                    <div className="w-1.5 h-1.5 bg-primary/50 rounded-full animate-bounce [animation-delay:-0.3s]" />
                    <div className="w-1.5 h-1.5 bg-primary/50 rounded-full animate-bounce [animation-delay:-0.15s]" />
                    <div className="w-1.5 h-1.5 bg-primary/50 rounded-full animate-bounce" />
                  </div>
                  بانتظار الرد...
                </div>
              ) : message.aiResponse ? (
                <p className="text-foreground/90 leading-relaxed whitespace-pre-wrap text-sm">
                  {message.aiResponse}
                </p>
              ) : (
                <p className="text-muted-foreground/50 text-sm italic h-full flex items-center">
                  لم يتم إنشاء رد.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-start mt-1">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground/60">
            <Clock className="w-3.5 h-3.5" />
            {formattedDate}
          </div>
        </div>

      </div>
    </motion.div>
  );
}
