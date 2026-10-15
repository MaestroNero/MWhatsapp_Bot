/**
 * WebSocket Hook for Real-time Notifications
 * Handles live message updates, notifications, and query cache invalidation
 */

import { isInboxKey } from "./use-channels";
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useToast } from "./use-toast";
import { useQueryClient, QueryClient } from "@tanstack/react-query";

interface WSMessage {
  type: string;
  channel?: string;
  data?: any;
  timestamp?: number;
}

interface UseWebSocketOptions {
  autoConnect?: boolean;
  reconnectAttempts?: number;
  reconnectInterval?: number;
  onMessage?: (message: WSMessage) => void;
  onConnect?: () => void;
  onDisconnect?: () => void;
}

// Global singleton WebSocket connection
let globalWs: WebSocket | null = null;
let globalReconnectCount = 0;
let globalReconnectTimeout: NodeJS.Timeout | null = null;
let globalListeners: Set<(msg: WSMessage) => void> = new Set();
let globalConnected = false;
let globalConnectListeners: Set<() => void> = new Set();
let globalDisconnectListeners: Set<() => void> = new Set();

function getGlobalWs(): WebSocket | null {
  return globalWs;
}

function connectGlobalWs(toast: any, reconnectAttempts = 10, reconnectInterval = 3000) {
  if (globalWs?.readyState === WebSocket.OPEN || globalWs?.readyState === WebSocket.CONNECTING) return;

  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const wsUrl = `${protocol}//${window.location.host}/ws`;

  try {
    globalWs = new WebSocket(wsUrl);

    globalWs.onopen = () => {
      console.log("[WebSocket] Connected (global)");
      globalConnected = true;
      globalReconnectCount = 0;
      globalConnectListeners.forEach(fn => fn());

      // Subscribe to all channels
      if (globalWs?.readyState === WebSocket.OPEN) {
        globalWs.send(JSON.stringify({ type: "subscribe", channel: "messages" }));
        globalWs.send(JSON.stringify({ type: "subscribe", channel: "security" }));
        globalWs.send(JSON.stringify({ type: "subscribe", channel: "integrations" }));
        globalWs.send(JSON.stringify({ type: "subscribe", channel: "global" }));
      }
    };

    globalWs.onmessage = (event) => {
      try {
        const message: WSMessage = JSON.parse(event.data);
        // Notify all listeners
        globalListeners.forEach(fn => fn(message));
      } catch (error) {
        console.error("[WebSocket] Failed to parse message:", error);
      }
    };

    globalWs.onclose = () => {
      console.log("[WebSocket] Disconnected");
      globalConnected = false;
      globalDisconnectListeners.forEach(fn => fn());

      // Auto reconnect
      if (globalReconnectCount < reconnectAttempts) {
        globalReconnectCount++;
        console.log(`[WebSocket] Reconnecting... (${globalReconnectCount}/${reconnectAttempts})`);
        globalReconnectTimeout = setTimeout(() => connectGlobalWs(toast, reconnectAttempts, reconnectInterval), reconnectInterval);
      }
    };

    globalWs.onerror = (error) => {
      console.error("[WebSocket] Error:", error);
    };
  } catch (error) {
    console.error("[WebSocket] Connection failed:", error);
  }
}

