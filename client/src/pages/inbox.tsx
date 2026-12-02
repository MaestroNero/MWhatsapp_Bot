import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearch } from "wouter";
import { ArrowRight, Bot, BotOff, Check, CheckCheck, Loader2, Search, SendHorizonal, TriangleAlert, UserRound } from "lucide-react";
import { CHANNELS, channelInfo, type ChannelId } from "@shared/channels";
import { Layout } from "@/components/layout";
import { ChannelMark, ChannelTag, ContactAvatar } from "@/components/channel-mark";
import { Button } from "@/components/ui/button";
import { useConversationMessages, useConversationProfile, useInboxConversations, useInboxReply, type InboxConversation, type InboxMessage } from "@/hooks/use-channels";
import { useWorkspace } from "@/hooks/use-workspace";
import { usePermissions } from "@/hooks/use-permissions";
import { clockTime, dayLabel, relativeTime } from "@/lib/time";
import { cn } from "@/lib/utils";

const FILTERS: Array<{ id: ChannelId | "all"; label: string }> = [
  { id: "all", label: "All" },
  ...(["whatsapp", "whatsapp_cloud", "telegram", "messenger", "instagram"] as const).map(id => ({ id, label: CHANNELS[id].label })),
];

const STATUS_LABEL: Record<string, string> = { new: "New", in_progress: "قيد المتابعة", closed: "مغلقة" };

const METHOD_LABEL: Record<string, string> = {
  keyword: "قاعدة رد", template: "قالب", ai: "ذكاء اصطناعي", ai_fallback: "رد احتياطي", welcome: "ترحيب",
  workflow: "تدفق محادثة", notify_admin: "تنبيه المشرف", escalate: "تصعيد", blocked_word: "حماية", block: "حظر",
};

export default function InboxPage() {
  const search = useSearch();
  const params = new URLSearchParams(search);
  const [platform, setPlatform] = useState<ChannelId | "all">(() => (params.get("platform") as ChannelId) || "all");
  const [query, setQuery] = useState("");
  const [debounced, setDebounced] = useState("");
  const [selected, setSelected] = useState<string | null>(() => params.get("c"));
  useEffect(() => {
    const t = setTimeout(() => setDebounced(query.trim()), 250);
    return () => clearTimeout(t);
  }, [query]);

  const list = useInboxConversations({ platform: platform === "all" ? undefined : platform, search: debounced || undefined });
  const conversations = list.data ?? [];
  const current = conversations.find(c => c.id === selected) ?? null;

  return <Layout noPadding>
    <div className="flex h-[calc(100dvh-3.5rem)] min-h-0">
      {/* Conversation list */}
      <aside className={cn("flex w-full min-w-0 flex-col border-l bg-card md:w-[340px] md:shrink-0", selected && "hidden md:flex")} aria-label="المحادثات">
        <div className="space-y-3 border-b p-3">
          <label className="relative block">
            <span className="sr-only">Search conversations</span>
            <Search size={16} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name, number, or text"
              className="h-9 w-full rounded-lg border bg-background pr-9 pl-3 text-sm outline-none placeholder:text-muted-foreground focus:border-ring" />
          </label>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="تصفية حسب القناة">
            {FILTERS.map(f => {
              const active = platform === f.id;
              const color = f.id === "all" ? undefined : CHANNELS[f.id].color;
              return <button key={f.id} role="tab" aria-selected={active} onClick={() => setPlatform(f.id)}
                className={cn("inline-flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs transition-colors",
                  active ? "border-foreground bg-foreground text-background" : "text-muted-foreground hover:text-foreground")}>
                {color && <span className="h-2 w-2 rounded-full" style={{ background: color }} aria-hidden />}
                {f.label}
              </button>;
            })}
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
          {list.isLoading ? <ListSkeleton />
            : list.isError ? <p className="p-6 text-sm text-destructive">تعذر تحميل المحادثات. تحقق من اتصال الخادم ثم أعد تحميل الصفحة.</p>
            : conversations.length === 0 ? <EmptyList filtered={platform !== "all" || Boolean(debounced)} />
            : <ul>{conversations.map(c => <ConversationRow key={c.id} c={c} active={c.id === selected} onSelect={() => setSelected(c.id)} />)}</ul>}
        </div>
      </aside>

      {/* Thread */}
      <section className={cn("flex min-w-0 flex-1 flex-col", !selected && "hidden md:flex")}>
        {current ? <Thread key={current.id} conversation={current} onBack={() => setSelected(null)} />
          : selected && list.isLoading ? <div className="flex flex-1 items-center justify-center text-muted-foreground"><Loader2 className="animate-spin" /></div>
          : <NoSelection />}
      </section>

      {current && <ProfilePanel conversation={current} />}
    </div>
  </Layout>;
}

