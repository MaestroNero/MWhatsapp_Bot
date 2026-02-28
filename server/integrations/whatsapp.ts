/**
 * WhatsApp Integration using whatsapp-web.js
 * Provides real WhatsApp connection with QR code authentication
 */

import { EventEmitter } from "events";

// Types for WhatsApp integration
export interface WhatsAppMessage {
  id: string;
  from: string;
  to: string;
  body: string;
  timestamp: number;
  isGroup: boolean;
  groupId?: string;
  groupName?: string;
  senderName?: string;
  hasMedia: boolean;
  mediaType?: string;
  mediaUrl?: string;
}

export interface WhatsAppStatus {
  isReady: boolean;
  isAuthenticated: boolean;
  qrCode: string | null;
  phoneNumber: string | null;
  lastActivity: Date | null;
  connectionState: "disconnected" | "connecting" | "connected" | "authenticated";
}

export interface SendMessageOptions {
  to: string;
  message: string;
  mediaUrl?: string;
  mediaType?: "image" | "document" | "audio" | "video";
  caption?: string;
}

class WhatsAppService extends EventEmitter {
  private client: any = null;
  private status: WhatsAppStatus = {
    isReady: false,
    isAuthenticated: false,
    qrCode: null,
    phoneNumber: null,
    lastActivity: null,
    connectionState: "disconnected",
  };
  private sessionPath: string;
  private messageHandler: ((msg: WhatsAppMessage) => void) | null = null;

  constructor() {
    super();
    this.sessionPath = process.env.WHATSAPP_SESSION_PATH || "./data/whatsapp-sessions";
  }

