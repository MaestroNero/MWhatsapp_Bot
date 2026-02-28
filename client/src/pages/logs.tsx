import { Layout } from "@/components/layout";
import { useAuditLogs } from "@/hooks/use-api";
import { FileText, User, Clock } from "lucide-react";
import { format } from "date-fns";
import { motion } from "framer-motion";

const actionLabels: Record<string, string> = {
  login: "تسجيل دخول",
  logout: "تسجيل خروج",
  create_user: "إنشاء مستخدم",
  delete_user: "حذف مستخدم",
  create_rule: "إنشاء قاعدة",
  delete_rule: "حذف قاعدة",
  update_ai_config: "تحديث إعدادات AI",
  block_contact: "حظر جهة اتصال",
  unblock_contact: "إلغاء حظر",
  delete_contact: "حذف جهة اتصال",
  create_blocked_word: "إضافة كلمة محظورة",
};

export default function LogsPage() {
  const { data: logs = [], isLoading } = useAuditLogs();

  return (
    <Layout>
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-bold flex items-center gap-2"><FileText className="w-6 h-6" /> سجل العمليات</h1>
          <p className="text-muted-foreground">تتبع جميع العمليات في النظام</p>
        </header>

        {isLoading ? (
          <div className="space-y-2">{[1,2,3,4,5].map(i => <div key={i} className="h-14 bg-card/20 animate-pulse rounded-lg" />)}</div>
        ) : logs.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground">لا توجد سجلات</div>
        ) : (
          <div className="space-y-2">
            {logs.map((log: any, idx: number) => (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.02 }}
                className="bg-card/40 border border-white/10 rounded-lg p-3 flex items-center justify-between"
              >
                <div className="flex items-center gap-4">
                  <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                    <User className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <div className="font-medium text-sm">
                      {actionLabels[log.action] || log.action}
                      {log.target && <span className="text-muted-foreground ml-2">({log.target})</span>}
                    </div>
                    {log.details && <p className="text-xs text-muted-foreground">{log.details}</p>}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {format(new Date(log.createdAt), "d/M/yyyy HH:mm")}
                  </div>
                  {log.ipAddress && <div className="text-xs text-muted-foreground font-mono">{log.ipAddress}</div>}
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  );
}
