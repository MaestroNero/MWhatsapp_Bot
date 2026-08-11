/**
 * WebSocket Server for Real-time Notifications
 * Handles live updates for messages, notifications, and system events
 */

import { WebSocketServer, WebSocket } from "ws";
import { Server } from "http";
import type { IncomingMessage } from "http";
import { EventEmitter } from "events";
import { getSession, getSessionAsync } from "./auth";

// Global event emitter for internal communication
export const wsEvents = new EventEmitter();

interface WSClient {
  ws: WebSocket;
  userId?: number;
  username?: string;
  role?: string;
  tenantId?: number | null;
  authenticated: boolean;
  isAlive: boolean;
  subscribedChannels: Set<string>;
}

interface WSMessage {
  type: string;
  channel?: string;
  data?: any;
  timestamp?: number;
}

function parseCookieToken(req: IncomingMessage): string | undefined {
  const raw = req.headers.cookie;
  if (!raw) return undefined;
  for (const part of raw.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === "token") return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

function applySession(client: WSClient, token: string | undefined): boolean {
  if (!token) return false;
  const session = getSession(token);
  if (!session || session.expiresAt < Date.now()) return false;
  client.userId = session.userId;
  client.username = session.username;
  client.role = session.role;
  client.tenantId = session.tenantId ?? null;
  client.authenticated = true;
  if (client.tenantId) {
    client.subscribedChannels.add(`tenant:${client.tenantId}`);
  }
  return true;
}

class WebSocketManager {
  private wss: WebSocketServer | null = null;
  private clients: Map<string, WSClient> = new Map();
  private heartbeatInterval: NodeJS.Timeout | null = null;

  initialize(server: Server): void {
    this.wss = new WebSocketServer({ server, path: "/ws" });

    this.wss.on("connection", (ws: WebSocket, req) => {
      const clientId = this.generateClientId();
      const client: WSClient = {
        ws,
        authenticated: false,
        isAlive: true,
        subscribedChannels: new Set(["global"]),
      };

      // Authenticate from httpOnly session cookie on upgrade
      applySession(client, parseCookieToken(req));

      this.clients.set(clientId, client);
      console.log(`[WebSocket] Client connected: ${clientId} auth=${client.authenticated}`);

      this.send(ws, {
        type: "connected",
        data: {
          clientId,
          authenticated: client.authenticated,
          message: "مرحباً بك في نظام الإشعارات الفوري",
        },
      });

      ws.on("message", (data) => {
        try {
          const message: WSMessage = JSON.parse(data.toString());
          this.handleMessage(clientId, message);
        } catch (error) {
          console.error("[WebSocket] Invalid message:", error);
        }
      });

      ws.on("pong", () => {
        client.isAlive = true;
      });

      ws.on("close", () => {
        this.clients.delete(clientId);
        console.log(`[WebSocket] Client disconnected: ${clientId}`);
      });

      ws.on("error", (error) => {
        console.error(`[WebSocket] Error for ${clientId}:`, error);
        this.clients.delete(clientId);
      });
    });

    this.startHeartbeat();
    this.setupEventListeners();

    console.log("[WebSocket] Server initialized");
  }

  private generateClientId(): string {
    return `client_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }

  private send(ws: WebSocket, message: WSMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ ...message, timestamp: Date.now() }));
    }
  }

  private handleMessage(clientId: string, message: WSMessage): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    switch (message.type) {
      case "auth": {
        const token = message.data?.token as string | undefined;
        (async () => {
          let session = token ? getSession(token) : undefined;
          if (!session && token) session = await getSessionAsync(token);
          if (!session || session.expiresAt < Date.now()) {
            client.authenticated = false;
            client.userId = undefined;
            client.username = undefined;
            client.role = undefined;
            client.tenantId = undefined;
            this.send(client.ws, { type: "auth_error", data: { message: "جلسة غير صالحة" } });
            return;
          }
          client.userId = session.userId;
          client.username = session.username;
          client.role = session.role;
          client.tenantId = session.tenantId ?? null;
          client.authenticated = true;
          if (client.tenantId) client.subscribedChannels.add(`tenant:${client.tenantId}`);
          this.send(client.ws, {
            type: "auth_success",
            data: { authenticated: true, userId: client.userId, tenantId: client.tenantId },
          });
        })();
        break;
      }

      case "subscribe":
        if (!client.authenticated) {
          this.send(client.ws, { type: "auth_error", data: { message: "يجب تسجيل الدخول أولاً" } });
          break;
        }
        if (message.channel) {
          client.subscribedChannels.add(message.channel);
          this.send(client.ws, { type: "subscribed", data: { channel: message.channel } });
        }
        break;

      case "unsubscribe":
        if (message.channel) {
          client.subscribedChannels.delete(message.channel);
          this.send(client.ws, { type: "unsubscribed", data: { channel: message.channel } });
        }
        break;

      case "ping":
        this.send(client.ws, { type: "pong" });
        break;

      default:
        console.log(`[WebSocket] Unknown message type: ${message.type}`);
    }
  }

  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      this.clients.forEach((client, id) => {
        if (!client.isAlive) {
          client.ws.terminate();
          this.clients.delete(id);
          return;
        }
        client.isAlive = false;
        client.ws.ping();
      });
    }, 30000);
  }

  private setupEventListeners(): void {
    wsEvents.on("message:new", (data) => {
      this.broadcast("messages", { type: "message:new", data }, data?.tenantId);
      if (data?.tenantId) this.broadcastToTenant(data.tenantId, { type: "message:new", data });
    });
    wsEvents.on("message:status", (data) => {
      this.broadcast("messages", { type: "message:status", data }, data?.tenantId);
    });
    wsEvents.on("violation:new", (data) => {
      this.broadcast("security", { type: "violation:new", data });
    });
    wsEvents.on("whatsapp:status", (data) => {
      this.broadcast("integrations", { type: "whatsapp:status", data });
    });
    wsEvents.on("telegram:notification", (data) => {
      this.broadcast("integrations", { type: "telegram:notification", data });
    });
    wsEvents.on("system:notification", (data) => {
      this.broadcast("global", { type: "notification", data });
    });
    wsEvents.on("stats:update", (data) => {
      this.broadcast("global", { type: "stats:update", data });
    });
    wsEvents.on("broadcast:progress", (data) => {
      this.broadcast("global", { type: "broadcast:progress", data });
    });
    wsEvents.on("data:changed", (data) => {
      this.broadcast("global", { type: "data:changed", data });
    });
  }

  /** Broadcast to channel; tenant-scoped events also hit tenant:N rooms */
  broadcast(channel: string, message: WSMessage, tenantId?: number | null): void {
    this.clients.forEach((client) => {
      if (!client.authenticated) return;
      const tenantChannel = tenantId ? `tenant:${tenantId}` : null;
      const match =
        client.subscribedChannels.has(channel) ||
        client.subscribedChannels.has("global") ||
        (tenantChannel && client.subscribedChannels.has(tenantChannel));
      if (match) this.send(client.ws, message);
    });
  }

  broadcastToTenant(tenantId: number, message: WSMessage): void {
    this.clients.forEach((client) => {
      if (!client.authenticated) return;
      if (client.tenantId === tenantId || client.subscribedChannels.has(`tenant:${tenantId}`)) {
        this.send(client.ws, message);
      }
    });
  }

  sendToUser(userId: number, message: WSMessage): void {
    this.clients.forEach((client) => {
      if (client.authenticated && client.userId === userId) {
        this.send(client.ws, message);
      }
    });
  }

  sendToRole(role: string, message: WSMessage): void {
    this.clients.forEach((client) => {
      if (client.authenticated && client.role === role) {
        this.send(client.ws, message);
      }
    });
  }

  getClientsCount(): number {
    return this.clients.size;
  }

  getAuthenticatedCount(): number {
    let count = 0;
    this.clients.forEach((client) => {
      if (client.authenticated) count++;
    });
    return count;
  }

  shutdown(): void {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    this.clients.forEach((client) => {
      client.ws.close();
    });
    this.clients.clear();
    if (this.wss) {
      this.wss.close();
    }
  }
}

export const wsManager = new WebSocketManager();

export function emitNewMessage(message: any, tenantId?: number | null): void {
  wsEvents.emit("message:new", { ...message, tenantId });
}

export function emitMessageStatus(messageId: string, status: string, tenantId?: number | null): void {
  wsEvents.emit("message:status", { messageId, status, tenantId });
}

export function emitWhatsAppStatus(status: any): void {
  wsEvents.emit("whatsapp:status", status);
}

export function emitNotification(
  title: string,
  message: string,
  type: "info" | "success" | "warning" | "error" = "info",
): void {
  wsEvents.emit("system:notification", { title, message, type });
}

export function emitStatsUpdate(stats: any): void {
  wsEvents.emit("stats:update", stats);
}

export function emitDataChanged(
  entity: string,
  action: "created" | "updated" | "deleted" = "updated",
): void {
  wsEvents.emit("data:changed", { entity, action, timestamp: Date.now() });
}