function ConversationRow({ c, active, onSelect }: { c: InboxConversation; active: boolean; onSelect: () => void }) {
  const waiting = c.lastDirection === "inbound" && c.state?.status !== "closed";
  return <li>
    <button onClick={onSelect} aria-current={active ? "true" : undefined}
      className={cn("relative flex w-full items-start gap-3 border-b px-4 py-3 text-right transition-colors",
        active ? "bg-accent" : "hover:bg-muted/50")}>
      {active && <span className="absolute inset-y-0 right-0 w-[3px]" style={{ background: channelInfo(c.platform).color }} aria-hidden />}
      <ContactAvatar name={c.name} platform={c.platform} size={42} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn("truncate text-sm", waiting ? "font-semibold" : "font-medium")}>{c.name}</span>
          <time className={cn("num shrink-0 text-[11px]", waiting ? "text-foreground" : "text-muted-foreground")}>{relativeTime(c.lastAt)}</time>
        </span>
        <span className="mt-0.5 flex items-center gap-1.5">
          {c.lastDirection === "outbound" && <CheckCheck size={14} className="shrink-0 text-muted-foreground" aria-label="آخر رسالة منك" />}
          <span className={cn("truncate text-[13px]", waiting ? "text-foreground/80" : "text-muted-foreground")}>{c.lastMessage || "رسالة وسائط"}</span>
        </span>
        {(c.state?.botPaused || c.state?.status === "closed" || c.isGroup) && <span className="mt-1.5 flex gap-1">
          {c.isGroup && <Chip>مجموعة</Chip>}
          {c.state?.botPaused && <Chip>مع موظف</Chip>}
          {c.state?.status === "closed" && <Chip>مغلقة</Chip>}
        </span>}
      </span>
      {waiting && <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-primary" aria-label="بانتظار الرد" />}
    </button>
  </li>;
}

function Chip({ children }: { children: React.ReactNode }) {
  return <span className="rounded border px-1.5 py-px text-[10px] text-muted-foreground">{children}</span>;
}

