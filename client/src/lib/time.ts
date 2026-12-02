/** Compact relative time for lists. Defaults to English; pass locale when available. */
export function relativeTime(iso: string, locale: "en" | "ar" = "en") {
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (locale === "ar") {
    if (diff < 60) return "الآن";
    if (diff < 3600) return `${Math.floor(diff / 60)} د`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} س`;
    if (diff < 7 * 86400) return `${Math.floor(diff / 86400)} ي`;
    return new Date(iso).toLocaleDateString("ar", { day: "numeric", month: "short" });
  }
  if (diff < 60) return "now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h`;
  if (diff < 7 * 86400) return `${Math.floor(diff / 86400)}d`;
  return new Date(iso).toLocaleDateString("en", { day: "numeric", month: "short" });
}

export function clockTime(iso: string, locale: "en" | "ar" = "en") {
  return new Date(iso).toLocaleTimeString(locale === "ar" ? "ar" : "en", { hour: "2-digit", minute: "2-digit" });
}

export function dayLabel(iso: string, locale: "en" | "ar" = "en") {
  const d = new Date(iso);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return locale === "ar" ? "اليوم" : "Today";
  if (d.toDateString() === yesterday.toDateString()) return locale === "ar" ? "أمس" : "Yesterday";
  return d.toLocaleDateString(locale === "ar" ? "ar" : "en", { weekday: "long", day: "numeric", month: "long" });
}
