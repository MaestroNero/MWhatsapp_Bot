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
  fromMe?: boolean;
  conversationId?: string;
  isThumbnail?: boolean;
}

export interface WhatsAppChatListItem {
  id: string;
  name: string;
  isGroup: boolean;
  unreadCount: number;
  timestamp: number;
  lastMessage: string;
  lastMessageFromMe: boolean;
  pinned: boolean;
  archived: boolean;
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

/** Normalize WA timestamp (sec or ms) → ms */
function toMsTimestamp(ts: unknown): number {
  const n = typeof ts === "number" ? ts : Number(ts);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return n < 1e12 ? Math.round(n * 1000) : Math.round(n);
}

/** Human-readable chat list / bubble preview (no raw base64 / protocol types) */
function formatMessagePreview(body: unknown, type?: string | null): string {
  const raw = typeof body === "string" ? body.trim() : "";
  const t = (type || "").toLowerCase();

  const looksBinary =
    raw.length > 120 &&
    (/^\/9j\//.test(raw) ||
      /^iVBOR/.test(raw) ||
      /^R0lGOD/.test(raw) ||
      /^UklGR/.test(raw) ||
      /^data:image\//i.test(raw) ||
      /^[A-Za-z0-9+/=\s]{200,}$/.test(raw.slice(0, 400)));

  const typeLabels: Record<string, string> = {
    image: "📷 صورة",
    video: "🎬 فيديو",
    ptt: "🎤 رسالة صوتية",
    audio: "🎵 مقطع صوتي",
    document: "📄 مستند",
    sticker: "ملصق",
    location: "📍 موقع",
    vcard: "👤 جهة اتصال",
    multi_vcard: "👥 جهات اتصال",
    call_log: "📞 مكالمة",
    gp2: "إشعار مجموعة",
    e2e_notification: "إشعار تشفير",
    notification_template: "إشعار",
    revoked: "رسالة محذوفة",
    ciphertext: "رسالة مشفّرة",
    protocol: "إشعار النظام",
  };

  if (looksBinary) {
    if (t && typeLabels[t]) return typeLabels[t];
    return "📷 صورة";
  }

  if (t && t !== "chat" && t !== "text" && typeLabels[t]) {
    // Prefer caption/body when present for media
    if (raw && !looksBinary && (t === "image" || t === "video" || t === "document")) {
      return `${typeLabels[t]} · ${raw.slice(0, 80)}`;
    }
    if (!raw || raw === `[${t}]` || raw === `[${type}]`) return typeLabels[t];
  }

  if (!raw) return t && typeLabels[t] ? typeLabels[t] : "";
  if (/^\[([a-z0-9_]+)\]$/i.test(raw)) {
    const key = raw.slice(1, -1).toLowerCase();
    return typeLabels[key] || "إشعار";
  }
  return raw.length > 120 ? raw.slice(0, 117) + "…" : raw;
}

/** Skip pure protocol noise from the main inbox (like WhatsApp Web) */
function isNoiseChatPreview(preview: string, type?: string | null): boolean {
  const t = (type || "").toLowerCase();
  if (t === "e2e_notification" || t === "notification_template" || t === "protocol") return true;
  return preview === "إشعار تشفير" || preview === "إشعار النظام";
}

export class WhatsAppService extends EventEmitter {
  readonly providerType = "web" as const;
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
  private chatCache: WhatsAppChatListItem[] = [];
  private chatCacheAt = 0;
  private storeReady = false;
  /** Serialize Puppeteer ops — concurrent page use causes `r: r` and hung sends */
  private opLock: Promise<void> = Promise.resolve();
  private refreshingChats = false;

  constructor(sessionPath?: string) {
    super();
    this.sessionPath =
      sessionPath ||
      process.env.WHATSAPP_SESSION_PATH ||
      "./data/whatsapp-sessions";
  }

  /** Session filesystem path for this instance (multi-tenant aware) */
  getSessionPath(): string {
    return this.sessionPath;
  }

  /** Run exclusive against the WhatsApp browser page */
  private async withLock<T>(fn: () => Promise<T>, label = "op"): Promise<T> {
    let release!: () => void;
    const gate = new Promise<void>((r) => {
      release = r;
    });
    const prev = this.opLock;
    this.opLock = prev.then(() => gate).catch(() => gate);
    await prev;
    const started = Date.now();
    try {
      return await fn();
    } finally {
      release();
      const ms = Date.now() - started;
      if (ms > 5000) console.log(`[WhatsApp] ${label} took ${ms}ms`);
    }
  }

  private serializeWaId(id: any): string {
    if (!id) return `wa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    if (typeof id === "string") return id;
    if (id._serialized) return String(id._serialized);
    if (id.id != null && id.remote) {
      return `${id.fromMe ? "true" : "false"}_${id.remote}_${id.id}`;
    }
    if (typeof id.id === "string") return id.id;
    return `wa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }

  /** Save raw base64 (often Store image thumbnail in body) to disk */
  private saveBase64Media(
    data: string,
    messageId: string,
    mediaType = "image",
    mimetype = "image/jpeg",
  ): {
    hasMedia: true;
    mediaType: string;
    mediaUrl: string;
    mediaPath: string;
    mediaFilename: string;
    mediaMimetype: string;
  } | null {
    try {
      let raw = data.trim();
      if (raw.startsWith("data:")) {
        const comma = raw.indexOf(",");
        if (comma > 0) {
          const header = raw.slice(0, comma);
          const m = header.match(/data:([^;]+)/);
          if (m) mimetype = m[1];
          raw = raw.slice(comma + 1);
        }
      }
      // Strip whitespace in base64
      raw = raw.replace(/\s/g, "");
      if (raw.length < 64) return null;
      const buf = Buffer.from(raw, "base64");
      if (buf.length < 32) return null;
      // magic sniff
      if (buf[0] === 0xff && buf[1] === 0xd8) mimetype = "image/jpeg";
      else if (buf[0] === 0x89 && buf[1] === 0x50) mimetype = "image/png";
      else if (buf[0] === 0x52 && buf[1] === 0x49) mimetype = "image/webp";
      else if (!(mediaType === "image" || mediaType === "sticker")) {
        // unknown binary — still save as bin
      }
      const ext = (mimetype.split("/")[1] || "bin").replace("jpeg", "jpg");
      const safeId = String(messageId || "media").replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
      const filename = `${Date.now()}_${safeId}.${ext}`;
      fs.writeFileSync(path.join(MEDIA_DIR, filename), buf);
      return {
        hasMedia: true,
        mediaType,
        mediaUrl: `/api/media/${filename}`,
        mediaPath: filename,
        mediaFilename: filename,
        mediaMimetype: mimetype,
      };
    } catch (e) {
      console.warn("[WhatsApp] saveBase64Media failed:", (e as Error).message);
      return null;
    }
  }

