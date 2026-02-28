import { useState, useEffect, useRef } from "react";
import { Layout } from "@/components/layout";
import { Smartphone, QrCode, Wifi, WifiOff, RefreshCw, LogOut, Check, Loader2 } from "lucide-react";
import { motion } from "framer-motion";

interface WhatsAppStatus {
  isReady: boolean;
  isAuthenticated: boolean;
  qrCode: string | null;
  phoneNumber: string | null;
  lastActivity: string | null;
  connectionState: "disconnected" | "connecting" | "connected" | "authenticated";
}

export default function WhatsAppPage() {
  const [status, setStatus] = useState<WhatsAppStatus>({
    isReady: false,
    isAuthenticated: false,
    qrCode: null,
    phoneNumber: null,
    lastActivity: null,
    connectionState: "disconnected",
  });
  const [loading, setLoading] = useState(false);
  const eventSourceRef = useRef<EventSource | null>(null);

  useEffect(() => {
    fetchStatus();
    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, []);

  async function fetchStatus() {
    try {
      const res = await fetch("/api/whatsapp/status", { credentials: "include" });
      const data = await res.json();
      setStatus(data);
    } catch (error) {
      console.error("Failed to fetch status:", error);
    }
  }

  function startQRStream() {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    const eventSource = new EventSource("/api/whatsapp/qr");
    eventSourceRef.current = eventSource;

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      
      if (data.type === "status") {
        setStatus(data.data);
      } else if (data.type === "qr") {
        setStatus((prev) => ({ ...prev, qrCode: data.data }));
      } else if (data.type === "ready") {
        setStatus((prev) => ({ ...prev, isReady: true, connectionState: "connected", qrCode: null }));
        eventSource.close();
      }
    };

    eventSource.onerror = () => {
      console.error("SSE connection error");
      eventSource.close();
    };
  }

  async function connect() {
    setLoading(true);
    try {
      await fetch("/api/whatsapp/connect", { method: "POST", credentials: "include" });
      startQRStream();
    } catch (error) {
      console.error("Connect error:", error);
    } finally {
      setLoading(false);
    }
  }

  async function disconnect() {
    setLoading(true);
    try {
      await fetch("/api/whatsapp/disconnect", { method: "POST", credentials: "include" });
      setStatus({
        isReady: false,
        isAuthenticated: false,
        qrCode: null,
        phoneNumber: null,
        lastActivity: null,
        connectionState: "disconnected",
      });
    } catch (error) {
      console.error("Disconnect error:", error);
    } finally {
      setLoading(false);
    }
  }

  async function restart() {
    setLoading(true);
    try {
      await fetch("/api/whatsapp/restart", { method: "POST", credentials: "include" });
      startQRStream();
    } catch (error) {
      console.error("Restart error:", error);
    } finally {
      setLoading(false);
    }
  }

  const stateColors = {
    disconnected: "text-red-400",
    connecting: "text-yellow-400",
    connected: "text-green-400",
    authenticated: "text-green-400",
  };

  const stateLabels = {
    disconnected: "غير متصل",
    connecting: "جاري الاتصال...",
    connected: "متصل",
    authenticated: "متصل ومصادق",
  };

  return (
    <Layout>
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Smartphone className="w-6 h-6" /> ربط WhatsApp
          </h1>
          <p className="text-muted-foreground">اتصال حساب WhatsApp الحقيقي</p>
        </header>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Connection Status */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-card/40 border border-white/10 rounded-xl p-6"
          >
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              {status.isReady ? <Wifi className="w-5 h-5 text-green-400" /> : <WifiOff className="w-5 h-5 text-red-400" />}
              حالة الاتصال
            </h3>

            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-muted-foreground">الحالة</span>
                <span className={`font-medium ${stateColors[status.connectionState]}`}>
                  {stateLabels[status.connectionState]}
                </span>
              </div>

              {status.phoneNumber && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">رقم الهاتف</span>
                  <span className="font-mono" dir="ltr">+{status.phoneNumber}</span>
                </div>
              )}

              {status.lastActivity && (
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">آخر نشاط</span>
                  <span className="text-sm">{new Date(status.lastActivity).toLocaleString("ar-SA")}</span>
                </div>
              )}
            </div>

            <div className="flex gap-3 mt-6">
              {!status.isReady ? (
                <button
                  onClick={connect}
                  disabled={loading || status.connectionState === "connecting"}
                  className="flex-1 bg-green-500 hover:bg-green-600 text-white py-2 rounded-lg flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wifi className="w-4 h-4" />}
                  اتصال
                </button>
              ) : (
                <>
                  <button
                    onClick={restart}
                    disabled={loading}
                    className="flex-1 bg-yellow-500/20 text-yellow-400 hover:bg-yellow-500/30 py-2 rounded-lg flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                    إعادة تشغيل
                  </button>
                  <button
                    onClick={disconnect}
                    disabled={loading}
                    className="flex-1 bg-red-500/20 text-red-400 hover:bg-red-500/30 py-2 rounded-lg flex items-center justify-center gap-2 disabled:opacity-50"
                  >
                    {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
                    قطع الاتصال
                  </button>
                </>
              )}
            </div>
          </motion.div>

          {/* QR Code */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="bg-card/40 border border-white/10 rounded-xl p-6"
          >
            <h3 className="font-semibold mb-4 flex items-center gap-2">
              <QrCode className="w-5 h-5" /> رمز QR
            </h3>

            <div className="flex items-center justify-center min-h-[250px]">
              {status.isReady ? (
                <div className="text-center">
                  <div className="w-16 h-16 bg-green-500/20 rounded-full flex items-center justify-center mx-auto mb-4">
                    <Check className="w-8 h-8 text-green-400" />
                  </div>
                  <p className="text-green-400 font-medium">متصل بنجاح!</p>
                  <p className="text-sm text-muted-foreground mt-1">WhatsApp جاهز للاستخدام</p>
                </div>
              ) : status.qrCode ? (
                <div className="text-center">
                  <img src={status.qrCode} alt="WhatsApp QR Code" className="w-48 h-48 mx-auto rounded-lg" />
                  <p className="text-sm text-muted-foreground mt-3">امسح الرمز من تطبيق WhatsApp</p>
                  <p className="text-xs text-muted-foreground">الإعدادات → الأجهزة المرتبطة → ربط جهاز</p>
                </div>
              ) : status.connectionState === "connecting" ? (
                <div className="text-center">
                  <Loader2 className="w-12 h-12 animate-spin text-primary mx-auto mb-4" />
                  <p className="text-muted-foreground">جاري تحميل رمز QR...</p>
                </div>
              ) : (
                <div className="text-center">
                  <div className="w-48 h-48 bg-white/5 rounded-lg flex items-center justify-center mx-auto border-2 border-dashed border-white/10">
                    <QrCode className="w-16 h-16 text-muted-foreground/30" />
                  </div>
                  <p className="text-sm text-muted-foreground mt-3">اضغط "اتصال" لبدء الربط</p>
                </div>
              )}
            </div>
          </motion.div>
        </div>

        {/* Instructions */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="bg-card/40 border border-white/10 rounded-xl p-6"
        >
          <h3 className="font-semibold mb-4">كيفية الربط</h3>
          <ol className="list-decimal list-inside space-y-2 text-muted-foreground">
            <li>اضغط على زر "اتصال" لبدء عملية الربط</li>
            <li>افتح تطبيق WhatsApp على هاتفك</li>
            <li>اذهب إلى الإعدادات → الأجهزة المرتبطة</li>
            <li>اضغط على "ربط جهاز"</li>
            <li>امسح رمز QR الظاهر على الشاشة</li>
            <li>انتظر حتى يتم الاتصال بنجاح</li>
          </ol>
          
          <div className="mt-4 p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-lg text-sm">
            <p className="text-yellow-400">⚠️ ملاحظة مهمة:</p>
            <p className="text-muted-foreground mt-1">
              يجب أن يبقى هاتفك متصلاً بالإنترنت. إذا انقطع الاتصال، ستحتاج لإعادة المسح.
            </p>
          </div>
        </motion.div>
      </div>
    </Layout>
  );
}