export function useWebSocket(options: UseWebSocketOptions = {}) {
  const {
    autoConnect = true,
    reconnectAttempts = 10,
    reconnectInterval = 3000,
    onMessage,
    onConnect,
    onDisconnect,
  } = options;

  const [isConnected, setIsConnected] = useState(globalConnected);
  const [lastMessage, setLastMessage] = useState<WSMessage | null>(null);
  const { toast } = useToast();

  // Store callbacks in refs to avoid re-running the effect on every render
  const onMessageRef = useRef(onMessage);
  const onConnectRef = useRef(onConnect);
  const onDisconnectRef = useRef(onDisconnect);
  useEffect(() => { onMessageRef.current = onMessage; }, [onMessage]);
  useEffect(() => { onConnectRef.current = onConnect; }, [onConnect]);
  useEffect(() => { onDisconnectRef.current = onDisconnect; }, [onDisconnect]);

  useEffect(() => {
    // Register message listener (uses refs so this effect only runs once)
    const messageHandler = (msg: WSMessage) => {
      setLastMessage(msg);
      onMessageRef.current?.(msg);
    };
    globalListeners.add(messageHandler);

    // Register connect/disconnect listeners
    const connectHandler = () => {
      setIsConnected(true);
      onConnectRef.current?.();
    };
    const disconnectHandler = () => {
      setIsConnected(false);
      onDisconnectRef.current?.();
    };
    globalConnectListeners.add(connectHandler);
    globalDisconnectListeners.add(disconnectHandler);

    // Connect if not already connected
    if (autoConnect) {
      connectGlobalWs(toast, reconnectAttempts, reconnectInterval);
    }

    // Sync initial state
    setIsConnected(globalConnected);

    return () => {
      globalListeners.delete(messageHandler);
      globalConnectListeners.delete(connectHandler);
      globalDisconnectListeners.delete(disconnectHandler);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoConnect]); // Only re-run when autoConnect changes, callbacks tracked via refs

  const send = useCallback((message: WSMessage) => {
    if (globalWs?.readyState === WebSocket.OPEN) {
      globalWs.send(JSON.stringify(message));
    }
  }, []);

  const subscribe = useCallback((channel: string) => {
    send({ type: "subscribe", channel });
  }, [send]);

  const unsubscribe = useCallback((channel: string) => {
    send({ type: "unsubscribe", channel });
  }, [send]);

  const disconnect = useCallback(() => {
    if (globalReconnectTimeout) clearTimeout(globalReconnectTimeout);
    globalReconnectCount = reconnectAttempts;
    globalWs?.close();
  }, [reconnectAttempts]);

  const connect = useCallback(() => {
    globalReconnectCount = 0;
    connectGlobalWs(toast, reconnectAttempts, reconnectInterval);
  }, [toast, reconnectAttempts, reconnectInterval]);

  return {
    isConnected,
    lastMessage,
    connect,
    disconnect,
    send,
    subscribe,
    unsubscribe,
  };
}

// Play notification sound
function playNotificationSound() {
  try {
    const audio = new Audio("/notification.mp3");
    audio.volume = 0.5;
    audio.play().catch(() => {});
  } catch (error) {}
}

/**
 * Global hook that connects WebSocket and auto-invalidates React Query caches
 * Use this once in the app root (e.g. App.tsx or Layout)
 */
export function useRealtimeSync() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const { isConnected } = useWebSocket({
    onMessage: (msg) => {
      switch (msg.type) {
        case "message:new":
          // Invalidate ALL data queries that depend on messages/contacts
          queryClient.invalidateQueries({ queryKey: ["messages"] });
          queryClient.invalidateQueries({ queryKey: ["message-stats"] });
          queryClient.invalidateQueries({ queryKey: ["contacts"] });
          queryClient.invalidateQueries({ queryKey: ["whatsapp-chats"] });
          queryClient.invalidateQueries({ queryKey: ["whatsapp-chat-messages"] });
          queryClient.invalidateQueries({ queryKey: ["analytics-overview"] });
          queryClient.invalidateQueries({ queryKey: ["analytics-timeline"] });
          queryClient.invalidateQueries({ queryKey: ["analytics-heatmap"] });
          queryClient.invalidateQueries({ queryKey: ["analytics-top-contacts"] });
          queryClient.invalidateQueries({ queryKey: ["rules"] });
          queryClient.invalidateQueries({ queryKey: ["queue-jobs"] });
          queryClient.invalidateQueries({ queryKey: ["queue-stats"] });
          queryClient.invalidateQueries({ predicate: (q) => isInboxKey(q.queryKey[0]) });
          
          // Show notification for new incoming messages
          if (msg.data?.senderName && msg.data?.direction !== "outbound") {
            toast({
              title: `رسالة جديدة من ${msg.data.senderName}`,
              description: msg.data.content?.substring(0, 80) || "رسالة جديدة",
            });
            playNotificationSound();
          }
          break;

        case "message:status":
          queryClient.invalidateQueries({ queryKey: ["messages"] });
          queryClient.invalidateQueries({ queryKey: ["message-stats"] });
          break;

        case "stats:update":
          queryClient.invalidateQueries({ queryKey: ["message-stats"] });
          queryClient.invalidateQueries({ queryKey: ["analytics-overview"] });
          queryClient.invalidateQueries({ queryKey: ["analytics-timeline"] });
          break;

        case "violation:new":
          queryClient.invalidateQueries({ queryKey: ["violations"] });
          if (msg.data) {
            toast({
              title: "تنبيه أمني",
              description: `مخالفة جديدة: ${msg.data.violationType || "غير محدد"}`,
              variant: "destructive",
            });
          }
          break;

        case "whatsapp:status":
          queryClient.invalidateQueries({ queryKey: ["whatsapp-status"] });
          queryClient.invalidateQueries({ queryKey: ["whatsapp-status-global"] });
          break;

        case "notification":
          if (msg.data) {
            toast({
              title: msg.data.title,
              description: msg.data.message,
              variant: msg.data.type === "error" ? "destructive" : "default",
            });
          }
          break;

        case "broadcast:progress":
          queryClient.invalidateQueries({ queryKey: ["contacts"] });
          queryClient.invalidateQueries({ queryKey: ["messages"] });
          // Show notification only on completion
          if (msg.data?.status === "completed") {
            toast({
              title: "اكتمل البث الجماعي",
              description: `تم إرسال ${msg.data.sent} من ${msg.data.total} رسالة`,
            });
          } else if (msg.data?.status === "aborted") {
            toast({
              title: "تم إلغاء البث الجماعي",
              description: `أُرسلت ${msg.data.sent} رسالة قبل الإلغاء`,
              variant: "destructive",
            });
          }
          break;

        case "data:changed":
          // Generic data change — invalidate entity-specific queries
          if (msg.data?.entity) {
            queryClient.invalidateQueries({ queryKey: [msg.data.entity] });
          }
          // Always refresh contacts and messages as they affect multiple views
          queryClient.invalidateQueries({ predicate: (q) => isInboxKey(q.queryKey[0]) });
          queryClient.invalidateQueries({ queryKey: ["contacts"] });
          queryClient.invalidateQueries({ queryKey: ["messages"] });
          queryClient.invalidateQueries({ queryKey: ["message-stats"] });
          queryClient.invalidateQueries({ queryKey: ["whatsapp-chats"] });
          if (msg.data?.entity === "whatsapp-chats" || msg.data?.entity === "messages") {
            queryClient.invalidateQueries({ queryKey: ["whatsapp-chat-messages"] });
          }
          break;
      }
    },
  });

  return { isConnected };
}

