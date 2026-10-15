/**
 * WhatsApp Global Context
 * يحافظ على حالة اتصال واتساب حتى عند التنقل بين الصفحات
 * يستخدم SSE (Server-Sent Events) لاستقبال QR الفوري
 */

import { createContext, useContext, useState, useEffect, useRef, useCallback, ReactNode } from "react";
import { useAuth } from "@/lib/auth";

interface WhatsAppStatus {
  isReady: boolean;
  isAuthenticated: boolean;
  qrCode: string | null;
  phoneNumber: string | null;
  lastActivity: string | null;
  connectionState: "disconnected" | "connecting" | "connected" | "authenticated";
}

interface WhatsAppContextType {
  status: WhatsAppStatus;
  loading: boolean;
  error: string | null;
  elapsedSeconds: number;
  connectingStep: number;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  restart: () => Promise<void>;
  refreshQR: () => Promise<void>;
  clearError: () => void;
}

const defaultStatus: WhatsAppStatus = {
  isReady: false,
  isAuthenticated: false,
  qrCode: null,
  phoneNumber: null,
  lastActivity: null,
  connectionState: "disconnected",
};

const WhatsAppContext = createContext<WhatsAppContextType | null>(null);

const connectingSteps = [
  "بدء تشغيل المتصفح...",
  "تحميل WhatsApp Web...",
  "انتظر قليلاً، يتم إنشاء رمز QR...",
];

