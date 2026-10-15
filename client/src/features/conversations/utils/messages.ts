// Message helpers for the WhatsApp conversations page: logging, sanitizing, validation, sounds.

// ═══════════════════════════════════════════
// LOGGER (Task 7)
// ═══════════════════════════════════════════
export const LOG_LEVELS = { INFO: "INFO", WARN: "WARN", ERROR: "ERROR", DEBUG: "DEBUG", SECURITY: "SECURITY" } as const;

export class ConversationLogger {
  private logs: Array<{ timestamp: string; level: string; action: string; details?: string }> = [];
  private maxLogs = 500;

  private maskPhone(phone: string): string {
    if (!phone || phone.length < 6) return "***";
    return phone.slice(0, 3) + "****" + phone.slice(-3);
  }

  private sanitize(data: any): any {
    if (typeof data === "string") {
      return data.replace(/\b\d{10,15}\b/g, (m: string) => this.maskPhone(m));
    }
    if (typeof data === "object" && data !== null) {
      const clean: any = {};
      for (const [k, v] of Object.entries(data)) {
        if (["password", "token", "secret", "apikey", "authorization"].includes(k.toLowerCase())) {
          clean[k] = "[REDACTED]";
        } else if (k === "phone" || k === "senderPhone") {
          clean[k] = this.maskPhone(String(v));
        } else {
          clean[k] = this.sanitize(v);
        }
      }
      return clean;
    }
    return data;
  }

  log(level: string, action: string, details?: any) {
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      action,
      details: details ? JSON.stringify(this.sanitize(details)) : undefined,
    };
    this.logs.push(entry);
    if (this.logs.length > this.maxLogs) {
      this.logs.shift();
    }
    const style = level === "ERROR" ? "color: red" : level === "WARN" ? "color: orange" : level === "SECURITY" ? "color: magenta" : "color: #888";
    console.log(`%c[${entry.timestamp}] [${level}] ${action}`, style, details ? this.sanitize(details) : "");
  }

  getLogs() { return [...this.logs]; }
  clear() { this.logs = []; }
}

export const logger = new ConversationLogger();

// ═══════════════════════════════════════════
// SECURITY UTILS (Task 8)
// ═══════════════════════════════════════════
export function sanitizeContent(text: string): string {
  return text
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/javascript:/gi, "")
    .replace(/on\w+=/gi, "");
}