function Thread({ conversation, onBack }: { conversation: InboxConversation; onBack: () => void }) {
  const messages = useConversationMessages(conversation.id);
  const reply = useInboxReply(conversation.id);
  const workspace = useWorkspace();
  const { canManage } = usePermissions();
  const [draft, setDraft] = useState("");
  const scroller = useRef<HTMLDivElement>(null);
  const info = channelInfo(conversation.platform);
  const state = conversation.state;

  const items = useMemo(() => flatten(messages.data ?? []), [messages.data]);
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight });
  }, [items.length]);

  const send = () => {
    const text = draft.trim();
    if (!text || reply.isPending) return;
    reply.mutate(text, { onSuccess: () => setDraft("") });
  };

  const patch = (p: Record<string, unknown>) => workspace.update.mutate({ id: conversation.id, ...p });
  const canReply = canManage && info.canReply && !conversation.isGroup;

  return <>
    <header className="flex h-16 shrink-0 items-center gap-3 border-b bg-card px-4">
      <Button size="icon" variant="ghost" className="md:hidden" onClick={onBack} aria-label="رجوع للقائمة"><ArrowRight /></Button>
      <ContactAvatar name={conversation.name} platform={conversation.platform} />
      <div className="min-w-0 flex-1">
        <p className="truncate font-display font-medium">{conversation.name}</p>
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <ChannelTag platform={conversation.platform} />
          <span className="num truncate" dir="ltr">{conversation.id.replace(/@.*$/, "")}</span>
        </p>
      </div>
      {canManage && <div className="flex items-center gap-2">
        <select aria-label="حالة المحادثة" value={state?.status ?? "new"} onChange={e => patch({ status: e.target.value })}
          className="h-9 rounded-lg border bg-background px-2 text-sm">
          {Object.entries(STATUS_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        <Button variant={state?.botPaused ? "default" : "outline"} onClick={() => patch({ botPaused: !state?.botPaused })}
          title={state?.botPaused ? "Auto-reply متوقف — اضغط لإعادته" : "أوقف Auto-reply وتولَّ المحادثة"}>
          {state?.botPaused ? <><UserRound />مع موظف</> : <><Bot />Auto-reply</>}
        </Button>
      </div>}
    </header>

    <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto bg-background px-4 py-6 scrollbar-thin md:px-8" aria-live="polite">
      {messages.isLoading ? <div className="flex justify-center py-10 text-muted-foreground"><Loader2 className="animate-spin" /></div>
        : messages.isError ? <p className="text-center text-sm text-destructive">تعذر تحميل الرسائل.</p>
        : <div className="mx-auto max-w-3xl space-y-1.5">
          {items.map((m, i) => {
            const prev = items[i - 1];
            const newDay = !prev || dayLabel(prev.at) !== dayLabel(m.at);
            return <Fragment key={m.key}>
              {newDay && <div className="py-3 text-center"><span className="rounded-full bg-muted px-3 py-1 text-[11px] text-muted-foreground">{dayLabel(m.at)}</span></div>}
              <Bubble item={m} color={info.color} />
            </Fragment>;
          })}
        </div>}
    </div>

    <footer className="shrink-0 border-t bg-card p-3">
      {canReply ? <form className="mx-auto flex max-w-3xl items-end gap-2" onSubmit={e => { e.preventDefault(); send(); }}>
        <label className="flex-1">
          <span className="sr-only">اكتب ردك</span>
          <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={1} placeholder={`Write your reply via ${info.label}`}
            onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            className="max-h-40 min-h-10 w-full resize-none rounded-xl border bg-background px-3 py-2.5 text-sm outline-none focus:border-ring" />
        </label>
        <Button type="submit" size="icon" className="h-10 w-10" disabled={!draft.trim() || reply.isPending} aria-label="إرسال">
          {reply.isPending ? <Loader2 className="animate-spin" /> : <SendHorizonal className="-scale-x-100" />}
        </Button>
      </form>
        : <p className="text-center text-sm text-muted-foreground">
          {!canManage ? "حسابك للعرض فقط." : conversation.isGroup ? "الرد على المجموعات متاح من صفحة محادثات واتساب." : `الرد عبر ${info.label} غير متاح من هنا.`}
        </p>}
      {state?.botPaused === false && canReply && <p className="mx-auto mt-1.5 flex max-w-3xl items-center gap-1 text-[11px] text-muted-foreground">
        <BotOff size={12} />Auto-reply يعمل في هذه المحادثة؛ أوقفه من الأعلى إذا كنت ستتولاها.
      </p>}
    </footer>
  </>;
}

interface BubbleItem { key: string; side: "in" | "out"; text: string; at: string; label?: string; status?: string; media?: string | null; }

/** Inbound rows carry the bot's reply too; split them into two bubbles. */
function flatten(rows: InboxMessage[]): BubbleItem[] {
  const out: BubbleItem[] = [];
  for (const m of rows) {
    const media = m.metadata?.mediaUrl && m.metadata.mediaType === "image" ? m.metadata.mediaUrl : null;
    if (m.direction === "outbound") {
      out.push({ key: `${m.id}`, side: "out", text: m.content, at: m.createdAt, label: m.responseMethod === "manual" ? m.senderName ?? "الفريق" : undefined, status: m.status, media });
    } else {
      out.push({ key: `${m.id}`, side: "in", text: m.content, at: m.createdAt, status: m.status, media });
      if (m.botReply) out.push({ key: `${m.id}-bot`, side: "out", text: m.botReply, at: m.createdAt, label: `رد آلي · ${METHOD_LABEL[m.responseMethod ?? ""] ?? "البوت"}`, status: m.status === "error" ? "error" : "sent" });
    }
  }
  return out;
}

function Bubble({ item, color }: { item: BubbleItem; color: string }) {
  const out = item.side === "out";
  return <div className={cn("flex", out ? "justify-end" : "justify-start")}>
    <div className={cn("max-w-[78%] rounded-2xl px-3.5 py-2 text-sm leading-relaxed shadow-[0_1px_0_hsl(var(--border))]",
      out ? "rounded-bl-md bg-secondary" : "rounded-br-md border bg-card")}
      style={!out ? { borderInlineStartColor: color, borderInlineStartWidth: 3 } : undefined}>
      {item.label && <p className="mb-0.5 text-[11px] font-medium text-muted-foreground">{item.label}</p>}
      {item.media && <img src={item.media} alt="صورة مرفقة" className="mb-1.5 max-h-64 rounded-lg" loading="lazy" />}
      <p className="whitespace-pre-wrap break-words">{item.text}</p>
      <p className="mt-1 flex items-center justify-end gap-1 text-[10px] text-muted-foreground">
        <span className="num">{clockTime(item.at)}</span>
        {out && (item.status === "error"
          ? <TriangleAlert size={12} className="text-destructive" aria-label="فشل الإرسال" />
          : <Check size={12} aria-label="أُرسلت" />)}
      </p>
    </div>
  </div>;
}

function ListSkeleton() {
  return <ul aria-hidden className="animate-pulse">{Array.from({ length: 7 }).map((_, i) => <li key={i} className="flex gap-3 border-b px-4 py-3.5">
    <span className="h-10 w-10 rounded-full bg-muted" />
    <span className="flex-1 space-y-2 pt-1"><span className="block h-3 w-1/2 rounded bg-muted" /><span className="block h-3 w-4/5 rounded bg-muted" /></span>
  </li>)}</ul>;
}

function EmptyList({ filtered }: { filtered: boolean }) {
  return <div className="p-8 text-center">
    <p className="font-display font-medium">{filtered ? "لا نتائج" : "لا محادثات بعد"}</p>
    <p className="mt-1 text-sm text-muted-foreground">
      {filtered ? "جرّب قناة أخرى أو كلمة بحث مختلفة." : "اربط قناة لتصل رسائل عملائك إلى هنا."}
    </p>
    {!filtered && <Button asChild variant="outline" className="mt-4"><Link href="/channels">ربط قناة</Link></Button>}
  </div>;
}

function NoSelection() {
  return <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
    <div className="flex -space-x-2 space-x-reverse">
      {(["whatsapp", "telegram", "messenger", "instagram"] as const).map(id => <ChannelMark key={id} platform={id} size={40} className="ring-4 ring-background" />)}
    </div>
    <div>
      <p className="font-display text-lg font-medium">All your conversations in one place</p>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">Pick a conversation to read it and reply on the same channel it came from.</p>
    </div>
  </div>;
}

const ORDER_STATUS: Record<string, string> = {
  pending: "قيد الانتظار", awaiting_payment: "بانتظار الدفع", payment_received: "تم الدفع", admin_review: "مراجعة",
  approved: "مقبول", rejected: "مرفوض", completed: "مكتمل", cancelled: "ملغي",
};

const CATEGORY: Record<string, string> = { normal: "عادي", vip: "VIP", blocked: "محظور", whitelist: "قائمة بيضاء" };

/** Who the customer is, across channels: contact card, orders and conversation stats. */
function ProfilePanel({ conversation }: { conversation: InboxConversation }) {
  const profile = useConversationProfile(conversation.id);
  const p = profile.data;
  return <aside className="hidden w-[300px] shrink-0 flex-col overflow-y-auto border-r bg-card scrollbar-thin 2xl:flex" aria-label="بيانات العميل">
    <div className="flex flex-col items-center gap-2 border-b px-5 py-6 text-center">
      <ContactAvatar name={conversation.name} platform={conversation.platform} size={56} />
      <p className="font-display font-medium">{p?.contact?.name || conversation.name}</p>
      <ChannelTag platform={conversation.platform} />
      {p?.contact && <div className="mt-1 flex flex-wrap justify-center gap-1">
        <Chip>{CATEGORY[p.contact.category] ?? p.contact.category}</Chip>
        {p.contact.isBlocked && <Chip>محظور</Chip>}
        {p.contact.warnings > 0 && <Chip>تحذيرات: {p.contact.warnings}</Chip>}
        {p.contact.tags.map(t => <Chip key={t}>{t}</Chip>)}
      </div>}
    </div>
    {profile.isLoading ? <div className="flex justify-center p-6 text-muted-foreground"><Loader2 className="animate-spin" /></div>
      : profile.isError ? <p className="p-5 text-sm text-destructive">تعذر تحميل بيانات العميل.</p>
      : p && <>
        <dl className="grid grid-cols-2 gap-px border-b bg-border text-center">
          {[
            ["الرسائل", p.stats.total],
            ["ردود آلية", p.stats.botReplies],
          ].map(([label, value]) => <div key={label as string} className="bg-card px-3 py-4">
            <dd className="num text-lg font-semibold">{(value as number).toLocaleString("ar")}</dd>
            <dt className="text-xs text-muted-foreground">{label}</dt>
          </div>)}
        </dl>
        <section className="border-b px-5 py-4">
          <h3 className="text-sm font-medium">الطلبات</h3>
          {p.orders.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">لا طلبات لهذا العميل.</p>
            : <ul className="mt-3 space-y-2">{p.orders.map(o => <li key={o.id} className="rounded-lg border px-3 py-2 text-sm">
              <div className="flex justify-between gap-2"><span className="num font-medium" dir="ltr">{o.number}</span><span className="text-xs text-muted-foreground">{ORDER_STATUS[o.status] ?? o.status}</span></div>
              <p className="mt-0.5 truncate text-muted-foreground">{o.product ?? "منتج"}{o.quantity > 1 ? ` × ${o.quantity}` : ""}{o.total ? ` · ${o.total}` : ""}</p>
            </li>)}</ul>}
        </section>
        <section className="px-5 py-4 text-sm">
          <h3 className="font-medium">تفاصيل</h3>
          <dl className="mt-2 space-y-1.5 text-muted-foreground">
            {p.stats.firstAt && <div className="flex justify-between"><dt>أول رسالة</dt><dd className="num">{new Date(p.stats.firstAt).toLocaleDateString("ar")}</dd></div>}
            {p.contact && <div className="flex justify-between"><dt>عميل منذ</dt><dd className="num">{new Date(p.contact.since).toLocaleDateString("ar")}</dd></div>}
          </dl>
          {p.contact?.notes && <p className="mt-3 whitespace-pre-wrap rounded-lg bg-muted p-3 text-foreground">{p.contact.notes}</p>}
          <Link href="/contacts" className="mt-4 inline-block text-sm underline underline-offset-4">Open in Contacts</Link>
        </section>
      </>}
  </aside>;
}
