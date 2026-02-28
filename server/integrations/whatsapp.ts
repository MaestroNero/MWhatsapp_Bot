/**
 * WhatsApp Integration using whatsapp-web.js
 * Provides real WhatsApp connection with QR code authentication
 */

import { EventEmitter } from "events";

// Pre-load qrcode library at module level for faster QR generation
let qrcodeLib: any = null;
import("qrcode").then(mod => {
  qrcodeLib = mod.default || mod;
  console.log("[WhatsApp] QR code library pre-loaded");
}).catch(() => {});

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
  private isInitializing: boolean = false;
  private prewarmed: boolean = false;
  private healthCheckInterval: ReturnType<typeof setInterval> | null = null;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 3;

  constructor() {
    super();
    this.sessionPath = process.env.WHATSAPP_SESSION_PATH || "./data/whatsapp-sessions";
  }

  /**
   * Pre-warm the browser on server startup
   * This significantly reduces QR code wait time
   */
  async prewarm(): Promise<void> {
    if (this.prewarmed || this.isInitializing || this.status.isReady) {
      return;
    }
    
    console.log("[WhatsApp] Pre-warming browser for faster QR code...");
    this.prewarmed = true;
    
    // Auto-start initialization in background
    this.initialize().catch((err) => {
      console.error("[WhatsApp] Pre-warm error:", err.message);
      this.prewarmed = false;
    });
  }

  /**
   * Initialize WhatsApp client
   */
  async initialize(): Promise<void> {
    if (this.isInitializing) {
      console.log("[WhatsApp] Already initializing, skipping...");
      return;
    }
    
    this.isInitializing = true;
    
    try {
      // Clean up any stale lock files from previous runs
      const fs = await import("fs");
      const path = await import("path");
      const lockFile = path.join(this.sessionPath, "session", "SingletonLock");
      if (fs.existsSync(lockFile)) {
        try {
          fs.unlinkSync(lockFile);
          console.log("[WhatsApp] Cleaned up stale lock file");
        } catch (e) {
          // Ignore if file is in use
        }
      }
      
      // Dynamic import to handle module resolution
      const wwjs = await import("whatsapp-web.js");
      const Client = wwjs.Client || (wwjs as any).default?.Client;
      const LocalAuth = wwjs.LocalAuth || (wwjs as any).default?.LocalAuth;
      
      if (!Client || !LocalAuth) {
        throw new Error("Failed to import whatsapp-web.js: Client or LocalAuth not found");
      }
      
      // qrcode already pre-loaded at module level
      if (!qrcodeLib) {
        const qrmod = await import("qrcode");
        qrcodeLib = qrmod.default || qrmod;
      }

      this.status.connectionState = "connecting";
      this.emit("status", this.status);

      // Auto-detect Chromium path on Linux
      const chromePaths = [
        process.env.PUPPETEER_EXECUTABLE_PATH,
        "/usr/bin/chromium",
        "/usr/bin/chromium-browser",
        "/usr/bin/google-chrome",
        "/usr/bin/google-chrome-stable",
        "/snap/bin/chromium",
      ];
      
      let executablePath: string | undefined;
      for (const p of chromePaths) {
        if (p && fs.existsSync(p)) {
          executablePath = p;
          console.log(`[WhatsApp] Using browser: ${p}`);
          break;
        }
      }
      
      if (!executablePath) {
        throw new Error("Chromium/Chrome not found. Please install chromium: sudo apt install chromium");
      }

      this.client = new Client({
        authStrategy: new LocalAuth({
          dataPath: this.sessionPath,
        }),
        webVersion: "2.3000.1034252788",
        webVersionCache: {
          type: "local",
          path: "./.wwebjs_cache",
        },
        puppeteer: {
          headless: true,
          executablePath,
          timeout: 60000,
          args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
            "--disable-accelerated-2d-canvas",
            "--no-first-run",
            "--no-zygote",
            "--single-process",
            "--disable-gpu",
            "--disable-extensions",
            "--disable-default-apps",
            "--disable-background-networking",
            "--disable-background-timer-throttling",
            "--disable-backgrounding-occluded-windows",
            "--disable-renderer-backgrounding",
            "--disable-sync",
            "--disable-translate",
            "--disable-features=TranslateUI,site-per-process",
            "--disable-ipc-flooding-protection",
            "--no-default-browser-check",
            "--password-store=basic",
            "--use-mock-keychain",
            "--metrics-recording-only",
            "--safebrowsing-disable-auto-update",
            "--disable-component-update",
            "--mute-audio",
            "--disable-software-rasterizer",
            "--disable-hang-monitor",
            "--disable-prompt-on-repost",
            "--disable-domain-reliability",
            "--disable-client-side-phishing-detection",
            "--disable-web-security",
            "--disable-features=IsolateOrigins",
            "--disable-site-isolation-trials",
            "--js-flags=--max-old-space-size=128",
          ],
        },
      });
      
      console.log("[WhatsApp] Browser configuration ready, starting...");

      // QR Code event
      this.client.on("qr", async (qr: string) => {
        try {
          console.log("[WhatsApp] QR Code received, generating image...");
          
          // Ensure qrcode library is loaded
          if (!qrcodeLib) {
            try {
              const qrmod = await import("qrcode");
              qrcodeLib = qrmod.default || qrmod;
            } catch (e) {
              console.error("[WhatsApp] Failed to load qrcode library:", e);
            }
          }
          
          if (qrcodeLib && typeof qrcodeLib.toDataURL === "function") {
            this.status.qrCode = await qrcodeLib.toDataURL(qr, { margin: 1, width: 280 });
          } else {
            // Fallback: store raw QR string (client can use a QR renderer)
            console.warn("[WhatsApp] qrcode library unavailable, storing raw QR string");
            this.status.qrCode = qr;
          }
          
          this.status.connectionState = "connecting";
          console.log("[WhatsApp] QR code ready, emitting to clients");
          this.emit("qr", this.status.qrCode);
          this.emit("status", this.status);
        } catch (err) {
          console.error("[WhatsApp] Error generating QR code image:", err);
          // Even on error, try to store the raw QR string
          this.status.qrCode = qr;
          this.status.connectionState = "connecting";
          this.emit("qr", this.status.qrCode);
          this.emit("status", this.status);
        }
      });

      // Ready event
      this.client.on("ready", async () => {
        console.log("========== WHATSAPP READY EVENT FIRED ==========");
        console.log("[WhatsApp] ✅ Client is ready!");
        this.status.isReady = true;
        this.status.isAuthenticated = true;
        this.status.qrCode = null;
        this.status.connectionState = "connected";
        this.status.lastActivity = new Date();
        this.reconnectAttempts = 0;

        // Get phone number
        const info = this.client.info;
        if (info) {
          this.status.phoneNumber = info.wid?.user || null;
        }

        // Start health check heartbeat
        console.log("========== CALLING startHealthCheck() ==========");
        this.startHealthCheck();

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
        console.log("[WhatsApp] ⚠️ Disconnected:", reason);
        this.stopHealthCheck();
        this.status.isReady = false;
        this.status.isAuthenticated = false;
        this.status.qrCode = null;
        this.status.phoneNumber = null;
        this.status.connectionState = "disconnected";
        this.isInitializing = false;
        this.prewarmed = false;
        this.emit("disconnected", reason);
        this.emit("status", this.status);
        
        // Destroy client so a fresh connect creates new QR
        if (this.client) {
          try {
            this.client.destroy().catch(() => {});
          } catch (e) {}
          this.client = null;
        }
        
        console.log("[WhatsApp] Client destroyed. Ready for new connection/QR.");
      });

      // State change event - detects auth failures, phone disconnects, etc.
      this.client.on("change_state", (state: string) => {
        console.log("[WhatsApp] State changed:", state);
        if (state === "CONFLICT" || state === "UNLAUNCHED" || state === "UNPAIRED" || state === "UNPAIRED_IDLE") {
          console.log("[WhatsApp] ⚠️ Connection lost (state:", state, ") — marking disconnected");
          this.stopHealthCheck();
          this.status.isReady = false;
          this.status.isAuthenticated = false;
          this.status.qrCode = null;
          this.status.phoneNumber = null;
          this.status.connectionState = "disconnected";
          this.isInitializing = false;
          this.prewarmed = false;
          this.emit("disconnected", `state_change:${state}`);
          this.emit("status", this.status);
        }
      });

      // change_battery event also helps detect phone going offline
      this.client.on("change_battery", (info: any) => {
        // Just log, as this confirms connection is alive
        if (info && typeof info.battery !== 'undefined') {
          console.log(`[WhatsApp] 🔋 Battery: ${info.battery}% (plugged: ${info.plugged})`);
        }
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
      console.log("[WhatsApp] Initializing client (this may take 20-40 seconds)...");
      await this.client.initialize();
      console.log("[WhatsApp] Client initialized successfully");
      this.isInitializing = false;
    } catch (error) {
      console.error("[WhatsApp] Initialization error:", error);
      this.status.connectionState = "disconnected";
      this.isInitializing = false;
      this.prewarmed = false;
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
    this.stopHealthCheck();
    
    if (this.client) {
      try {
        await this.client.logout();
      } catch (error) {
        console.error("[WhatsApp] Logout error:", error);
      }
      try {
        await this.client.destroy();
      } catch (error) {
        // Ignore destroy errors
      }
      this.client = null;
    }

    this.isInitializing = false;
    this.prewarmed = false;
    this.reconnectAttempts = 0;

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
   * Refresh QR code — destroys current client and re-initializes
   * without clearing saved session data. Generates a brand-new QR code.
   */
  async refreshQR(): Promise<void> {
    console.log("[WhatsApp] Refreshing QR code...");
    this.stopHealthCheck();

    // Destroy client without formal logout (might not be authenticated yet)
    if (this.client) {
      try {
        await this.client.destroy();
      } catch (e) {
        // Ignore destroy errors
      }
      this.client = null;
    }

    this.isInitializing = false;
    this.prewarmed = false;
    this.reconnectAttempts = 0;

    this.status = {
      isReady: false,
      isAuthenticated: false,
      qrCode: null,
      phoneNumber: null,
      lastActivity: null,
      connectionState: "connecting",
    };

    this.emit("status", this.status);

    // Re-initialize to get a fresh QR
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

  /**
   * Start periodic health check (every 15 seconds)
   * Pings WhatsApp to verify connection is actually alive
   */
  private startHealthCheck(): void {
    this.stopHealthCheck();
    console.log("========== startHealthCheck() ENTERED ==========");
    console.log("[WhatsApp] 💓 Starting health check heartbeat (every 15s)");
    
    this.healthCheckInterval = setInterval(async () => {
      console.log("[WhatsApp] 💓 Health check tick — isReady:", this.status.isReady, "client:", !!this.client);
      if (!this.client || !this.status.isReady) {
        console.log("[WhatsApp] Health check: client not ready, stopping heartbeat");
        this.stopHealthCheck();
        return;
      }
      
      try {
        // Try to get the WhatsApp connection state from the browser
        const state = await this.client.getState();
        console.log("[WhatsApp] 💓 Health check state:", JSON.stringify(state));
        
        if (!state || state === "CONFLICT" || state === "UNLAUNCHED" || state === "UNPAIRED" || state === "UNPAIRED_IDLE") {
          console.log(`[WhatsApp] ❌ Health check FAILED — state: ${state}`);
          this.stopHealthCheck();
          this.status.isReady = false;
          this.status.isAuthenticated = false;
          this.status.qrCode = null;
          this.status.phoneNumber = null;
          this.status.connectionState = "disconnected";
          this.isInitializing = false;
          this.prewarmed = false;
          this.emit("disconnected", `healthcheck:${state}`);
          this.emit("status", this.status);
          
          // Destroy stale client 
          try {
            await this.client.destroy().catch(() => {});
          } catch (e) {}
          this.client = null;
          console.log("[WhatsApp] Client destroyed after failed health check");
        } else {
          // Connection is alive
          this.status.lastActivity = new Date();
        }
      } catch (err: any) {
        console.error(`[WhatsApp] ❌ Health check ERROR:`, err.message);
        // If getState() throws, the connection is dead
        this.stopHealthCheck();
        this.status.isReady = false;
        this.status.isAuthenticated = false;
        this.status.qrCode = null;
        this.status.phoneNumber = null;
        this.status.connectionState = "disconnected";
        this.isInitializing = false;
        this.prewarmed = false;
        this.emit("disconnected", `healthcheck_error:${err.message}`);
        this.emit("status", this.status);
        
        try {
          await this.client?.destroy().catch(() => {});
        } catch (e) {}
        this.client = null;
      }
    }, 15000);
  }

  /**
   * Stop health check heartbeat
   */
  private stopHealthCheck(): void {
    if (this.healthCheckInterval) {
      clearInterval(this.healthCheckInterval);
      this.healthCheckInterval = null;
      console.log("[WhatsApp] 💓 Health check stopped");
    }
  }
}

// Singleton instance
export const whatsappService = new WhatsAppService();
export default whatsappService;