/** Clean chat-list / bubble content (hide base64 / protocol junk) */
export function cleanMessageContent(text: string, truncateAt = 0): string {
  const t = sanitizeContent(text || "").trim();
  if (!t) return truncateAt ? "…" : "";
  if (
    t.length > 80 &&
    (/^\/9j\//.test(t) || /^iVBOR/.test(t) || /^data:image\//i.test(t) || /^[A-Za-z0-9+/=\s]{100,}$/.test(t.slice(0, 200)))
  ) {
    return "📷 صورة";
  }
  const labels: Record<string, string> = {
    "[image]": "📷 صورة",
    "[video]": "🎬 فيديو",
    "[ptt]": "🎤 رسالة صوتية",
    "[audio]": "🎵 مقطع صوتي",
    "[document]": "📄 مستند",
    "[sticker]": "ملصق",
    "[call_log]": "📞 مكالمة",
    "[gp2]": "إشعار مجموعة",
    "[e2e_notification]": "إشعار",
    "[location]": "📍 موقع",
  };
  const labeled = labels[t.toLowerCase()];
  if (labeled) return labeled;
  if (truncateAt > 0 && t.length > truncateAt) return t.slice(0, truncateAt - 1) + "…";
  return t;
}

export function formatChatPreview(text: string): string {
  return cleanMessageContent(text, 60);
}

export function maskPhoneForDisplay(phone: string, showFull = false): string {
  if (showFull || !phone || phone.length < 6) return phone || "غير معروف";
  // Hide raw WhatsApp JIDs in list by default
  if (phone.includes("@g.us")) return "مجموعة";
  if (phone.includes("@")) return "محادثة واتساب";
  return phone.slice(0, 4) + "••••" + phone.slice(-3);
}

export function detectSuspiciousInput(text: string): { suspicious: boolean; reason?: string } {
  const patterns = [
    { regex: /<script/i, reason: "محاولة حقن سكربت" },
    { regex: /javascript:/i, reason: "محاولة تنفيذ JavaScript" },
    { regex: /on(error|load|click|mouse)=/i, reason: "محاولة حقن أحداث" },
    { regex: /SELECT.*FROM|DROP\s+TABLE|INSERT\s+INTO|DELETE\s+FROM/i, reason: "محاولة حقن SQL" },
    { regex: /\{\{.*\}\}|\$\{.*\}/i, reason: "محاولة حقن قوالب" },
  ];
  for (const p of patterns) {
    if (p.regex.test(text)) {
      logger.log(LOG_LEVELS.SECURITY, "Suspicious input detected", { reason: p.reason });
      return { suspicious: true, reason: p.reason };
    }
  }
  return { suspicious: false };
}

// ═══════════════════════════════════════════
// FILE UPLOAD VALIDATION (Task 3)
// ═══════════════════════════════════════════
export const FILE_LIMITS = {
  image: { maxSize: 16 * 1024 * 1024, types: ["image/jpeg", "image/png", "image/gif", "image/webp"], label: "صورة" },
  video: { maxSize: 64 * 1024 * 1024, types: ["video/mp4", "video/3gpp", "video/quicktime"], label: "فيديو" },
  document: { maxSize: 100 * 1024 * 1024, types: ["application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "text/plain", "application/zip", "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"], label: "مستند" },
};

export function validateFile(file: File, type: keyof typeof FILE_LIMITS): { valid: boolean; error?: string } {
  const limit = FILE_LIMITS[type];
  if (!limit.types.includes(file.type)) {
    return { valid: false, error: `نوع الملف غير مدعوم. الأنواع المسموحة: ${limit.types.join(", ")}` };
  }
  if (file.size > limit.maxSize) {
    return { valid: false, error: `حجم الملف كبير جداً. الحد الأقصى: ${(limit.maxSize / 1024 / 1024).toFixed(0)} ميغابايت` };
  }
  return { valid: true };
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

// ═══════════════════════════════════════════
// INPUT VALIDATION (Task 6)
// ═══════════════════════════════════════════
export const MAX_MESSAGE_LENGTH = 4096;

export function validateMessageInput(text: string): { valid: boolean; error?: string; warning?: string } {
  const trimmed = text.trim();
  if (trimmed.length < 1) {
    return { valid: false, error: "لا يمكن إرسال رسالة فارغة" };
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    return { valid: false, error: `الرسالة طويلة جداً (${trimmed.length}/${MAX_MESSAGE_LENGTH} حرف)` };
  }
  const suspicious = detectSuspiciousInput(trimmed);
  if (suspicious.suspicious) {
    return { valid: false, error: `تم رفض الرسالة: ${suspicious.reason}` };
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH * 0.8) {
    return { valid: true, warning: `الرسالة طويلة (${trimmed.length}/${MAX_MESSAGE_LENGTH})` };
  }
  return { valid: true };
}

// ═══════════════════════════════════════════
// NOTIFICATION SOUND (Feature 11)
// ═══════════════════════════════════════════
export const notificationSound = (() => {
  try {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    return {
      play: () => {
        try {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.setValueAtTime(880, ctx.currentTime);
          osc.frequency.setValueAtTime(1100, ctx.currentTime + 0.1);
          gain.gain.setValueAtTime(0.3, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
          osc.start(ctx.currentTime);
          osc.stop(ctx.currentTime + 0.3);
        } catch {}
      },
    };
  } catch {
    return { play: () => {} };
  }
})();
