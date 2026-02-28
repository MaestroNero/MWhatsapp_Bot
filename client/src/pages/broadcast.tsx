import { useState } from "react";
import { Layout } from "@/components/layout";
import { useContacts } from "@/hooks/use-api";
import { Send, Users, CheckCircle, XCircle, Loader2, Clock, Filter, Timer, Shield, AlertTriangle } from "lucide-react";
import { motion } from "framer-motion";

interface BroadcastResult {
  total: number;
  sent: number;
  failed: number;
  errors: string[];
}

export default function BroadcastPage() {
  const { data: contacts = [] } = useContacts();
  const [selectedContacts, setSelectedContacts] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [filter, setFilter] = useState<"all" | "vip" | "normal">("all");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<BroadcastResult | null>(null);
  const [scheduled, setScheduled] = useState(false);
  const [scheduleTime, setScheduleTime] = useState("");
  
  // إعدادات الحماية من الحظر
  const [delayBetweenMessages, setDelayBetweenMessages] = useState(5); // ثواني
  const [showAdvanced, setShowAdvanced] = useState(false);

  const filteredContacts = contacts.filter((c: any) => {
    if (c.isBlocked) return false;
    if (filter === "vip") return c.category === "vip";
    if (filter === "normal") return c.category === "normal";
    return true;
  });

  // حساب الوقت المتوقع للانتهاء
  const estimatedTime = Math.ceil((selectedContacts.length * delayBetweenMessages) / 60);

  function toggleContact(phone: string) {
    setSelectedContacts((prev) =>
      prev.includes(phone) ? prev.filter((p) => p !== phone) : [...prev, phone]
    );
  }

  function selectAll() {
    setSelectedContacts(filteredContacts.map((c: any) => c.phone));
  }

  function deselectAll() {
    setSelectedContacts([]);
  }

  async function sendBroadcast() {
    if (selectedContacts.length === 0 || !message.trim()) return;

    setSending(true);
    setResult(null);

    try {
      // Get contact IDs from phone numbers
      const contactIds = contacts
        .filter((c: any) => selectedContacts.includes(c.phone))
        .map((c: any) => c.id);

      if (scheduled && scheduleTime) {
        // Use queue for scheduled broadcast
        const res = await fetch("/api/queue/schedule-broadcast", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            contactIds,
            content: message.trim(),
            scheduledAt: new Date(scheduleTime).toISOString(),
            delayBetweenMessages: delayBetweenMessages * 1000, // Convert to ms
          }),
        });

        const data = await res.json();
        if (data.success) {
          alert(`✅ تمت جدولة الإرسال بنجاح!\nرقم المهمة: ${data.jobId}`);
          setMessage("");
          setSelectedContacts([]);
          setScheduled(false);
          setScheduleTime("");
        } else {
          alert("فشلت الجدولة: " + (data.message || data.error));
        }
      } else {
        // Send immediately via broadcast API
        const res = await fetch("/api/whatsapp/broadcast", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body: JSON.stringify({
            contacts: selectedContacts,
            message: message.trim(),
            delayBetweenMessages: delayBetweenMessages * 1000,
          }),
        });

        const data = await res.json();
        if (data.success) {
          setResult(data.results);
        } else {
          alert("فشل الإرسال: " + data.error);
        }
      }
    } catch (error: any) {
      alert("خطأ: " + error.message);
    } finally {
      setSending(false);
    }
  }

  return (
    <Layout>
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Send className="w-6 h-6" /> الرسائل الجماعية
          </h1>
          <p className="text-muted-foreground">إرسال رسالة لعدة جهات اتصال</p>
        </header>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Contact Selection */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            className="bg-card/40 border border-white/10 rounded-xl p-6"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-semibold flex items-center gap-2">
                <Users className="w-5 h-5" /> اختر جهات الاتصال
              </h3>
              <span className="text-sm text-muted-foreground">
                {selectedContacts.length} / {filteredContacts.length}
              </span>
            </div>

            {/* Filters */}
            <div className="flex gap-2 mb-4">
              <button
                onClick={() => setFilter("all")}
                className={`px-3 py-1.5 rounded-lg text-sm ${filter === "all" ? "bg-primary text-primary-foreground" : "bg-white/5 hover:bg-white/10"}`}
              >
                الكل
              </button>
              <button
                onClick={() => setFilter("vip")}
                className={`px-3 py-1.5 rounded-lg text-sm ${filter === "vip" ? "bg-yellow-500 text-black" : "bg-white/5 hover:bg-white/10"}`}
              >
                VIP
              </button>
              <button
                onClick={() => setFilter("normal")}
                className={`px-3 py-1.5 rounded-lg text-sm ${filter === "normal" ? "bg-gray-500 text-white" : "bg-white/5 hover:bg-white/10"}`}
              >
                عادي
              </button>
            </div>

            {/* Select All / Deselect */}
            <div className="flex gap-2 mb-4">
              <button onClick={selectAll} className="text-sm text-primary hover:underline">
                تحديد الكل
              </button>
              <span className="text-muted-foreground">|</span>
              <button onClick={deselectAll} className="text-sm text-muted-foreground hover:text-foreground">
                إلغاء التحديد
              </button>
            </div>

            {/* Contact List */}
            <div className="max-h-[400px] overflow-y-auto space-y-2">
              {filteredContacts.length === 0 ? (
                <p className="text-center text-muted-foreground py-8">لا توجد جهات اتصال</p>
              ) : (
                filteredContacts.map((contact: any) => (
                  <label
                    key={contact.id}
                    className={`flex items-center gap-3 p-3 rounded-lg cursor-pointer transition-colors ${
                      selectedContacts.includes(contact.phone)
                        ? "bg-primary/20 border border-primary/30"
                        : "bg-white/5 hover:bg-white/10 border border-transparent"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedContacts.includes(contact.phone)}
                      onChange={() => toggleContact(contact.phone)}
                      className="w-4 h-4"
                    />
                    <div className="flex-1">
                      <div className="font-medium">{contact.name || "بدون اسم"}</div>
                      <div className="text-sm text-muted-foreground" dir="ltr">{contact.phone}</div>
                    </div>
                    {contact.category === "vip" && (
                      <span className="text-xs bg-yellow-500/20 text-yellow-400 px-2 py-0.5 rounded">VIP</span>
                    )}
                  </label>
                ))
              )}
            </div>
          </motion.div>

          {/* Message Composition */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            className="space-y-6"
          >
            <div className="bg-card/40 border border-white/10 rounded-xl p-6">
              <h3 className="font-semibold mb-4">الرسالة</h3>
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="اكتب رسالتك هنا...

يمكنك استخدام المتغيرات:
{{name}} - اسم جهة الاتصال
{{phone}} - رقم الهاتف"
                rows={6}
                className="w-full bg-black/30 border border-white/10 rounded-lg px-4 py-3 resize-none"
              />
              <div className="text-sm text-muted-foreground mt-2">
                {message.length} حرف
              </div>
            </div>

            {/* Schedule Option */}
            <div className="bg-card/40 border border-white/10 rounded-xl p-6">
              <label className="flex items-center gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={scheduled}
                  onChange={(e) => setScheduled(e.target.checked)}
                  className="w-5 h-5"
                />
                <div>
                  <div className="font-medium flex items-center gap-2">
                    <Clock className="w-4 h-4" /> جدولة الإرسال
                  </div>
                  <div className="text-sm text-muted-foreground">إرسال الرسالة في وقت محدد</div>
                </div>
              </label>

              {scheduled && (
                <input
                  type="datetime-local"
                  value={scheduleTime}
                  onChange={(e) => setScheduleTime(e.target.value)}
                  min={new Date().toISOString().slice(0, 16)}
                  className="mt-4 w-full bg-black/30 border border-white/10 rounded-lg px-4 py-2"
                />
              )}
            </div>

            {/* إعدادات الحماية من الحظر */}
            <div className="bg-card/40 border border-white/10 rounded-xl p-6">
              <button 
                onClick={() => setShowAdvanced(!showAdvanced)}
                className="w-full flex items-center justify-between"
              >
                <div className="flex items-center gap-2">
                  <Shield className="w-5 h-5 text-yellow-400" />
                  <span className="font-medium">إعدادات الحماية من الحظر</span>
                </div>
                <span className="text-muted-foreground text-sm">{showAdvanced ? "▲" : "▼"}</span>
              </button>

              {showAdvanced && (
                <div className="mt-4 space-y-4">
                  <div>
                    <label className="block text-sm font-medium mb-2">
                      <Timer className="w-4 h-4 inline ml-1" />
                      التأخير بين كل رسالة (بالثواني)
                    </label>
                    <div className="flex items-center gap-4">
                      <input
                        type="range"
                        min="1"
                        max="30"
                        value={delayBetweenMessages}
                        onChange={(e) => setDelayBetweenMessages(Number(e.target.value))}
                        className="flex-1"
                      />
                      <span className="w-12 text-center font-mono bg-black/30 rounded px-2 py-1">
                        {delayBetweenMessages}ث
                      </span>
                    </div>
                    <div className="flex justify-between text-xs text-muted-foreground mt-1">
                      <span>سريع (خطر)</span>
                      <span>آمن</span>
                    </div>
                  </div>

                  {delayBetweenMessages < 3 && (
                    <div className="p-3 bg-red-500/10 border border-red-500/20 rounded-lg flex items-start gap-2">
                      <AlertTriangle className="w-5 h-5 text-red-400 flex-shrink-0 mt-0.5" />
                      <div>
                        <p className="text-sm text-red-400 font-medium">تحذير!</p>
                        <p className="text-xs text-muted-foreground">
                          التأخير القصير قد يؤدي لحظر الرقم من WhatsApp. يُنصح بـ 5 ثواني أو أكثر.
                        </p>
                      </div>
                    </div>
                  )}

                  {selectedContacts.length > 0 && (
                    <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-lg">
                      <p className="text-sm text-blue-400">
                        <Clock className="w-4 h-4 inline ml-1" />
                        الوقت المتوقع للانتهاء: <span className="font-bold">{estimatedTime > 0 ? `~${estimatedTime} دقيقة` : "أقل من دقيقة"}</span>
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Send Button */}
            <button
              onClick={sendBroadcast}
              disabled={sending || selectedContacts.length === 0 || !message.trim()}
              className="w-full py-4 bg-gradient-to-r from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70 disabled:opacity-50 disabled:cursor-not-allowed rounded-xl font-semibold transition-all duration-200 flex items-center justify-center gap-2"
            >
              {sending ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  جاري الإرسال...
                </>
              ) : (
                <>
                  <Send className="w-5 h-5" />
                  إرسال إلى {selectedContacts.length} جهة اتصال
                </>
              )}
            </button>

            {/* Result */}
            {result && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-card/40 border border-white/10 rounded-xl p-6"
              >
                <h3 className="font-semibold mb-4">نتيجة الإرسال</h3>
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <div className="text-2xl font-bold">{result.total}</div>
                    <div className="text-sm text-muted-foreground">الإجمالي</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-green-400 flex items-center justify-center gap-1">
                      <CheckCircle className="w-5 h-5" /> {result.sent}
                    </div>
                    <div className="text-sm text-muted-foreground">نجاح</div>
                  </div>
                  <div>
                    <div className="text-2xl font-bold text-red-400 flex items-center justify-center gap-1">
                      <XCircle className="w-5 h-5" /> {result.failed}
                    </div>
                    <div className="text-sm text-muted-foreground">فشل</div>
                  </div>
                </div>

                {result.errors.length > 0 && (
                  <div className="mt-4 p-3 bg-red-500/10 border border-red-500/20 rounded-lg">
                    <p className="text-sm font-medium text-red-400 mb-2">الأخطاء:</p>
                    <ul className="text-xs text-muted-foreground space-y-1">
                      {result.errors.slice(0, 5).map((err, idx) => (
                        <li key={idx}>{err}</li>
                      ))}
                      {result.errors.length > 5 && (
                        <li>... و {result.errors.length - 5} أخطاء أخرى</li>
                      )}
                    </ul>
                  </div>
                )}
              </motion.div>
            )}
          </motion.div>
        </div>
      </div>
    </Layout>
  );
}
