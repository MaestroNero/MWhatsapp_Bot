import { useState, useRef, useCallback, useEffect } from "react";
import { Loader2, Image, Video, FileText, Download } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { shouldAutoDownload } from "../utils/media-settings";

/** WhatsApp Web style: show thumbnail now; full download optional */
export function MediaPreview({
  metadata,
  messageType,
  messageId,
  content,
  onImageClick,
}: {
  metadata: any;
  messageType: string;
  messageId?: string;
  content?: string;
  onImageClick?: (url: string) => void;
}) {
  const [meta, setMeta] = useState<any>(metadata);
  const [loadingFull, setLoadingFull] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (metadata?.mediaUrl || metadata?.thumbnailUrl) {
      setMeta(metadata);
      setFailed(false);
      return;
    }
    const raw = (content || "").trim();
    if (raw.length > 80 && (/^\/9j\//.test(raw) || /^iVBOR/.test(raw) || /^data:image\//i.test(raw))) {
      const dataUrl = raw.startsWith("data:") ? raw : `data:image/jpeg;base64,${raw}`;
      setMeta({
        hasMedia: true,
        mediaType: messageType === "sticker" ? "sticker" : "image",
        mediaUrl: dataUrl,
        thumbnailUrl: dataUrl,
        isThumbnail: true,
      });
      setFailed(false);
      return;
    }
    setMeta(metadata || null);
    setFailed(false);
  }, [metadata, content, messageType]);

  const type = meta?.mediaType || messageType;
  const isMediaType = ["image", "sticker", "video", "ptt", "audio", "document"].includes(type);
  const displayUrl = meta?.mediaUrl || meta?.thumbnailUrl || null;
  const isPreviewOnly = !displayUrl || !!meta?.isThumbnail;
  // Auto-download full quality when the user enabled it for this media type
  const needsFull = isMediaType && !!messageId && !failed && isPreviewOnly && shouldAutoDownload(type);

  const loadingRef = useRef(false);

  /** Fetch full-quality file; returns its URL (or null). Safe to call repeatedly. */
  const loadFull = useCallback(async (): Promise<string | null> => {
    if (!messageId || loadingRef.current) return null;
    loadingRef.current = true;
    setLoadingFull(true);
    try {
      const res = await apiRequest(
        "POST",
        `/api/whatsapp/messages/${encodeURIComponent(messageId)}/media`,
        {},
      );
      const data = await res.json();
      if (data?.metadata?.mediaUrl) {
        setMeta({ ...data.metadata, isThumbnail: false });
        setFailed(false);
        return data.metadata.mediaUrl as string;
      }
      setFailed(true);
      return null;
    } catch {
      setFailed(true);
      return null;
    } finally {
      loadingRef.current = false;
      setLoadingFull(false);
    }
  }, [messageId]);

  useEffect(() => {
    if (!needsFull || !messageId) return;
    loadFull();
  }, [needsFull, messageId, loadFull]);

  /** WhatsApp behaviour: tapping a preview downloads the full file, then opens it. */
  const openFullSize = useCallback(async () => {
    if (displayUrl && !isPreviewOnly) {
      onImageClick?.(displayUrl);
      return;
    }
    const fullUrl = await loadFull();
    onImageClick?.(fullUrl || displayUrl || "");
  }, [displayUrl, isPreviewOnly, loadFull, onImageClick]);

  if (!isMediaType && !displayUrl) return null;

  if (type === "image" || type === "sticker") {
    if (displayUrl) {
      return (
        <button
          type="button"
          aria-label={isPreviewOnly ? "تحميل الصورة بالجودة الكاملة" : "عرض الصورة"}
          className="mb-0.5 rounded-lg overflow-hidden cursor-pointer max-w-[280px] relative block w-full"
          onClick={openFullSize}
        >
          <img
            src={displayUrl}
            alt=""
            loading="lazy"
            className={`w-full max-h-[360px] object-cover rounded-lg block bg-[#1d282f] transition-[filter] ${
              isPreviewOnly ? "blur-[1px]" : ""
            }`}
            onError={() => setFailed(true)}
          />
          {isPreviewOnly && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/25">
              {loadingFull ? (
                <span className="flex flex-col items-center gap-1.5">
                  <Loader2 className="w-8 h-8 animate-spin text-white drop-shadow" />
                  <span className="text-[11px] text-white/90 bg-black/50 px-2 py-0.5 rounded">جاري التحميل…</span>
                </span>
              ) : failed ? (
                <span className="px-3 py-1.5 rounded-full bg-black/60 text-[11px] text-white flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5" /> فشل — اضغط لإعادة المحاولة
                </span>
              ) : (
                <span className="px-3 py-1.5 rounded-full bg-black/60 text-[11px] text-white flex items-center gap-1.5">
                  <Download className="w-3.5 h-3.5" /> اضغط للتحميل
                </span>
              )}
            </span>
          )}
        </button>
      );
    }
    return (
      <button
        type="button"
        onClick={openFullSize}
        disabled={loadingFull || !messageId}
        className="mb-1 w-[220px] h-[160px] rounded-lg bg-[#1d282f] flex flex-col items-center justify-center gap-2 text-[#8696a0] hover:bg-[#243039] transition-colors"
      >
        {loadingFull ? <Loader2 className="w-6 h-6 animate-spin text-[#00a884]" /> : <Image className="w-8 h-8 opacity-70" />}
        <span className="text-[12px]">{loadingFull ? "جاري التحميل…" : "اضغط لعرض الصورة"}</span>
      </button>
    );
  }

  if (type === "video") {
    if (displayUrl && !isPreviewOnly && String(meta?.mediaMimetype || "").startsWith("video")) {
      return (
        <div className="mb-0.5 rounded-lg overflow-hidden max-w-[280px]">
          <video src={displayUrl} controls autoPlay className="w-full max-h-[320px] rounded-lg bg-black" preload="metadata" />
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={() => loadFull()}
        disabled={loadingFull || !messageId}
        className="mb-1 w-[220px] h-[160px] rounded-lg bg-[#1d282f] relative overflow-hidden flex items-center justify-center hover:bg-[#243039] transition-colors"
      >
        {displayUrl && (
          <img src={displayUrl} alt="" className="absolute inset-0 w-full h-full object-cover opacity-70" />
        )}
        <div className="relative z-10 w-12 h-12 rounded-full bg-black/50 flex items-center justify-center">
          {loadingFull ? <Loader2 className="w-6 h-6 animate-spin text-white" /> : <Video className="w-6 h-6 text-white" />}
        </div>
        <span className="absolute bottom-2 text-[11px] text-white/90 bg-black/40 px-2 py-0.5 rounded">
          {loadingFull ? "تحميل الفيديو…" : "تشغيل الفيديو"}
        </span>
      </button>
    );
  }

  if (type === "audio" || type === "ptt") {
    if (displayUrl && !isPreviewOnly) {
      return (
        <div className="mb-1 min-w-[220px]">
          <audio src={displayUrl} controls className="w-full max-w-[280px]" preload="metadata" />
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={() => loadFull()}
        disabled={loadingFull || !messageId}
        className="mb-1 px-4 py-3 rounded-lg bg-[#1d282f] text-[#e9edef] text-[13px] flex items-center gap-2 hover:bg-[#243039]"
      >
        {loadingFull ? <Loader2 className="w-4 h-4 animate-spin" /> : "🎤"}
        {loadingFull ? "جاري التحميل…" : "رسالة صوتية — اضغط للتشغيل"}
      </button>
    );
  }

  if (displayUrl) {
    return (
      <a href={displayUrl} download target="_blank" rel="noopener noreferrer"
        className="mb-1 inline-flex items-center gap-2 text-[13px] text-[#53bdeb]">
        <FileText className="w-4 h-4" /> {meta?.mediaFilename || "مستند"}
      </a>
    );
  }
  return (
    <button type="button" onClick={() => loadFull()} disabled={loadingFull || !messageId}
      className="mb-1 text-[13px] text-[#53bdeb] flex items-center gap-1">
      <FileText className="w-4 h-4" /> {loadingFull ? "…" : "تحميل المستند"}
    </button>
  );
}
