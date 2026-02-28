/**
 * Conversations Page - Enhanced Chat UI
 * صفحة المحادثات - واجهة محادثة محسّنة بالكامل
 */

import { useState, useEffect, useRef, useCallback, useMemo, Fragment } from "react";
import { Layout } from "@/components/layout";
import { useContacts, useMessages } from "@/hooks/use-api";
import { useWebSocket } from "@/hooks/use-websocket";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  MessageCircle, Send, Search, Phone, User, Clock, Users,
  CheckCheck, Check, MoreVertical, Paperclip, Smile,
  ArrowRight, Bot, Copy, Ban, Trash2, Download,
  WifiOff, RefreshCw, X, Zap, ChevronDown, Loader2,
  SearchX, Wifi, Smartphone, Reply,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { formatDistanceToNow } from "date-fns";
import { ar } from "date-fns/locale";
import { useToast } from "@/hooks/use-toast";

// ─── Avatar color palette (stable per name) ───
const AVATAR_COLORS = [
  "from-violet-500 to-purple-600",
  "from-blue-500 to-cyan-600",
  "from-emerald-500 to-teal-600",
  "from-orange-500 to-amber-600",
  "from-pink-500 to-rose-600",
  "from-indigo-500 to-blue-600",
  "from-teal-500 to-green-600",
  "from-red-500 to-pink-600",
];

function getAvatarColor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

function getInitials(name: string) {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return name.slice(0, 2).toUpperCase();
}

// ─── Sender colors for group chats ───
const SENDER_COLORS = [
  "text-rose-400", "text-blue-400", "text-emerald-400",
  "text-amber-400", "text-violet-400", "text-cyan-400",
  "text-pink-400", "text-teal-400", "text-orange-400",
  "text-indigo-400", "text-lime-400", "text-fuchsia-400",
];

function getSenderColor(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return SENDER_COLORS[Math.abs(hash) % SENDER_COLORS.length];
}

// ─── Date helpers ───
function getDateLabel(date: Date): string {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (date.toDateString() === today.toDateString()) return "اليوم";
  if (date.toDateString() === yesterday.toDateString()) return "أمس";
  return date.toLocaleDateString("ar-SA", { day: "numeric", month: "long", year: "numeric" });
}

function isSameDay(d1: Date, d2: Date): boolean {
  return d1.toDateString() === d2.toDateString();
}

// ─── Quick replies ───
const QUICK_REPLIES = [
  { emoji: "👋", text: "مرحباً! كيف يمكنني مساعدتك؟" },
  { emoji: "✅", text: "تم، شكراً لك!" },
  { emoji: "⏳", text: "سيتم التواصل معك قريباً" },
  { emoji: "📞", text: "سأتصل بك الآن" },
  { emoji: "🙏", text: "شكراً لتواصلك معنا" },
  { emoji: "❌", text: "عذراً، هذه الخدمة غير متوفرة حالياً" },
];

// ─── Emoji picker (common emojis) ───
const EMOJI_GROUPS = [
  { label: "وجوه", emojis: ["😀", "😂", "🥰", "😎", "🤔", "😢", "😡", "🥳", "😴", "🤗", "👍", "❤️"] },
  { label: "إيماءات", emojis: ["👋", "🤝", "🙏", "✌️", "👌", "💪", "👏", "🫡", "🤞", "☝️", "✋", "🤙"] },
  { label: "رموز", emojis: ["✅", "❌", "⭐", "🔥", "💯", "⚡", "📌", "🎉", "💡", "⏰", "📞", "💬"] },
];

// ─── Types ───
interface Conversation {
  id: string;
  phone: string;
  name: string;
  lastMessage: string;
  lastMessageTime: Date;
  unreadCount: number;
  platform: string;
  lastActivity?: string | null;
  isGroup: boolean;
  groupName?: string;
}

interface Message {
  id: string;
  content: string;
  isOutgoing: boolean;
  isAiResponse: boolean;
  timestamp: Date;
  status: "sent" | "delivered" | "read" | "failed";
  originalContent?: string; // for retry
  senderName?: string; // for group messages
}

