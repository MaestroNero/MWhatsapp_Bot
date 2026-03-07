/**
 * WhatsApp Integration using whatsapp-web.js
 * Provides real WhatsApp connection with QR code authentication
 */

import { EventEmitter } from "events";
import * as fs from "fs";
import * as path from "path";

// Ensure media directory exists
const MEDIA_DIR = path.resolve("./data/media");
if (!fs.existsSync(MEDIA_DIR)) {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
}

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
  mediaFilename?: string;
  mediaMimetype?: string;
  mediaPath?: string;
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
  mediaBase64?: string;
  mediaMimetype?: string;
  mediaFilename?: string;
  mediaType?: string;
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
  private cacheCleanupInterval: ReturnType<typeof setInterval> | null = null;
  private reconnectAttempts: number = 0;
  private maxReconnectAttempts: number = 3;
  private unblockTimers: Map<string, ReturnType<typeof setTimeout>> = new Map();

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
      const sessionDir = path.join(this.sessionPath, "session");
      const lockFiles = ["SingletonLock", "SingletonSocket", "SingletonCookie"];
      
      for (const lockName of lockFiles) {
        const lockFile = path.join(sessionDir, lockName);
        if (fs.existsSync(lockFile)) {
          try {
            fs.unlinkSync(lockFile);
            console.log(`[WhatsApp] Cleaned up stale ${lockName}`);
          } catch (e) {
            // Ignore if file is in use
          }
        }
      }
      
      // Kill any zombie Chromium processes using our session directory
      try {
        const { execSync } = await import("child_process");
        execSync(`pkill -f "chromium.*whatsapp-sessions" 2>/dev/null || true`, { timeout: 5000 });
        // Small delay to let processes terminate
        await new Promise(resolve => setTimeout(resolve, 500));
        console.log("[WhatsApp] Cleaned up zombie browser processes");
      } catch (e) {
        // Ignore - no zombie processes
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
        puppeteer: {
          headless: true,
          executablePath,
          timeout: 180000,
          protocolTimeout: 180000,
          args: [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
            "--disable-accelerated-2d-canvas",
            "--no-first-run",
            "--disable-gpu",
            "--disable-extensions",
            "--disable-default-apps",
            "--disable-background-networking",
            "--disable-sync",
            "--disable-translate",
            "--disable-features=TranslateUI,site-per-process",
            "--no-default-browser-check",
            "--password-store=basic",
            "--use-mock-keychain",
            "--metrics-recording-only",
            "--safebrowsing-disable-auto-update",
            "--disable-component-update",
            "--mute-audio",
            "--disable-hang-monitor",
            "--disable-domain-reliability",
            "--disable-client-side-phishing-detection",
            "--js-flags=--max-old-space-size=512",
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
        this.startHealthCheck();

        // Clean up browser caches after successful connection
        this.cleanBrowserCaches().catch(e => console.error("[WhatsApp] Cache cleanup error:", e.message));

        // Schedule periodic cache cleanup every 6 hours
        this.startCacheCleanup();

        this.emit("ready");
        this.emit("status", this.status);

        // Auto-sync existing chats so conversations appear immediately (like WhatsApp Web)
        setTimeout(() => {
          this.syncChatsToDb(80).catch(e =>
            console.error("[WhatsApp] Auto sync error:", e.message)
          );
        }, 2000); // Wait 2s for WA to fully load chat list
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
        this.stopCacheCleanup();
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
          this.stopCacheCleanup();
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

      // Track processed message IDs to avoid duplicates from both events
      const processedMessages = new Set<string>();

      // Core message processing function (shared by both event listeners)
      const handleIncomingMessage = async (msg: any, eventSource: string) => {
        try {
          const msgId = msg.id?._serialized || msg.id?.id || String(msg.id);
          
          // Dedup — skip if already processed by the other event
          if (processedMessages.has(msgId)) return;
          processedMessages.add(msgId);
          // Keep set from growing forever (clean old entries)
          if (processedMessages.size > 500) {
            const arr = Array.from(processedMessages);
            arr.splice(0, 250).forEach(id => processedMessages.delete(id));
          }

          console.log(`[WhatsApp] 🔔 RAW ${eventSource}: from=${msg.from} fromMe=${msg.fromMe} type=${msg.type} body="${(msg.body || "").substring(0, 40)}"`);

          // Skip WhatsApp Status/Story updates — they come from "status@broadcast"
          if (msg.from === "status@broadcast" || msg.id?.remote === "status@broadcast") {
            return;
          }
          // Skip own outgoing messages (we only want incoming)
          if (msg.fromMe) {
            return;
          }

          // Resolve the real phone number and chat info
          const chat = await msg.getChat();
          const contact = await msg.getContact();
          
          // For @lid (Linked Identity) messages, resolve the real phone from chat/contact
          let resolvedFrom = msg.from;
          if (msg.from?.includes("@lid")) {
            // Try to get real phone from: chat ID → contact number → author field
            const chatId = chat.id?._serialized || chat.id?.user;
            if (chatId && chatId.includes("@c.us")) {
              resolvedFrom = chatId; // chat ID has real phone (e.g. 967774343672@c.us)
            } else if (contact?.number) {
              resolvedFrom = `${contact.number}@c.us`;
            } else if (contact?.id?.user) {
              resolvedFrom = `${contact.id.user}@c.us`;
            } else {
              // Last resort — use the LID number itself
              console.log(`[WhatsApp] ⚠️ Could not resolve @lid phone for ${msg.from}, using chat id: ${chatId}`);
              resolvedFrom = chatId || msg.from;
            }
            console.log(`[WhatsApp] 🔄 Resolved @lid: ${msg.from} → ${resolvedFrom}`);
          }

          const whatsappMsg: WhatsAppMessage = {
            id: msg.id._serialized,
            from: resolvedFrom,
            to: msg.to,
            body: msg.body,
            timestamp: msg.timestamp * 1000,
            isGroup: chat.isGroup,
            groupId: chat.isGroup ? chat.id._serialized : undefined,
            groupName: chat.isGroup ? chat.name : undefined,
            senderName: contact.pushname || contact.name || resolvedFrom,
            hasMedia: msg.hasMedia,
            mediaType: msg.type !== "chat" ? msg.type : undefined,
          };

          // Download media if present
          if (msg.hasMedia) {
            try {
              const media = await msg.downloadMedia();
              if (media && media.data) {
                const ext = (media.mimetype || "application/octet-stream").split("/")[1]?.split(";")[0] || "bin";
                const filename = `${Date.now()}_${msg.id._serialized.replace(/[^a-zA-Z0-9]/g, "_")}.${ext}`;
                const filepath = path.join(MEDIA_DIR, filename);
                
                // Save media to disk
                fs.writeFileSync(filepath, Buffer.from(media.data, "base64"));
                
                whatsappMsg.mediaFilename = media.filename || filename;
                whatsappMsg.mediaMimetype = media.mimetype;
                whatsappMsg.mediaPath = filename; // relative to MEDIA_DIR
                whatsappMsg.mediaUrl = `/api/media/${filename}`;
                
                console.log(`[WhatsApp] 📎 Media saved: ${filename} (${media.mimetype}, ${(Buffer.from(media.data, "base64").length / 1024).toFixed(1)} KB)`);
              }
            } catch (mediaErr) {
              console.error(`[WhatsApp] ⚠️ Failed to download media:`, (mediaErr as Error).message);
            }
          }

          this.status.lastActivity = new Date();
          this.emit("message", whatsappMsg);

          if (this.messageHandler) {
            this.messageHandler(whatsappMsg);
          }
        } catch (error) {
          console.error(`[WhatsApp] Error processing message (${eventSource}):`, error);
        }
      };

      // Listen on BOTH events for maximum reliability
      // "message" — fires for incoming messages only (most reliable for private DMs)
      this.client.on("message", (msg: any) => handleIncomingMessage(msg, "message"));
      // "message_create" — fires for all messages (backup, catches group messages better)
      this.client.on("message_create", (msg: any) => handleIncomingMessage(msg, "message_create"));

      // Initialize client
      console.log("[WhatsApp] Initializing client (may take 30-90 seconds without --single-process)...");
      await this.client.initialize();
      console.log("[WhatsApp] ✅ Client initialized successfully");
      this.isInitializing = false;
    } catch (error: any) {
      console.error("[WhatsApp] ❌ Initialization error:", error?.message || error);
      this.status.connectionState = "disconnected";
      this.isInitializing = false;
      this.prewarmed = false;
      
      // Try to clean up the browser on failure
      try {
        if (this.client) {
          await this.client.destroy().catch(() => {});
          this.client = null;
        }
      } catch (e) {}
      
      // Kill any leftover chromium processes
      try {
        const { execSync } = await import("child_process");
        execSync(`pkill -f "chromium.*whatsapp-sessions" 2>/dev/null || true`, { timeout: 5000 });
      } catch (e) {}
      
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

    // Block sending to status@broadcast — this would create a WhatsApp Status/Story instead of a DM
    if (options.to === "status@broadcast" || options.to?.includes("broadcast")) {
      console.warn("[WhatsApp] ⛔ Blocked send to status@broadcast — would create a Status/Story");
      throw new Error("Cannot send to status@broadcast");
    }

    try {
      const chatId = options.to.includes("@") ? options.to : `${options.to}@c.us`;
      console.log(`[WhatsApp] sendMessage: chatId=${chatId}, hasBase64=${!!options.mediaBase64}, hasMimetype=${!!options.mediaMimetype}, hasMediaUrl=${!!options.mediaUrl}, messageLen=${options.message?.length || 0}`);

      if (options.mediaBase64 && options.mediaMimetype) {
        // Send from base64 data (uploaded file)
        const wwjs = await import("whatsapp-web.js");
        const MessageMedia = wwjs.MessageMedia || (wwjs as any).default?.MessageMedia;
        // Validate base64 data
        if (options.mediaBase64.length < 10) {
          throw new Error("بيانات الملف فارغة أو تالفة");
        }
        console.log(`[WhatsApp] Creating MessageMedia: mimetype=${options.mediaMimetype}, base64len=${options.mediaBase64.length}, filename=${options.mediaFilename}`);
        const media = new MessageMedia(
          options.mediaMimetype,
          options.mediaBase64,
          options.mediaFilename || undefined
        );
        await this.client.sendMessage(chatId, media, {
          caption: options.caption || options.message || undefined,
        });
        console.log(`[WhatsApp] 📎 Sent media (${options.mediaMimetype}) to ${chatId}`);
      } else if (options.mediaUrl) {
        const wwjs2 = await import("whatsapp-web.js");
        const MessageMedia = wwjs2.MessageMedia || (wwjs2 as any).default?.MessageMedia;
        // Check if it's a local file path
        if (options.mediaUrl.startsWith("/api/media/") || options.mediaUrl.startsWith("./") || options.mediaUrl.startsWith("/")) {
          const filePath = options.mediaUrl.startsWith("/api/media/")
            ? path.join(MEDIA_DIR, options.mediaUrl.replace("/api/media/", ""))
            : options.mediaUrl;
          const media = MessageMedia.fromFilePath(filePath);
          await this.client.sendMessage(chatId, media, {
            caption: options.caption || options.message || undefined,
          });
        } else {
          const media = await MessageMedia.fromUrl(options.mediaUrl);
          await this.client.sendMessage(chatId, media, {
            caption: options.caption || options.message || undefined,
          });
        }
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
   * Sync existing WhatsApp chats into the database.
   * This makes all conversations visible immediately after connecting —
   * exactly like WhatsApp Web shows all chats without waiting for new messages.
   */
  async syncChatsToDb(limit = 60): Promise<{ synced: number; skipped: number }> {
    if (!this.client || !this.status.isReady) {
      return { synced: 0, skipped: 0 };
    }

    console.log("[WhatsApp] 📥 Starting chat sync...");

    const { storage } = await import("../storage");

    let synced = 0;
    let skipped = 0;

    try {
      const allChats: any[] = await this.client.getChats();

      // Filter out broadcast/status, sort by latest activity, take top N
      const chats = allChats
        .filter((c: any) => {
          const id = c.id?._serialized || "";
          return (
            id !== "status@broadcast" &&
            !id.includes("@broadcast") &&
            !id.includes("@newsletter") &&
            (c.lastMessage || c.timestamp)
          );
        })
        .sort((a: any, b: any) => {
          const aTs = a.lastMessage?.timestamp || a.timestamp || 0;
          const bTs = b.lastMessage?.timestamp || b.timestamp || 0;
          return bTs - aTs;
        })
        .slice(0, limit);

      console.log(`[WhatsApp] Syncing ${chats.length} chats (from ${allChats.length} total)`);

      for (const chat of chats) {
        try {
          const lastMsg = chat.lastMessage;
          if (!lastMsg) {
            skipped++;
            continue;
          }

          const msgId: string =
            lastMsg.id?._serialized ||
            `sync-${chat.id._serialized}-${lastMsg.timestamp}`;

          const isGroup: boolean = chat.isGroup;
          // phone = chat ID without suffix (@c.us or @g.us)
          const phone: string = chat.id?.user || chat.id?._serialized?.replace(/@.*/, "");
          const chatName: string = chat.name || phone;
          const direction: string = lastMsg.fromMe ? "outbound" : "inbound";
          const msgType: string = lastMsg.type === "chat" ? "text" : (lastMsg.type || "text");
          const content: string =
            lastMsg.body?.trim() ||
            (msgType !== "text" ? `[${msgType}]` : "");
          const ts = new Date((lastMsg.timestamp || Math.floor(Date.now() / 1000)) * 1000);

          // For groups, use the full @g.us ID as conversationId so grouping is consistent
          // with live messages. For private chats, use the phone number.
          const chatIdSerialized: string = chat.id._serialized; // e.g. "120363...@g.us" or "966...@c.us"
          const convId: string = isGroup ? chatIdSerialized : phone;

          // Skip if already in DB — but patch conversationId if it was missing/wrong
          const existing = await storage.getMessageByMessageId(msgId);
          if (existing) {
            if (!existing.conversationId || existing.conversationId !== convId) {
              await storage.updateMessage(existing.id, { conversationId: convId } as any);
            }
            skipped++;
            continue;
          }

          await storage.createMessage({
            messageId: msgId,
            webhookId: "wa-sync",
            senderName: lastMsg.fromMe ? "أنت" : chatName,
            senderPhone: phone,
            senderPlatform: "whatsapp",
            content,
            messageType: msgType,
            status: "success",
            responseMethod: "sync",
            direction,
            isGroup,
            groupName: isGroup ? chatName : null,
            conversationId: convId,
            createdAt: ts,
          } as any);

          // Upsert contact for private chats
          if (!isGroup) {
            const contact = await storage.getContactByPhone(phone);
            if (!contact) {
              await storage.createContact({
                phone,
                name: chatName !== phone ? chatName : null,
                platform: "whatsapp",
                totalMessages: 1,
                lastMessageAt: ts as any,
              });
            }
          }

          synced++;
        } catch (chatErr: any) {
          // Duplicate key = already exists, count as skipped
          if (chatErr?.code === "ER_DUP_ENTRY" || chatErr?.errno === 1062) {
            skipped++;
          } else {
            console.warn(`[WhatsApp] Sync error for chat ${chat.id?._serialized}:`, chatErr.message);
            skipped++;
          }
        }
      }
    } catch (e: any) {
      console.error("[WhatsApp] syncChatsToDb fatal error:", e.message);
    }

    console.log(`[WhatsApp] ✅ Chat sync done — synced: ${synced}, skipped: ${skipped}`);

    // Tell all connected browser tabs to refresh their conversation list
    if (synced > 0) {
      const { emitDataChanged } = await import("../websocket");
      emitDataChanged("messages", "created");
    }

    return { synced, skipped };
  }

  /**
   * Logout and clear session
   */
  async logout(): Promise<void> {
    this.stopHealthCheck();
    this.stopCacheCleanup();
    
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

    // Kill zombie processes and clean lock files
    try {
      const { execSync } = await import("child_process");
      execSync(`pkill -f "chromium.*whatsapp-sessions" 2>/dev/null || true`, { timeout: 5000 });
      await new Promise(resolve => setTimeout(resolve, 1000));
    } catch (e) {}

    // Clean lock files
    try {
      const fs = await import("fs");
      const path = await import("path");
      const sessionDir = path.join(this.sessionPath, "session");
      for (const lockName of ["SingletonLock", "SingletonSocket", "SingletonCookie"]) {
        const lockFile = path.join(sessionDir, lockName);
        if (fs.existsSync(lockFile)) {
          fs.unlinkSync(lockFile);
        }
      }
    } catch (e) {}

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
    console.log("[WhatsApp] 💓 Starting health check heartbeat (every 15s)");
    
    this.healthCheckInterval = setInterval(async () => {
      if (!this.client || !this.status.isReady) {
        console.log("[WhatsApp] Health check: client not ready, stopping heartbeat");
        this.stopHealthCheck();
        return;
      }
      
      try {
        // Try to get the WhatsApp connection state from the browser
        const state = await this.client.getState();
        // State is OK
        
        if (!state || state === "CONFLICT" || state === "UNLAUNCHED" || state === "UNPAIRED" || state === "UNPAIRED_IDLE") {
          console.log(`[WhatsApp] ❌ Health check FAILED — state: ${state}`);
          this.stopHealthCheck();
          this.stopCacheCleanup();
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
        this.stopCacheCleanup();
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

  /**
   * Clean browser caches and temporary files to reduce disk usage.
   * Safely removes: Cache, Code Cache, GPUCache, ShaderCache, Service Worker cache,
   * DawnGraphiteCache, DawnWebGPUCache, GrShaderCache, crash reports, etc.
   * Preserves: LocalStorage, IndexedDB, Cookies, session auth data (critical for staying logged in).
   */
  async cleanBrowserCaches(): Promise<void> {
    const fs = await import("fs");
    const path = await import("path");
    const sessionDir = path.join(this.sessionPath, "session");
    const defaultDir = path.join(sessionDir, "Default");

    // Folders safe to delete (browser caches, not auth/session data)
    // KEEP: LocalStorage, IndexedDB, Cookies (WhatsApp auth)
    const cacheFolders = [
      // Inside Default/ - Browser caches
      path.join(defaultDir, "Cache"),
      path.join(defaultDir, "Code Cache"),
      path.join(defaultDir, "GPUCache"),
      path.join(defaultDir, "DawnGraphiteCache"),
      path.join(defaultDir, "DawnWebGPUCache"),
      path.join(defaultDir, "Service Worker"),
      path.join(defaultDir, "blob_storage"),
      path.join(defaultDir, "Sessions"),
      path.join(defaultDir, "Session Storage"),
      path.join(defaultDir, "Shared Dictionary"),
      path.join(defaultDir, "Feature Engagement Tracker"),
      path.join(defaultDir, "Site Characteristics Database"),
      path.join(defaultDir, "Safe Browsing Cookies"),
      path.join(defaultDir, "Safe Browsing Cookies-journal"),
      // Inside Default/ - Unnecessary Chrome databases
      path.join(defaultDir, "AutofillAiModelCache"),
      path.join(defaultDir, "AutofillStrikeDatabase"),
      path.join(defaultDir, "BudgetDatabase"),
      path.join(defaultDir, "chrome_cart_db"),
      path.join(defaultDir, "ClientCertificates"),
      path.join(defaultDir, "commerce_subscription_db"),
      path.join(defaultDir, "discount_infos_db"),
      path.join(defaultDir, "discounts_db"),
      path.join(defaultDir, "Extension State"),
      path.join(defaultDir, "Extension Scripts"),
      path.join(defaultDir, "Extension Rules"),
      path.join(defaultDir, "GCM Store"),
      path.join(defaultDir, "parcel_tracking_db"),
      path.join(defaultDir, "PersistentOriginTrials"),
      path.join(defaultDir, "Segmentation Platform"),
      path.join(defaultDir, "shared_proto_db"),
      path.join(defaultDir, "Sync Data"),
      path.join(defaultDir, "WebStorage"),
      // Inside session/
      path.join(sessionDir, "GraphiteDawnCache"),
      path.join(sessionDir, "GrShaderCache"),
      path.join(sessionDir, "ShaderCache"),
      path.join(sessionDir, "Safe Browsing"),
      path.join(sessionDir, "segmentation_platform"),
      path.join(sessionDir, "component_crx_cache"),
      path.join(sessionDir, "extensions_crx_cache"),
      path.join(sessionDir, "NativeMessagingHosts"),
    ];

    // Single files safe to delete
    const cacheFiles = [
      path.join(sessionDir, "BrowserMetrics-spare.pma"),
      path.join(sessionDir, "first_party_sets.db"),
      path.join(sessionDir, "first_party_sets.db-journal"),
      path.join(defaultDir, "heavy_ad_intervention_opt_out.db"),
      path.join(defaultDir, "heavy_ad_intervention_opt_out.db-journal"),
      path.join(defaultDir, "Network Action Predictor"),
      path.join(defaultDir, "Network Action Predictor-journal"),
      path.join(defaultDir, "Reporting and NEL"),
      path.join(defaultDir, "Reporting and NEL-journal"),
      path.join(defaultDir, "SCT Auditing Pending Reports"),
      path.join(defaultDir, "BookmarkMergedSurfaceOrdering"),
      path.join(defaultDir, "TransportSecurity"),
      path.join(defaultDir, "Top Sites"),
      path.join(defaultDir, "Top Sites-journal"),
      path.join(defaultDir, "Favicons"),
      path.join(defaultDir, "Favicons-journal"),
      path.join(defaultDir, "History"),
      path.join(defaultDir, "History-journal"),
      path.join(defaultDir, "Shortcuts"),
      path.join(defaultDir, "Shortcuts-journal"),
      path.join(defaultDir, "LOG"),
      // Chrome databases not needed for WhatsApp
      path.join(defaultDir, "Account Web Data"),
      path.join(defaultDir, "Account Web Data-journal"),
      path.join(defaultDir, "Affiliation Database"),
      path.join(defaultDir, "Affiliation Database-journal"),
      path.join(defaultDir, "DIPS"),
      path.join(defaultDir, "DIPS-journal"),
      path.join(defaultDir, "DIPS-wal"),
      path.join(defaultDir, "Preferences"),
      path.join(defaultDir, "Secure Preferences"),
      path.join(defaultDir, "Web Data"),
      path.join(defaultDir, "Web Data-journal"),
      path.join(defaultDir, "Login Data"),
      path.join(defaultDir, "Login Data-journal"),
      path.join(defaultDir, "Login Data For Account"),
      path.join(defaultDir, "Login Data For Account-journal"),
      path.join(defaultDir, "Visited Links"),
    ];

    let freedBytes = 0;

    // Remove cache folders
    for (const folder of cacheFolders) {
      try {
        if (fs.existsSync(folder)) {
          const stat = fs.statSync(folder);
          if (stat.isDirectory()) {
            const size = this.getDirSize(folder, fs);
            fs.rmSync(folder, { recursive: true, force: true });
            freedBytes += size;
          } else {
            freedBytes += stat.size;
            fs.unlinkSync(folder);
          }
        }
      } catch (e) {
        // Skip files in use
      }
    }

    // Remove cache files
    for (const file of cacheFiles) {
      try {
        if (fs.existsSync(file)) {
          const stat = fs.statSync(file);
          freedBytes += stat.size;
          fs.unlinkSync(file);
        }
      } catch (e) {
        // Skip files in use
      }
    }

    const freedMB = (freedBytes / 1024 / 1024).toFixed(1);
    console.log(`[WhatsApp] 🧹 Browser cache cleanup: freed ${freedMB} MB`);
  }

  /**
   * Get directory size recursively
   */
  private getDirSize(dirPath: string, fs: any): number {
    let size = 0;
    try {
      const entries = fs.readdirSync(dirPath, { withFileTypes: true });
      for (const entry of entries) {
        const fullPath = `${dirPath}/${entry.name}`;
        if (entry.isDirectory()) {
          size += this.getDirSize(fullPath, fs);
        } else {
          try {
            size += fs.statSync(fullPath).size;
          } catch (e) { /* skip */ }
        }
      }
    } catch (e) { /* skip */ }
    return size;
  }

  /**
   * Schedule periodic cache cleanup every 6 hours
   */
  private startCacheCleanup(): void {
    this.stopCacheCleanup();
    const SIX_HOURS = 6 * 60 * 60 * 1000;
    this.cacheCleanupInterval = setInterval(async () => {
      console.log("[WhatsApp] 🧹 Running scheduled cache cleanup...");
      await this.cleanBrowserCaches().catch(e => console.error("[WhatsApp] Scheduled cleanup error:", e.message));
    }, SIX_HOURS);
    console.log("[WhatsApp] 🧹 Cache cleanup scheduled every 6 hours");
  }

  /**
   * Stop periodic cache cleanup
   */
  private stopCacheCleanup(): void {
    if (this.cacheCleanupInterval) {
      clearInterval(this.cacheCleanupInterval);
      this.cacheCleanupInterval = null;
    }
  }

  /**
   * Block a contact on WhatsApp (real block)
   * Uses multiple approaches with retry for reliability
   */
  async blockContact(phone: string): Promise<boolean> {
    if (!this.client || !this.status.isReady) {
      console.log(`[WhatsApp] Cannot block ${phone} - client not ready`);
      return false;
    }
    const chatId = phone.includes("@") ? phone : `${phone}@c.us`;
    
    // Approach 1: Direct contact.block()
    try {
      const contact = await this.client.getContactById(chatId);
      if (contact && typeof contact.block === 'function') {
        await contact.block();
        console.log(`[WhatsApp] \u2705 Real WhatsApp block applied via contact.block(): ${phone}`);
        return true;
      }
      console.log(`[WhatsApp] contact.block() not available for ${phone}, trying fallback...`);
    } catch (error: any) {
      console.log(`[WhatsApp] contact.block() failed for ${phone}: ${error.message}, trying fallback...`);
    }
    
    // Approach 2: Get chat then block contact through chat
    try {
      const chat = await this.client.getChatById(chatId);
      if (chat && (chat as any).contact && typeof (chat as any).contact.block === 'function') {
        await (chat as any).contact.block();
        console.log(`[WhatsApp] \u2705 Real WhatsApp block applied via chat.contact.block(): ${phone}`);
        return true;
      }
      console.log(`[WhatsApp] chat.contact.block() not available for ${phone}, trying WWebJS internal...`);
    } catch (error: any) {
      console.log(`[WhatsApp] chat.contact.block() failed for ${phone}: ${error.message}, trying WWebJS internal...`);
    }
    
    // Approach 3: Use WWebJS internal API via pupPage
    try {
      if (this.client.pupPage) {
        const result = await this.client.pupPage.evaluate(async (contactId: string) => {
          try {
            // @ts-ignore - WWebJS internal
            const contact = await window.WWebJS?.getContact(contactId) 
              || await (window as any).Store?.Contact?.get(contactId);
            if (contact && typeof contact.block === 'function') {
              await contact.block();
              return { success: true, method: 'WWebJS.getContact' };
            }
            // Try via ContactCollection
            // @ts-ignore
            const store = (window as any).Store;
            if (store?.BlockContact) {
              await store.BlockContact.blockContact(contactId);
              return { success: true, method: 'Store.BlockContact' };
            }
            return { success: false, error: 'No blocking method found in internal API' };
          } catch (e: any) {
            return { success: false, error: e.message || String(e) };
          }
        }, chatId);
        
        if (result?.success) {
          console.log(`[WhatsApp] \u2705 Real WhatsApp block applied via internal API (${result.method}): ${phone}`);
          return true;
        }
        console.log(`[WhatsApp] Internal API block failed for ${phone}: ${result?.error}`);
      }
    } catch (error: any) {
      console.log(`[WhatsApp] pupPage block failed for ${phone}: ${error.message}`);
    }
    
    // Approach 4: Retry contact.block() after a short delay (contact may need time to load)
    try {
      await new Promise(r => setTimeout(r, 2000));
      const contact = await this.client.getContactById(chatId);
      if (contact && typeof contact.block === 'function') {
        await contact.block();
        console.log(`[WhatsApp] \u2705 Real WhatsApp block applied via retry: ${phone}`);
        return true;
      }
    } catch (error: any) {
      console.log(`[WhatsApp] Retry block also failed for ${phone}: ${error.message}`);
    }
    
    console.error(`[WhatsApp] ❌ ALL block methods failed for ${phone} - contact will only be soft-blocked in DB`);
    return false;
  }

  /**
   * Unblock a contact on WhatsApp (real unblock)
   * Uses multiple approaches for reliability
   */
  async unblockContact(phone: string): Promise<boolean> {
    if (!this.client || !this.status.isReady) {
      console.log(`[WhatsApp] Cannot unblock ${phone} - client not ready`);
      return false;
    }
    const chatId = phone.includes("@") ? phone : `${phone}@c.us`;
    
    // Approach 1: Direct contact.unblock()
    try {
      const contact = await this.client.getContactById(chatId);
      if (contact && typeof contact.unblock === 'function') {
        await contact.unblock();
        console.log(`[WhatsApp] \u2705 Real WhatsApp unblock applied: ${phone}`);
        return true;
      }
    } catch (error: any) {
      console.log(`[WhatsApp] contact.unblock() failed for ${phone}: ${error.message}`);
    }
    
    // Approach 2: Via chat.contact
    try {
      const chat = await this.client.getChatById(chatId);
      if (chat && (chat as any).contact && typeof (chat as any).contact.unblock === 'function') {
        await (chat as any).contact.unblock();
        console.log(`[WhatsApp] \u2705 Real WhatsApp unblock applied via chat.contact: ${phone}`);
        return true;
      }
    } catch (error: any) {
      console.log(`[WhatsApp] chat.contact.unblock() failed for ${phone}: ${error.message}`);
    }
    
    // Approach 3: Retry after delay
    try {
      await new Promise(r => setTimeout(r, 2000));
      const contact = await this.client.getContactById(chatId);
      if (contact && typeof contact.unblock === 'function') {
        await contact.unblock();
        console.log(`[WhatsApp] \u2705 Real WhatsApp unblock applied via retry: ${phone}`);
        return true;
      }
    } catch (error: any) {
      console.log(`[WhatsApp] Retry unblock failed for ${phone}: ${error.message}`);
    }
    
    console.error(`[WhatsApp] ❌ All unblock methods failed for ${phone}`);
    return false;
  }

  /**
   * Schedule auto-unblock after duration (in seconds)
   * Also performs real WhatsApp unblock + DB unblock
   */
  scheduleAutoUnblock(phone: string, durationSeconds: number, dbUnblockFn: (phone: string) => Promise<void>): void {
    // Don't schedule for permanent blocks (duration = 0)
    if (!durationSeconds || durationSeconds <= 0) {
      console.log(`[WhatsApp] ⏰ Skipping auto-unblock for ${phone} (permanent block)`);
      return;
    }
    
    // Cancel any existing timer for this phone
    this.cancelAutoUnblock(phone);
    
    const durationMs = durationSeconds * 1000;
    const mins = Math.ceil(durationSeconds / 60);
    console.log(`[WhatsApp] \u23F0 Scheduled auto-unblock for ${phone} in ${mins} minutes`);
    
    const timer = setTimeout(async () => {
      try {
        // Unblock in DB
        await dbUnblockFn(phone);
        // Unblock on WhatsApp
        await this.unblockContact(phone);
        console.log(`[WhatsApp] \u2705 Auto-unblock executed for ${phone}`);
        // Send notification
        try {
          await this.sendMessage({
            to: phone,
            message: '\u2705 تم رفع الحظر عنك. يمكنك الآن إرسال الرسائل مجدداً. يرجى الالتزام بالقواعد.',
          });
        } catch (e) { /* silent */ }
      } catch (error: any) {
        console.error(`[WhatsApp] Auto-unblock error for ${phone}:`, error.message);
      } finally {
        this.unblockTimers.delete(phone);
      }
    }, durationMs);
    
    this.unblockTimers.set(phone, timer);
  }

  /**
   * Cancel a scheduled auto-unblock
   */
  cancelAutoUnblock(phone: string): void {
    const existing = this.unblockTimers.get(phone);
    if (existing) {
      clearTimeout(existing);
      this.unblockTimers.delete(phone);
      console.log(`[WhatsApp] \u23F0 Cancelled auto-unblock timer for ${phone}`);
    }
  }

  /**
   * Clean expired auth sessions from sessions.json
   */
  async cleanExpiredSessions(): Promise<void> {
    try {
      const fs = await import("fs");
      const sessionsFile = "./data/sessions.json";
      if (!fs.existsSync(sessionsFile)) return;

      const data = JSON.parse(fs.readFileSync(sessionsFile, "utf-8"));
      if (!data || typeof data !== "object") return;

      const now = Date.now();
      let cleaned = 0;

      for (const [key, value] of Object.entries(data)) {
        const session = value as any;
        // Remove sessions older than 30 days or with expired cookie
        if (session.cookie?.expires) {
          const expires = new Date(session.cookie.expires).getTime();
          if (expires < now) {
            delete data[key];
            cleaned++;
          }
        }
      }

      if (cleaned > 0) {
        fs.writeFileSync(sessionsFile, JSON.stringify(data, null, 2));
        console.log(`[WhatsApp] 🧹 Cleaned ${cleaned} expired auth sessions`);
      }
    } catch (e) {
      // Non-critical, ignore errors
    }
  }
}

// Singleton instance
export const whatsappService = new WhatsAppService();
export default whatsappService;
