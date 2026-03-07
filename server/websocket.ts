/**
 * WebSocket Server for Real-time Notifications
 * Handles live updates for messages, notifications, and system events
 */

import { WebSocketServer, WebSocket } from "ws";
import { Server } from "http";
import { EventEmitter } from "events";

// Global event emitter for internal communication
export const wsEvents = new EventEmitter();

interface WSClient {
  ws: WebSocket;
  userId?: number;
  username?: string;
  role?: string;
  isAlive: boolean;
  subscribedChannels: Set<string>;
}

interface WSMessage {
  type: string;
  channel?: string;
  data?: any;
  timestamp?: number;
}

class WebSocketManager {
  private wss: WebSocketServer | null = null;
  private clients: Map<string, WSClient> = new Map();
  private heartbeatInterval: NodeJS.Timeout | null = null;

  /**
   * Initialize WebSocket server
   */
  initialize(server: Server): void {
    this.wss = new WebSocketServer({ server, path: "/ws" });

    this.wss.on("connection", (ws: WebSocket, req) => {
      const clientId = this.generateClientId();
      const client: WSClient = {
        ws,
        isAlive: true,
        subscribedChannels: new Set(["global"]),
      };

      this.clients.set(clientId, client);
      console.log(`[WebSocket] Client connected: ${clientId}`);

      // Send welcome message
      this.send(ws, {
        type: "connected",
        data: { clientId, message: "مرحباً بك في نظام الإشعارات الفوري" },
      });

      // Handle incoming messages
      ws.on("message", (data) => {
        try {
          const message: WSMessage = JSON.parse(data.toString());
          this.handleMessage(clientId, message);
        } catch (error) {
          console.error("[WebSocket] Invalid message:", error);
        }
      });

      // Handle pong for heartbeat
      ws.on("pong", () => {
        client.isAlive = true;
      });

      // Handle close
      ws.on("close", () => {
        this.clients.delete(clientId);
        console.log(`[WebSocket] Client disconnected: ${clientId}`);
      });

      // Handle errors
      ws.on("error", (error) => {
        console.error(`[WebSocket] Error for ${clientId}:`, error);
        this.clients.delete(clientId);
      });
    });

    // Start heartbeat interval
    this.startHeartbeat();

    // Listen for internal events
    this.setupEventListeners();

    console.log("[WebSocket] Server initialized");
  }

  /**
   * Generate unique client ID
   */
  private generateClientId(): string {
    return `client_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
  }

  /**
   * Send message to a client
   */
  private send(ws: WebSocket, message: WSMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ ...message, timestamp: Date.now() }));
    }
  }

  /**
   * Handle incoming messages from clients
   */
  private handleMessage(clientId: string, message: WSMessage): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    switch (message.type) {
      case "auth":
        // Authenticate client
        client.userId = message.data?.userId;
        client.username = message.data?.username;
        client.role = message.data?.role;
        this.send(client.ws, { type: "auth_success", data: { authenticated: true } });
        break;

      case "subscribe":
        // Subscribe to a channel
        if (message.channel) {
          client.subscribedChannels.add(message.channel);
          this.send(client.ws, { type: "subscribed", data: { channel: message.channel } });
        }
        break;

      case "unsubscribe":
        // Unsubscribe from a channel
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

  /**
   * Start heartbeat to detect dead connections
   */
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

  /**
   * Setup event listeners for internal events
   */
  private setupEventListeners(): void {
    // New message received
    wsEvents.on("message:new", (data) => {
      this.broadcast("messages", {
        type: "message:new",
        data,
      });
    });

    // Message status updated
    wsEvents.on("message:status", (data) => {
      this.broadcast("messages", {
        type: "message:status",
        data,
      });
    });

    // New violation detected
    wsEvents.on("violation:new", (data) => {
      this.broadcast("security", {
        type: "violation:new",
        data,
      });
    });

    // WhatsApp status change
    wsEvents.on("whatsapp:status", (data) => {
      this.broadcast("integrations", {
        type: "whatsapp:status",
        data,
      });
    });

    // Telegram notification
    wsEvents.on("telegram:notification", (data) => {
      this.broadcast("integrations", {
        type: "telegram:notification",
        data,
      });
    });

    // System notification
    wsEvents.on("system:notification", (data) => {
      this.broadcast("global", {
        type: "notification",
        data,
      });
    });

    // Stats update
    wsEvents.on("stats:update", (data) => {
      this.broadcast("global", {
        type: "stats:update",
        data,
      });
    });

    // Broadcast progress
    wsEvents.on("broadcast:progress", (data) => {
      this.broadcast("global", {
        type: "broadcast:progress",
        data,
      });
    });

    // Generic data change event (contacts, rules, templates, settings, etc.)
    wsEvents.on("data:changed", (data) => {
      this.broadcast("global", {
        type: "data:changed",
        data,
      });
    });
  }

  /**
   * Broadcast message to all clients in a channel
   */
  broadcast(channel: string, message: WSMessage): void {
    this.clients.forEach((client) => {
      if (client.subscribedChannels.has(channel) || client.subscribedChannels.has("global")) {
        this.send(client.ws, message);
      }
    });
  }

  /**
   * Send message to a specific user
   */
  sendToUser(userId: number, message: WSMessage): void {
    this.clients.forEach((client) => {
      if (client.userId === userId) {
        this.send(client.ws, message);
      }
    });
  }

  /**
   * Send message to users with specific role
   */
  sendToRole(role: string, message: WSMessage): void {
    this.clients.forEach((client) => {
      if (client.role === role) {
        this.send(client.ws, message);
      }
    });
  }

  /**
   * Get connected clients count
   */
  getClientsCount(): number {
    return this.clients.size;
  }

  /**
   * Get authenticated users count
   */
  getAuthenticatedCount(): number {
    let count = 0;
    this.clients.forEach((client) => {
      if (client.userId) count++;
    });
    return count;
  }

  /**
   * Shutdown WebSocket server
   */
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

// Export singleton instance
export const wsManager = new WebSocketManager();

// Helper functions for emitting events
export function emitNewMessage(message: any): void {
  wsEvents.emit("message:new", message);
}

export function emitMessageStatus(messageId: string, status: string): void {
  wsEvents.emit("message:status", { messageId, status });
}

export function emitViolation(violation: any): void {
  wsEvents.emit("violation:new", violation);
}

export function emitWhatsAppStatus(status: any): void {
  wsEvents.emit("whatsapp:status", status);
}

export function emitNotification(title: string, message: string, type: "info" | "success" | "warning" | "error" = "info"): void {
  wsEvents.emit("system:notification", { title, message, type });
}

export function emitStatsUpdate(stats: any): void {
  wsEvents.emit("stats:update", stats);
}

export function emitDataChanged(entity: string, action: "created" | "updated" | "deleted" = "updated"): void {
  wsEvents.emit("data:changed", { entity, action, timestamp: Date.now() });
}