export default function ConversationsPage() {
  const { data: contacts = [] } = useContacts();
  const { data: allMessages = [] } = useMessages({ limit: 1000 });
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "people" | "groups" | "unread">("all");
  const [showMobileChat, setShowMobileChat] = useState(false);

  // New states for enhancements
  const [showQuickReplies, setShowQuickReplies] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [showChatSearch, setShowChatSearch] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [showScrollBtn, setShowScrollBtn] = useState(false);
  const [newMsgCount, setNewMsgCount] = useState(0);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const messagesContainerRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const emojiRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // ─── WhatsApp connection status ───
  const { data: whatsappStatus } = useQuery({
    queryKey: ["whatsapp-status"],
    queryFn: async () => {
      const res = await fetch("/api/whatsapp/status", { credentials: "include" });
      if (!res.ok) return { isReady: false };
      return res.json();
    },
    refetchInterval: 8000,
  });
  const isWhatsAppConnected = whatsappStatus?.isReady;

  // ─── Close dropdowns on outside click ───
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setShowDropdown(false);
      if (emojiRef.current && !emojiRef.current.contains(e.target as Node)) setShowEmojiPicker(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  // ─── Mobile handlers ───
  const handleSelectConversation = (conv: Conversation) => {
    setSelectedConversation(conv);
    setShowMobileChat(true);
    setShowChatSearch(false);
    setChatSearch("");
  };
  const handleBackToList = () => setShowMobileChat(false);

  // ─── WebSocket real-time ───
  const { isConnected } = useWebSocket({
    onMessage: (msg) => {
      if (msg.type === "message:new" && msg.data) {
        if (selectedConversation && msg.data.senderPhone === selectedConversation.phone) {
          setMessages((prev) => {
            if (prev.some((m) => m.id === String(msg.data.id))) return prev;
            const isOutbound = msg.data.direction === "outbound";
            const newMsgs = [...prev];
            newMsgs.push({
              id: String(msg.data.id),
              content: msg.data.content,
              isOutgoing: isOutbound,
              isAiResponse: false,
              timestamp: new Date(msg.data.createdAt || Date.now()),
              status: isOutbound ? "delivered" : "read",
              senderName: msg.data.senderName || undefined,
            });
            if (!isOutbound && msg.data.aiResponse) {
              newMsgs.push({
                id: `${msg.data.id}-ai`,
                content: msg.data.aiResponse,
                isOutgoing: true,
                isAiResponse: true,
                timestamp: new Date(new Date(msg.data.createdAt || Date.now()).getTime() + 1000),
                status: "delivered",
              });
            }
            return newMsgs;
          });
        }
        queryClient.invalidateQueries({ queryKey: ["contacts"] });
        queryClient.invalidateQueries({ queryKey: ["messages"] });
      }
      if (msg.type === "message:status" && msg.data) {
        queryClient.invalidateQueries({ queryKey: ["messages"] });
      }
    },
  });

  // ─── Build conversation list (from BOTH contacts AND messages) ───
  const conversations: Conversation[] = useMemo(() => {
    const contactPhones = new Set(contacts.map((c: any) => c.phone));
    
    // 1. Build from contacts (primary source)
    const fromContacts = contacts
      .filter((contact: any) => {
        const phone = contact.phone || "";
        if (phone === "status@broadcast" || phone.includes("@lid") || phone.includes("@broadcast")) return false;
        return true;
      })
      .map((contact: any) => {
        const contactMessages = allMessages.filter((m: any) => m.senderPhone === contact.phone);
        const lastMsg = contactMessages[0];
        const isGroup = contactMessages.some((m: any) => m.isGroup) || contact.phone?.includes("-");
        const groupMsg = contactMessages.find((m: any) => m.groupName);
        const groupName = groupMsg?.groupName || (isGroup ? contact.name : undefined);
        return {
          id: contact.id.toString(),
          phone: contact.phone,
          name: isGroup ? (groupName || contact.name || contact.phone) : (contact.name || contact.phone),
          lastMessage: lastMsg?.content || "لا توجد رسائل",
          lastMessageTime: lastMsg?.createdAt ? new Date(lastMsg.createdAt) : new Date(),
          unreadCount: contactMessages.filter((m: any) => m.status === "processing").length,
          platform: contact.platform || "whatsapp",
          lastActivity: contact.lastMessageAt,
          isGroup,
          groupName,
        };
      });

    // 2. Discover conversations from messages that have no matching contact
    const orphanPhones = new Map<string, any[]>();
    allMessages.forEach((m: any) => {
      if (!m.senderPhone || contactPhones.has(m.senderPhone)) return;
      if (m.senderPhone === "status@broadcast" || m.senderPhone.includes("@lid") || m.senderPhone.includes("@broadcast")) return;
      if (!orphanPhones.has(m.senderPhone)) orphanPhones.set(m.senderPhone, []);
      orphanPhones.get(m.senderPhone)!.push(m);
    });

    const fromMessages: Conversation[] = Array.from(orphanPhones.entries()).map(([phone, msgs]) => {
      const lastMsg = msgs[0];
      const isGroup = msgs.some((m: any) => m.isGroup) || phone.includes("-");
      const groupMsg = msgs.find((m: any) => m.groupName);
      const groupName = groupMsg?.groupName;
      return {
        id: `msg-${phone}`,
        phone,
        name: isGroup ? (groupName || phone) : (msgs[0]?.senderName || phone),
        lastMessage: lastMsg?.content || "لا توجد رسائل",
        lastMessageTime: lastMsg?.createdAt ? new Date(lastMsg.createdAt) : new Date(),
        unreadCount: msgs.filter((m: any) => m.status === "processing").length,
        platform: "whatsapp",
        lastActivity: null,
        isGroup,
        groupName,
      };
    });

    return [...fromContacts, ...fromMessages].sort((a: Conversation, b: Conversation) =>
      b.lastMessageTime.getTime() - a.lastMessageTime.getTime()
    );
  }, [contacts, allMessages]);

  // ─── Filter sidebar ───
  const filteredConversations = useMemo(() => {
    return conversations.filter((conv) => {
      const matchesTxt = conv.name.toLowerCase().includes(searchQuery.toLowerCase()) || conv.phone.includes(searchQuery);
      if (!matchesTxt) return false;
      if (filter === "people") return !conv.isGroup;
      if (filter === "groups") return conv.isGroup;
      if (filter === "unread") return conv.unreadCount > 0;
      return true;
    });
  }, [conversations, searchQuery, filter]);

  // ─── Load messages for selected conversation ───
  useEffect(() => {
    if (!selectedConversation) return;
    const convMessages = allMessages
      .filter((m: any) => m.senderPhone === selectedConversation.phone)
      .map((m: any): Message => ({
        id: m.id.toString(),
        content: m.content,
        isOutgoing: m.direction === "outbound",
        isAiResponse: false,
        timestamp: new Date(m.createdAt),
        status: (m.status === "success" ? "read" : m.status === "sent" ? "delivered" : "sent") as Message["status"],
        senderName: m.senderName || undefined,
      }));

    // Interleave AI responses
    const full: Message[] = [];
    const rawAIs = allMessages.filter((m: any) => m.senderPhone === selectedConversation.phone && m.aiResponse && m.direction !== "outbound");
    convMessages.forEach((msg) => {
      full.push(msg);
      if (!msg.isOutgoing) {
        const raw = rawAIs.find((m: any) => m.id.toString() === msg.id);
        if (raw?.aiResponse) {
          full.push({
            id: `${msg.id}-ai`,
            content: raw.aiResponse,
            isOutgoing: true,
            isAiResponse: true,
            timestamp: new Date(msg.timestamp.getTime() + 1000),
            status: "delivered",
          });
        }
      }
    });

    setMessages(full.sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime()));
  }, [selectedConversation, allMessages]);

  // ─── Scroll tracking ───
  const handleScroll = useCallback(() => {
    const container = messagesContainerRef.current;
    if (!container) return;
    const { scrollTop, scrollHeight, clientHeight } = container;
    const nearBottom = scrollHeight - scrollTop - clientHeight < 100;
    isNearBottomRef.current = nearBottom;
    setShowScrollBtn(!nearBottom);
    if (nearBottom) setNewMsgCount(0);
  }, []);

  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    setNewMsgCount(0);
    setShowScrollBtn(false);
  }, []);

  // ─── Group member count ───
  const groupMemberCount = useMemo(() => {
    if (!selectedConversation?.isGroup) return 0;
    const names = new Set<string>();
    messages.forEach(m => {
      if (!m.isOutgoing && m.senderName) names.add(m.senderName);
    });
    return names.size;
  }, [selectedConversation, messages]);

  // ─── Scroll to bottom (only when near bottom) ───
  useEffect(() => {
    if (isNearBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    } else {
      setNewMsgCount(prev => prev + 1);
    }
  }, [messages]);

  // ─── In-chat search results ───
  const chatSearchResults = useMemo(() => {
    if (!chatSearch.trim()) return [];
    return messages.filter((m) => m.content.toLowerCase().includes(chatSearch.toLowerCase()));
  }, [chatSearch, messages]);

  // ─── Send message ───
  const handleSend = useCallback(async (content?: string) => {
    let text = content || newMessage.trim();
    if (!text || !selectedConversation) return;

    // Add quote prefix if replying to a message (only for typed messages, not quick replies)
    if (replyTo && !content) {
      const quotedText = replyTo.content.slice(0, 80) + (replyTo.content.length > 80 ? '...' : '');
      text = `> ${quotedText}\n\n${text}`;
    }

    if (!isWhatsAppConnected) {
      toast({ title: "WhatsApp غير متصل", description: "يرجى الاتصال بـ WhatsApp أولاً", variant: "destructive" });
      return;
    }

    const tempId = `temp-${Date.now()}`;
    const tempMsg: Message = {
      id: tempId,
      content: text,
      isOutgoing: true,
      isAiResponse: false,
      timestamp: new Date(),
      status: "sent",
      originalContent: text,
    };

    setMessages((prev) => [...prev, tempMsg]);
    setNewMessage("");
    setShowQuickReplies(false);
    setShowEmojiPicker(false);
    setReplyTo(null);

    // Typing indicator
    setIsTyping(true);

    try {
      // For groups, append @g.us so WhatsApp sends to the group, not as a DM
      const toAddress = selectedConversation.isGroup 
        ? `${selectedConversation.phone}@g.us` 
        : selectedConversation.phone;
      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ to: toAddress, message: text }),
      });
      const data = await res.json();

      setIsTyping(false);

      if (res.ok && data.success) {
        setMessages((prev) => prev.map((m) => m.id === tempId ? { ...m, status: "delivered" as const } : m));
      } else {
        setMessages((prev) => prev.map((m) => m.id === tempId ? { ...m, status: "failed" as const } : m));
        toast({ title: "فشل الإرسال", description: data.error || "فشل في إرسال الرسالة", variant: "destructive" });
      }
    } catch {
      setIsTyping(false);
      setMessages((prev) => prev.map((m) => m.id === tempId ? { ...m, status: "failed" as const } : m));
      toast({ title: "خطأ في الشبكة", description: "تعذر الاتصال بالخادم", variant: "destructive" });
    }
  }, [newMessage, selectedConversation, isWhatsAppConnected, replyTo, toast]);

  // ─── Retry failed message ───
  const handleRetry = useCallback((msg: Message) => {
    // remove failed message and re-send
    setMessages((prev) => prev.filter((m) => m.id !== msg.id));
    handleSend(msg.originalContent || msg.content);
  }, [handleSend]);

  // ─── Copy phone ───
  const handleCopyPhone = useCallback(() => {
    if (!selectedConversation) return;
    navigator.clipboard.writeText(selectedConversation.phone);
    toast({ title: "تم النسخ", description: "تم نسخ الرقم للحافظة" });
    setShowDropdown(false);
  }, [selectedConversation, toast]);

  // ─── Export conversation ───
  const handleExport = useCallback(() => {
    if (!selectedConversation || !messages.length) return;
    const text = messages.map((m) => {
      const time = m.timestamp.toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" });
      const sender = m.isOutgoing ? (m.isAiResponse ? "🤖 البوت" : "أنت") : selectedConversation.name;
      return `[${time}] ${sender}: ${m.content}`;
    }).join("\n");
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `محادثة_${selectedConversation.name}_${new Date().toLocaleDateString("ar-SA")}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setShowDropdown(false);
    toast({ title: "تم التصدير", description: "تم حفظ المحادثة كملف نصي" });
  }, [selectedConversation, messages, toast]);

  // ─── Scroll to search result ───
  const scrollToMessage = useCallback((id: string) => {
    setHighlightedMsgId(id);
    const el = document.getElementById(`msg-${id}`);
    el?.scrollIntoView({ behavior: "smooth", block: "center" });
    setTimeout(() => setHighlightedMsgId(null), 2000);
  }, []);

  return (
    <Layout>
      <div className="h-[calc(100vh-8rem)] md:h-[calc(100vh-6rem)] flex gap-0 md:gap-4">
        {/* ═══════ SIDEBAR ═══════ */}
        <div className={`${showMobileChat ? "hidden md:flex" : "flex"} w-full md:w-80 lg:w-96 bg-card/40 border border-border rounded-2xl flex-col overflow-hidden`}>
          {/* Sidebar Header */}
          <div className="p-3 md:p-4 border-b border-border space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-lg flex items-center gap-2">
                <MessageCircle className="w-5 h-5 text-primary" />
                المحادثات
              </h2>
              <div className={`flex items-center gap-1.5 px-2 py-1 rounded-full text-xs ${isWhatsAppConnected ? "bg-green-500/10 text-green-400" : "bg-red-500/10 text-red-400"}`}>
                <div className={`w-1.5 h-1.5 rounded-full ${isWhatsAppConnected ? "bg-green-400 animate-pulse" : "bg-red-400"}`} />
                {isWhatsAppConnected ? "متصل" : "غير متصل"}
              </div>
            </div>
            <div className="relative">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                type="text"
                placeholder="بحث بالاسم أو الرقم..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-muted/50 border-0 rounded-xl pr-10 pl-4 py-2.5 text-sm focus:ring-2 focus:ring-primary/30 outline-none"
              />
            </div>
            <div className="flex gap-1.5 flex-wrap">
              {(["all", "people", "groups", "unread"] as const).map((f) => {
                const label = f === "all" ? "الكل" : f === "people" ? "أشخاص" : f === "groups" ? "مجموعات" : "غير مقروء";
                const count = f === "people" ? conversations.filter(c => !c.isGroup).length
                  : f === "groups" ? conversations.filter(c => c.isGroup).length
                  : f === "unread" ? conversations.filter(c => c.unreadCount > 0).length
                  : 0;
                return (
                  <button
                    key={f}
                    onClick={() => setFilter(f)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${filter === f ? "bg-primary text-primary-foreground" : "bg-muted/50 hover:bg-accent text-muted-foreground"}`}
                  >
                    {label}
                    {count > 0 && f !== "all" && (
                      <span className="mr-1 px-1.5 py-0.5 bg-primary-foreground/20 rounded-full text-[10px]">
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Conversation List */}
          <div className="flex-1 overflow-y-auto">
            {filteredConversations.length === 0 ? (
              <div className="p-10 text-center text-muted-foreground space-y-3">
                {searchQuery ? (
                  <>
                    <SearchX className="w-12 h-12 mx-auto opacity-20" />
                    <p className="text-sm">لا توجد نتائج لـ "{searchQuery}"</p>
                  </>
                ) : (
                  <>
                    <MessageCircle className="w-14 h-14 mx-auto opacity-15" />
                    <p className="font-medium">لا توجد محادثات</p>
                    <p className="text-xs">ستظهر المحادثات عندما يراسلك أحد عبر WhatsApp</p>
                  </>
                )}
              </div>
            ) : (
              filteredConversations.map((conv) => (
                <button
                  key={conv.id}
                  onClick={() => handleSelectConversation(conv)}
                  className={`w-full p-3.5 flex items-center gap-3 border-b border-white/5 hover:bg-accent/50 transition-colors text-right ${selectedConversation?.id === conv.id ? "bg-accent/70" : ""}`}
                >
                  {/* Avatar with initials */}
                  <div className="relative flex-shrink-0">
                    <div className={`w-12 h-12 rounded-full bg-gradient-to-br ${conv.isGroup ? "from-blue-500 to-indigo-600" : getAvatarColor(conv.name)} flex items-center justify-center text-white font-bold text-sm shadow-lg`}>
                      {conv.isGroup ? <Users className="w-5 h-5" /> : getInitials(conv.name)}
                    </div>
                    {conv.platform === "whatsapp" && (
                      <div className="absolute -bottom-0.5 -right-0.5 w-4.5 h-4.5 bg-green-500 rounded-full flex items-center justify-center ring-2 ring-card">
                        <Phone className="w-2.5 h-2.5 text-white" />
                      </div>
                    )}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold truncate text-sm">{conv.name}</span>
                      {conv.isGroup && <span className="text-[10px] bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded flex-shrink-0 flex items-center gap-0.5"><Users className="w-3 h-3" />مجموعة</span>}
                      <span className="text-[11px] text-muted-foreground flex-shrink-0">
                        {formatDistanceToNow(conv.lastMessageTime, { addSuffix: true, locale: ar })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs text-muted-foreground truncate">{conv.lastMessage}</p>
                      {conv.unreadCount > 0 && (
                        <span className="flex-shrink-0 w-5 h-5 bg-primary rounded-full flex items-center justify-center text-[10px] font-bold text-primary-foreground">
                          {conv.unreadCount}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* ═══════ CHAT AREA ═══════ */}
        <div className={`${showMobileChat ? "flex" : "hidden md:flex"} flex-1 bg-card/40 border border-border rounded-2xl flex-col overflow-hidden`}>
          {selectedConversation ? (
            <>
              {/* ── WhatsApp Disconnected Banner ── */}
              <AnimatePresence>
                {!isWhatsAppConnected && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="bg-red-500/10 border-b border-red-500/20 px-4 py-2.5 flex items-center justify-between"
                  >
                    <div className="flex items-center gap-2">
                      <WifiOff className="w-4 h-4 text-red-400" />
                      <span className="text-xs text-red-400 font-medium">WhatsApp غير متصل — لن تتمكن من إرسال الرسائل</span>
                    </div>
                    <a href="/whatsapp" className="text-xs text-red-400 hover:text-red-300 underline underline-offset-2">اتصال الآن</a>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* ── Chat Header ── */}
              <div className="p-3 md:p-4 border-b border-border flex items-center justify-between relative">
                <div className="flex items-center gap-3">
                  <button onClick={handleBackToList} className="md:hidden p-2 -mr-2 hover:bg-accent rounded-lg">
                    <ArrowRight className="w-5 h-5" />
                  </button>
                  <div className={`w-10 h-10 rounded-full bg-gradient-to-br ${selectedConversation.isGroup ? "from-blue-500 to-indigo-600" : getAvatarColor(selectedConversation.name)} flex items-center justify-center text-white font-bold text-sm shadow`}>
                    {selectedConversation.isGroup ? <Users className="w-5 h-5" /> : getInitials(selectedConversation.name)}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-sm">{selectedConversation.name}</h3>
                      {selectedConversation.isGroup && <span className="text-[10px] bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded flex items-center gap-0.5"><Users className="w-3 h-3" />مجموعة</span>}
                    </div>
                    <p className="text-[11px] text-muted-foreground" dir="ltr">
                      {selectedConversation.isGroup ? (
                        <>
                          {selectedConversation.groupName || selectedConversation.name}
                          {groupMemberCount > 0 && <span className="mr-2">· {groupMemberCount} عضو</span>}
                        </>
                      ) : selectedConversation.phone}
                      {selectedConversation.lastActivity && (
                        <span className="mr-2 text-muted-foreground/60">
                          · آخر نشاط {formatDistanceToNow(new Date(selectedConversation.lastActivity), { addSuffix: true, locale: ar })}
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {/* In-chat search toggle */}
                  <button
                    onClick={() => { setShowChatSearch(!showChatSearch); setChatSearch(""); }}
                    className={`p-2 rounded-lg transition-colors ${showChatSearch ? "bg-primary/10 text-primary" : "hover:bg-accent text-muted-foreground"}`}
                  >
                    <Search className="w-4.5 h-4.5" />
                  </button>

                  {/* Dropdown menu */}
                  <div className="relative" ref={dropdownRef}>
                    <button onClick={() => setShowDropdown(!showDropdown)} className="p-2 hover:bg-accent rounded-lg">
                      <MoreVertical className="w-4.5 h-4.5" />
                    </button>
                    <AnimatePresence>
                      {showDropdown && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95, y: -5 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95, y: -5 }}
                          className="absolute left-0 top-full mt-1 w-48 bg-card border border-border rounded-xl shadow-xl z-50 overflow-hidden"
                        >
                          <button onClick={handleCopyPhone} className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-accent transition-colors">
                            <Copy className="w-4 h-4 text-muted-foreground" /> نسخ الرقم
                          </button>
                          <button onClick={handleExport} className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-accent transition-colors">
                            <Download className="w-4 h-4 text-muted-foreground" /> تصدير المحادثة
                          </button>
                          <div className="border-t border-border" />
                          <button
                            onClick={() => { setShowDropdown(false); toast({ title: "قريباً", description: "ميزة الحظر ستتوفر قريباً" }); }}
                            className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm hover:bg-accent transition-colors text-red-400"
                          >
                            <Ban className="w-4 h-4" /> حظر جهة الاتصال
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </div>

              {/* ── In-chat search bar ── */}
              <AnimatePresence>
                {showChatSearch && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="border-b border-border overflow-hidden"
                  >
                    <div className="p-3 flex items-center gap-2">
                      <div className="relative flex-1">
                        <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                        <input
                          type="text"
                          placeholder="بحث في الرسائل..."
                          value={chatSearch}
                          onChange={(e) => setChatSearch(e.target.value)}
                          className="w-full bg-muted/50 border-0 rounded-lg pr-9 pl-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/30"
                          autoFocus
                        />
                      </div>
                      <button onClick={() => { setShowChatSearch(false); setChatSearch(""); }} className="p-1.5 hover:bg-accent rounded-lg">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    {/* Search results */}
                    {chatSearch.trim() && (
                      <div className="px-3 pb-3 max-h-32 overflow-y-auto space-y-1">
                        {chatSearchResults.length === 0 ? (
                          <p className="text-xs text-muted-foreground text-center py-2">لا توجد نتائج</p>
                        ) : (
                          chatSearchResults.map((r) => (
                            <button
                              key={r.id}
                              onClick={() => scrollToMessage(r.id)}
                              className="w-full text-right p-2 rounded-lg hover:bg-accent/50 text-xs truncate text-muted-foreground"
                            >
                              <span className="text-foreground">{r.content.slice(0, 60)}</span>
                              {r.content.length > 60 && "..."}
                              <span className="mr-2 text-[10px] opacity-60">
                                {r.timestamp.toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" })}
                              </span>
                            </button>
                          ))
                        )}
                        <p className="text-[10px] text-muted-foreground text-center">{chatSearchResults.length} نتيجة</p>
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* ── Messages ── */}
              <div ref={messagesContainerRef} onScroll={handleScroll} className="flex-1 overflow-y-auto p-4 space-y-0 relative">
                {messages.length === 0 && (
                  <div className="flex items-center justify-center h-full text-muted-foreground">
                    <div className="text-center space-y-2">
                      <MessageCircle className="w-10 h-10 mx-auto opacity-15" />
                      <p className="text-sm">لا توجد رسائل بعد</p>
                    </div>
                  </div>
                )}

                {messages.map((msg, idx) => {
                  const prevMsg = idx > 0 ? messages[idx - 1] : null;
                  const showDateSep = !prevMsg || !isSameDay(prevMsg.timestamp, msg.timestamp);
                  const isGroupChat = selectedConversation?.isGroup;

                  // Group consecutive messages from same sender (within 5 minutes)
                  const isGroupedWithPrev = !showDateSep && prevMsg &&
                    prevMsg.isOutgoing === msg.isOutgoing &&
                    !msg.isAiResponse && !prevMsg.isAiResponse &&
                    (msg.isOutgoing || prevMsg.senderName === msg.senderName) &&
                    (msg.timestamp.getTime() - prevMsg.timestamp.getTime() < 5 * 60 * 1000);

                  const showSenderInfo = isGroupChat && !msg.isOutgoing && !msg.isAiResponse && msg.senderName && !isGroupedWithPrev;

                  return (
                    <Fragment key={msg.id}>
                      {/* Date separator */}
                      {showDateSep && (
                        <div className="flex items-center gap-3 my-4 first:mt-0">
                          <div className="flex-1 h-px bg-border/50" />
                          <span className="text-[11px] text-muted-foreground font-medium px-3 py-1 rounded-full bg-muted/50 border border-border/50 select-none">
                            {getDateLabel(msg.timestamp)}
                          </span>
                          <div className="flex-1 h-px bg-border/50" />
                        </div>
                      )}

                      <motion.div
                        id={`msg-${msg.id}`}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.15 }}
                        className={`flex items-end gap-2 ${msg.isOutgoing ? "justify-start" : "justify-end"} ${isGroupedWithPrev ? "mt-1.5" : showDateSep ? "mt-2" : "mt-5"} ${highlightedMsgId === msg.id ? "ring-2 ring-primary/50 rounded-2xl" : ""} group/msg relative`}
                      >
                        {/* Mini avatar for group incoming messages */}
                        {isGroupChat && !msg.isOutgoing && !msg.isAiResponse && (
                          <div className={`w-7 h-7 flex-shrink-0 ${isGroupedWithPrev ? "invisible" : ""}`}>
                            <div className={`w-7 h-7 rounded-full bg-gradient-to-br ${getAvatarColor(msg.senderName || "?")} flex items-center justify-center text-white text-[10px] font-bold shadow-sm`}>
                              {getInitials(msg.senderName || "?")}
                            </div>
                          </div>
                        )}

                        <div className={`max-w-[70%] relative ${
                          msg.isOutgoing
                            ? msg.isAiResponse
                              ? `bg-violet-600/90 text-white ${isGroupedWithPrev ? "rounded-2xl" : "rounded-2xl rounded-tr-sm"}`
                              : `bg-primary text-primary-foreground ${isGroupedWithPrev ? "rounded-2xl" : "rounded-2xl rounded-tr-sm"}`
                            : `bg-muted ${isGroupedWithPrev ? "rounded-2xl" : "rounded-2xl rounded-tl-sm"}`
                        } px-4 py-2.5`}>
                          {/* Sender name with unique color for group messages */}
                          {showSenderInfo && (
                            <p className={`text-[11px] font-semibold mb-1 ${getSenderColor(msg.senderName!)}`}>
                              {msg.senderName}
                            </p>
                          )}

                          {/* AI badge */}
                          {msg.isAiResponse && (
                            <div className="flex items-center gap-1 mb-1 opacity-80">
                              <Bot className="w-3 h-3" />
                              <span className="text-[10px] font-medium">رد البوت التلقائي</span>
                            </div>
                          )}

                          <p className="text-sm whitespace-pre-wrap leading-relaxed">{msg.content}</p>

                          <div className={`flex items-center gap-1 mt-1.5 text-[11px] ${msg.isOutgoing ? "text-white/50" : "text-muted-foreground"}`}>
                            <span>{msg.timestamp.toLocaleTimeString("ar-SA", { hour: "2-digit", minute: "2-digit" })}</span>
                            {msg.isOutgoing && (
                              msg.status === "read" ? <CheckCheck className="w-3.5 h-3.5 text-blue-300" />
                              : msg.status === "delivered" ? <CheckCheck className="w-3.5 h-3.5" />
                              : msg.status === "sent" ? <Check className="w-3.5 h-3.5" />
                              : null
                            )}
                          </div>

                          {/* Failed message: retry button */}
                          {msg.status === "failed" && (
                            <div className="mt-2 pt-2 border-t border-red-400/30">
                              <button
                                onClick={() => handleRetry(msg)}
                                className="flex items-center gap-1.5 text-xs text-red-300 hover:text-white transition-colors"
                              >
                                <RefreshCw className="w-3 h-3" />
                                <span>فشل الإرسال — اضغط لإعادة المحاولة</span>
                              </button>
                            </div>
                          )}

                          {/* Reply button on hover */}
                          <button
                            onClick={() => { setReplyTo(msg); inputRef.current?.focus(); }}
                            className="absolute -top-3 left-2 opacity-0 group-hover/msg:opacity-100 p-1.5 bg-card border border-border rounded-full shadow-sm hover:bg-accent transition-all z-10"
                            title="رد"
                          >
                            <Reply className="w-3 h-3" />
                          </button>
                        </div>
                      </motion.div>
                    </Fragment>
                  );
                })}

                {/* Typing indicator */}
                <AnimatePresence>
                  {isTyping && (
                    <motion.div
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 5 }}
                      className="flex justify-start mt-3"
                    >
                      <div className="bg-primary/20 text-primary rounded-2xl rounded-tr-sm px-4 py-2.5 flex items-center gap-2">
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span className="text-xs font-medium">جاري الإرسال...</span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                <div ref={messagesEndRef} />

                {/* Scroll to bottom floating button */}
                {showScrollBtn && (
                  <button
                    onClick={scrollToBottom}
                    className="sticky bottom-2 mx-auto block p-2.5 bg-card/90 backdrop-blur border border-border rounded-full shadow-lg hover:bg-accent transition-all z-20"
                  >
                    <ChevronDown className="w-5 h-5" />
                    {newMsgCount > 0 && (
                      <span className="absolute -top-2 -right-2 w-5 h-5 bg-primary rounded-full flex items-center justify-center text-[10px] font-bold text-primary-foreground">
                        {newMsgCount}
                      </span>
                    )}
                  </button>
                )}
              </div>

              {/* ── Reply Preview ── */}
              <AnimatePresence>
                {replyTo && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="border-t border-border overflow-hidden"
                  >
                    <div className="px-4 py-2.5 flex items-center gap-3 bg-muted/30">
                      <div className="w-1 h-10 bg-primary rounded-full flex-shrink-0" />
                      <div className="flex-1 min-w-0">
                        <p className={`text-[11px] font-semibold ${replyTo.isOutgoing ? "text-primary" : getSenderColor(replyTo.senderName || selectedConversation?.name || "")}`}>
                          {replyTo.isOutgoing ? (replyTo.isAiResponse ? "🤖 البوت" : "أنت") : (replyTo.senderName || selectedConversation?.name)}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">{replyTo.content}</p>
                      </div>
                      <button onClick={() => setReplyTo(null)} className="p-1.5 hover:bg-accent rounded-lg flex-shrink-0">
                        <X className="w-4 h-4 text-muted-foreground" />
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* ── Quick Replies Bar ── */}
              <AnimatePresence>
                {showQuickReplies && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="border-t border-border overflow-hidden"
                  >
                    <div className="p-3 flex flex-wrap gap-2">
                      {QUICK_REPLIES.map((qr, i) => (
                        <button
                          key={i}
                          onClick={() => handleSend(qr.text)}
                          className="px-3 py-1.5 bg-muted/70 hover:bg-accent border border-border rounded-full text-xs transition-colors flex items-center gap-1.5"
                        >
                          <span>{qr.emoji}</span>
                          <span>{qr.text}</span>
                        </button>
                      ))}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* ── Input Area ── */}
              <div className="p-3 md:p-4 border-t border-border space-y-0">
                <div className="flex items-center gap-2">
                  {/* Quick replies toggle */}
                  <button
                    onClick={() => { setShowQuickReplies(!showQuickReplies); setShowEmojiPicker(false); }}
                    className={`p-2 rounded-lg transition-colors flex-shrink-0 ${showQuickReplies ? "bg-primary/10 text-primary" : "hover:bg-accent text-muted-foreground"}`}
                    title="ردود سريعة"
                  >
                    <Zap className="w-5 h-5" />
                  </button>

                  {/* Emoji picker */}
                  <div className="relative" ref={emojiRef}>
                    <button
                      onClick={() => { setShowEmojiPicker(!showEmojiPicker); setShowQuickReplies(false); }}
                      className={`p-2 rounded-lg transition-colors flex-shrink-0 ${showEmojiPicker ? "bg-primary/10 text-primary" : "hover:bg-accent text-muted-foreground"}`}
                    >
                      <Smile className="w-5 h-5" />
                    </button>
                    <AnimatePresence>
                      {showEmojiPicker && (
                        <motion.div
                          initial={{ opacity: 0, scale: 0.95, y: 5 }}
                          animate={{ opacity: 1, scale: 1, y: 0 }}
                          exit={{ opacity: 0, scale: 0.95, y: 5 }}
                          className="absolute bottom-full mb-2 right-0 w-72 bg-card border border-border rounded-xl shadow-xl z-50 p-3 space-y-3"
                        >
                          {EMOJI_GROUPS.map((group) => (
                            <div key={group.label}>
                              <p className="text-[10px] text-muted-foreground font-medium mb-1.5">{group.label}</p>
                              <div className="flex flex-wrap gap-1">
                                {group.emojis.map((em) => (
                                  <button
                                    key={em}
                                    onClick={() => setNewMessage((prev) => prev + em)}
                                    className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-accent text-lg transition-colors"
                                  >
                                    {em}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ))}
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {/* Text input */}
                  <input
                    ref={inputRef}
                    type="text"
                    value={newMessage}
                    onChange={(e) => setNewMessage(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
                    placeholder={isWhatsAppConnected ? "اكتب رسالة..." : "WhatsApp غير متصل..."}
                    disabled={!isWhatsAppConnected}
                    className="flex-1 bg-muted/50 border-0 rounded-xl px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-50 disabled:cursor-not-allowed"
                  />

                  {/* Send button */}
                  <button
                    onClick={() => handleSend()}
                    disabled={!newMessage.trim() || !isWhatsAppConnected}
                    className="p-2.5 bg-primary text-primary-foreground rounded-xl hover:bg-primary/90 disabled:opacity-40 transition-colors flex-shrink-0"
                  >
                    <Send className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </>
          ) : (
            /* ── Empty state (no conversation selected) ── */
            <div className="flex-1 flex items-center justify-center text-muted-foreground">
              <div className="text-center space-y-5 max-w-xs">
                <div className="w-20 h-20 bg-primary/5 rounded-2xl flex items-center justify-center mx-auto">
                  <MessageCircle className="w-10 h-10 text-primary/30" />
                </div>
                <div>
                  <h3 className="text-lg font-semibold text-foreground">المحادثات</h3>
                  <p className="text-sm mt-1">اختر محادثة من القائمة لبدء المراسلة</p>
                </div>
                {!isWhatsAppConnected && (
                  <div className="p-3 bg-yellow-500/10 border border-yellow-500/20 rounded-xl">
                    <div className="flex items-center gap-2 justify-center">
                      <Smartphone className="w-4 h-4 text-yellow-400" />
                      <span className="text-xs text-yellow-400 font-medium">WhatsApp غير متصل</span>
                    </div>
                    <a href="/whatsapp" className="text-xs text-yellow-400 hover:underline mt-1 block">اذهب لصفحة الربط ←</a>
                  </div>
                )}
                {conversations.length === 0 && isWhatsAppConnected && (
                  <p className="text-xs text-muted-foreground/60">لا توجد محادثات بعد. ستظهر هنا عندما يراسلك أحد.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
