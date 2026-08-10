import type { MediaAutoDownloadSettings } from "../types";

export function getMediaSettings(): MediaAutoDownloadSettings {
  try {
    const stored = localStorage.getItem("mediaAutoDownload");
    if (stored) return JSON.parse(stored);
  } catch {}
  // WhatsApp Web defaults: previews show immediately, full quality on tap
  return { images: false, videos: false, audio: false, documents: false, maxSizeMB: 50 };
}

export function setMediaSettings(next: MediaAutoDownloadSettings) {
  localStorage.setItem("mediaAutoDownload", JSON.stringify(next));
}

export function shouldAutoDownload(mediaType?: string): boolean {
  const settings = getMediaSettings();
  if (!mediaType) return false;
  if (mediaType === "image" || mediaType === "sticker") return settings.images;
  if (mediaType === "video") return settings.videos;
  if (mediaType === "audio" || mediaType === "ptt") return settings.audio;
  if (mediaType === "document") return settings.documents;
  return false;
}