// Hook for real-time messages (for specific conversation / WhatsApp JID)
export function useRealtimeMessages(conversationFilter?: string) {
  const [messages, setMessages] = useState<any[]>([]);

  useEffect(() => {
    setMessages([]);
  }, [conversationFilter]);

  const { lastMessage } = useWebSocket({
    onMessage: (msg) => {
      if (msg.type === "message:new" && msg.data) {
        if (conversationFilter) {
          const cid = msg.data.conversationId || "";
          const phone = msg.data.senderPhone || "";
          const matches =
            cid === conversationFilter ||
            phone === conversationFilter ||
            cid.replace(/@.*/, "") === conversationFilter.replace(/@.*/, "") ||
            (conversationFilter.includes("@") &&
              (cid === conversationFilter ||
                `${phone}@c.us` === conversationFilter ||
                `${phone}@g.us` === conversationFilter));
          if (!matches) return;
        }
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.data.id || m.messageId === msg.data.messageId)) {
            return prev;
          }
          return [...prev, msg.data].slice(-200);
        });
      }
    },
  });

  return { messages, lastMessage };
}

// Hook for real-time stats
export function useRealtimeStats() {
  const [stats, setStats] = useState<any>(null);

  useWebSocket({
    onMessage: (msg) => {
      if (msg.type === "stats:update" && msg.data) {
        setStats(msg.data);
      }
    },
  });

  return stats;
}