  private looksLikeBase64Media(body: string): boolean {
    if (!body || body.length < 80) return false;
    const t = body.trim();
    return (
      t.startsWith("/9j/") ||
      t.startsWith("iVBOR") ||
      t.startsWith("UklGR") ||
      t.startsWith("R0lGOD") ||
      /^data:image\//i.test(t)
    );
  }

  /** Inline JPEG/PNG preview from wwebjs Message (WA Web thumbnail — no download) */
  private extractMsgThumbnail(m: any): string {
    if (!m) return "";
    const candidates = [
      m.body,
      m._data?.body,
      m._data?.thumbnail,
      m.rawData?.body,
      m.rawData?.thumbnail,
    ];
    for (const c of candidates) {
      if (typeof c === "string" && this.looksLikeBase64Media(c)) return c;
    }
    return "";
  }

  /** Download + persist media from a wwebjs Message; returns metadata or null */
  private async saveMediaFromWwebMsg(msg: any): Promise<{
    hasMedia: true;
    mediaType: string;
    mediaUrl: string;
    mediaPath: string;
    mediaFilename: string;
    mediaMimetype: string;
  } | null> {
    if (!msg) return null;
    const mediaTypes = ["image", "sticker", "video", "ptt", "audio", "document"];
    if (!msg.hasMedia && !(msg.type && mediaTypes.includes(msg.type))) return null;
    try {
      // Some WA versions need a short wait before media is ready
      if (typeof msg.downloadMedia !== "function") return null;
      let media = await msg.downloadMedia();
      if (!media?.data && msg.hasMedia) {
        await new Promise((r) => setTimeout(r, 800));
        media = await msg.downloadMedia();
      }
      if (!media?.data) {
        console.warn("[WhatsApp] downloadMedia returned empty for", msg.type, this.serializeWaId(msg.id));
        return null;
      }
      const mimetype = media.mimetype || "application/octet-stream";
      const ext = mimetype.split("/")[1]?.split(";")[0]?.replace("jpeg", "jpg") || "bin";
      const safeId = this.serializeWaId(msg.id).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
      const filename = `${Date.now()}_${safeId}.${ext}`;
      const filepath = path.join(MEDIA_DIR, filename);
      fs.writeFileSync(filepath, Buffer.from(media.data, "base64"));
      const mediaType = msg.type && msg.type !== "chat" ? msg.type : (mimetype.split("/")[0] || "document");
      console.log(
        `[WhatsApp] 📎 Media saved: ${filename} (${mimetype}, ${(Buffer.from(media.data, "base64").length / 1024).toFixed(1)} KB)`,
      );
      return {
        hasMedia: true,
        mediaType,
        mediaUrl: `/api/media/${filename}`,
        mediaPath: filename,
        mediaFilename: media.filename || filename,
        mediaMimetype: mimetype,
      };
    } catch (e) {
      console.error("[WhatsApp] ⚠️ Failed to download media:", (e as Error).message);
      return null;
    }
  }

