import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Users, User, VolumeX, Pin, Star, AlertTriangle } from "lucide-react";
import type { Conversation } from "../types";

function UnreadBadge({ count }: { count: number }) {
  if (!count) return null;
  return (
    <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-[color:var(--wa-green)] text-[11px] font-semibold text-black flex items-center justify-center">
      {count > 99 ? "99+" : count}
    </span>
  );
}

type Props = {
  conversations: Conversation[];
  selectedPhone: string | null;
  typingPhones: Set<string>;
  showPhoneNumbers?: boolean;
  onSelect: (phone: string) => void;
  formatConvTime: (dateStr: string) => string;
  formatChatPreview: (text: string) => string;
};

export function VirtualConversationList({
  conversations,
  selectedPhone,
  typingPhones,
  showPhoneNumbers,
  onSelect,
  formatConvTime,
  formatChatPreview,
}: Props) {
  const parentRef = useRef<HTMLDivElement>(null);
  const virtualizer = useVirtualizer({
    count: conversations.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => (showPhoneNumbers ? 84 : 72),
    overscan: 12,
  });

  return (
    <div ref={parentRef} className="flex-1 overflow-y-auto">
      <div style={{ height: virtualizer.getTotalSize(), position: "relative", width: "100%" }}>
        {virtualizer.getVirtualItems().map((item) => {
          const conv = conversations[item.index];
          return (
            <button
              key={conv.phone}
              onClick={() => onSelect(conv.phone)}
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                width: "100%",
                height: `${item.size}px`,
                transform: `translateY(${item.start}px)`,
              }}
              className={`w-full text-right px-3 py-3 border-b border-[color:var(--wa-elevated)]/80 hover:bg-[color:var(--wa-elevated)] transition-colors ${
                selectedPhone === conv.phone ? "bg-[color:var(--wa-hover)]" : ""
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-12 h-12 rounded-full flex items-center justify-center flex-shrink-0 relative ${
                    conv.isGroup
                      ? "bg-[color:var(--wa-accent)]/25 text-[color:var(--wa-accent)]"
                      : "bg-[#6b7c85]/30 text-[color:var(--wa-text)]"
                  }`}
                >
                  {conv.isGroup ? <Users className="w-5 h-5" /> : <User className="w-5 h-5" />}
                  {conv.isMuted && (
                    <div className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-[color:var(--wa-panel)] flex items-center justify-center">
                      <VolumeX className="w-2.5 h-2.5 text-[color:var(--wa-muted)]" />
                    </div>
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      {conv.isPinned && <Pin className="w-3 h-3 text-[color:var(--wa-muted)] flex-shrink-0 rotate-45" />}
                      {conv.isStarred && <Star className="w-3 h-3 text-[#ffce31] flex-shrink-0 fill-[#ffce31]" />}
                      <span
                        className={`text-[15px] truncate ${
                          conv.unreadCount > 0
                            ? "font-semibold text-[color:var(--wa-text)]"
                            : "font-normal text-[color:var(--wa-text)]"
                        }`}
                      >
                        {conv.name}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] flex-shrink-0 ${
                        conv.unreadCount > 0 ? "text-[color:var(--wa-green)]" : "text-[color:var(--wa-muted)]"
                      }`}
                    >
                      {formatConvTime(conv.lastMessageTime)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-[13px] text-[color:var(--wa-muted)] truncate flex-1 text-right">
                      {typingPhones.has(conv.phone) ? (
                        <span className="text-[color:var(--wa-accent)] italic">يكتب...</span>
                      ) : (
                        formatChatPreview(conv.lastMessage)
                      )}
                    </p>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      {conv.hasFailedMessages && <AlertTriangle className="w-3 h-3 text-red-400" />}
                      <UnreadBadge count={conv.unreadCount} />
                    </div>
                  </div>
                  {showPhoneNumbers && (
                    <p className="text-[10px] text-[#567075] mt-0.5 font-mono truncate">{conv.phone}</p>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
