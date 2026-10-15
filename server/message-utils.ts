// Pure helpers shared by every inbound-message path (webhook, WhatsApp live, manual actions).
// No I/O here so they stay trivially testable.

export function formatBlockDuration(seconds: number): string {
  if (seconds === 0) return "دائم";
  if (seconds >= 86400) return `${Math.floor(seconds / 86400)} يوم`;
  if (seconds >= 3600) return `${Math.floor(seconds / 3600)} ساعة`;
  return `${Math.ceil(seconds / 60)} دقيقة`;
}

export interface BlockNoticeOptions {
  durationSec: number;
  reason: string;
  customTemplate?: string | null;
  // Builds the default text when no custom template is configured.
  fallback?: (durationText: string, reason: string) => string;
}

export function defaultPolicyNotice(durationText: string, reason: string): string {
  return `🚫 تم حظرك لمدة ${durationText} بسبب مخالفة السياسة.\nالسبب: ${reason}\n\nسيتم رفع الحظر تلقائياً بعد انتهاء المدة.`;
}

export function defaultRuleNotice(durationText: string): string {
  return `🚫 تم حظرك لمدة ${durationText} بسبب مخالفة القواعد.\nسيتم رفع الحظر تلقائياً بعد انتهاء المدة.`;
}

export function buildBlockNotice({ durationSec, reason, customTemplate, fallback = defaultPolicyNotice }: BlockNoticeOptions): string {
  const durationText = formatBlockDuration(durationSec);
  if (customTemplate) return customTemplate.replace("{duration}", durationText).replace("{reason}", reason);
  return fallback(durationText, reason);
}

export function buildWarningNotice(count: number, max: number, word: string, customTemplate?: string | null): string {
  if (customTemplate) {
    return customTemplate.replace("{count}", String(count)).replace("{max}", String(max)).replace("{word}", word);
  }
  return `⚠️ تحذير (${count}/${max}): رسالتك تحتوي على محتوى غير مسموح به. عند تجاوز الحد سيتم حظرك تلقائياً.`;
}

export interface TemplateContext {
  name: string;
  phone: string;
  platform?: string | null;
  group?: string | null;
  now?: Date;
}

// Replaces {{name}}, {{phone}}, {{platform}}, {{group}}, {{date}}, {{time}} in a reply.
export function renderTemplateVars(text: string, ctx: TemplateContext): string {
  const now = ctx.now ?? new Date();
  return text
    .replace(/\{\{name\}\}/gi, ctx.name)
    .replace(/\{\{phone\}\}/gi, ctx.phone)
    .replace(/\{\{platform\}\}/gi, ctx.platform || "unknown")
    .replace(/\{\{group\}\}/gi, ctx.group || "")
    .replace(/\{\{date\}\}/gi, now.toLocaleDateString("ar-SA"))
    .replace(/\{\{time\}\}/gi, now.toLocaleTimeString("ar-SA"));
}

export interface MediaFields {
  mediaUrl?: string | null;
  mediaType?: string | null;
  mediaPath?: string | null;
  mediaFilename?: string | null;
  mediaMimetype?: string | null;
  isThumbnail?: boolean;
}

// Message metadata stored/emitted for messages that carry media; undefined otherwise.
export function mediaMetadata(msg: MediaFields) {
  if (!msg.mediaUrl) return undefined;
  return {
    hasMedia: true,
    mediaType: msg.mediaType,
    mediaUrl: msg.mediaUrl,
    mediaPath: msg.mediaPath,
    mediaFilename: msg.mediaFilename,
    mediaMimetype: msg.mediaMimetype,
    isThumbnail: !!msg.isThumbnail,
  };
}