  /** Ensure DB row has media on disk; used when opening a chat / HD click */
  async ensureMessageMedia(messageId: string): Promise<any | null> {
    if (!this.client || !this.status.isReady || !messageId) return null;
    const { storage } = await import("../storage");
    const existing = await storage.getMessageByMessageId(messageId);
    const meta = (existing?.metadata as any) || {};
    if (
      meta.mediaUrl &&
      !meta.isThumbnail &&
      fs.existsSync(path.join(MEDIA_DIR, meta.mediaPath || path.basename(String(meta.mediaUrl))))
    ) {
      return meta;
    }

    return this.withLock(async () => {
      try {
        // Prefer official API
        let msg: any = null;
        try {
          msg = await this.client.getMessageById(messageId);
        } catch {
          msg = null;
        }

        let saved = msg ? await this.saveMediaFromWwebMsg(msg) : null;

        // Fallback: same download path as Message.downloadMedia (DownloadManager)
        if (!saved && this.client.pupPage) {
          const downloaded = await this.client.pupPage.evaluate(
            new Function(
              "mid",
              `
              return (async function () {
                var Store = window.Store;
                var m = null;
                try { m = Store.Msg.get(mid); } catch (e) {}
                if (!m && Store.Msg.getMessagesById) {
                  try {
                    var res = await Store.Msg.getMessagesById([mid]);
                    m = res && res.messages && res.messages[0];
                  } catch (e) {}
                }
                if (!m || !m.mediaData) return null;
                if (m.mediaData.mediaStage === "REUPLOADING") return null;
                try {
                  if (m.mediaData.mediaStage !== "RESOLVED") {
                    await m.downloadMedia({ downloadEvenIfExpensive: true, rmrReason: 1 });
                  }
                } catch (e) {}
                if (!m.mediaData || String(m.mediaData.mediaStage || "").indexOf("ERROR") >= 0 || m.mediaData.mediaStage === "FETCHING") {
                  return null;
                }
                try {
                  var mockQpl = { addAnnotations: function(){return this;}, addPoint: function(){return this;} };
                  var decrypted = await Store.DownloadManager.downloadAndMaybeDecrypt({
                    directPath: m.directPath,
                    encFilehash: m.encFilehash,
                    filehash: m.filehash,
                    mediaKey: m.mediaKey,
                    mediaKeyTimestamp: m.mediaKeyTimestamp,
                    type: m.type,
                    signal: (new AbortController).signal,
                    downloadQpl: mockQpl
                  });
                  var data = await window.WWebJS.arrayBufferToBase64Async(decrypted);
                  if (!data) return null;
                  return {
                    data: data,
                    mimetype: m.mimetype || "application/octet-stream",
                    filename: m.filename || "",
                    type: m.type || "document"
                  };
                } catch (e) { return null; }
              })();
              `,
            ) as (...args: any[]) => any,
            messageId,
          );
          if (downloaded?.data) {
            const mimetype = downloaded.mimetype || "application/octet-stream";
            const ext = mimetype.split("/")[1]?.split(";")[0]?.replace("jpeg", "jpg") || "bin";
            const safeId = String(messageId).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80);
            const filename = `${Date.now()}_${safeId}.${ext}`;
            fs.writeFileSync(path.join(MEDIA_DIR, filename), Buffer.from(downloaded.data, "base64"));
            const mediaType = ["image", "sticker", "video", "ptt", "audio", "document"].includes(downloaded.type)
              ? downloaded.type
              : mimetype.split("/")[0] || "document";
            saved = {
              hasMedia: true,
              mediaType,
              mediaUrl: `/api/media/${filename}`,
              mediaPath: filename,
              mediaFilename: downloaded.filename || filename,
              mediaMimetype: mimetype,
            };
          }
        }

        if (!saved) return meta.mediaUrl ? meta : null;
        const finalMeta = { ...saved, isThumbnail: false };
        if (existing) {
          await storage.updateMessage(existing.id, {
            metadata: finalMeta as any,
            messageType: finalMeta.mediaType || existing.messageType,
            content: existing.content && !this.looksLikeBase64Media(String(existing.content))
              ? existing.content
              : formatMessagePreview("", finalMeta.mediaType),
          } as any);
        }
        return finalMeta;
      } catch (e) {
        console.error("[WhatsApp] ensureMessageMedia:", (e as Error).message);
        return meta.mediaUrl ? meta : null;
      }
    }, "ensureMessageMedia");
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
        // Keep WhatsApp Web assets in sync so Store APIs (getChats) work
        webVersionCache: {
          type: "remote",
          remotePath:
            "https://raw.githubusercontent.com/wppconnect-team/wa-version/main/html/2.3000.1025190473.html",
        },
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
            "--mute-audio",
            "--disable-hang-monitor",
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
        // Wait longer so WhatsApp Store finishes injecting (avoids getChats "r: r" errors)
        setTimeout(() => {
          this.storeReady = true;
          this.syncChatsToDb(100)
            .then(async () => {
              try {
                this.chatCache = await this.listChatsForUi();
              } catch { /* ignore */ }
            })
            .catch(e => console.error("[WhatsApp] Auto sync error:", e.message));
        }, 8000);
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
        const dying = this.client;
        this.client = null;
        if (dying) {
          Promise.resolve(dying.destroy()).catch(() => {});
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
          const msgId = (() => {
            const id = msg.id;
            if (!id) return `tmp-${Date.now()}`;
            if (typeof id === "string") return id;
            if (typeof id._serialized === "string") return id._serialized;
            if (id.id != null && id.remote) return `${id.fromMe ? "true" : "false"}_${id.remote}_${id.id}`;
            return `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          })();
          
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

          // Resolve chat/contact — tolerate Store failures (common after WA updates)
          let chat: any = null;
          let contact: any = null;
          try { chat = await msg.getChat(); } catch (e) {
            console.warn("[WhatsApp] getChat failed:", (e as Error).message);
          }
          try { contact = await msg.getContact(); } catch (e) {
            console.warn("[WhatsApp] getContact failed:", (e as Error).message);
          }

          const remote = msg.id?.remote || msg.from;
          const conversationId: string =
            chat?.id?._serialized ||
            (typeof remote === "string" ? remote : msg.from);

          let resolvedFrom = msg.from;
          if (msg.from?.includes("@lid")) {
            const chatId = chat?.id?._serialized || chat?.id?.user;
            if (chatId && String(chatId).includes("@c.us")) {
              resolvedFrom = chatId;
            } else if (contact?.number) {
              resolvedFrom = `${contact.number}@c.us`;
            } else if (contact?.id?.user) {
              resolvedFrom = `${contact.id.user}@c.us`;
            } else if (conversationId && String(conversationId).includes("@c.us")) {
              resolvedFrom = conversationId;
            } else {
              resolvedFrom = chatId || conversationId || msg.from;
            }
            console.log(`[WhatsApp] 🔄 Resolved @lid: ${msg.from} → ${resolvedFrom}`);
          }

          const isGroup =
            !!chat?.isGroup ||
            String(conversationId).includes("@g.us") ||
            String(resolvedFrom).includes("@g.us");

          const serializeId = (id: any): string => {
            if (!id) return `wa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
            if (typeof id === "string") return id;
            if (typeof id._serialized === "string") return id._serialized;
            if (id.id != null && id.remote) {
              return `${id.fromMe ? "true" : "false"}_${id.remote}_${id.id}`;
            }
            if (typeof id.id === "string") return id.id;
            return `wa-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          };

          const messageSerializedId = serializeId(msg.id);

          const whatsappMsg: WhatsAppMessage = {
            id: messageSerializedId,
            from: resolvedFrom,
            to: msg.to,
            body: msg.body || "",
            timestamp: (msg.timestamp || Math.floor(Date.now() / 1000)) * 1000,
            isGroup,
            groupId: isGroup ? (typeof conversationId === "string" ? conversationId : serializeId(conversationId)) : undefined,
            groupName: isGroup
              ? (chat?.name || msg._data?.notifyName || contact?.name || undefined)
              : undefined,
            senderName: msg.fromMe
              ? "أنت"
              : (contact?.pushname || contact?.name || msg._data?.notifyName || resolvedFrom),
            hasMedia: !!msg.hasMedia,
            mediaType: msg.type !== "chat" ? msg.type : undefined,
            fromMe: !!msg.fromMe,
            conversationId: typeof conversationId === "string" ? conversationId : serializeId(conversationId),
          };

          // Media: thumbnail FIRST (instant), full file optional under lock
          if (msg.hasMedia || (msg.type && ["image", "sticker", "video", "ptt", "audio", "document"].includes(msg.type))) {
            let saved: any = null;
            const thumbSrc = this.extractMsgThumbnail(msg);
            if (thumbSrc) {
              saved = this.saveBase64Media(
                thumbSrc,
                `thumb_${messageSerializedId}`,
                msg.type === "sticker" ? "sticker" : msg.type === "video" ? "video" : "image",
              );
              if (saved) saved.isThumbnail = true;
            }
            // Full download — best effort, never block emit on failure
            try {
              const full = await Promise.race([
                this.withLock(() => this.saveMediaFromWwebMsg(msg), "liveMedia"),
                new Promise<null>((r) => setTimeout(() => r(null), 10000)),
              ]);
              if (full?.mediaUrl) saved = { ...full, isThumbnail: false };
            } catch {
              /* keep thumbnail */
            }
            if (saved) {
              whatsappMsg.hasMedia = true;
              whatsappMsg.mediaType = saved.mediaType || msg.type;
              whatsappMsg.mediaFilename = saved.mediaFilename;
              whatsappMsg.mediaMimetype = saved.mediaMimetype;
              whatsappMsg.mediaPath = saved.mediaPath;
              whatsappMsg.mediaUrl = saved.mediaUrl;
              (whatsappMsg as any).isThumbnail = !!saved.isThumbnail;
              if (!whatsappMsg.body || this.looksLikeBase64Media(whatsappMsg.body)) {
                whatsappMsg.body = formatMessagePreview(msg.caption || "", saved.mediaType || msg.type);
              }
            } else if (msg.type && msg.type !== "chat") {
              whatsappMsg.mediaType = msg.type;
              whatsappMsg.hasMedia = true;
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

    // Block ONLY Status/Story — @lid private chats are allowed
    if (options.to === "status@broadcast" || options.to?.includes("@broadcast")) {
      console.warn("[WhatsApp] ⛔ Blocked send to status@broadcast — would create a Status/Story");
      throw new Error("Cannot send to status@broadcast");
    }

    return this.withLock(async () => {
      const chatId = options.to.includes("@") ? options.to : `${options.to}@c.us`;
      console.log(
        `[WhatsApp] sendMessage: chatId=${chatId}, hasBase64=${!!options.mediaBase64}, hasMimetype=${!!options.mediaMimetype}, hasMediaUrl=${!!options.mediaUrl}, messageLen=${options.message?.length || 0}`,
      );

      const doSend = async () => {
        let target: string = chatId;
        try {
          const chat = await this.client.getChatById(chatId);
          if (chat?.id?._serialized) target = chat.id._serialized;
        } catch {
          /* use raw id — works for @lid when chat exists in Store */
        }

        if (options.mediaBase64 && options.mediaMimetype) {
          const wwjs = await import("whatsapp-web.js");
          const MessageMedia = wwjs.MessageMedia || (wwjs as any).default?.MessageMedia;
          if (options.mediaBase64.length < 10) {
            throw new Error("بيانات الملف فارغة أو تالفة");
          }
          const media = new MessageMedia(
            options.mediaMimetype,
            options.mediaBase64,
            options.mediaFilename || undefined,
          );
          await this.client.sendMessage(target, media, {
            caption: options.caption || options.message || undefined,
          });
          console.log(`[WhatsApp] 📎 Sent media (${options.mediaMimetype}) to ${target}`);
        } else if (options.mediaUrl) {
          const wwjs2 = await import("whatsapp-web.js");
          const MessageMedia = wwjs2.MessageMedia || (wwjs2 as any).default?.MessageMedia;
          if (options.mediaUrl.startsWith("/api/media/")) {
            const safeName = path.basename(options.mediaUrl.replace("/api/media/", ""));
            const filePath = path.resolve(MEDIA_DIR, safeName);
            if (!filePath.startsWith(MEDIA_DIR + path.sep) || !fs.existsSync(filePath)) {
              throw new Error("ملف الوسائط غير موجود أو غير مسموح");
            }
            const media = MessageMedia.fromFilePath(filePath);
            await this.client.sendMessage(target, media, {
              caption: options.caption || options.message || undefined,
            });
          } else if (/^https?:\/\//i.test(options.mediaUrl)) {
            // Block SSRF to private/link-local hosts
            let parsed: URL;
            try {
              parsed = new URL(options.mediaUrl);
            } catch {
              throw new Error("رابط الوسائط غير صالح");
            }
            const host = parsed.hostname.toLowerCase();
            if (
              host === "localhost" ||
              host === "127.0.0.1" ||
              host === "::1" ||
              host.endsWith(".local") ||
              /^10\./.test(host) ||
              /^192\.168\./.test(host) ||
              /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
              host === "169.254.169.254"
            ) {
              throw new Error("رابط الوسائط غير مسموح");
            }
            const media = await MessageMedia.fromUrl(options.mediaUrl, { unsafeMime: true } as any);
            await this.client.sendMessage(target, media, {
              caption: options.caption || options.message || undefined,
            });
          } else {
            throw new Error("يُسمح فقط بروابط /api/media/ أو https عامة");
          }
          console.log(`[WhatsApp] 📎 Sent mediaUrl to ${target}`);
        } else {
          await this.client.sendMessage(target, options.message || "");
          console.log(`[WhatsApp] ✉️ Sent text to ${target}`);
        }
      };

      try {
        await Promise.race([
          doSend(),
          new Promise((_, rej) =>
            setTimeout(() => rej(new Error("انتهت مهلة إرسال واتساب (45ث)")), 45000),
          ),
        ]);
        this.status.lastActivity = new Date();
        return true;
      } catch (error) {
        console.error("[WhatsApp] Send message error:", error);
        throw error;
      }
    }, "sendMessage");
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
   * Get all chats (with retries + Store fallback)
   */
  async getChats(): Promise<any[]> {
    if (!this.client || !this.status.isReady) {
      return [];
    }

    return this.withLock(async () => {
      // One quick API try, then Store (retries just add 10s of lag)
      try {
        const chats = await Promise.race([
          this.client.getChats(),
          new Promise((_, rej) => setTimeout(() => rej(new Error("getChats timeout")), 4000)),
        ]);
        if (Array.isArray(chats) && chats.length > 0) return chats;
      } catch (error) {
        console.error(`[WhatsApp] Get chats error:`, (error as Error).message);
      }

      try {
        const page = this.client.pupPage;
        if (page) {
          const raw = await page.evaluate(() => {
            const w = window as any;
            const models =
              w.Store?.Chat?.getModelsArray?.() ||
              w.Store?.Chat?._models ||
              [];
            return (models || []).map((c: any) => {
              const id = c.id?._serialized || c.id;
              let lastMsg = c.lastMessage || null;
              if (!lastMsg) {
                try {
                  const arr = c.msgs?.getModelsArray?.() || c.msgs?._models || [];
                  lastMsg = arr.length ? arr[arr.length - 1] : null;
                } catch { /* ignore */ }
              }
              const body =
                lastMsg?.caption ||
                lastMsg?.captionText ||
                lastMsg?.body ||
                "";
              const activityT = c.t || c.timestamp || lastMsg?.t || lastMsg?.timestamp || 0;
              return {
                id: { _serialized: id, user: c.id?.user },
                name: c.name || c.formattedTitle || c.contact?.name || c.contact?.pushname || c.id?.user || id,
                isGroup: !!c.isGroup || String(id).includes("@g.us"),
                unreadCount: c.unreadCount || 0,
                timestamp: activityT,
                pinned: !!c.pin,
                archived: !!c.archive,
                lastMessage: lastMsg || body
                  ? {
                      body,
                      fromMe: !!(lastMsg?.id?.fromMe || lastMsg?.fromMe),
                      timestamp: lastMsg?.t || lastMsg?.timestamp || activityT,
                      type: lastMsg?.type || "chat",
                    }
                  : null,
              };
            });
          });
          if (Array.isArray(raw) && raw.length > 0) {
            console.log(`[WhatsApp] Store fallback returned ${raw.length} chats`);
            return raw;
          }
        }
      } catch (e) {
        console.error("[WhatsApp] Store fallback failed:", (e as Error).message);
      }

      return [];
    }, "getChats");
  }

  /** Build chat list from DB when live WA Store is unavailable */
  private async listChatsFromDb(): Promise<WhatsAppChatListItem[]> {
    try {
      const { storage } = await import("../storage");
      const rows = await storage.getMessages({ platform: "whatsapp", limit: 500 });
      const map = new Map<string, WhatsAppChatListItem>();
      for (const m of rows) {
        const id =
          m.conversationId ||
          (m.isGroup
            ? (m.groupName || m.senderPhone || "unknown")
            : m.senderPhone
              ? `${String(m.senderPhone).replace(/@.*/, "")}@c.us`
              : "unknown");
        if (!id || id === "unknown") continue;
        const ts = m.createdAt ? new Date(m.createdAt).getTime() : 0;
        const existing = map.get(id);
        if (!existing || ts > existing.timestamp) {
          map.set(id, {
            id,
            name: m.isGroup ? (m.groupName || m.senderName || id) : (m.senderName || m.senderPhone || id),
            isGroup: !!m.isGroup,
            unreadCount: existing?.unreadCount || 0,
            timestamp: ts,
            lastMessage: m.content || "",
            lastMessageFromMe: m.direction === "outbound",
            pinned: false,
            archived: false,
          });
        }
      }
      return Array.from(map.values()).sort((a, b) => b.timestamp - a.timestamp);
    } catch (e) {
      console.error("[WhatsApp] DB chat list fallback failed:", (e as Error).message);
      return [];
    }
  }

  /** Format chats for Conversations UI (WhatsApp Web style list) */
  async listChatsForUi(): Promise<WhatsAppChatListItem[]> {
    const CACHE_MS = 15000;
    if (this.chatCache.length > 0 && Date.now() - this.chatCacheAt < CACHE_MS) {
      if (!this.refreshingChats) {
        this.refreshingChats = true;
        this.refreshChatCache()
          .catch(() => {})
          .finally(() => {
            this.refreshingChats = false;
          });
      }
      return this.chatCache;
    }

    const mapped = await this.buildChatListMapped();
    if (mapped.length > 0) {
      this.chatCache = mapped;
      this.chatCacheAt = Date.now();
    } else if (this.chatCache.length > 0) {
      return this.chatCache;
    }
    return mapped;
  }

  private async refreshChatCache(): Promise<void> {
    const mapped = await this.buildChatListMapped();
    if (mapped.length > 0) {
      this.chatCache = mapped;
      this.chatCacheAt = Date.now();
    }
  }

  private async buildChatListMapped(): Promise<WhatsAppChatListItem[]> {
    const chats = await this.getChats();
    let mapped = chats
      .filter((c: any) => {
        const id = c.id?._serialized || c.id || "";
        return (
          id &&
          id !== "status@broadcast" &&
          !String(id).includes("@broadcast") &&
          !String(id).includes("@newsletter")
        );
      })
      .map((c: any) => {
        const id = (c.id?._serialized || c.id) as string;
        const last = c.lastMessage;
        const lastType = last?.type || null;
        const lastBody = formatMessagePreview(last?.body, lastType);
        const ts = toMsTimestamp(c.timestamp || last?.timestamp || 0);
        return {
          id,
          name: (c.name || c.id?.user || id) as string,
          isGroup: !!c.isGroup || String(id).includes("@g.us"),
          unreadCount: Number(c.unreadCount || 0),
          timestamp: ts,
          lastMessage: lastBody,
          lastMessageFromMe: !!last?.fromMe,
          pinned: !!c.pinned,
          archived: !!c.archived,
          _noise: isNoiseChatPreview(lastBody, lastType),
        } as WhatsAppChatListItem & { _noise?: boolean };
      })
      .filter((c) => !(c as any)._noise || c.unreadCount > 0 || c.pinned)
      .map(({ _noise, ...rest }: any) => rest as WhatsAppChatListItem)
      .sort((a, b) => {
        if (a.pinned && !b.pinned) return -1;
        if (!a.pinned && b.pinned) return 1;
        return b.timestamp - a.timestamp;
      });

    if (mapped.length === 0) {
      console.log("[WhatsApp] Live chat list empty — using DB fallback");
      mapped = await this.listChatsFromDb();
    }
    return mapped;
  }

  private async fetchChatMessagesFromDb(
    chatId: string,
    limit: number,
  ): Promise<{ messages: any[]; hasMore: boolean }> {
    const { storage } = await import("../storage");
    const phone = chatId.replace(/@.*/, "");
    let rows = await storage.getMessages({ conversationId: chatId, limit });
    if (rows.length === 0 && phone) {
      const all = await storage.getMessages({ platform: "whatsapp", limit: 300 });
      rows = all
        .filter(
          (m) =>
            m.conversationId === chatId ||
            m.conversationId === phone ||
            m.senderPhone === phone ||
            m.senderPhone === chatId,
        )
        .slice(0, limit);
    }
    const messages = [...rows].reverse().map((m) => {
      let metadata: any = m.metadata;
      if (typeof metadata === "string") {
        try {
          metadata = JSON.parse(metadata);
        } catch {
          metadata = null;
        }
      }
      const content = m.content || "";
      if (
        !metadata?.mediaUrl &&
        this.looksLikeBase64Media(content) &&
        (m.messageType === "image" || m.messageType === "sticker" || this.looksLikeBase64Media(content))
      ) {
        const saved = this.saveBase64Media(
          content,
          m.messageId || String(m.id),
          m.messageType === "sticker" ? "sticker" : "image",
        );
        if (saved) {
          metadata = saved;
          // Fire-and-forget persist
          storage.updateMessage(m.id, { metadata: saved as any, content: formatMessagePreview("", saved.mediaType) } as any).catch(() => {});
        }
      }
      return {
        ...m,
        content: metadata?.mediaUrl ? formatMessagePreview(content, m.messageType) : content,
        metadata,
        createdAt: m.createdAt ? new Date(m.createdAt).toISOString() : new Date().toISOString(),
      };
    });
    return { messages, hasMore: rows.length >= limit };
  }

  /**
   * Fetch messages for one chat (like opening a chat in WhatsApp Web).
   * Falls back to Store page evaluate, then DB history.
   */
  async fetchChatMessages(
    chatId: string,
    opts: { limit?: number; before?: string } = {},
  ): Promise<{ messages: any[]; hasMore: boolean }> {
    if (!this.client || !this.status.isReady) {
      return this.fetchChatMessagesFromDb(chatId, opts.limit || 50);
    }

    const limit = Math.min(Math.max(opts.limit || 50, 1), 150);
    const { storage } = await import("../storage");
    const MEDIA_TYPES = new Set(["image", "sticker", "video", "ptt", "audio", "document"]);

    const persistAndNormalize = async (
      raw: Array<{
        messageId: string;
        body: string;
        type: string;
        fromMe: boolean;
        timestamp: number;
        senderName?: string;
        notifyName?: string;
        hasMedia?: boolean;
        caption?: string;
        thumbnail?: string;
      }>,
      meta: { isGroup: boolean; phone: string; chatName: string },
      wwebMsgs?: any[],
    ) => {
      const normalized: any[] = [];

      for (let i = 0; i < raw.length; i++) {
        const m = raw[i];
        try {
          const messageId = m.messageId;
          if (!messageId || messageId === "[object Object]") continue;
          const direction = m.fromMe ? "outbound" : "inbound";
          const msgType = m.type === "chat" ? "text" : m.type || "text";
          const thumbSrc =
            (m.thumbnail && this.looksLikeBase64Media(m.thumbnail) ? m.thumbnail : "") ||
            (this.looksLikeBase64Media(m.body || "") ? m.body : "");
          const textForPreview =
            m.caption ||
            (!this.looksLikeBase64Media(m.body || "") ? m.body : "") ||
            "";
          const content =
            formatMessagePreview(textForPreview, m.type) ||
            (msgType !== "text" ? `[${msgType}]` : "");
          const createdAt = new Date(toMsTimestamp(m.timestamp) || Date.now());
          const contactName = m.fromMe
            ? "أنت"
            : m.notifyName || m.senderName || meta.chatName || meta.phone;

          let existing = await storage.getMessageByMessageId(messageId);
          let mediaMeta: any =
            existing?.metadata && typeof existing.metadata === "object"
              ? { ...(existing.metadata as any) }
              : typeof existing?.metadata === "string"
                ? (() => {
                    try {
                      return JSON.parse(existing.metadata as any);
                    } catch {
                      return null;
                    }
                  })()
                : null;

          // WhatsApp Web style: ALWAYS materialize thumbnail for media (instant display)
          // Full-quality download is optional / on-demand — never block chat open on it
          if (
            (m.hasMedia || MEDIA_TYPES.has(msgType) || thumbSrc) &&
            !mediaMeta?.mediaUrl &&
            !mediaMeta?.thumbnailUrl &&
            thumbSrc
          ) {
            const saved = this.saveBase64Media(
              thumbSrc,
              `thumb_${messageId}`,
              msgType === "sticker" ? "sticker" : msgType === "video" ? "video" : "image",
            );
            if (saved) {
              mediaMeta = {
                hasMedia: true,
                mediaType: MEDIA_TYPES.has(msgType) ? msgType : saved.mediaType,
                // Use thumbnail as display URL immediately (WA Web behavior)
                mediaUrl: saved.mediaUrl,
                thumbnailUrl: saved.mediaUrl,
                mediaPath: saved.mediaPath,
                mediaFilename: saved.mediaFilename,
                mediaMimetype: saved.mediaMimetype,
                isThumbnail: true,
              };
            }
          }

          // History open: NEVER full-download (WA Web — preview now, HD on demand).
          // Full media via POST /messages/:id/media only.

          if (!existing) {
            existing = await storage.createMessage({
              messageId,
              webhookId: "wa-history",
              senderName: contactName,
              senderPhone: meta.phone,
              senderPlatform: "whatsapp",
              content,
              messageType: msgType,
              status: "success",
              responseMethod: "history",
              direction,
              isGroup: meta.isGroup,
              groupName: meta.isGroup ? meta.chatName : undefined,
              conversationId: chatId,
              metadata: mediaMeta || undefined,
            } as any);
          } else {
            const updates: any = {};
            if (existing.conversationId !== chatId) {
              updates.conversationId = chatId;
              updates.direction = direction;
            }
            const prevMeta =
              existing.metadata && typeof existing.metadata === "object"
                ? (existing.metadata as any)
                : null;
            if (
              mediaMeta?.mediaUrl &&
              (!prevMeta?.mediaUrl || (!!mediaMeta.isThumbnail === false && prevMeta?.isThumbnail))
            ) {
              updates.metadata = mediaMeta;
              updates.messageType = mediaMeta.mediaType || existing.messageType;
              if (!existing.content || this.looksLikeBase64Media(String(existing.content))) {
                updates.content = content || formatMessagePreview("", mediaMeta.mediaType);
              }
            }
            if (Object.keys(updates).length) {
              existing = await storage.updateMessage(existing.id, updates);
            }
          }

          normalized.push({
            id: existing?.id,
            messageId,
            senderName: contactName,
            senderPhone: meta.phone,
            senderPlatform: "whatsapp",
            content,
            messageType: msgType,
            status: "success",
            direction,
            isGroup: meta.isGroup,
            groupName: meta.isGroup ? meta.chatName : undefined,
            conversationId: chatId,
            createdAt: createdAt.toISOString(),
            fromMe: !!m.fromMe,
            metadata: mediaMeta || (existing as any)?.metadata || undefined,
          });
        } catch (e) {
          console.error("[WhatsApp] Failed to normalize history message:", (e as Error).message);
        }
      }
      normalized.sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );
      return normalized;
    };

    // Baseline from DB (instant). Enrich/sync from WhatsApp under lock.
    // Pull a wider DB window so sparse live sync still shows known history.
    const dbResult = await this.fetchChatMessagesFromDb(chatId, Math.max(limit, 100));

    const mergeById = (primary: any[], extra: any[]) => {
      const map = new Map<string, any>();
      for (const m of primary) {
        if (m?.messageId) map.set(String(m.messageId), m);
      }
      for (const m of extra) {
        if (!m?.messageId) continue;
        const id = String(m.messageId);
        const prev = map.get(id);
        if (!prev) {
          map.set(id, m);
          continue;
        }
        const prevMeta = prev.metadata || {};
        const nextMeta = m.metadata || {};
        const betterMeta =
          nextMeta.mediaUrl && (!prevMeta.mediaUrl || (prevMeta.isThumbnail && !nextMeta.isThumbnail))
            ? nextMeta
            : prevMeta.mediaUrl
              ? prevMeta
              : nextMeta.mediaUrl
                ? nextMeta
                : prevMeta || nextMeta;
        map.set(id, {
          ...prev,
          ...m,
          content: m.content && !this.looksLikeBase64Media(String(m.content)) ? m.content : prev.content,
          messageType:
            m.messageType && m.messageType !== "text" ? m.messageType : prev.messageType,
          metadata: betterMeta && Object.keys(betterMeta).length ? betterMeta : prev.metadata || m.metadata,
        });
      }
      return Array.from(map.values()).sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime(),
      );
    };

    /** Keep last `limit` msgs, or the page older than `before` (WA Web scroll-up). */
    const pageMessages = (all: any[], lim: number, before?: string) => {
      if (!before) return all.slice(-lim);
      const idx = all.findIndex((m) => String(m.messageId) === String(before));
      if (idx <= 0) return all.slice(0, Math.min(lim, all.length));
      const start = Math.max(0, idx - lim);
      return all.slice(start, idx);
    };

    return this.withLock(async () => {
    let liveNormalized: any[] = [];
    let liveHasMore = false;
    const beforeId = opts.before || undefined;

    // Primary path: open+sync chat like WhatsApp Web, then loadEarlier until window filled
    try {
      const page = this.client.pupPage;
      if (page) {
        // Soft open/sync so WA pulls history from the phone (needed for sparse chats)
        try {
          await this.client.syncHistory(chatId);
        } catch {
          /* optional */
        }
        try {
          if (this.client.interface?.openChatWindow) {
            await this.client.interface.openChatWindow(chatId);
          }
        } catch {
          /* optional — some builds reject headless open */
        }

        const pack = await page.evaluate(
          new Function(
            "chatId",
            "lim",
            "beforeId",
            `
            return (async function () {
              if (!window.WWebJS || !window.WWebJS.getChat) return null;
              var chat = null;
              try {
                chat = await window.WWebJS.getChat(chatId, { getAsModel: false });
              } catch (e) { chat = null; }
              if (!chat) return null;

              // Request history transfer from companion phone when available
              try {
                if (chat.endOfHistoryTransferType === 0 && window.Store && window.Store.HistorySync) {
                  await window.Store.HistorySync.sendPeerDataOperationRequest(3, { chatId: chat.id });
                }
              } catch (e) {}

              // Opening the chat forces WA to populate msgs (same as clicking a chat in WA Web)
              try {
                if (window.Store && window.Store.Cmd && window.Store.Cmd.openChatBottom) {
                  await window.Store.Cmd.openChatBottom({ chat: chat });
                }
              } catch (e) {}

              function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
              function msgFilter(m) { return m && !m.isNotification; }
              function getMsgs() {
                try {
                  return (chat.msgs && chat.msgs.getModelsArray)
                    ? chat.msgs.getModelsArray().filter(msgFilter)
                    : [];
                } catch (e) { return []; }
              }

              await sleep(400);

              var msgs = getMsgs();
              var stagnant = 0;
              var rounds = 0;
              var target = Math.max(lim * 2, lim + 20); // load extra buffer for pagination
              while (msgs.length < target && stagnant < 4 && rounds < 25) {
                rounds++;
                var beforeCount = msgs.length;
                var loaded = null;
                try {
                  if (window.Store && window.Store.ConversationMsgs && window.Store.ConversationMsgs.loadEarlierMsgs) {
                    loaded = await window.Store.ConversationMsgs.loadEarlierMsgs(chat, chat.msgs);
                  } else if (chat.loadEarlierMsgs) {
                    loaded = await chat.loadEarlierMsgs();
                  }
                } catch (e) { loaded = null; }
                msgs = getMsgs();
                if (!loaded || !loaded.length || msgs.length <= beforeCount) {
                  stagnant++;
                  await sleep(350);
                } else {
                  stagnant = 0;
                }
              }

              function toB64(p) {
                try {
                  if (!p) return "";
                  if (typeof p === "string") return p;
                  if (p._b64) return p._b64;
                  var bytes = p instanceof Uint8Array ? p : (p.buffer ? new Uint8Array(p.buffer) : null);
                  if (!bytes || !bytes.length) return "";
                  var s = "";
                  var chunk = 0x8000;
                  for (var j = 0; j < bytes.length; j += chunk) {
                    s += String.fromCharCode.apply(null, Array.from(bytes.subarray(j, j + chunk)));
                  }
                  return btoa(s);
                } catch (e) { return ""; }
              }

              function serializeMsgId(m) {
                var mid = m && m.id;
                if (!mid) return "";
                if (typeof mid === "string") return mid;
                if (mid._serialized) return mid._serialized;
                try {
                  if (typeof mid.toString === "function") {
                    var s = mid.toString();
                    if (s && s.indexOf("[object") !== 0) return s;
                  }
                } catch (e) {}
                var remote = "";
                try {
                  remote = (mid.remote && (mid.remote._serialized || mid.remote)) || "";
                } catch (e) {}
                var iid = mid.id != null ? String(mid.id) : "";
                if (remote && iid) {
                  return (mid.fromMe ? "true" : "false") + "_" + remote + "_" + iid;
                }
                return "";
              }

              msgs.sort(function (a, b) { return (a.t > b.t) ? 1 : -1; });

              var slice = msgs;
              if (beforeId) {
                var idx = -1;
                for (var i = 0; i < msgs.length; i++) {
                  if (serializeMsgId(msgs[i]) === beforeId) { idx = i; break; }
                }
                if (idx > 0) slice = msgs.slice(Math.max(0, idx - lim), idx);
                else slice = msgs.slice(0, Math.min(lim, msgs.length));
              } else {
                slice = msgs.slice(-lim);
              }

              var endType = typeof chat.endOfHistoryTransferType === "number" ? chat.endOfHistoryTransferType : -1;
              // hasMore: either we filled the page, or WA still has unsynced history, or more in memory above the page
              var hasMore = false;
              if (beforeId) {
                var bidx = msgs.findIndex(function (m) { return serializeMsgId(m) === beforeId; });
                hasMore = bidx > lim || (bidx < 0 && msgs.length >= lim) || endType === 0;
              } else {
                hasMore = msgs.length > lim || endType === 0 || stagnant < 4 && rounds >= 25;
                // if we got a full page, assume more may exist (WA Web behavior)
                if (slice.length >= lim) hasMore = true;
              }

              return {
                isGroup: !!chat.isGroup || String(chatId).indexOf("@g.us") >= 0,
                name: chat.name || chat.formattedTitle || chatId,
                phone: (chat.id && chat.id.user) || String(chatId).replace(/@.*/, ""),
                totalInMemory: msgs.length,
                hasMore: !!hasMore,
                endOfHistoryTransferType: endType,
                messages: slice.map(function (m) {
                  var preview =
                    toB64(m.mediaData && m.mediaData.preview) ||
                    toB64(m.preview) ||
                    "";
                  if (!preview && m.body && (String(m.body).indexOf("/9j/") === 0 || String(m.body).indexOf("iVBOR") === 0)) {
                    preview = m.body;
                  }
                  var bodyText = m.caption || ((m.type === "chat" || m.type === "text") ? (m.body || "") : "") || "";
                  if (bodyText && (String(bodyText).indexOf("/9j/") === 0 || String(bodyText).indexOf("iVBOR") === 0)) bodyText = "";
                  return {
                    messageId: serializeMsgId(m),
                    body: bodyText,
                    thumbnail: preview,
                    caption: bodyText,
                    type: m.type || "chat",
                    fromMe: !!(m.id && m.id.fromMe) || !!m.fromMe,
                    timestamp: m.t || m.timestamp || 0,
                    notifyName: m.notifyName || (m.senderObj && m.senderObj.pushname) || "",
                    hasMedia: !!(m.mediaData || ["image","video","ptt","sticker","document","audio"].indexOf(m.type) >= 0)
                  };
                }).filter(function (x) { return !!x.messageId; })
              };
            })();
            `,
          ) as (...args: any[]) => any,
          chatId,
          limit,
          beforeId || null,
        );

        if (pack?.messages?.length) {
          console.log(
            `[WhatsApp] WWebJS msgs: ${pack.messages.length}/${pack.totalInMemory || "?"} for ${chatId} hasMore=${pack.hasMore}`,
          );
          liveHasMore = !!pack.hasMore;
          liveNormalized = await persistAndNormalize(pack.messages, {
            isGroup: pack.isGroup,
            phone: pack.phone,
            chatName: pack.name,
          });
        }
      }
    } catch (e) {
      console.error("[WhatsApp] WWebJS msgs path failed:", (e as Error).message);
    }

    // Fallback: classic getChatById + fetchMessages (often throws "r")
    if (liveNormalized.length === 0) {
    try {
      const chat = await this.client.getChatById(chatId);
      if (!chat) throw new Error("Chat not found");

      const fetchOpts: any = { limit };
      if (opts.before) {
        try {
          const beforeMsg = await this.client.getMessageById(opts.before);
          if (beforeMsg) fetchOpts.before = beforeMsg.id;
        } catch {
          /* ignore */
        }
      }

      const rawMsgs: any[] = await chat.fetchMessages(fetchOpts);
      const raw = rawMsgs.map((m: any) => {
        const caption = m.caption || "";
        const thumb = this.extractMsgThumbnail(m);
        const body = m.body || "";
        const bodyText =
          caption ||
          (!this.looksLikeBase64Media(body) ? body : "") ||
          "";
        return {
          messageId: this.serializeWaId(m.id),
          body: bodyText,
          thumbnail: thumb,
          caption: bodyText,
          type: m.type || "chat",
          fromMe: !!m.fromMe,
          timestamp: m.timestamp || 0,
          senderName: undefined as string | undefined,
          notifyName: m._data?.notifyName,
          hasMedia: !!m.hasMedia || MEDIA_TYPES.has(m.type),
        };
      });
      liveNormalized = await persistAndNormalize(raw, {
        isGroup: !!chat.isGroup,
        phone: chat.id?.user || chatId.replace(/@.*/, ""),
        chatName: chat.name || chatId,
      });
    } catch (e) {
      console.error("[WhatsApp] fetchChatMessages getChatById failed:", (e as Error).message);
    }
    }

    // Always hydrate missing media thumbnails for known DB ids (WA Web preview)
    try {
      const page = this.client.pupPage;
      const baseline = mergeById(dbResult.messages, liveNormalized);
      const needIds = baseline
        .filter((m: any) => {
          const mt = m.messageType;
          const meta = m.metadata || {};
          return (
            ["image", "video", "sticker", "ptt", "audio", "document"].includes(mt) &&
            !meta.mediaUrl &&
            m.messageId
          );
        })
        .map((m: any) => String(m.messageId))
        .slice(0, 40);

      if (page && needIds.length) {
        const thumbs = await page.evaluate(
          new Function(
            "ids",
            `
            return (async function () {
              var Store = window.Store;
              if (!Store || !Store.Msg) return [];
              function toB64(p) {
                try {
                  if (!p) return "";
                  if (typeof p === "string") return p;
                  if (p._b64) return p._b64;
                  var bytes = p instanceof Uint8Array ? p : (p.buffer ? new Uint8Array(p.buffer) : null);
                  if (!bytes || !bytes.length) return "";
                  var s = "";
                  var chunk = 0x8000;
                  for (var j = 0; j < bytes.length; j += chunk) {
                    s += String.fromCharCode.apply(null, Array.from(bytes.subarray(j, j + chunk)));
                  }
                  return btoa(s);
                } catch (e) { return ""; }
              }
              var out = [];
              for (var i = 0; i < ids.length; i++) {
                var id = ids[i];
                var m = null;
                try { m = Store.Msg.get(id); } catch (e) {}
                if (!m && Store.Msg.getMessagesById) {
                  try {
                    var res = await Store.Msg.getMessagesById([id]);
                    m = res && res.messages && res.messages[0];
                  } catch (e) {}
                }
                if (!m) continue;
                var preview =
                  toB64(m.mediaData && m.mediaData.preview) ||
                  toB64(m.preview) ||
                  (m.body && (String(m.body).indexOf("/9j/") === 0 || String(m.body).indexOf("iVBOR") === 0) ? m.body : "");
                if (!preview) continue;
                out.push({
                  messageId: id,
                  body: m.caption || "",
                  thumbnail: preview,
                  caption: m.caption || "",
                  type: m.type || "image",
                  fromMe: !!(m.id && m.id.fromMe) || !!m.fromMe,
                  timestamp: m.t || 0,
                  hasMedia: true
                });
              }
              return out;
            })();
            `,
          ) as (...args: any[]) => any,
          needIds,
        );

        if (Array.isArray(thumbs) && thumbs.length) {
          console.log(`[WhatsApp] Hydrated ${thumbs.length}/${needIds.length} media thumbs for ${chatId}`);
          const hydrated = await persistAndNormalize(thumbs, {
            isGroup: chatId.includes("@g.us"),
            phone: chatId.replace(/@.*/, ""),
            chatName: chatId,
          });
          liveNormalized = mergeById(liveNormalized, hydrated);
        } else {
          console.log(`[WhatsApp] No Store previews for ${needIds.length} media msgs in ${chatId}`);
        }
      }
    } catch (e) {
      console.error("[WhatsApp] media hydrate failed:", (e as Error).message);
    }

    if (liveNormalized.length > 0 || dbResult.messages.length > 0) {
      const merged = mergeById(dbResult.messages, liveNormalized);
      const paged = pageMessages(merged, limit, beforeId);
      // Prefer live hasMore; also true if we truncated the merge window
      const hasMore =
        liveHasMore ||
        paged.length >= limit ||
        (beforeId ? merged.length > paged.length : merged.length > paged.length);
      return { messages: paged, hasMore };
    }

    return dbResult;
    }, "fetchChatMessages");
  }

  /** Mark chat as seen (clears unread on WhatsApp) */
  async markChatSeen(chatId: string): Promise<boolean> {
    if (!this.client || !this.status.isReady) return false;
    try {
      const chat = await this.client.getChatById(chatId);
      if (!chat) return false;
      await chat.sendSeen();
      return true;
    } catch (error) {
      console.error("[WhatsApp] markChatSeen error:", error);
      return false;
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
      const allChats: any[] = await this.getChats();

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

          // Always use full WhatsApp JID as conversationId (like WhatsApp Web)
          const chatIdSerialized: string = chat.id._serialized;
          const convId: string = chatIdSerialized;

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
  getStatus(): WhatsAppStatus & { provider: "web" } {
    return { ...this.status, provider: "web" };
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