export function WhatsAppProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [status, setStatus] = useState<WhatsAppStatus>(defaultStatus);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [connectingStep, setConnectingStep] = useState(0);
  
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const sseRef = useRef<EventSource | null>(null);
  const pollingRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const healthPollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const isConnectingRef = useRef(false);
  const lastUserId = useRef<number | null>(null);

  // Cleanup all connections
  const cleanup = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (sseRef.current) {
      sseRef.current.close();
      sseRef.current = null;
    }
    if (pollingRef.current) {
      clearTimeout(pollingRef.current);
      pollingRef.current = null;
    }
    if (healthPollRef.current) {
      clearInterval(healthPollRef.current);
      healthPollRef.current = null;
    }
  }, []);

  // Timer for elapsed seconds during connection
  const startElapsedTimer = useCallback(() => {
    setElapsedSeconds(0);
    setConnectingStep(0);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setElapsedSeconds((s) => {
        const next = s + 1;
        if (next === 5) setConnectingStep(1);
        if (next === 15) setConnectingStep(2);
        return next;
      });
    }, 1000);
  }, []);

  const stopElapsedTimer = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setElapsedSeconds(0);
    setConnectingStep(0);
  }, []);

  // Fetch status from server (one-time)
  const fetchStatus = useCallback(async (): Promise<WhatsAppStatus | null> => {
    try {
      const res = await fetch("/api/whatsapp/status", { credentials: "include" });
      if (!res.ok) return null;
      return await res.json();
    } catch (error) {
      console.error("Failed to fetch WhatsApp status:", error);
      return null;
    }
  }, []);

  // Start SSE connection to receive QR code & status in real-time
  // SSE stays alive even after connection to detect disconnects
  const startSSE = useCallback(() => {
    // Close existing SSE connection
    if (sseRef.current) {
      sseRef.current.close();
      sseRef.current = null;
    }

    console.log("[WhatsApp SSE] Opening connection...");
    const es = new EventSource("/api/whatsapp/qr");
    sseRef.current = es;

    es.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        
        if (msg.type === "qr" && msg.data) {
          console.log("[WhatsApp SSE] QR code received!");
          setStatus((prev) => ({
            ...prev,
            qrCode: msg.data,
            connectionState: "connecting",
          }));
          stopElapsedTimer();
          isConnectingRef.current = false;
        }
        
        if (msg.type === "status" && msg.data) {
          const newStatus = msg.data as WhatsAppStatus;
          console.log("[WhatsApp SSE] Status update:", newStatus.connectionState, "isReady:", newStatus.isReady);
          setStatus(newStatus);
          
          if (newStatus.isReady || newStatus.connectionState === "connected" || newStatus.connectionState === "authenticated") {
            stopElapsedTimer();
            isConnectingRef.current = false;
          }
          
          // If server says disconnected, update immediately
          if (newStatus.connectionState === "disconnected" && !newStatus.isReady) {
            console.log("[WhatsApp SSE] ⚠️ Server reports disconnected!");
            stopElapsedTimer();
            isConnectingRef.current = false;
          }
          
          if (newStatus.qrCode) {
            stopElapsedTimer();
            isConnectingRef.current = false;
          }
        }
        
        if (msg.type === "ready") {
          console.log("[WhatsApp SSE] ✅ Connected!");
          stopElapsedTimer();
          isConnectingRef.current = false;
          // Fetch full status to get phone number etc.
          fetchStatus().then((data) => {
            if (data) setStatus(data);
          });
        }

        if (msg.type === "disconnected") {
          console.log("[WhatsApp SSE] ⚠️ Disconnected!", msg.data);
          stopElapsedTimer();
          isConnectingRef.current = false;
          setStatus({
            isReady: false,
            isAuthenticated: false,
            qrCode: null,
            phoneNumber: null,
            lastActivity: null,
            connectionState: "disconnected",
          });
        }
      } catch (err) {
        console.error("[WhatsApp SSE] Parse error:", err);
      }
    };

    es.onerror = () => {
      console.warn("[WhatsApp SSE] Connection error, will retry...");
      // EventSource reconnects automatically, but if it closes we fall back to polling
      if (es.readyState === EventSource.CLOSED) {
        sseRef.current = null;
        startFallbackPolling();
      }
    };
  }, [fetchStatus, stopElapsedTimer]);

  // Fallback polling (in case SSE fails)
  const startFallbackPolling = useCallback(() => {
    if (pollingRef.current) clearTimeout(pollingRef.current);

    const poll = async () => {
      const data = await fetchStatus();
      
      if (!data) {
        pollingRef.current = setTimeout(poll, 3000);
        return;
      }

      setStatus(data);

      // If connected/authenticated, stop
      if (data.isReady || data.connectionState === "connected" || data.connectionState === "authenticated") {
        stopElapsedTimer();
        isConnectingRef.current = false;
        return;
      }

      if (data.qrCode) {
        stopElapsedTimer();
        isConnectingRef.current = false;
      }

      pollingRef.current = setTimeout(poll, data.qrCode ? 5000 : 2000);
    };

    pollingRef.current = setTimeout(poll, 2000);
  }, [fetchStatus, stopElapsedTimer]);

  // Initialize when user logs in, reset when user logs out
  useEffect(() => {
    // User logged out or not authenticated yet
    if (!user || user.role === "viewer") {
      cleanup();
      setStatus(defaultStatus);
      lastUserId.current = null;
      return;
    }

    // Already initialized for this user
    if (lastUserId.current === user.id) return;
    lastUserId.current = user.id;

    const init = async () => {
      const data = await fetchStatus();
      if (!data) {
        // Server might not be ready yet, try again
        setTimeout(async () => {
          const retry = await fetchStatus();
          if (retry) {
            setStatus(retry);
            // Always open SSE to get real-time updates (QR, connect, disconnect)
            startSSE();
            if (retry.connectionState === "connecting" && !retry.qrCode) {
              isConnectingRef.current = true;
              startElapsedTimer();
            }
          }
        }, 3000);
        return;
      }

      setStatus(data);

      // Always open SSE - stays alive to detect disconnects even when connected
      startSSE();
      
      if (data.connectionState === "connecting" && !data.qrCode) {
        isConnectingRef.current = true;
        startElapsedTimer();
      }

      // Start periodic health check polling as backup (every 20s)
      // This ensures UI stays in sync even if SSE misses an event
      if (healthPollRef.current) clearInterval(healthPollRef.current);
      healthPollRef.current = setInterval(async () => {
        const current = await fetchStatus();
        if (current) {
          setStatus((prev) => {
            // Only update if state actually changed
            if (prev.connectionState !== current.connectionState || 
                prev.isReady !== current.isReady ||
                prev.qrCode !== current.qrCode) {
              console.log("[WhatsApp Health] State changed:", prev.connectionState, "→", current.connectionState);
              return current;
            }
            return prev;
          });
        }
      }, 20000);
    };

    init();

    return () => {
      cleanup();
    };
  }, [user, fetchStatus, startSSE, startElapsedTimer, cleanup]);

  // Connect function
  const connect = useCallback(async () => {
    setLoading(true);
    setError(null);
    isConnectingRef.current = true;
    setStatus((prev) => ({ ...prev, connectionState: "connecting", qrCode: null }));
    startElapsedTimer();

    try {
      const res = await fetch("/api/whatsapp/connect", { method: "POST", credentials: "include" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "فشل الاتصال");
      }
      
      // Open SSE for real-time QR delivery
      startSSE();
    } catch (err: any) {
      console.error("Connect error:", err);
      stopElapsedTimer();
      isConnectingRef.current = false;
      setError(err.message || "حدث خطأ أثناء الاتصال");
      setStatus((prev) => ({ ...prev, connectionState: "disconnected" }));
    } finally {
      setLoading(false);
    }
  }, [startSSE, startElapsedTimer, stopElapsedTimer]);

  // Disconnect function
  const disconnect = useCallback(async () => {
    setLoading(true);
    cleanup();
    isConnectingRef.current = false;

    try {
      await fetch("/api/whatsapp/disconnect", { method: "POST", credentials: "include" });
      setStatus(defaultStatus);
    } catch (err) {
      console.error("Disconnect error:", err);
      setError("فشل قطع الاتصال");
    } finally {
      setLoading(false);
    }
  }, [cleanup]);

  // Restart function
  const restart = useCallback(async () => {
    setLoading(true);
    setError(null);
    cleanup();
    isConnectingRef.current = true;
    setStatus((prev) => ({ ...prev, connectionState: "connecting", isReady: false, qrCode: null }));
    startElapsedTimer();

    try {
      const res = await fetch("/api/whatsapp/restart", { method: "POST", credentials: "include" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "فشل إعادة التشغيل");
      }
      
      // Open SSE for real-time QR delivery
      startSSE();
    } catch (err: any) {
      console.error("Restart error:", err);
      stopElapsedTimer();
      isConnectingRef.current = false;
      setError(err.message || "حدث خطأ أثناء إعادة التشغيل");
    } finally {
      setLoading(false);
    }
  }, [cleanup, startSSE, startElapsedTimer, stopElapsedTimer]);

  // Refresh QR code function
  const refreshQR = useCallback(async () => {
    setLoading(true);
    setError(null);
    isConnectingRef.current = true;
    setStatus((prev) => ({ ...prev, connectionState: "connecting", qrCode: null }));
    startElapsedTimer();

    try {
      const res = await fetch("/api/whatsapp/refresh-qr", { method: "POST", credentials: "include" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.message || "فشل تجديد الباركود");
      }

      // Open SSE for real-time QR delivery
      startSSE();
    } catch (err: any) {
      console.error("Refresh QR error:", err);
      stopElapsedTimer();
      isConnectingRef.current = false;
      setError(err.message || "حدث خطأ أثناء تجديد الباركود");
      setStatus((prev) => ({ ...prev, connectionState: "disconnected" }));
    } finally {
      setLoading(false);
    }
  }, [startSSE, startElapsedTimer, stopElapsedTimer]);

  const clearError = useCallback(() => setError(null), []);

  return (
    <WhatsAppContext.Provider
      value={{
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
      }}
    >
      {children}
    </WhatsAppContext.Provider>
  );
}

export function useWhatsApp() {
  const context = useContext(WhatsAppContext);
  if (!context) {
    throw new Error("useWhatsApp must be used within a WhatsAppProvider");
  }
  return context;
}

export { connectingSteps };