  /**
   * Initialize WhatsApp client
   */
  async initialize(): Promise<void> {
    try {
      // Dynamic import to handle module resolution
      const { Client, LocalAuth } = await import("whatsapp-web.js");
      const qrcode = await import("qrcode");

      this.status.connectionState = "connecting";
      this.emit("status", this.status);

      // Auto-detect Chromium path on Linux
      const chromePaths = [
        process.env.PUPPETEER_EXECUTABLE_PATH,
        "/usr/bin/chromium-browser",
        "/usr/bin/chromium",
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
        "/snap/bin/chromium",
      ];
      
      let executablePath: string | undefined;
      const fs = await import("fs");
      for (const p of chromePaths) {
        if (p && fs.existsSync(p)) {
          executablePath = p;
          break;
        }
      }

      this.client = new Client({
        authStrategy: new LocalAuth({
          dataPath: this.sessionPath,
        }),
        puppeteer: {
          headless: true,
          args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
            "--disable-accelerated-2d-canvas",
            "--no-first-run",
            "--no-zygote",
            "--disable-gpu",
          ],
          executablePath,
        },
      });

      // QR Code event
      this.client.on("qr", async (qr: string) => {
        console.log("[WhatsApp] QR Code received");
        this.status.qrCode = await qrcode.toDataURL(qr);
        this.status.connectionState = "connecting";
        this.emit("qr", this.status.qrCode);
        this.emit("status", this.status);
      });

      // Ready event
      this.client.on("ready", async () => {
        console.log("[WhatsApp] Client is ready!");
        this.status.isReady = true;
        this.status.isAuthenticated = true;
        this.status.qrCode = null;
        this.status.connectionState = "connected";
        this.status.lastActivity = new Date();

        // Get phone number
        const info = this.client.info;
        if (info) {
          this.status.phoneNumber = info.wid?.user || null;
        }

        this.emit("ready");
        this.emit("status", this.status);
      });

      // Authenticated event
      this.client.on("authenticated", () => {
        console.log("[WhatsApp] Authenticated");
        this.status.isAuthenticated = true;
        this.status.connectionState = "authenticated";
        this.emit("authenticated");
        this.emit("status", this.status);
      });

      // Authentication failure
      this.client.on("auth_failure", (msg: string) => {
        console.error("[WhatsApp] Authentication failed:", msg);
        this.status.isAuthenticated = false;
        this.status.connectionState = "disconnected";
        this.emit("auth_failure", msg);
        this.emit("status", this.status);
      });

      // Disconnected event
      this.client.on("disconnected", (reason: string) => {
        console.log("[WhatsApp] Disconnected:", reason);
        this.status.isReady = false;
        this.status.isAuthenticated = false;
        this.status.connectionState = "disconnected";
        this.emit("disconnected", reason);
        this.emit("status", this.status);
      });

      // Message event
      this.client.on("message", async (msg: any) => {
        try {
          const chat = await msg.getChat();
          const contact = await msg.getContact();

          const whatsappMsg: WhatsAppMessage = {
            id: msg.id._serialized,
            from: msg.from,
            to: msg.to,
            body: msg.body,
            timestamp: msg.timestamp * 1000,
            isGroup: chat.isGroup,
            groupId: chat.isGroup ? chat.id._serialized : undefined,
            groupName: chat.isGroup ? chat.name : undefined,
            senderName: contact.pushname || contact.name || msg.from,
            hasMedia: msg.hasMedia,
            mediaType: msg.type !== "chat" ? msg.type : undefined,
          };

          this.status.lastActivity = new Date();
          this.emit("message", whatsappMsg);

          if (this.messageHandler) {
            this.messageHandler(whatsappMsg);
          }
        } catch (error) {
          console.error("[WhatsApp] Error processing message:", error);
        }
      });

      // Initialize client
      await this.client.initialize();
    } catch (error) {
      console.error("[WhatsApp] Initialization error:", error);
      this.status.connectionState = "disconnected";
      this.emit("error", error);
      throw error;
    }
  }

  /**
   * Send a message
   */
  async sendMessage(options: SendMessageOptions): Promise<boolean> {
    if (!this.client || !this.status.isReady) {
      throw new Error("WhatsApp client is not ready");
    }

    try {
      const chatId = options.to.includes("@") ? options.to : `${options.to}@c.us`;

      if (options.mediaUrl) {
        const { MessageMedia } = await import("whatsapp-web.js");
        const media = await MessageMedia.fromUrl(options.mediaUrl);
        await this.client.sendMessage(chatId, media, {
          caption: options.caption || options.message,
        });
      } else {
        await this.client.sendMessage(chatId, options.message);
      }

      this.status.lastActivity = new Date();
      return true;
    } catch (error) {
      console.error("[WhatsApp] Send message error:", error);
      throw error;
    }
  }

  /**
   * Send message to group
   */
  async sendGroupMessage(groupId: string, message: string): Promise<boolean> {
    if (!this.client || !this.status.isReady) {
      throw new Error("WhatsApp client is not ready");
    }

    try {
      const chatId = groupId.includes("@") ? groupId : `${groupId}@g.us`;
      await this.client.sendMessage(chatId, message);
      return true;
    } catch (error) {
      console.error("[WhatsApp] Send group message error:", error);
      throw error;
    }
  }

  /**
   * Get all chats
   */
  async getChats(): Promise<any[]> {
    if (!this.client || !this.status.isReady) {
      return [];
    }

    try {
      return await this.client.getChats();
    } catch (error) {
      console.error("[WhatsApp] Get chats error:", error);
      return [];
    }
  }

  /**
   * Get all groups
   */
  async getGroups(): Promise<any[]> {
    const chats = await this.getChats();
    return chats.filter((chat) => chat.isGroup);
  }

  /**
   * Logout and clear session
   */
  async logout(): Promise<void> {
    if (this.client) {
      try {
        await this.client.logout();
      } catch (error) {
        console.error("[WhatsApp] Logout error:", error);
      }
    }

    this.status = {
      isReady: false,
      isAuthenticated: false,
      qrCode: null,
      phoneNumber: null,
      lastActivity: null,
      connectionState: "disconnected",
    };

    this.emit("status", this.status);
  }

  /**
   * Restart client
   */
  async restart(): Promise<void> {
    await this.logout();
    await this.initialize();
  }

  /**
   * Get current status
   */
  getStatus(): WhatsAppStatus {
    return { ...this.status };
  }

  /**
   * Set message handler
   */
  onMessage(handler: (msg: WhatsAppMessage) => void): void {
    this.messageHandler = handler;
  }

  /**
   * Check if client is ready
   */
  isReady(): boolean {
    return this.status.isReady;
  }
}

// Singleton instance
export const whatsappService = new WhatsAppService();
export default whatsappService;
