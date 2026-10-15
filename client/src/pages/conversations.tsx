import { LegacyWorkspaceImport } from "@/components/legacy-workspace-import";
import { usePermissions } from "@/hooks/use-permissions";
import { useWorkspace, conversationKey } from "@/hooks/use-workspace";
import { ConversationControls } from "@/components/conversation-controls";
import { useState, useRef, useMemo, useCallback, useEffect } from "react";
import { Layout } from "@/components/layout";
import {
  useContacts,
  useWhatsAppChats,
  useWhatsAppChatMessages,
  useMessages,
  markWhatsAppChatSeen,
  fetchOlderWhatsAppMessages,
} from "@/hooks/use-api";
import { useWebSocket, useRealtimeMessages } from "@/hooks/use-websocket";
import { useWhatsApp } from "@/hooks/use-whatsapp";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { useQueryClient } from "@tanstack/react-query";
import { format, isToday, isYesterday, startOfDay, endOfDay, isAfter, isBefore } from "date-fns";
import { ar } from "date-fns/locale";
import {
  Search, Filter, Send, Paperclip, Image, Video, FileText, X, ChevronDown,
  RefreshCw, AlertTriangle, CheckCheck, Check, Clock, XCircle,
  Users, User, MessageCircle, ArrowDown, Loader2,
  Eye, EyeOff, Calendar, Bell, Star, StarOff, ChevronRight, Info, WifiOff, Wifi,
  Copy, Reply, Pin, PinOff, Volume2, VolumeX, Forward, Trash2, Download,
  MoreVertical, CheckSquare, Square, Zap, CornerUpRight, Phone, Mail, Hash,
  MessageSquare, FileDown, BellOff, Pencil, Bookmark, BookmarkCheck, Archive,
  Ban, Smile, Heart, ThumbsUp, ThumbsDown, Flame, PartyPopper, RotateCcw,
  ChevronUp, Sparkles, Shield, Type, Upload
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  MediaPreview,
  getMediaSettings,
  setMediaSettings,
  type Message,
  type Conversation,
  type FilterType,
  type SectionTab,
} from "@/features/conversations";
import { VirtualConversationList } from "@/features/conversations/components/VirtualConversationList";
import { LOG_LEVELS, ConversationLogger, logger, sanitizeContent, cleanMessageContent, formatChatPreview, maskPhoneForDisplay, detectSuspiciousInput, FILE_LIMITS, validateFile, formatFileSize, MAX_MESSAGE_LENGTH, validateMessageInput, notificationSound } from "@/features/conversations/utils/messages";
import { DEFAULT_QUICK_REPLIES, ImageLightbox, ErrorBanner, NetworkStatus, MessageStatusIcon, UnreadBadge, FilePreview, EmptyState, TypingIndicator, QuickRepliesPanel, ContactInfoPanel, InfoRow, StatusTag, MessageContextMenu, ContextMenuItem, ReplyPreview, ForwardDialog, MultiSelectToolbar, exportConversation } from "@/features/conversations/components/parts";

