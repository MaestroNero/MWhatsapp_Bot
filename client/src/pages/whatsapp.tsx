import { Layout } from "@/components/layout";
import { useWhatsApp, connectingSteps } from "@/hooks/use-whatsapp";
import {
  Smartphone,
  QrCode,
  Wifi,
  WifiOff,
  RefreshCw,
  LogOut,
  Check,
  Loader2,
  Clock,
  AlertCircle,
  RotateCcw,
  Plug,
  Signal,
  ShieldCheck,
  MessageCircle,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useState, useEffect, useRef } from "react";

// QR codes in WhatsApp Web expire every ~20 seconds approx
const QR_LIFETIME_SECONDS = 20;

export default function WhatsAppPage() {
  const {
    status,
    loading,
    error,
    elapsedSeconds,
    connectingStep,
    connect,
    disconnect,
    restart,
    refreshQR,
    clearError,
  } = useWhatsApp();

  // QR countdown timer
  const [qrCountdown, setQrCountdown] = useState(QR_LIFETIME_SECONDS);
  const countdownRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastQrRef = useRef<string | null>(null);

  // Reset countdown when a new QR code arrives
  useEffect(() => {
    if (status.qrCode && status.qrCode !== lastQrRef.current) {
      lastQrRef.current = status.qrCode;
      setQrCountdown(QR_LIFETIME_SECONDS);

      if (countdownRef.current) clearInterval(countdownRef.current);
      countdownRef.current = setInterval(() => {
        setQrCountdown((prev) => {
          if (prev <= 1) {
            if (countdownRef.current) clearInterval(countdownRef.current);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }

    if (!status.qrCode) {
      if (countdownRef.current) clearInterval(countdownRef.current);
      setQrCountdown(QR_LIFETIME_SECONDS);
      lastQrRef.current = null;
    }

    return () => {
      if (countdownRef.current) clearInterval(countdownRef.current);
    };
  }, [status.qrCode]);

  const stateConfig: Record<string, { color: string; bg: string; border: string; label: string; icon: typeof Wifi }> = {
    disconnected: { color: "text-red-400", bg: "bg-red-500/10", border: "border-red-500/20", label: "غير متصل", icon: WifiOff },
    connecting: { color: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/20", label: "جاري الاتصال...", icon: Loader2 },
    connected: { color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/20", label: "متصل", icon: Wifi },
    authenticated: { color: "text-green-400", bg: "bg-green-500/10", border: "border-green-500/20", label: "متصل ومصادق", icon: ShieldCheck },
  };

  const currentState = stateConfig[status.connectionState] || stateConfig.disconnected;

  return (
    <Layout>
      <div className="space-y-5 pb-20 md:pb-6">
        {/* Header */}
        <header className="flex items-center justify-between">
          <div>
            <h1 className="text-xl md:text-2xl font-bold flex items-center gap-2.5">
              <div className="w-9 h-9 bg-green-500/15 rounded-lg flex items-center justify-center">
                <Smartphone className="w-5 h-5 text-green-400" />
              </div>
              ربط WhatsApp
            </h1>
            <p className="text-sm text-muted-foreground mt-1">اتصال وإدارة حساب WhatsApp</p>
          </div>

          {/* Live status badge */}
          <div className={`flex items-center gap-2 px-3 py-1.5 rounded-full ${currentState.bg} ${currentState.border} border`}>
            {status.connectionState === "connecting" ? (
              <Loader2 className={`w-3.5 h-3.5 ${currentState.color} animate-spin`} />
            ) : (
              <div className={`w-2 h-2 rounded-full ${status.isReady ? "bg-green-400 animate-pulse" : "bg-red-400"}`} />
            )}
            <span className={`text-xs font-medium ${currentState.color}`}>{currentState.label}</span>
          </div>
        </header>

        {/* Error Alert */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, y: -10, height: 0 }}
              animate={{ opacity: 1, y: 0, height: "auto" }}
              exit={{ opacity: 0, y: -10, height: 0 }}
              className="p-3 bg-red-500/10 border border-red-500/20 rounded-xl flex items-center gap-2"
            >
              <AlertCircle className="w-5 h-5 text-red-400 flex-shrink-0" />
              <span className="text-sm text-red-400 flex-1">{error}</span>
              <button onClick={clearError} className="text-red-400 hover:text-red-300 text-lg leading-none">×</button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Grid */}
        <div className="grid lg:grid-cols-5 gap-5">

          {/* ===== QR Code Section — Takes up more space ===== */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="lg:col-span-3 bg-card/40 border border-white/10 rounded-2xl overflow-hidden"
          >
            {/* QR Header */}
            <div className="flex items-center justify-between p-5 pb-0">
              <h3 className="font-semibold flex items-center gap-2">
                <QrCode className="w-5 h-5 text-primary" /> رمز QR
              </h3>
              {/* Refresh QR Button — Always visible when QR is showing or connecting */}
              {(status.qrCode || status.connectionState === "connecting") && !status.isReady && (
                <motion.button
                  initial={{ opacity: 0, scale: 0.8 }}
                  animate={{ opacity: 1, scale: 1 }}
                  onClick={refreshQR}
                  disabled={loading}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg
                    bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20
                    disabled:opacity-50 transition-all"
                >
                  {loading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                  تجديد الباركود
                </motion.button>
              )}
            </div>

            {/* QR Display Area */}
            <div className="flex items-center justify-center min-h-[340px] p-6">
              <AnimatePresence mode="wait">
                {status.isReady ? (
                  /* ---- Connected State ---- */
                  <motion.div
                    key="connected"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="text-center space-y-4"
                  >
                    <div className="w-24 h-24 bg-green-500/15 rounded-2xl flex items-center justify-center mx-auto border border-green-500/20">
                      <Check className="w-12 h-12 text-green-400" />
                    </div>
                    <div>
                      <p className="text-green-400 font-semibold text-lg">متصل بنجاح!</p>
                      <p className="text-sm text-muted-foreground mt-1">WhatsApp جاهز للاستخدام</p>
                    </div>
                    {status.phoneNumber && (
                      <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-green-500/10 border border-green-500/20 rounded-lg">
                        <Signal className="w-4 h-4 text-green-400" />
                        <span className="font-mono text-sm" dir="ltr">+{status.phoneNumber}</span>
                      </div>
                    )}
                  </motion.div>
                ) : status.qrCode ? (
                  /* ---- QR Code Showing ---- */
                  <motion.div
                    key="qr"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="text-center space-y-4"
                  >
                    <div className="relative inline-block">
                      {/* QR image */}
                      <div className="bg-white p-3 rounded-2xl shadow-lg shadow-black/20 relative">
                        <img
                          src={status.qrCode}
                          alt="WhatsApp QR Code"
                          className="w-48 h-48 sm:w-56 sm:h-56 md:w-64 md:h-64 rounded-lg"
                        />
                        {/* Expired overlay */}
                        {qrCountdown === 0 && (
                          <motion.div
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            className="absolute inset-0 bg-black/70 rounded-2xl flex flex-col items-center justify-center gap-3"
                          >
                            <Clock className="w-8 h-8 text-yellow-400" />
                            <p className="text-white text-sm font-medium">انتهت صلاحية الباركود</p>
                            <button
                              onClick={refreshQR}
                              disabled={loading}
                              className="flex items-center gap-1.5 px-4 py-2 bg-primary text-primary-foreground rounded-lg text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
                            >
                              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RotateCcw className="w-4 h-4" />}
                              تجديد
                            </button>
                          </motion.div>
                        )}
                      </div>

                      {/* Countdown badge */}
                      {qrCountdown > 0 && (
                        <div className="absolute -top-2 -left-2 flex items-center gap-1 px-2 py-1 bg-card border border-white/10 rounded-lg shadow">
                          <Clock className="w-3 h-3 text-muted-foreground" />
                          <span className={`text-xs font-mono font-bold ${qrCountdown <= 5 ? "text-red-400" : "text-muted-foreground"}`}>
                            {qrCountdown}ث
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <p className="text-sm font-medium">امسح الرمز من تطبيق WhatsApp</p>
                      <p className="text-xs text-muted-foreground">الإعدادات → الأجهزة المرتبطة → ربط جهاز</p>
                    </div>
                  </motion.div>
                ) : status.connectionState === "connecting" ? (
                  /* ---- Loading / Waiting for QR ---- */
                  <motion.div
                    key="connecting"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-center space-y-5"
                  >
                    <div className="relative w-24 h-24 mx-auto">
                      <Loader2 className="w-24 h-24 animate-spin text-primary/20 absolute inset-0" />
                      <Loader2 className="w-14 h-14 animate-spin text-primary absolute inset-[20px]" style={{ animationDirection: "reverse", animationDuration: "1.5s" }} />
                    </div>
                    <div>
                      <p className="text-primary font-semibold text-lg">{connectingSteps[connectingStep]}</p>
                      <div className="flex items-center justify-center gap-1.5 mt-2 text-muted-foreground text-sm">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{elapsedSeconds}ث</span>
                      </div>
                    </div>
                    {/* Step progress */}
                    <div className="flex justify-center gap-2">
                      {connectingSteps.map((_, i) => (
                        <div
                          key={i}
                          className={`h-1.5 rounded-full transition-all duration-500 ${
                            i <= connectingStep ? "bg-primary w-8" : "bg-white/10 w-4"
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-xs text-muted-foreground max-w-[250px] mx-auto">
                      {elapsedSeconds < 20
                        ? "جاري تجهيز الاتصال..."
                        : elapsedSeconds < 45
                          ? "قد يستغرق الأمر بعض الوقت..."
                          : "شكراً لصبرك، جاري المحاولة..."}
                    </p>
                  </motion.div>
                ) : (
                  /* ---- Disconnected / Idle ---- */
                  <motion.div
                    key="idle"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="text-center space-y-4"
                  >
                    <div className="w-48 h-48 sm:w-56 sm:h-56 bg-white/[0.03] rounded-2xl flex items-center justify-center mx-auto border-2 border-dashed border-white/10">
                      <QrCode className="w-20 h-20 text-muted-foreground/20" />
                    </div>
                    <p className="text-sm text-muted-foreground">اضغط "اتصال" لبدء الربط</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </motion.div>

          {/* ===== Right Sidebar — Status & Controls ===== */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="lg:col-span-2 space-y-4"
          >
            {/* Connection Info Card */}
            <div className="bg-card/40 border border-white/10 rounded-2xl p-5 space-y-4">
              <h3 className="font-semibold flex items-center gap-2">
                {status.isReady ? <Wifi className="w-5 h-5 text-green-400" /> : <WifiOff className="w-5 h-5 text-red-400" />}
                حالة الاتصال
              </h3>

              <div className="space-y-3">
                <div className="flex items-center justify-between py-2 border-b border-white/5">
                  <span className="text-sm text-muted-foreground">الحالة</span>
                  <span className={`text-sm font-medium ${currentState.color}`}>{currentState.label}</span>
                </div>

                {status.phoneNumber && (
                  <div className="flex items-center justify-between py-2 border-b border-white/5">
                    <span className="text-sm text-muted-foreground">رقم الهاتف</span>
                    <span className="font-mono text-sm" dir="ltr">+{status.phoneNumber}</span>
                  </div>
                )}

                {status.lastActivity && (
                  <div className="flex items-center justify-between py-2 border-b border-white/5">
                    <span className="text-sm text-muted-foreground">آخر نشاط</span>
                    <span className="text-xs">{new Date(status.lastActivity).toLocaleString("ar-SA")}</span>
                  </div>
                )}
              </div>
            </div>

            {/* Action Buttons Card */}
            <div className="bg-card/40 border border-white/10 rounded-2xl p-5 space-y-3">
              <h3 className="font-semibold text-sm mb-3">التحكم</h3>

              {!status.isReady ? (
                <div className="space-y-2.5">
                  {/* Connect Button */}
                  <button
                    onClick={connect}
                    disabled={loading || status.connectionState === "connecting"}
                    className="w-full bg-green-500 hover:bg-green-600 text-white py-3 rounded-xl
                      flex items-center justify-center gap-2 disabled:opacity-50
                      font-medium transition-colors shadow-lg shadow-green-500/20"
                  >
                    {loading && status.connectionState === "connecting" ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Plug className="w-5 h-5" />
                    )}
                    اتصال
                  </button>

                  {/* Refresh QR Button — Prominent when QR is visible */}
                  {(status.qrCode || status.connectionState === "connecting") && (
                    <motion.button
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      onClick={refreshQR}
                      disabled={loading}
                      className="w-full bg-primary/10 text-primary hover:bg-primary/20 border border-primary/20
                        py-3 rounded-xl flex items-center justify-center gap-2 disabled:opacity-50
                        font-medium transition-colors"
                    >
                      {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <RotateCcw className="w-5 h-5" />}
                      طلب باركود جديد
                    </motion.button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  {/* Restart Button */}
                  <button
                    onClick={restart}
                    disabled={loading}
                    className="w-full bg-yellow-500/15 text-yellow-400 hover:bg-yellow-500/25 border border-yellow-500/20
                      py-3 rounded-xl flex items-center justify-center gap-2 disabled:opacity-50
                      font-medium transition-colors"
                  >
                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <RefreshCw className="w-5 h-5" />}
                    إعادة تشغيل
                  </button>

                  {/* Disconnect Button */}
                  <button
                    onClick={disconnect}
                    disabled={loading}
                    className="w-full bg-red-500/15 text-red-400 hover:bg-red-500/25 border border-red-500/20
                      py-3 rounded-xl flex items-center justify-center gap-2 disabled:opacity-50
                      font-medium transition-colors"
                  >
                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <LogOut className="w-5 h-5" />}
                    قطع الاتصال
                  </button>
                </div>
              )}
            </div>

            {/* Quick Stats when connected */}
            {status.isReady && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-green-500/5 border border-green-500/15 rounded-2xl p-5"
              >
                <div className="flex items-center gap-2 mb-3">
                  <MessageCircle className="w-4 h-4 text-green-400" />
                  <span className="text-sm font-medium text-green-400">البوت نشط</span>
                </div>
                <p className="text-xs text-muted-foreground">
                  البوت يستقبل الرسائل ويرد عليها تلقائياً حسب الإعدادات.
                </p>
              </motion.div>
            )}
          </motion.div>
        </div>

        {/* Instructions Section */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="bg-card/40 border border-white/10 rounded-2xl p-6"
        >
          <h3 className="font-semibold mb-4 flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-primary" />
            كيفية الربط
          </h3>

          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {[
              { step: 1, text: "اضغط على زر \"اتصال\" وانتظر ظهور الباركود" },
              { step: 2, text: "افتح WhatsApp → الإعدادات → الأجهزة المرتبطة" },
              { step: 3, text: "اضغط \"ربط جهاز\" ثم امسح الباركود" },
            ].map(({ step, text }) => (
              <div key={step} className="flex gap-3 items-start">
                <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                  <span className="text-xs font-bold text-primary">{step}</span>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed">{text}</p>
              </div>
            ))}
          </div>

          <div className="grid sm:grid-cols-2 gap-3 mt-5">
            <div className="p-3 bg-yellow-500/5 border border-yellow-500/15 rounded-xl text-sm">
              <p className="text-yellow-400 font-medium text-xs mb-1">⚠️ ملاحظة</p>
              <p className="text-muted-foreground text-xs">
                يجب أن يبقى هاتفك متصلاً بالإنترنت. إذا انقطع الاتصال، اضغط "طلب باركود جديد".
              </p>
            </div>
            <div className="p-3 bg-blue-500/5 border border-blue-500/15 rounded-xl text-sm">
              <p className="text-blue-400 font-medium text-xs mb-1">⏱️ وقت التحميل</p>
              <p className="text-muted-foreground text-xs">
                يظهر الباركود عادة خلال <span className="font-medium">15-40 ثانية</span>. استخدم زر التجديد إذا انتهت صلاحيته.
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </Layout>
  );
}