// ═══════════════════════════════════════════
// MAIN PAGE
// ═══════════════════════════════════════════
export default function ConversationsPage() {
  const { canManage } = usePermissions();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // State
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null);
  const [messageInput, setMessageInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState<FilterType>("all");
  const [workFilter, setWorkFilter] = useState("all");
  const [sectionTab, setSectionTab] = useState<SectionTab>("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const [mediaAutoDl, setMediaAutoDl] = useState(getMediaSettings);
  const [showPhoneNumbers, setShowPhoneNumbers] = useState(false);
  const [starredPhones, setStarredPhones] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem("starred-conversations") || "[]")); } catch { return new Set(); }
  });
  const [readConversations, setReadConversations] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem("read-conversations") || "[]")); } catch { return new Set(); }
  });
  // Feature 6: Pinned conversations
  const workspace = useWorkspace();
  const pinnedPhones = useMemo(() => new Set(workspace.states.filter(s => s.pinned).flatMap(s => [s.conversationId, s.conversationId + "@c.us"])), [workspace.data]);
  // Feature 13: Muted conversations
  const [mutedPhones, setMutedPhones] = useState<Set<string>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem("muted-conversations") || "[]")); } catch { return new Set(); }
  });
  // Archived conversations
  const archivedPhones = useMemo(() => new Set(workspace.states.filter(s => s.archived).flatMap(s => [s.conversationId, s.conversationId + "@c.us"])), [workspace.data]);
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [messageLimit, setMessageLimit] = useState(100);
  const [showScrollDown, setShowScrollDown] = useState(false);
  // Feature 1: Typing indicator
  const [typingPhones, setTypingPhones] = useState<Set<string>>(new Set());
  // Feature 2: In-chat search
  const [chatSearchQuery, setChatSearchQuery] = useState("");
  const [showChatSearch, setShowChatSearch] = useState(false);
  const [chatSearchIndex, setChatSearchIndex] = useState(0);
  // Feature 3: Reply to message
  const [replyToMessage, setReplyToMessage] = useState<Message | null>(null);
  // Feature 5: Quick replies
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  // Feature 10: Contact info panel
  const [showContactInfo, setShowContactInfo] = useState(false);
  // Feature 11: Sound toggle
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => {
    try { return localStorage.getItem("notification-sound") !== "false"; } catch { return true; }
  });
  // Feature 14: Forward dialog
  const [forwardMessage, setForwardMessage] = useState<Message | null>(null);
  // Feature 15: Multi-select
  const [selectedMessages, setSelectedMessages] = useState<Set<number>>(new Set());
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  // Feature 9: Drag and drop
  const [isDragging, setIsDragging] = useState(false);
  // Context menu
  const [contextMenu, setContextMenu] = useState<{ msg: Message; x: number; y: number } | null>(null);
  // Media lightbox
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  // Upload progress
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  // Feature: Edit message
  const [editingMessage, setEditingMessage] = useState<Message | null>(null);
  const [editText, setEditText] = useState("");
  const editInputRef = useRef<HTMLTextAreaElement>(null);
  // Feature: Message reactions
  const [messageReactions, setMessageReactions] = useState<Record<number, string[]>>(() => {
    try { return JSON.parse(localStorage.getItem("msg-reactions") || "{}"); } catch { return {}; }
  });
  const [showReactionPicker, setShowReactionPicker] = useState<number | null>(null);
  // Feature: Bookmarked messages
  const [bookmarkedMessages, setBookmarkedMessages] = useState<Set<number>>(() => {
    try { return new Set(JSON.parse(localStorage.getItem("bookmarked-msgs") || "[]")); } catch { return new Set(); }
  });
  // Feature: Show conversation actions menu
  const [showConvActions, setShowConvActions] = useState(false);
  // Feature: Contact notes
  const contactNotes = useMemo(() => Object.fromEntries(workspace.states.flatMap(s => [[s.conversationId, s.notes || ""], [s.conversationId + "@c.us", s.notes || ""]])), [workspace.data]);

  // Helper: convert File to base64 for media upload
  const fileToBase64 = useCallback(
    (file: File): Promise<string> => {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const result = reader.result as string;
          const base64 = result.split(",")[1];
          resolve(base64);
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
    },
    []
  );

  // Toggle message bookmark (persists to localStorage)
  const toggleBookmark = useCallback((msgId: number) => {
    setBookmarkedMessages(prev => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId); else next.add(msgId);
      localStorage.setItem("bookmarked-msgs", JSON.stringify(Array.from(next)));
      return next;
    });
  }, []);

  // Save per-contact note (persists to localStorage)
  const saveContactNote = async (phone: string, note: string) => {
    await workspace.update.mutateAsync({ id: phone, notes: note });
    toast({ title: "تم حفظ الملاحظة" });
  };

  const chatEndRef = useRef<HTMLDivElement>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // WhatsApp connection status
  const { status: waStatus } = useWhatsApp();
  const waReady = waStatus.isReady;

  // Network Status
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [wsGracePeriod, setWsGracePeriod] = useState(true);
  useEffect(() => {
    const timer = setTimeout(() => setWsGracePeriod(false), 5000);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    const onOnline = () => { setIsOnline(true); logger.log(LOG_LEVELS.INFO, "Network online"); };
    const onOffline = () => { setIsOnline(false); logger.log(LOG_LEVELS.WARN, "Network offline"); setErrorBanner("انقطع الاتصال بالإنترنت"); };
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => { window.removeEventListener("online", onOnline); window.removeEventListener("offline", onOffline); };
  }, []);

  // ── WhatsApp Web style data sources ──
  const { data: contacts = [] } = useContacts();
  const [cachedContacts, setCachedContacts] = useState<any[]>(() => {
    try {
      const cached = localStorage.getItem("contacts-cache");
      return cached ? JSON.parse(cached) : [];
    } catch {
      return [];
    }
  });
  useEffect(() => {
    if (contacts.length > 0) {
      setCachedContacts(contacts);
      try { localStorage.setItem("contacts-cache", JSON.stringify(contacts)); } catch {}
    }
  }, [contacts]);

  const chatsQuery = useWhatsAppChats(waReady);
  const chatMessagesQuery = useWhatsAppChatMessages(selectedPhone, waReady && !!selectedPhone);
  const waThreadReady =
    waReady &&
    !!selectedPhone &&
    !chatMessagesQuery.isLoading &&
    !chatMessagesQuery.isFetching &&
    Array.isArray(chatMessagesQuery.data?.messages) &&
    (chatMessagesQuery.data?.messages.length || 0) > 0;
  // DB fallback only when WhatsApp thread is unavailable
  const dbFallbackQuery = useMessages(
    { conversationId: selectedPhone || undefined, limit: messageLimit },
    !!selectedPhone && !waThreadReady,
  );
  const dbListQuery = useMessages(
    { platform: "whatsapp", limit: 300 },
    waReady && (chatsQuery.data?.length || 0) === 0,
  );

  const [threadMessages, setThreadMessages] = useState<any[]>([]);
  const [chatHasMore, setChatHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [usingCache, setUsingCache] = useState(false);

  useEffect(() => {
    if (waReady) {
      setIsLoading(chatsQuery.isLoading);
      setIsError(!!chatsQuery.isError);
      setFetchError(chatsQuery.error ? String(chatsQuery.error) : null);
      setUsingCache(false);
    } else {
      setIsLoading(false);
      setIsError(false);
      setFetchError(null);
      setUsingCache(true);
    }
  }, [waReady, chatsQuery.isLoading, chatsQuery.isError, chatsQuery.error]);

  // Hydrate open chat thread from WhatsApp fetchMessages (or DB fallback)
  useEffect(() => {
    if (!selectedPhone) {
      setThreadMessages([]);
      setChatHasMore(false);
      return;
    }
    // Don't overwrite while loading older pages
    if (loadingOlder) return;
    const waMsgs = chatMessagesQuery.data?.messages;
    if (waMsgs && waMsgs.length > 0) {
      setThreadMessages(waMsgs);
      setChatHasMore(!!chatMessagesQuery.data?.hasMore);
      return;
    }
    // Wait for WA fetch to settle before falling back to DB
    if (waReady && (chatMessagesQuery.isLoading || chatMessagesQuery.isFetching)) return;
    if (dbFallbackQuery.data) {
      const msgs = [...dbFallbackQuery.data].reverse();
      setThreadMessages(msgs);
      setChatHasMore(dbFallbackQuery.data.length >= messageLimit);
    }
  }, [selectedPhone, chatMessagesQuery.data, chatMessagesQuery.isLoading, chatMessagesQuery.isFetching, dbFallbackQuery.data, messageLimit, waReady, loadingOlder]);

  const refetch = useCallback(() => {
    chatsQuery.refetch();
    chatMessagesQuery.refetch();
    queryClient.invalidateQueries({ queryKey: ["whatsapp-chats"] });
    queryClient.invalidateQueries({ queryKey: ["whatsapp-chat-messages"] });
  }, [queryClient]); // eslint-disable-line react-hooks/exhaustive-deps

  const { isConnected: wsConnected } = useWebSocket();
  const { messages: realtimeMessages } = useRealtimeMessages(selectedPhone || undefined);
  const prevMsgCountRef = useRef(0);

  // Error handling
  useEffect(() => {
    if (isError && fetchError) {
      let msg = "فشل في جلب البيانات";
      if (typeof fetchError === "string") msg = fetchError;
      else if (fetchError && typeof fetchError === "object" && "message" in fetchError) msg = (fetchError as any).message;
      logger.log(LOG_LEVELS.ERROR, "Fetch error", { error: msg, retryCount });
      setErrorBanner(`خطأ في جلب المحادثات: ${msg}`);
    }
  }, [isError, fetchError, retryCount]);

  // Feature 1: Simulate typing indicator via WebSocket events
  useEffect(() => {
    const handleTyping = (e: CustomEvent) => {
      const phone = e.detail?.phone;
      if (!phone) return;
      setTypingPhones(prev => {
        const next = new Set(prev);
        next.add(phone);
        return next;
      });
      setTimeout(() => {
        setTypingPhones(prev => {
          const next = new Set(prev);
          next.delete(phone);
          return next;
        });
      }, 3000);
    };
    window.addEventListener("ws:typing" as any, handleTyping);
    return () => window.removeEventListener("ws:typing" as any, handleTyping);
  }, []);

  // Feature 11: Sound notification on new messages
  useEffect(() => {
    const currentCount = realtimeMessages.length;
    if (currentCount > prevMsgCountRef.current && prevMsgCountRef.current > 0 && soundEnabled) {
      const lastMsg = realtimeMessages[realtimeMessages.length - 1];
      if (lastMsg && lastMsg.direction === "inbound" && !mutedPhones.has(lastMsg.senderPhone) && !mutedPhones.has(selectedPhone || "")) {
        notificationSound.play();
      }
    }
    prevMsgCountRef.current = currentCount;
  }, [realtimeMessages.length, soundEnabled, mutedPhones, selectedPhone]);

  // Merge realtime into open thread
  const openThreadMessages = useMemo(() => {
    const all = [...threadMessages];
    for (const rm of realtimeMessages) {
      if (!all.find((m: any) => m.id === rm.id || m.messageId === rm.messageId)) {
        all.push(rm);
      }
    }
    return all.sort((a: any, b: any) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  }, [threadMessages, realtimeMessages]);

  // Build Conversations: WhatsApp chat list when available, else DB
  const conversations = useMemo(() => {
    const liveChats = chatsQuery.data || [];
    if (waReady && liveChats.length > 0) {
      return liveChats
        .filter((c) => !c.archived && !archivedPhones.has(c.id))
        .map((c) => {
          const msgs = selectedPhone === c.id ? openThreadMessages : [];
          return {
            phone: c.id,
            name: c.name || c.id,
            lastMessage: typeof c.lastMessage === "string" ? c.lastMessage : "",
            lastMessageTime: c.timestamp
              ? new Date(c.timestamp).toISOString()
              : new Date(0).toISOString(),
            unreadCount: c.unreadCount || 0,
            isGroup: !!c.isGroup,
            groupName: c.isGroup ? c.name : undefined,
            status: "success",
            messages: msgs as Message[],
            hasFailedMessages: false,
            isStarred: starredPhones.has(c.id),
            isPinned: pinnedPhones.has(c.id) || !!c.pinned,
            isMuted: mutedPhones.has(c.id),
          } as Conversation;
        })
        .sort((a, b) => {
          if (a.isPinned && !b.isPinned) return -1;
          if (!a.isPinned && b.isPinned) return 1;
          return new Date(b.lastMessageTime).getTime() - new Date(a.lastMessageTime).getTime();
        });
    }

    // Fallback: reconstruct from DB (WA disconnected OR getChats empty/failing)
    const map = new Map<string, Conversation>();
    const allMessages = [
      ...(dbListQuery.data || []),
      ...(dbFallbackQuery.data || []),
    ];
    for (const rm of realtimeMessages) {
      if (!allMessages.find((m: any) => m.id === rm.id || m.messageId === rm.messageId)) allMessages.push(rm);
    }
    for (const msg of allMessages) {
      const key =
        msg.conversationId ||
        (msg.isGroup
          ? (msg.groupName || msg.senderPhone)
          : (msg.senderPhone ? `${String(msg.senderPhone).replace(/@.*/, "")}@c.us` : null)) ||
        "unknown";
      if (!map.has(key)) {
        const contact = (contacts.length ? contacts : cachedContacts).find((c: any) => c.phone === msg.senderPhone || key.includes(c.phone));
        map.set(key, {
          phone: key,
          name: contact?.name || msg.senderName || msg.groupName || key,
          lastMessage: msg.content || "",
          lastMessageTime: msg.createdAt,
          unreadCount: 0,
          isGroup: !!msg.isGroup,
          groupName: msg.groupName,
          status: msg.status,
          messages: [],
          hasFailedMessages: false,
          isStarred: starredPhones.has(key),
          isPinned: pinnedPhones.has(key),
          isMuted: mutedPhones.has(key),
        });
      }
      const conv = map.get(key)!;
      if (selectedPhone === key) conv.messages.push(msg);
      const msgTime = msg.createdAt ? new Date(msg.createdAt).getTime() : 0;
      const convTime = conv.lastMessageTime ? new Date(conv.lastMessageTime).getTime() : 0;
      if (msgTime >= convTime) {
        conv.lastMessage = msg.content || "";
        conv.lastMessageTime = msg.createdAt;
        conv.status = msg.status;
      }
      if (msg.status === "failed" || msg.status === "error") conv.hasFailedMessages = true;
    }
    if (selectedPhone && map.has(selectedPhone)) {
      const conv = map.get(selectedPhone)!;
      conv.messages = openThreadMessages as Message[];
    }
    Array.from(map.values()).forEach(conv => {
      conv.messages.sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    });
    return Array.from(map.values()).sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return new Date(b.lastMessageTime).getTime() - new Date(a.lastMessageTime).getTime();
    });
  }, [waReady, chatsQuery.data, openThreadMessages, selectedPhone, dbFallbackQuery.data, dbListQuery.data, realtimeMessages, contacts, cachedContacts, starredPhones, pinnedPhones, mutedPhones, archivedPhones]);

  // Filtered Conversations
  const filteredConversations = useMemo(() => {
    let result = conversations;
    if (workFilter !== "all") result = result.filter(c => {
      const state = workspace.states.find(s => s.conversationId === conversationKey(c.phone));
      return workFilter === "unassigned" ? !state?.assignedTo : (state?.status || "new") === workFilter;
    });
    if (sectionTab === "archived") {
      result = result.filter((c) => archivedPhones.has(c.phone));
    } else {
      result = result.filter((c) => !archivedPhones.has(c.phone));
      if (sectionTab === "people") result = result.filter((c) => !c.isGroup);
      else if (sectionTab === "groups") result = result.filter((c) => c.isGroup);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      result = result.filter(c =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.lastMessage.toLowerCase().includes(q) ||
        (c.groupName && c.groupName.toLowerCase().includes(q))
      );
    }

    switch (filterType) {
      case "unread": result = result.filter(c => c.unreadCount > 0); break;
      case "groups": result = result.filter(c => c.isGroup); break;
      case "private": result = result.filter(c => !c.isGroup); break;
      case "starred": result = result.filter(c => c.isStarred); break;
      case "failed": result = result.filter(c => c.hasFailedMessages); break;
    }

    if (dateFrom) {
      const from = startOfDay(new Date(dateFrom));
      result = result.filter(c => isAfter(new Date(c.lastMessageTime), from));
    }
    if (dateTo) {
      const to = endOfDay(new Date(dateTo));
      result = result.filter(c => isBefore(new Date(c.lastMessageTime), to));
    }

    return result;
  }, [conversations, searchQuery, filterType, sectionTab, dateFrom, dateTo, archivedPhones, workFilter, workspace.data]);

  // Selected conversation
  const selectedConversation = useMemo(() => {
    return conversations.find(c => c.phone === selectedPhone) || null;
  }, [conversations, selectedPhone]);

  // Feature 2: In-chat search results with highlight
  const chatSearchResults = useMemo(() => {
    if (!chatSearchQuery.trim() || !selectedConversation) return [];
    const q = chatSearchQuery.toLowerCase();
    return selectedConversation.messages
      .map((msg, idx) => ({ msg, idx }))
      .filter(({ msg }) => msg.content?.toLowerCase().includes(q));
  }, [chatSearchQuery, selectedConversation]);

  // Highlight search text in message content
  function highlightText(text: string, query: string) {
    if (!query) return text;
    const parts = text.split(new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
    return parts.map((part, i) =>
      part.toLowerCase() === query.toLowerCase()
        ? <span key={i} className="bg-yellow-300 text-black rounded px-1">{part}</span>
        : part
    );
  }

  // Auto scroll to bottom on new messages (not when loading older history)
  const selectedMsgCount = selectedConversation?.messages.length ?? 0;
  const skipAutoScrollRef = useRef(false);
  useEffect(() => {
    if (skipAutoScrollRef.current) {
      skipAutoScrollRef.current = false;
      return;
    }
    if (selectedConversation && chatEndRef.current) {
      chatEndRef.current.scrollIntoView({ behavior: "smooth" });
    }
  }, [selectedMsgCount]);

  // Scroll in-chat search hit into view
  useEffect(() => {
    if (!showChatSearch || !chatSearchResults.length) return;
    const hit = chatSearchResults[chatSearchIndex];
    if (!hit?.msg?.id) return;
    const el = document.getElementById(`msg-${hit.msg.id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [chatSearchIndex, chatSearchResults, showChatSearch]);

  // Mark as read when selecting conversation (WhatsApp sendSeen)
  useEffect(() => {
    if (selectedPhone) {
      logger.log(LOG_LEVELS.INFO, "Conversation opened", { phone: maskPhoneForDisplay(selectedPhone) });
      setReadConversations(prev => {
        const next = new Set(prev);
        next.add(selectedPhone);
        localStorage.setItem("read-conversations", JSON.stringify(Array.from(next)));
        return next;
      });
      if (waReady) {
        markWhatsAppChatSeen(selectedPhone)
          .then(() => queryClient.invalidateQueries({ queryKey: ["whatsapp-chats"] }))
          .catch(() => {});
      }
      setSelectedMessages(new Set());
      setMultiSelectMode(false);
      setShowChatSearch(false);
      setChatSearchQuery("");
      setReplyToMessage(null);
      setEditingMessage(null);
      setEditText("");
      setShowReactionPicker(null);
      setShowConvActions(false);
    }
  }, [selectedPhone, waReady, queryClient]);

  // Close dropdown when clicking outside
  useEffect(() => {
    if (showConvActions) {
      const handler = () => setShowConvActions(false);
      window.addEventListener("click", handler);
      return () => window.removeEventListener("click", handler);
    }
  }, [showConvActions]);

  // Chat scroll detection
  const handleChatScroll = useCallback(() => {
    if (!chatContainerRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
    setShowScrollDown(scrollHeight - scrollTop - clientHeight > 200);
  }, []);

  const scrollToBottom = useCallback(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, []);

  // Star / Unstar
  const toggleStar = useCallback((phone: string) => {
    setStarredPhones(prev => {
      const next = new Set(prev);
      if (next.has(phone)) next.delete(phone); else next.add(phone);
      localStorage.setItem("starred-conversations", JSON.stringify(Array.from(next)));
      return next;
    });
  }, []);

  // Feature 6: Pin / Unpin
  const togglePin = (phone: string) => workspace.update.mutate({ id: phone, pinned: !pinnedPhones.has(phone) });

  // Feature 13: Mute / Unmute
  const toggleMute = useCallback((phone: string) => {
    const willMute = !mutedPhones.has(phone);
    setMutedPhones(prev => {
      const next = new Set(prev);
      if (next.has(phone)) next.delete(phone); else next.add(phone);
      localStorage.setItem("muted-conversations", JSON.stringify(Array.from(next)));
      return next;
    });
    toast({ title: willMute ? "تم كتم المحادثة 🔇" : "تم إلغاء الكتم" });
  }, [mutedPhones, toast]);

  // Archive / Unarchive
  const archiveConversation = (phone: string) => workspace.update.mutate({ id: phone, archived: true }, { onSuccess: () => { if (selectedPhone === phone) setSelectedPhone(null); } });
  const unarchiveConversation = (phone: string) => workspace.update.mutate({ id: phone, archived: false });

  // Feature 11: Toggle sound
  const toggleSound = useCallback(() => {
    setSoundEnabled(prev => {
      const next = !prev;
      localStorage.setItem("notification-sound", String(next));
      return next;
    });
  }, []);

  // Feature 4: Copy message
  const copyMessage = useCallback((msg: Message) => {
    navigator.clipboard.writeText(msg.content || "").then(() => {
      toast({ title: "تم النسخ ✓" });
      logger.log(LOG_LEVELS.INFO, "Message copied", { messageId: msg.id });
    }).catch(() => {
      toast({ title: "فشل النسخ", variant: "destructive" });
    });
  }, [toast]);

  // Feature 15: Toggle message selection
  const toggleMessageSelect = useCallback((msgId: number) => {
    setSelectedMessages(prev => {
      const next = new Set(prev);
      if (next.has(msgId)) next.delete(msgId); else next.add(msgId);
      if (next.size === 0) setMultiSelectMode(false);
      else setMultiSelectMode(true);
      return next;
    });
  }, []);

  // Feature 14: Forward message
  const handleForward = useCallback(async (targetPhone: string) => {
    if (!forwardMessage && selectedMessages.size === 0) return;

    const conv = conversations.find(c => c.phone === selectedPhone);
    const isGroup = conv?.isGroup || false;
    const to = targetPhone.includes("@") ? targetPhone : `${targetPhone}${isGroup ? "@g.us" : "@c.us"}`;

    try {
      const msgsToForward = forwardMessage
        ? [forwardMessage]
        : selectedConversation?.messages.filter(m => selectedMessages.has(m.id)) || [];

      for (const msg of msgsToForward) {
        await apiRequest("POST", "/api/whatsapp/send", {
          to,
          message: `↩️ تم التحويل:\n${msg.content || ""}`,
        });
      }

      toast({ title: `تم تحويل ${msgsToForward.length} رسالة ✓` });
      setForwardMessage(null);
      setSelectedMessages(new Set());
      setMultiSelectMode(false);
    } catch (err: any) {
      toast({ title: "فشل التحويل", description: err?.message, variant: "destructive" });
    }
  }, [forwardMessage, selectedMessages, selectedConversation, conversations, selectedPhone, toast]);

  // Feature 14: Delete selected messages from server
  const deleteSelectedMessages = useCallback(async () => {
    const ids = Array.from(selectedMessages);
    if (ids.length === 0) return;
    try {
      for (const id of ids) {
        await apiRequest("DELETE", `/api/messages/${id}`);
      }
      setThreadMessages((prev) => prev.filter((m: any) => !selectedMessages.has(m.id)));
      try {
        const cached = localStorage.getItem("chat-messages-cache");
        if (cached) {
          const arr = JSON.parse(cached).filter((m: any) => !selectedMessages.has(m.id));
          localStorage.setItem("chat-messages-cache", JSON.stringify(arr));
        }
      } catch {}
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      toast({ title: `تم حذف ${ids.length} رسالة ✓` });
      setSelectedMessages(new Set());
      setMultiSelectMode(false);
    } catch (err: any) {
      toast({ title: "فشل الحذف", description: err?.message, variant: "destructive" });
    }
  }, [selectedMessages, toast, queryClient]);

  // Feature: Edit message
  const startEditMessage = useCallback((msg: Message) => {
    setEditingMessage(msg);
    setEditText(msg.content || "");
    setTimeout(() => editInputRef.current?.focus(), 50);
  }, []);

  const saveEditMessage = useCallback(async () => {
    if (!editingMessage || !editText.trim()) return;
    try {
      const nextContent = editText.trim();
      await apiRequest("PATCH", `/api/messages/${editingMessage.id}`, { content: nextContent });
      setThreadMessages((prev) =>
        prev.map((m: any) => (m.id === editingMessage.id ? { ...m, content: nextContent } : m)),
      );
      toast({ title: "تم تعديل الرسالة ✓" });
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-chat-messages"] });
      setEditingMessage(null);
      setEditText("");
    } catch (err: any) {
      toast({ title: "فشل التعديل", description: err?.message, variant: "destructive" });
    }
  }, [editingMessage, editText, toast, queryClient]);

  const cancelEdit = useCallback(() => {
    setEditingMessage(null);
    setEditText("");
  }, []);

  // Feature: Delete message from server
  const deleteMessage = useCallback(async (msgId: number) => {
    try {
      await apiRequest("DELETE", `/api/messages/${msgId}`);
      setThreadMessages((prev) => prev.filter((m: any) => m.id !== msgId));
      toast({ title: "تم حذف الرسالة ✓" });
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-chat-messages"] });
    } catch (err: any) {
      toast({ title: "فشل الحذف", description: err?.message, variant: "destructive" });
    }
  }, [toast, queryClient]);

  // Feature: Message reactions
  const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🔥", "👏", "🎉"];
  
  const toggleReaction = useCallback((msgId: number, emoji: string) => {
    setMessageReactions(prev => {
      const updated = { ...prev };
      const current = updated[msgId] || [];
      if (current.includes(emoji)) {
        updated[msgId] = current.filter(e => e !== emoji);
        if (updated[msgId].length === 0) delete updated[msgId];
      } else {
        updated[msgId] = [...current, emoji];
      }
      localStorage.setItem("msg-reactions", JSON.stringify(updated));
      return updated;
    });
  }, []);

  // Send Message
  const sendMessage = useCallback(async () => {
    if (!selectedPhone || isSending) return;
    const text = messageInput.trim();

    if (!attachedFile) {
      const validation = validateMessageInput(text);
      if (!validation.valid) {
        toast({ title: "خطأ في الإدخال", description: validation.error, variant: "destructive" });
        logger.log(LOG_LEVELS.WARN, "Input validation failed", { error: validation.error });
        return;
      }
      if (validation.warning) {
        toast({ title: "تنبيه", description: validation.warning });
      }
    }

    if (!isOnline) {
      toast({ title: "لا يوجد اتصال", description: "تحقق من اتصالك بالإنترنت", variant: "destructive" });
      logger.log(LOG_LEVELS.ERROR, "Send failed - offline");
      return;
    }

    if (!waReady) {
      toast({ title: "واتساب غير متصل", description: "يرجى الانتظار حتى يتم اتصال واتساب", variant: "destructive" });
      logger.log(LOG_LEVELS.ERROR, "Send failed - WhatsApp not ready");
      return;
    }

    setIsSending(true);
    logger.log(LOG_LEVELS.INFO, "Sending message", { to: maskPhoneForDisplay(selectedPhone), hasFile: !!attachedFile, length: text.length });

    try {
      const sanitizedText = sanitizeContent(text);
      const conv = conversations.find(c => c.phone === selectedPhone);
      const isGroup = conv?.isGroup || false;
      const to = selectedPhone.includes("@") ? selectedPhone : `${selectedPhone}${isGroup ? "@g.us" : "@c.us"}`;

      // Build message with reply quote if replying (Feature 3)
      let finalMessage = sanitizedText || (attachedFile ? `[${attachedFile.name}]` : "");
      if (replyToMessage) {
        finalMessage = `↩️ ردًا على: "${sanitizeContent(replyToMessage.content || "").substring(0, 80)}"\n\n${finalMessage}`;
      }

      if (attachedFile) {
        // Upload file as base64
        setUploadProgress(0);
        const base64Data = await fileToBase64(attachedFile);
        setUploadProgress(60);

        // Determine media type
        let mediaType: string = "document";
        if (attachedFile.type.startsWith("image/")) mediaType = "image";
        else if (attachedFile.type.startsWith("video/")) mediaType = "video";
        else if (attachedFile.type.startsWith("audio/")) mediaType = "audio";

        setUploadProgress(70);

        await apiRequest("POST", "/api/whatsapp/send", {
          to,
          message: finalMessage || "",
          mediaBase64: base64Data,
          mediaMimetype: attachedFile.type,
          mediaFilename: attachedFile.name,
          mediaType,
          caption: finalMessage || undefined,
        });
        setUploadProgress(100);
      } else {
        await apiRequest("POST", "/api/whatsapp/send", {
          to,
          message: finalMessage,
        });
      }

      setMessageInput("");
      setAttachedFile(null);
      setReplyToMessage(null);
      setUploadProgress(null);
      logger.log(LOG_LEVELS.INFO, "Message sent successfully", { to: maskPhoneForDisplay(selectedPhone) });
      toast({ title: "تم الإرسال ✓" });
      setRetryCount(0);
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-chats"] });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-chat-messages"] });
    } catch (err: any) {
      const errMsg = err?.message || "فشل إرسال الرسالة";
      logger.log(LOG_LEVELS.ERROR, "Send failed", { error: errMsg, to: maskPhoneForDisplay(selectedPhone) });
      toast({ title: "فشل الإرسال", description: errMsg, variant: "destructive" });
      setRetryCount(prev => prev + 1);
      setUploadProgress(null);
    } finally {
      setIsSending(false);
    }
  }, [selectedPhone, messageInput, attachedFile, isSending, isOnline, waReady, toast, queryClient, replyToMessage, conversations, fileToBase64]);

  // File Handlers (Task 3)
  const handleFileSelect = useCallback((e: React.ChangeEvent<HTMLInputElement>, type: keyof typeof FILE_LIMITS) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const validation = validateFile(file, type);
    if (!validation.valid) {
      toast({ title: "ملف غير صالح", description: validation.error, variant: "destructive" });
      logger.log(LOG_LEVELS.WARN, "File validation failed", { name: file.name, error: validation.error });
      return;
    }
    setAttachedFile(file);
    logger.log(LOG_LEVELS.INFO, "File attached", { name: file.name, size: formatFileSize(file.size), type: file.type });
    e.target.value = "";
  }, [toast]);

  // Feature 8: Drag and Drop
  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files[0];
    if (!file) return;

    let type: keyof typeof FILE_LIMITS = "document";
    if (file.type.startsWith("image/")) type = "image";
    else if (file.type.startsWith("video/")) type = "video";

    const validation = validateFile(file, type);
    if (!validation.valid) {
      toast({ title: "ملف غير صالح", description: validation.error, variant: "destructive" });
      return;
    }
    setAttachedFile(file);
    toast({ title: `تم إرفاق: ${file.name}` });
  }, [toast]);

  // Load older messages for the open WhatsApp chat
  const loadMoreMessages = useCallback(async () => {
    if (!selectedPhone || loadingOlder) return;
    if (waReady) {
      const oldest = threadMessages[0];
      const beforeId = oldest?.messageId;
      if (!beforeId) {
        toast({ title: "لا توجد رسائل أقدم" });
        return;
      }
      setLoadingOlder(true);
      skipAutoScrollRef.current = true;
      try {
        const result = await fetchOlderWhatsAppMessages(selectedPhone, beforeId, 50);
        setThreadMessages((prev) => {
          const merged = [...result.messages, ...prev];
          const seen = new Set<string>();
          return merged.filter((m) => {
            const k = String(m.messageId || m.id);
            if (seen.has(k)) return false;
            seen.add(k);
            return true;
          });
        });
        setChatHasMore(!!result.hasMore);
      } catch (e: any) {
        toast({ title: "فشل تحميل الرسائل", description: e?.message, variant: "destructive" });
      } finally {
        setLoadingOlder(false);
      }
      return;
    }
    setMessageLimit((prev) => prev + 100);
  }, [selectedPhone, loadingOlder, waReady, threadMessages, toast]);

  // Resend a failed outbound message (content of that bubble — not the compose box)
  const retryFailedMessage = useCallback(async (msg: Message) => {
    if (!selectedPhone || isSending) return;
    const text = (msg.content || "").trim();
    if (!text) {
      toast({ title: "لا يوجد محتوى لإعادة الإرسال", variant: "destructive" });
      return;
    }
    setIsSending(true);
    try {
      const to = selectedPhone.includes("@") ? selectedPhone : `${selectedPhone}@c.us`;
      await apiRequest("POST", "/api/whatsapp/send", { to, message: text });
      setThreadMessages((prev) =>
        prev.map((m: any) => (m.id === msg.id ? { ...m, status: "sent" } : m)),
      );
      toast({ title: "تم إعادة الإرسال ✓" });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-chat-messages"] });
    } catch (err: any) {
      toast({ title: "فشل إعادة الإرسال", description: err?.message, variant: "destructive" });
    } finally {
      setIsSending(false);
    }
  }, [selectedPhone, isSending, toast, queryClient]);

  // Handle Retry (fetch errors banner)
  const handleRetry = useCallback(() => {
    logger.log(LOG_LEVELS.INFO, "Retrying fetch", { attempt: retryCount + 1 });
    setErrorBanner(null);
    setRetryCount(prev => prev + 1);
    refetch();
  }, [refetch, retryCount]);

  // Keyboard shortcuts
  const handleKeyDown = useCallback((e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }, [sendMessage]);

  // Feature 7: Auto-resize textarea
  const handleInputChange = useCallback((e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setMessageInput(e.target.value);
    // Auto-resize
    const target = e.target;
    target.style.height = "42px";
    target.style.height = Math.min(target.scrollHeight, 128) + "px";
  }, []);

  // Context menu handler
  const handleContextMenu = useCallback((e: React.MouseEvent, msg: Message) => {
    e.preventDefault();
    const x = Math.min(e.clientX, window.innerWidth - 180);
    const y = Math.min(e.clientY, window.innerHeight - 250);
    setContextMenu({ msg, x, y });
  }, []);

  // Format time helpers
  const formatMessageTime = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return "";
      if (isToday(date)) return format(date, "h:mm a", { locale: ar });
      return format(date, "h:mm a", { locale: ar });
    } catch { return ""; }
  };

  const formatConvTime = (dateStr: string) => {
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime()) || date.getTime() <= 0) return "";
      if (isToday(date)) return format(date, "h:mm a", { locale: ar });
      if (isYesterday(date)) return "أمس";
      const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
      if (date.getTime() > weekAgo) return format(date, "EEEE", { locale: ar });
      return format(date, "d/M/yyyy", { locale: ar });
    } catch { return ""; }
  };

  // Input validation helper
  const inputValidation = useMemo(() => {
    if (!messageInput.trim() && !attachedFile) return null;
    return validateMessageInput(messageInput);
  }, [messageInput, attachedFile]);

  // Total unread
  const totalUnread = useMemo(() => conversations.reduce((sum, c) => sum + c.unreadCount, 0), [conversations]);

  // ═══════════════════════════════════════════
  // RENDER
  // ═══════════════════════════════════════════
  return (
    <Layout noPadding>
      <div className="flex flex-col h-[calc(100dvh-64px)] wa-inbox" dir="rtl">
        <LegacyWorkspaceImport />
        {/* Network Status Banner */}
        <AnimatePresence>
          {canManage && (!isOnline || !waReady || (!wsConnected && !wsGracePeriod)) && <NetworkStatus isOnline={isOnline} wsConnected={wsConnected} waReady={waReady} />}
        </AnimatePresence>

        {/* Error Banner */}
        <AnimatePresence>
          {errorBanner && (
            <div className="px-4 pt-2">
              <ErrorBanner error={errorBanner} onRetry={handleRetry} onDismiss={() => setErrorBanner(null)} />
              {usingCache && (
                <div className="mt-2 text-xs text-yellow-400 bg-yellow-500/10 rounded-lg p-2 border border-yellow-500/20">
                  تم عرض الرسائل من النسخة المخزنة بالجهاز بسبب فشل الجلب من السيرفر.
                </div>
              )}
            </div>
          )}
        </AnimatePresence>

        <div className="flex flex-1 overflow-hidden bg-[var(--wa-bg)]">
          {/* ════════════════════════════════════ */}
          {/* LEFT PANEL: Conversation List       */}
          {/* ════════════════════════════════════ */}
          <div className={`flex flex-col border-l border-[hsl(var(--border))] bg-[var(--wa-panel)] ${selectedPhone ? "hidden lg:flex" : "flex"} w-full lg:w-[300px] xl:w-[360px] flex-shrink-0`}>
            {/* Header */}
            <div className="px-4 py-3 border-b border-[hsl(var(--border))] bg-[var(--wa-elevated)]">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-[17px] font-semibold text-[var(--wa-text)] flex items-center gap-2">
                  المحادثات
                  {totalUnread > 0 && <UnreadBadge count={totalUnread} />}
                </h2>
                <div className="flex items-center gap-1.5">
                  {/* Feature 11: Sound toggle */}
                  <button onClick={toggleSound}
                    className={`p-2 rounded-lg transition-colors ${soundEnabled ? "bg-white/5 hover:bg-white/10 text-muted-foreground" : "bg-red-500/10 text-red-400"}`}
                    title={soundEnabled ? "كتم الأصوات" : "تشغيل الأصوات"}>
                    {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                  </button>
                  <button onClick={() => setShowPhoneNumbers(!showPhoneNumbers)}
                    className="p-2 rounded-lg bg-white/5 hover:bg-white/10 transition-colors text-muted-foreground"
                    title={showPhoneNumbers ? "إخفاء الأرقام" : "إظهار الأرقام"}>
                    {showPhoneNumbers ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                  </button>
                  <button onClick={() => setShowFilters(!showFilters)}
                    className={`p-2 rounded-lg transition-colors ${showFilters ? "bg-primary/20 text-primary" : "bg-white/5 hover:bg-white/10 text-muted-foreground"}`}>
                    <Filter className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Section Tabs */}
              <div className="flex bg-[var(--wa-bg)] rounded-lg p-0.5 gap-0.5 mb-2">
                {([
                  { key: "all" as SectionTab, label: "الكل", icon: MessageCircle, count: conversations.filter(c => !archivedPhones.has(c.phone)).length },
                  { key: "people" as SectionTab, label: "الأشخاص", icon: User, count: conversations.filter(c => !c.isGroup && !archivedPhones.has(c.phone)).length },
                  { key: "groups" as SectionTab, label: "المجموعات", icon: Users, count: conversations.filter(c => c.isGroup && !archivedPhones.has(c.phone)).length },
                  { key: "archived" as SectionTab, label: "الأرشيف", icon: Archive, count: conversations.filter(c => archivedPhones.has(c.phone)).length },
                ]).map(tab => (
                  <button key={tab.key} onClick={() => setSectionTab(tab.key)}
                    className={`flex-1 flex items-center justify-center gap-1 py-1.5 rounded-md text-xs font-medium transition-colors ${
                      sectionTab === tab.key
                        ? "bg-[var(--wa-accent)] text-[var(--wa-panel)]"
                        : "text-[var(--wa-muted)] hover:text-[var(--wa-text)]"
                    }`}>
                    <tab.icon className="w-3.5 h-3.5" />
                    {tab.label}
                    <span className={`text-[10px] px-1.5 py-0.5 rounded-full ${
                      sectionTab === tab.key ? "bg-black/10" : "bg-[hsl(var(--border))] text-[var(--wa-muted)]"
                    }`}>{tab.count}</span>
                  </button>
                ))}
              </div>

              <select aria-label="تصفية حسب المتابعة" value={workFilter} onChange={e => setWorkFilter(e.target.value)} className="mb-2 w-full rounded-lg border bg-background px-3 py-2 text-xs">
                <option value="all">جميع حالات المتابعة</option><option value="new">جديدة</option><option value="in_progress">قيد المتابعة</option><option value="closed">مغلقة</option><option value="unassigned">غير مسندة</option>
              </select>
              {/* Search */}
              <div className="relative">
                <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--wa-muted)]" />
                <input type="text" placeholder="بحث أو البدء بمحادثة جديدة" value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pr-10 pl-4 py-2 rounded-lg bg-[var(--wa-elevated)] text-sm text-[var(--wa-text)] placeholder:text-[var(--wa-muted)] focus:outline-none focus:ring-1 focus:ring-[var(--wa-accent)]/40" />
                {searchQuery && (
                  <button onClick={() => setSearchQuery("")} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--wa-muted)] hover:text-[var(--wa-text)]">
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Filters */}
              <AnimatePresence>
                {showFilters && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                    <div className="pt-3 space-y-3">
                      <div className="flex flex-wrap gap-1.5">
                        {([
                          { key: "all" as const, label: "الكل", icon: MessageCircle },
                          { key: "unread" as const, label: "غير مقروء", icon: Bell },
                          { key: "groups" as const, label: "المجموعات", icon: Users },
                          { key: "private" as const, label: "خاص", icon: User },
                          { key: "starred" as const, label: "مميز", icon: Star },
                          { key: "failed" as const, label: "فاشل", icon: AlertTriangle },
                        ]).map(f => (
                          <button key={f.key} onClick={() => setFilterType(f.key)}
                            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-all ${
                              filterType === f.key ? "bg-primary/20 text-primary border border-primary/30" : "bg-white/5 text-muted-foreground hover:bg-white/10 border border-transparent"
                            }`}>
                            <f.icon className="w-3 h-3" />
                            {f.label}
                          </button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <div className="flex-1">
                          <label className="text-[10px] text-muted-foreground/60 mb-0.5 block">من</label>
                          <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-foreground focus:outline-none focus:border-primary/40" />
                        </div>
                        <div className="flex-1">
                          <label className="text-[10px] text-muted-foreground/60 mb-0.5 block">إلى</label>
                          <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)}
                            className="w-full px-2 py-1.5 rounded-lg bg-white/5 border border-white/10 text-xs text-foreground focus:outline-none focus:border-primary/40" />
                        </div>
                        {(dateFrom || dateTo) && (
                          <button onClick={() => { setDateFrom(""); setDateTo(""); }}
                            className="self-end p-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-muted-foreground">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="pt-2 border-t border-white/5">
                        <p className="text-[10px] text-[var(--wa-muted)] mb-1.5">تنزيل الجودة الكاملة تلقائياً (بدون ضغط)</p>
                        <div className="grid grid-cols-2 gap-1.5">
                          {([
                            { key: "images" as const, label: "صور" },
                            { key: "videos" as const, label: "فيديو" },
                            { key: "audio" as const, label: "صوت" },
                            { key: "documents" as const, label: "مستندات" },
                          ]).map((item) => (
                            <label key={item.key} className="flex items-center gap-2 text-[11px] text-[var(--wa-text)] bg-[var(--wa-bg)] rounded-lg px-2 py-1.5 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={mediaAutoDl[item.key]}
                                onChange={(e) => {
                                  const next = { ...mediaAutoDl, [item.key]: e.target.checked };
                                  setMediaAutoDl(next);
                                  setMediaSettings(next);
                                }}
                                className="accent-[var(--wa-accent)]"
                              />
                              {item.label}
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Conversation List */}
            {isLoading ? (
              <div className="flex-1 flex items-center justify-center h-40">
                <Loader2 className="w-6 h-6 text-primary animate-spin" />
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="flex-1 overflow-y-auto">
                <EmptyState icon={MessageCircle}
                  title={searchQuery || filterType !== "all" ? "لا توجد نتائج" : "لا توجد محادثات"}
                  description={searchQuery || filterType !== "all" ? "جرب تغيير عوامل التصفية" : "ستظهر المحادثات الجديدة هنا"} />
              </div>
            ) : (
              <VirtualConversationList
                conversations={filteredConversations}
                selectedPhone={selectedPhone}
                typingPhones={typingPhones}
                showPhoneNumbers={showPhoneNumbers}
                onSelect={setSelectedPhone}
                formatConvTime={formatConvTime}
                formatChatPreview={formatChatPreview}
              />
            )}

            {!waReady && (
            <div className="px-3 py-2 bg-amber-500/10 border-t border-amber-500/20 text-[11px] text-amber-200/90 text-center">
              واتساب غير متصل — عرض محفوظات قاعدة البيانات فقط (قراءة)
            </div>
          )}
            {/* Stats bar */}
            <div className="px-3 py-2 border-t border-[hsl(var(--border))] bg-[var(--wa-panel)] flex items-center justify-between text-[11px] text-[#567075]">
              <span>{filteredConversations.length} محادثة {sectionTab === "people" ? "(أشخاص)" : sectionTab === "groups" ? "(مجموعات)" : ""}</span>
              <span className="flex items-center gap-1">
                <div className={`w-1.5 h-1.5 rounded-full ${wsConnected ? "bg-[#25d366]" : "bg-red-400"}`} />
                {wsConnected ? "متصل" : "غير متصل"}
              </span>
            </div>
          </div>

          {/* ════════════════════════════════════ */}
          {/* RIGHT PANEL: Chat Messages           */}
          {/* ════════════════════════════════════ */}
          <div className={`flex-1 flex flex-col bg-[var(--wa-bg)] ${!selectedPhone ? "hidden lg:flex" : "flex"} relative`}
            onDragOver={handleDragOver} onDragLeave={handleDragLeave} onDrop={handleDrop}>

            {/* Feature 8: Drop zone overlay */}
            <AnimatePresence>
              {isDragging && (
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                  className="absolute inset-0 z-40 bg-primary/10 border-2 border-dashed border-primary/40 rounded-xl flex items-center justify-center backdrop-blur-sm">
                  <div className="text-center">
                    <Paperclip className="w-12 h-12 text-primary/60 mx-auto mb-3" />
                    <p className="text-lg font-semibold text-primary/80">أفلت الملف هنا</p>
                    <p className="text-sm text-muted-foreground/60">سيتم إرفاق الملف بالرسالة</p>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {!selectedConversation ? (
              <EmptyState icon={MessageCircle} title="اختر محادثة" description="اختر محادثة من القائمة لعرض الرسائل وبدء المراسلة" />
            ) : (
              <>
                {/* Chat Header */}
                <div className="px-4 py-2.5 border-b border-[hsl(var(--border))] bg-[var(--wa-elevated)] flex items-center gap-3">
                  <button onClick={() => setSelectedPhone(null)} aria-label="العودة إلى قائمة المحادثات" className="lg:hidden p-2 rounded-lg hover:bg-white/5 text-[#aebac1]">
                    <ChevronRight className="w-5 h-5" />
                  </button>
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center cursor-pointer ${
                    selectedConversation.isGroup ? "bg-[var(--wa-accent)]/25 text-[var(--wa-accent)]" : "bg-[#6b7c85]/30 text-[var(--wa-text)]"
                  }`} onClick={() => setShowContactInfo(!showContactInfo)}>
                    {selectedConversation.isGroup ? <Users className="w-5 h-5" /> : <User className="w-5 h-5" />}
                  </div>
                  <div className="flex-1 min-w-0 cursor-pointer" onClick={() => setShowContactInfo(!showContactInfo)}>
                    <h3 className="font-medium text-[var(--wa-text)] text-[15px] truncate">{selectedConversation.name}</h3>
                    <p className="text-[12px] text-[var(--wa-muted)] truncate">
                      {selectedConversation.isGroup ? "مجموعة" : (showPhoneNumbers ? selectedConversation.phone : "اضغط لعرض معلومات الاتصال")}
                      {typingPhones.has(selectedConversation.phone) && (
                        <span className="text-[var(--wa-accent)] mr-2"> • يكتب...</span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5">
                    {/* Feature 2: Search in chat */}
                    <button onClick={() => { setShowChatSearch(!showChatSearch); setChatSearchQuery(""); setChatSearchIndex(0); }}
                      className={`p-2 rounded-lg transition-colors ${showChatSearch ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/5"}`}
                      title="بحث في المحادثة">
                      <Search className="w-4 h-4" />
                    </button>
                    {/* Feature 6: Pin */}
                    <button onClick={() => togglePin(selectedConversation.phone)}
                      className={`p-2 rounded-lg transition-colors ${selectedConversation.isPinned ? "text-blue-400" : "text-muted-foreground hover:text-foreground"} hover:bg-white/5`}
                      title={selectedConversation.isPinned ? "إلغاء التثبيت" : "تثبيت"}>
                      {selectedConversation.isPinned ? <PinOff className="w-4 h-4" /> : <Pin className="w-4 h-4" />}
                    </button>
                    {/* Feature 13: Mute */}
                    <button onClick={() => toggleMute(selectedConversation.phone)}
                      className={`p-2 rounded-lg transition-colors ${selectedConversation.isMuted ? "text-red-400" : "text-muted-foreground hover:text-foreground"} hover:bg-white/5`}
                      title={selectedConversation.isMuted ? "إلغاء الكتم" : "كتم الإشعارات"}>
                      {selectedConversation.isMuted ? <BellOff className="w-4 h-4" /> : <Bell className="w-4 h-4" />}
                    </button>
                    {/* Star */}
                    <button onClick={() => toggleStar(selectedConversation.phone)}
                      className={`p-2 rounded-lg transition-colors ${selectedConversation.isStarred ? "text-yellow-400" : "text-muted-foreground hover:text-foreground"} hover:bg-white/5`}>
                      {selectedConversation.isStarred ? <Star className="w-4 h-4 fill-yellow-400" /> : <StarOff className="w-4 h-4" />}
                    </button>
                    {/* Feature 12: Export */}
                    <button onClick={() => { exportConversation(selectedConversation); toast({ title: "تم تصدير المحادثة ✓" }); }}
                      className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground hover:text-foreground transition-colors"
                      title="تصدير المحادثة">
                      <FileDown className="w-4 h-4" />
                    </button>
                    <button onClick={() => setShowPhoneNumbers(!showPhoneNumbers)}
                      className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground"
                      title={showPhoneNumbers ? "إخفاء الأرقام" : "إظهار الأرقام"}>
                      {showPhoneNumbers ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                    </button>
                    {/* Feature 10: Info panel toggle */}
                    <button onClick={() => setShowContactInfo(!showContactInfo)}
                      className={`p-2 rounded-lg transition-colors ${showContactInfo ? "bg-primary/20 text-primary" : "text-muted-foreground hover:text-foreground hover:bg-white/5"}`}
                      title="معلومات جهة الاتصال">
                      <Info className="w-4 h-4" />
                    </button>
                    {/* Conversation Actions Dropdown + Export/Import */}
                    <div className="relative flex items-center gap-2">
                      <button onClick={() => setShowConvActions(!showConvActions)}
                        className={`p-2 rounded-lg transition-colors ${showConvActions ? "bg-white/10 text-foreground" : "text-muted-foreground hover:text-foreground hover:bg-white/5"}`}
                        title="إجراءات المحادثة">
                        <MoreVertical className="w-4 h-4" />
                      </button>
                      {/* Export all conversations */}
                      <button onClick={() => {
                        try {
                          const all = localStorage.getItem("chat-messages-cache");
                          if (all) {
                            const blob = new Blob([all], { type: "application/json" });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement("a");
                            a.href = url;
                            a.download = `جميع-المحادثات-${new Date().toISOString().slice(0,10)}.json`;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                            URL.revokeObjectURL(url);
                            toast({ title: "تم تصدير جميع المحادثات ✓" });
                          }
                        } catch {}
                      }}
                        className="p-2 rounded-lg bg-green-500/10 text-green-500 hover:bg-green-500/20 transition-colors"
                        title="تصدير جميع المحادثات">
                        <FileDown className="w-4 h-4" />
                      </button>
                      {/* Import conversations */}
                      <input type="file" accept="application/json" style={{ display: 'none' }} id="import-conv-file"
                        onChange={e => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            try {
                              localStorage.setItem("chat-messages-cache", String(reader.result));
                              toast({ title: "تم استيراد المحادثات ✓" });
                              window.location.reload();
                            } catch {}
                          };
                          reader.readAsText(file);
                        }} />
                      <button onClick={() => document.getElementById("import-conv-file")?.click()}
                        className="p-2 rounded-lg bg-blue-500/10 text-blue-500 hover:bg-blue-500/20 transition-colors"
                        title="استيراد المحادثات">
                        <Upload className="w-4 h-4" />
                      </button>
                      <AnimatePresence>
                        {showConvActions && (
                          <motion.div initial={{ opacity: 0, scale: 0.9, y: -5 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9 }}
                            className="absolute top-full left-0 mt-1 bg-card border border-white/10 rounded-xl shadow-2xl py-1 min-w-[180px] z-50 backdrop-blur-md"
                            onClick={(e) => e.stopPropagation()}>
                            <ContextMenuItem icon={<RefreshCw className="w-3.5 h-3.5" />} label="تحديث المحادثة"
                              onClick={() => { queryClient.invalidateQueries({ queryKey: ["messages"] }); setShowConvActions(false); toast({ title: "تم التحديث ✓" }); }} />
                            <ContextMenuItem icon={<Archive className="w-3.5 h-3.5" />}
                              label={archivedPhones.has(selectedConversation.phone) ? "إلغاء الأرشفة" : "أرشفة المحادثة"}
                              onClick={() => {
                                const phone = selectedConversation.phone;
                                if (archivedPhones.has(phone)) unarchiveConversation(phone);
                                else archiveConversation(phone);
                                setShowConvActions(false);
                              }} />
                            <ContextMenuItem icon={selectedConversation.isPinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                              label={selectedConversation.isPinned ? "إلغاء التثبيت" : "تثبيت"}
                              onClick={() => { togglePin(selectedConversation.phone); setShowConvActions(false); }} />
                            <ContextMenuItem icon={selectedConversation.isMuted ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                              label={selectedConversation.isMuted ? "إلغاء الكتم" : "كتم الإشعارات"}
                              onClick={() => { toggleMute(selectedConversation.phone); setShowConvActions(false); }} />
                            <ContextMenuItem icon={<FileDown className="w-3.5 h-3.5" />} label="تصدير المحادثة"
                              onClick={() => { exportConversation(selectedConversation); setShowConvActions(false); toast({ title: "تم التصدير ✓" }); }} />
                            <div className="border-t border-white/5 my-1" />
                            <ContextMenuItem icon={<Trash2 className="w-3.5 h-3.5" />} label="مسح المحادثة" danger
                              onClick={() => { setShowConvActions(false); toast({ title: "تم مسح المحادثة من العرض" }); setSelectedPhone(null); }} />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>

                {/* Feature 2: In-chat search bar */}
                <AnimatePresence>
                  {showChatSearch && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                      className="px-4 py-2 border-b border-white/5 bg-card/20 flex items-center gap-2">
                      <Search className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" />
                      <input type="text" placeholder="بحث في الرسائل..." value={chatSearchQuery}
                        onChange={(e) => { setChatSearchQuery(e.target.value); setChatSearchIndex(0); }}
                        autoFocus
                        className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none" />
                      {chatSearchResults.length > 0 && (
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] text-muted-foreground">{chatSearchIndex + 1}/{chatSearchResults.length}</span>
                          <button onClick={() => setChatSearchIndex(prev => (prev > 0 ? prev - 1 : chatSearchResults.length - 1))}
                            className="p-1 rounded hover:bg-white/5 text-muted-foreground"><ChevronDown className="w-3 h-3 rotate-180" /></button>
                          <button onClick={() => setChatSearchIndex(prev => (prev < chatSearchResults.length - 1 ? prev + 1 : 0))}
                            className="p-1 rounded hover:bg-white/5 text-muted-foreground"><ChevronDown className="w-3 h-3" /></button>
                        </div>
                      )}
                      <button onClick={() => { setShowChatSearch(false); setChatSearchQuery(""); }}
                        className="p-1 rounded hover:bg-white/5 text-muted-foreground"><X className="w-3.5 h-3.5" /></button>
                    </motion.div>
                  )}
                </AnimatePresence>

                <ConversationControls id={selectedConversation.phone} />
                <div className="relative flex flex-1 overflow-hidden">
                  {/* Messages Area */}
                  <div className="flex-1 flex flex-col relative">
                    <div
                      ref={chatContainerRef}
                      onScroll={handleChatScroll}
                      className="flex-1 overflow-y-auto px-4 py-3 space-y-1 relative"
                      style={{
                        backgroundColor: "var(--wa-bg)",
                        backgroundImage:
                          "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='0.02'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E\")",
                      }}
                    >
                      {/* Load older messages */}
                      {chatHasMore && (
                        <div className="text-center pb-4">
                          <button onClick={loadMoreMessages} disabled={loadingOlder}
                            className="px-4 py-2 text-xs text-primary bg-primary/5 hover:bg-primary/10 rounded-full transition-colors inline-flex items-center gap-1.5 disabled:opacity-50">
                            {loadingOlder ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                            تحميل رسائل أقدم
                          </button>
                        </div>
                      )}

                      {/* Messages with date separators */}
                      {(() => {
                        let lastDate = "";
                        return selectedConversation.messages
                          .filter(msg => !selectedMessages.has(msg.id) || true) // Show all, just mark selected
                          .map((msg, idx) => {
                            const msgDate = (() => { try { return format(new Date(msg.createdAt), "yyyy-MM-dd"); } catch { return ""; } })();
                            const showDateSep = msgDate !== lastDate;
                            lastDate = msgDate;
                            const isOutbound = msg.direction === "outbound";
                            const isFailed = msg.status === "failed" || msg.status === "error";
                            const isSearchMatch = chatSearchQuery && msg.content?.toLowerCase().includes(chatSearchQuery.toLowerCase());
                            const isCurrentSearchResult = chatSearchResults.length > 0 && chatSearchResults[chatSearchIndex]?.msg.id === msg.id;
                            const isSelected = selectedMessages.has(msg.id);

                            return (
                              <div key={msg.id || idx} id={`msg-${msg.id}`}>
                                {showDateSep && (
                                  <div className="flex items-center justify-center my-3">
                                    <div className="px-3 py-1 rounded-lg bg-[#182229] text-[12px] text-[var(--wa-muted)] shadow-sm">
                                      {(() => {
                                        try {
                                          const d = new Date(msg.createdAt);
                                          if (isToday(d)) return "اليوم";
                                          if (isYesterday(d)) return "أمس";
                                          return format(d, "d MMMM yyyy", { locale: ar });
                                        } catch { return msgDate; }
                                      })()}
                                    </div>
                                  </div>
                                )}

                                <div
                                  className={`flex ${isOutbound ? "justify-start" : "justify-end"} mb-1 group/msg ${
                                    isSelected ? "bg-[var(--wa-accent)]/10 rounded-lg -mx-1 px-1" : ""
                                  } ${isCurrentSearchResult ? "ring-1 ring-[var(--wa-accent)]/50 rounded-lg" : ""}`}
                                  onContextMenu={(e) => handleContextMenu(e, msg)}
                                  onClick={() => multiSelectMode && toggleMessageSelect(msg.id)}>
                                  {multiSelectMode && (
                                    <div className="flex items-center mr-2 flex-shrink-0">
                                      {isSelected
                                        ? <CheckSquare className="w-4 h-4 text-[var(--wa-accent)]" />
                                        : <Square className="w-4 h-4 text-[var(--wa-muted)]" />}
                                    </div>
                                  )}
                                  <div className="max-w-[75%] relative">
                                    <div className={`rounded-lg px-2.5 py-1.5 relative shadow-sm ${
                                      isOutbound
                                        ? `bg-[var(--wa-bubble-out)] text-[var(--wa-text)] ${isFailed ? "ring-1 ring-red-500/50" : ""}`
                                        : "bg-[var(--wa-elevated)] text-[var(--wa-text)]"
                                    } ${isSearchMatch ? "ring-1 ring-yellow-400/40" : ""}`}>
                                      {selectedConversation.isGroup && !isOutbound && msg.senderName && (
                                        <p className="text-[12px] text-[#53bdeb] font-medium mb-0.5">{msg.senderName}</p>
                                      )}

                                      {/* INLINE EDIT MODE */}
                                      {editingMessage?.id === msg.id ? (
                                        <div className="space-y-2">
                                          <textarea ref={editInputRef} value={editText} onChange={(e) => setEditText(e.target.value)}
                                            className="w-full px-3 py-2 rounded-lg bg-white/10 border border-primary/30 text-sm text-foreground focus:outline-none focus:border-primary/60 resize-none"
                                            rows={Math.min(editText.split("\n").length + 1, 6)}
                                            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); saveEditMessage(); } if (e.key === "Escape") cancelEdit(); }} />
                                          <div className="flex items-center gap-1.5 justify-end">
                                            <button onClick={cancelEdit}
                                              className="px-2.5 py-1 rounded-lg text-[10px] text-muted-foreground hover:bg-white/5 transition-colors flex items-center gap-1">
                                              <X className="w-3 h-3" /> إلغاء
                                            </button>
                                            <button onClick={saveEditMessage} disabled={!editText.trim() || editText.trim() === (editingMessage?.content || "").trim()}
                                              className="px-2.5 py-1 rounded-lg text-[10px] bg-primary/20 text-primary hover:bg-primary/30 transition-colors disabled:opacity-30 flex items-center gap-1">
                                              <Check className="w-3 h-3" /> حفظ
                                            </button>
                                          </div>
                                        </div>
                                      ) : (
                                        /* Normal message rendering */
                                        <>

                                      {/* Reply quote block (WhatsApp style) */}
                                      {(() => {
                                        const content = msg.content || "";
                                        const replyMatch = content.match(/^↩️ ردًا على: "(.+?)"\n\n([\s\S]*)$/);
                                        if (replyMatch) {
                                          const quotedText = replyMatch[1];
                                          const actualMsg = replyMatch[2];
                                          return (
                                            <>
                                              <div className="mb-2 rounded-lg bg-white/5 border-r-[3px] border-primary/60 px-3 py-1.5 cursor-pointer hover:bg-white/10 transition-colors">
                                                <p className="text-[10px] text-primary/70 font-medium mb-0.5">رد على رسالة</p>
                                                <p className="text-xs text-foreground/50 line-clamp-2">{sanitizeContent(quotedText)}</p>
                                              </div>
                                              {/* Media preview */}
                                              <MediaPreview metadata={msg.metadata} messageType={msg.messageType} messageId={msg.messageId} content={msg.content} onImageClick={(url) => setLightboxUrl(url)} />
                                              {actualMsg.trim() && (
                                                <p className="text-sm text-foreground/90 leading-relaxed whitespace-pre-wrap break-words">
                                                  {chatSearchQuery ? (() => {
                                                    const q = chatSearchQuery.toLowerCase();
                                                    const idx2 = actualMsg.toLowerCase().indexOf(q);
                                                    if (idx2 === -1) return sanitizeContent(actualMsg);
                                                    return (
                                                      <>
                                                        {sanitizeContent(actualMsg.slice(0, idx2))}
                                                        <mark className="bg-yellow-400/30 text-foreground rounded px-0.5">{sanitizeContent(actualMsg.slice(idx2, idx2 + chatSearchQuery.length))}</mark>
                                                        {sanitizeContent(actualMsg.slice(idx2 + chatSearchQuery.length))}
                                                      </>
                                                    );
                                                  })() : sanitizeContent(actualMsg)}
                                                </p>
                                              )}
                                            </>
                                          );
                                        }
                                        // No reply — normal message
                                        return (
                                          <>
                                            {/* Media preview */}
                                            <MediaPreview metadata={msg.metadata} messageType={msg.messageType} messageId={msg.messageId} content={msg.content} onImageClick={(url) => setLightboxUrl(url)} />
                                            <p className="text-[14.2px] text-[var(--wa-text)] leading-[1.4] whitespace-pre-wrap break-words">
                                              {chatSearchQuery && msg.content ? (() => {
                                                const displayContent = cleanMessageContent(msg.content);
                                                const q = chatSearchQuery.toLowerCase();
                                                const idx2 = displayContent.toLowerCase().indexOf(q);
                                                if (idx2 === -1) return displayContent;
                                                return (
                                                  <>
                                                    {displayContent.slice(0, idx2)}
                                                    <mark className="bg-yellow-400/30 text-[var(--wa-text)] rounded px-0.5">{displayContent.slice(idx2, idx2 + chatSearchQuery.length)}</mark>
                                                    {displayContent.slice(idx2 + chatSearchQuery.length)}
                                                  </>
                                                );
                                              })() : cleanMessageContent(msg.content || "")}
                                            </p>
                                          </>
                                        );
                                      })()}

                                      {msg.aiResponse && (
                                        <div className="mt-2 pt-2 border-t border-white/10">
                                          <p className="text-[10px] text-primary/60 mb-1 flex items-center gap-1">🤖 رد الذكاء الاصطناعي</p>
                                          <p className="text-xs text-foreground/70 whitespace-pre-wrap">{sanitizeContent(msg.aiResponse)}</p>
                                        </div>
                                      )}
                                      <div className={`flex items-center gap-1 mt-0.5 ${isOutbound ? "justify-start" : "justify-end"}`}>
                                        <span className="text-[11px] text-[#ffffff99]">{formatMessageTime(msg.createdAt)}</span>
                                        {isOutbound && <MessageStatusIcon status={msg.status} />}
                                      </div>
                                      {isFailed && (
                                        <div className="flex items-center gap-1 mt-1.5 text-[10px] text-red-400">
                                          <AlertTriangle className="w-3 h-3" />
                                          فشل الإرسال
                                          <button onClick={(e) => { e.stopPropagation(); logger.log(LOG_LEVELS.INFO, "Retry message", { messageId: msg.id }); retryFailedMessage(msg); }}
                                            className="underline hover:no-underline mr-1">
                                            إعادة المحاولة
                                          </button>
                                        </div>
                                      )}
                                      </>
                                      )}
                                    </div>

                                    {/* Action buttons — OUTSIDE the bubble */}
                                    {!multiSelectMode && (
                                      <div className={`flex items-center gap-0.5 mt-1 opacity-0 group-hover/msg:opacity-100 transition-all duration-200 ${isOutbound ? "justify-start" : "justify-end"}`}>
                                        <button onClick={(e) => { e.stopPropagation(); setReplyToMessage(msg); inputRef.current?.focus(); }}
                                          className="p-1.5 rounded-full hover:bg-primary/10 text-muted-foreground/50 hover:text-primary transition-colors" title="رد">
                                          <Reply className="w-3.5 h-3.5" />
                                        </button>
                                        <button onClick={(e) => { e.stopPropagation(); copyMessage(msg); }}
                                          className="p-1.5 rounded-full hover:bg-white/10 text-muted-foreground/50 hover:text-foreground transition-colors" title="نسخ">
                                          <Copy className="w-3.5 h-3.5" />
                                        </button>
                                        <button onClick={(e) => { e.stopPropagation(); startEditMessage(msg); }}
                                          className="p-1.5 rounded-full hover:bg-blue-500/10 text-muted-foreground/50 hover:text-blue-400 transition-colors" title="تعديل">
                                          <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        <button onClick={(e) => { e.stopPropagation(); setShowReactionPicker(showReactionPicker === msg.id ? null : msg.id); }}
                                          className="p-1.5 rounded-full hover:bg-yellow-500/10 text-muted-foreground/50 hover:text-yellow-400 transition-colors" title="تفاعل">
                                          <Smile className="w-3.5 h-3.5" />
                                        </button>
                                        <button onClick={(e) => { e.stopPropagation(); toggleBookmark(msg.id); }}
                                          className={`p-1.5 rounded-full transition-colors ${bookmarkedMessages.has(msg.id) ? "text-yellow-400 hover:bg-yellow-500/10" : "text-muted-foreground/50 hover:text-foreground hover:bg-white/10"}`} title={bookmarkedMessages.has(msg.id) ? "إزالة العلامة" : "وضع علامة"}>
                                          {bookmarkedMessages.has(msg.id) ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
                                        </button>
                                        <button onClick={(e) => { e.stopPropagation(); setForwardMessage(msg); }}
                                          className="p-1.5 rounded-full hover:bg-white/10 text-muted-foreground/50 hover:text-foreground transition-colors" title="تحويل">
                                          <CornerUpRight className="w-3.5 h-3.5" />
                                        </button>
                                        <button onClick={(e) => { e.stopPropagation(); deleteMessage(msg.id); }}
                                          className="p-1.5 rounded-full hover:bg-red-500/10 text-muted-foreground/50 hover:text-red-400 transition-colors" title="حذف">
                                          <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    )}

                                    {/* Reaction Picker */}
                                    <AnimatePresence>
                                      {showReactionPicker === msg.id && (
                                        <motion.div initial={{ opacity: 0, scale: 0.8, y: 5 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.8 }}
                                          className={`flex items-center gap-0.5 mt-1 p-1.5 bg-card border border-white/10 rounded-full shadow-xl ${isOutbound ? "justify-start" : "justify-end"}`}>
                                          {REACTION_EMOJIS.map(emoji => (
                                            <button key={emoji} onClick={(e) => { e.stopPropagation(); toggleReaction(msg.id, emoji); }}
                                              className={`w-7 h-7 rounded-full flex items-center justify-center text-sm hover:bg-white/10 hover:scale-125 transition-all ${
                                                messageReactions[msg.id]?.includes(emoji) ? "bg-primary/20 scale-110" : ""
                                              }`}>
                                              {emoji}
                                            </button>
                                          ))}
                                        </motion.div>
                                      )}
                                    </AnimatePresence>

                                    {/* Reactions Display */}
                                    {messageReactions[msg.id] && messageReactions[msg.id].length > 0 && (
                                      <div className={`flex items-center gap-0.5 mt-0.5 ${isOutbound ? "justify-start" : "justify-end"}`}>
                                        <div className="inline-flex items-center gap-0.5 bg-white/5 border border-white/10 rounded-full px-1.5 py-0.5">
                                          {messageReactions[msg.id].map((emoji, i) => (
                                            <span key={i} className="text-xs cursor-pointer hover:scale-125 transition-transform" onClick={() => toggleReaction(msg.id, emoji)}>{emoji}</span>
                                          ))}
                                        </div>
                                      </div>
                                    )}

                                    {/* Bookmark indicator */}
                                    {bookmarkedMessages.has(msg.id) && (
                                      <div className={`flex ${isOutbound ? "justify-start" : "justify-end"} mt-0.5`}>
                                        <span className="text-[9px] text-yellow-400/60 flex items-center gap-0.5"><BookmarkCheck className="w-2.5 h-2.5" /> محفوظة</span>
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </div>
                            );
                          });
                      })()}

                      {/* Feature 1: Typing indicator */}
                      <AnimatePresence>
                        {selectedConversation && typingPhones.has(selectedConversation.phone) && (
                          <TypingIndicator />
                        )}
                      </AnimatePresence>

                      <div ref={chatEndRef} />

                      {/* Scroll to bottom button */}
                      <AnimatePresence>
                        {showScrollDown && (
                          <motion.button initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}
                            onClick={scrollToBottom}
                            className="sticky bottom-4 mx-auto block p-2 rounded-full bg-card border border-white/10 shadow-lg hover:bg-white/5 transition-colors z-10">
                            <ArrowDown className="w-4 h-4 text-muted-foreground" />
                          </motion.button>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Feature 15: Multi-select toolbar */}
                    <AnimatePresence>
                      {multiSelectMode && selectedMessages.size > 0 && (
                        <MultiSelectToolbar
                          count={selectedMessages.size}
                          onDelete={deleteSelectedMessages}
                          onForward={() => setForwardMessage(selectedConversation?.messages.find(m => selectedMessages.has(m.id)) || null)}
                          onClear={() => { setSelectedMessages(new Set()); setMultiSelectMode(false); }}
                        />
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Feature 10: Contact Info Panel */}
                  <AnimatePresence>
                    {showContactInfo && selectedConversation && (
                      <ContactInfoPanel
                        key={selectedConversation.phone}
                        conversation={selectedConversation}
                        onClose={() => setShowContactInfo(false)}
                        showPhoneNumbers={showPhoneNumbers}
                        notes={contactNotes[selectedConversation.phone] || ""}
                        onSaveNote={(note) => saveContactNote(selectedConversation.phone, note)}
                      />
                    )}
                  </AnimatePresence>
                </div>

                {/* Feature 3: Reply Preview */}
                <AnimatePresence>
                  {replyToMessage && (
                    <ReplyPreview msg={replyToMessage} onCancel={() => setReplyToMessage(null)} />
                  )}
                </AnimatePresence>

                {/* File Preview */}
                <AnimatePresence>
                  {attachedFile && (
                    <div className="px-4 py-2 border-t border-white/5 bg-white/[0.02]">
                      <FilePreview file={attachedFile} onRemove={() => { setAttachedFile(null); setUploadProgress(null); }} />
                      {/* Upload Progress Bar */}
                      {uploadProgress !== null && (
                        <div className="mt-2">
                          <div className="flex items-center justify-between text-[10px] text-muted-foreground mb-1">
                            <span className="flex items-center gap-1">
                              <Loader2 className="w-3 h-3 animate-spin" />
                              {uploadProgress < 50 ? "جاري قراءة الملف..." : uploadProgress < 70 ? "جاري التحضير..." : uploadProgress < 100 ? "جاري الإرسال..." : "تم ✓"}
                            </span>
                            <span>{uploadProgress}%</span>
                          </div>
                          <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                            <motion.div
                              initial={{ width: 0 }}
                              animate={{ width: `${uploadProgress}%` }}
                              className={`h-full rounded-full transition-all duration-300 ${uploadProgress === 100 ? "bg-green-500" : "bg-primary"}`}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </AnimatePresence>

                {/* Input Validation Feedback */}
                <AnimatePresence>
                  {inputValidation && !inputValidation.valid && messageInput.trim() && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                      className="px-4 py-1.5 text-[11px] text-red-400 bg-red-500/5 border-t border-red-500/10 flex items-center gap-1.5">
                      <AlertTriangle className="w-3 h-3" /> {inputValidation.error}
                    </motion.div>
                  )}
                </AnimatePresence>
                <AnimatePresence>
                  {inputValidation?.warning && (
                    <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
                      className="px-4 py-1.5 text-[11px] text-yellow-400 bg-yellow-500/5 border-t border-yellow-500/10 flex items-center gap-1.5">
                      <Info className="w-3 h-3" /> {inputValidation.warning}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Message Input */}
                {!canManage && <p className="px-4 py-2 text-xs text-muted-foreground">حسابك يسمح بعرض المحادثات فقط.</p>}
                <fieldset disabled={!canManage} className="contents">
                <div className="px-4 py-3 border-t border-white/5 bg-card/30 relative">
                  {/* Feature 5: Quick Replies Panel */}
                  <AnimatePresence>
                    {showQuickReplies && (
                      <QuickRepliesPanel
                        onSelect={(text) => { setMessageInput(text); inputRef.current?.focus(); }}
                        onClose={() => setShowQuickReplies(false)}
                      />
                    )}
                  </AnimatePresence>

                  <div className="flex items-end gap-2">
                    {/* Attachment buttons */}
                    <div className="flex items-center gap-0.5">
                      <input ref={imageInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleFileSelect(e, "image")} />
                      <input ref={videoInputRef} type="file" accept="video/*" className="hidden" onChange={(e) => handleFileSelect(e, "video")} />
                      <input ref={fileInputRef} type="file" accept=".pdf,.doc,.docx,.txt,.zip,.xls,.xlsx" className="hidden" onChange={(e) => handleFileSelect(e, "document")} />
                      {/* Feature 5: Quick replies button */}
                      <button onClick={() => setShowQuickReplies(!showQuickReplies)}
                        className={`p-2 rounded-lg transition-colors ${showQuickReplies ? "bg-yellow-500/10 text-yellow-400" : "hover:bg-white/5 text-muted-foreground hover:text-foreground"}`}
                        title="الردود السريعة">
                        <Zap className="w-[18px] h-[18px]" />
                      </button>
                      <button onClick={() => imageInputRef.current?.click()}
                        className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground hover:text-foreground transition-colors" title="صورة">
                        <Image className="w-[18px] h-[18px]" />
                      </button>
                      <button onClick={() => videoInputRef.current?.click()}
                        className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground hover:text-foreground transition-colors" title="فيديو">
                        <Video className="w-[18px] h-[18px]" />
                      </button>
                      <button onClick={() => fileInputRef.current?.click()}
                        className="p-2 rounded-lg hover:bg-white/5 text-muted-foreground hover:text-foreground transition-colors" title="مستند">
                        <Paperclip className="w-[18px] h-[18px]" />
                      </button>
                    </div>

                    {/* Text Input (Feature 7: auto-resize) */}
                    <div className="flex-1 relative">
                      <textarea ref={inputRef} value={messageInput}
                        onChange={handleInputChange}
                        onKeyDown={handleKeyDown}
                        placeholder={replyToMessage ? "اكتب ردك..." : "اكتب رسالتك..."}
                        rows={1}
                        className="w-full resize-none px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:border-primary/40 transition-colors"
                        style={{ minHeight: "42px", maxHeight: "128px" }}
                        disabled={isSending || !isOnline || !waReady} />
                      {messageInput.length > 100 && (
                        <span className={`absolute left-2 bottom-1 text-[9px] ${
                          messageInput.length > MAX_MESSAGE_LENGTH ? "text-red-400" :
                          messageInput.length > MAX_MESSAGE_LENGTH * 0.8 ? "text-yellow-400" : "text-muted-foreground/30"
                        }`}>
                          {messageInput.length}/{MAX_MESSAGE_LENGTH}
                        </span>
                      )}
                    </div>

                    {/* Send Button */}
                    <button onClick={sendMessage}
                      disabled={isSending || (!messageInput.trim() && !attachedFile) || !isOnline || !waReady || (inputValidation !== null && !inputValidation.valid)}
                      title={!waReady ? "واتساب غير متصل" : !isOnline ? "لا يوجد اتصال" : "إرسال"}
                      className="p-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-30 disabled:cursor-not-allowed transition-all flex-shrink-0">
                      {isSending ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5 rotate-180" />}
                    </button>
                  </div>
                </div>
                </fieldset>
              </>
            )}
          </div>
        </div>

        {/* Context Menu */}
        <AnimatePresence>
          {contextMenu && (
            <MessageContextMenu
              msg={contextMenu.msg}
              position={{ x: contextMenu.x, y: contextMenu.y }}
              onClose={() => setContextMenu(null)}
              onCopy={() => { copyMessage(contextMenu.msg); setContextMenu(null); }}
              onReply={() => { setReplyToMessage(contextMenu.msg); inputRef.current?.focus(); setContextMenu(null); }}
              onForward={() => { setForwardMessage(contextMenu.msg); setContextMenu(null); }}
              onDelete={() => { deleteMessage(contextMenu.msg.id); setContextMenu(null); }}
              onSelect={() => { toggleMessageSelect(contextMenu.msg.id); setContextMenu(null); }}
              isSelected={selectedMessages.has(contextMenu.msg.id)}
              onEdit={() => { startEditMessage(contextMenu.msg); setContextMenu(null); }}
              onBookmark={() => { toggleBookmark(contextMenu.msg.id); setContextMenu(null); }}
              isBookmarked={bookmarkedMessages.has(contextMenu.msg.id)}
            />
          )}
        </AnimatePresence>

        {/* Feature 14: Forward Dialog */}
        <AnimatePresence>
          {forwardMessage && (
            <ForwardDialog
              conversations={conversations}
              onForward={handleForward}
              onClose={() => setForwardMessage(null)}
            />
          )}
        </AnimatePresence>

        {/* Image Lightbox */}
        <AnimatePresence>
          {lightboxUrl && (
            <ImageLightbox url={lightboxUrl} onClose={() => setLightboxUrl(null)} />
          )}
        </AnimatePresence>
      </div>
    </Layout>
  );
}
