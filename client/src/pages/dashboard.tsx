import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Inbox, RefreshCw, Send, FlaskConical, ArrowUpRight } from "lucide-react";
import { CHANNELS, type ChannelId } from "@shared/channels";
import { Layout } from "@/components/layout";
import { ChannelMark, ContactAvatar } from "@/components/channel-mark";
import { Button } from "@/components/ui/button";
import { useMessageStats } from "@/hooks/use-api";
import { useWorkspace } from "@/hooks/use-workspace";
import { usePermissions } from "@/hooks/use-permissions";
import { useChannelStatuses, useChannelVolume, useInboxConversations } from "@/hooks/use-channels";
import { useAuth } from "@/lib/auth";
import { useLocale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { relativeTime } from "@/lib/time";

const BOARD: ChannelId[] = ["whatsapp", "telegram", "messenger", "instagram"];

export default function Dashboard() {
  const { user } = useAuth();
  const { locale } = useLocale();
  const { canManage } = usePermissions();
  const workspace = useWorkspace();
  const stats = useMessageStats();
  const statuses = useChannelStatuses();
  const volume = useChannelVolume();
  const inbox = useInboxConversations({});
  const jobs = useQuery<any[]>({ queryKey: ["/api/queue/jobs"], enabled: canManage, refetchInterval: 15000 });

  const open = workspace.states.filter(s => s.status !== "closed" && !s.archived);
  const waiting = (inbox.data ?? []).filter(c => c.lastDirection === "inbound" && c.state?.status !== "closed" && !c.state?.archived).slice(0, 7);
  const anyError = workspace.isError || stats.isError || inbox.isError || volume.isError;
  const numLocale = locale === "ar" ? "ar" : "en";
  const dash = (loading: boolean, error: boolean, value: number | undefined) => (loading || error ? "—" : (value ?? 0).toLocaleString(numLocale));

  const ledger = locale === "ar" ? [
    { label: "محادثات مفتوحة", value: dash(workspace.isLoading, workspace.isError, open.length), href: "/inbox" },
    { label: "رسائل اليوم", value: dash(stats.isLoading, stats.isError, stats.data?.today), href: "/analytics" },
    { label: "فشل الإرسال", value: dash(stats.isLoading, stats.isError, stats.data?.error), href: "/inbox", tone: (stats.data?.error ?? 0) > 0 ? "text-destructive" : "" },
    { label: "مهام مجدولة", value: canManage ? dash(jobs.isLoading, jobs.isError, jobs.data?.length) : "—", href: canManage ? "/scheduled" : "/analytics" },
  ] : [
    { label: "Open chats", value: dash(workspace.isLoading, workspace.isError, open.length), href: "/inbox" },
    { label: "Messages today", value: dash(stats.isLoading, stats.isError, stats.data?.today), href: "/analytics" },
    { label: "Failed sends", value: dash(stats.isLoading, stats.isError, stats.data?.error), href: "/inbox", tone: (stats.data?.error ?? 0) > 0 ? "text-destructive" : "" },
    { label: "Scheduled jobs", value: canManage ? dash(jobs.isLoading, jobs.isError, jobs.data?.length) : "—", href: canManage ? "/scheduled" : "/analytics" },
  ];

  const refresh = () => {
    void workspace.refetch(); void stats.refetch(); void statuses.refetch(); void volume.refetch(); void inbox.refetch();
    if (canManage) void jobs.refetch();
  };

  const today = new Date();

  return <Layout><div className="space-y-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm text-muted-foreground">{today.toLocaleDateString(numLocale, { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="mt-1 text-[28px] leading-tight md:text-[32px]">{locale === "ar" ? `أهلًا ${user?.displayName}` : `Welcome, ${user?.displayName}`}</h1>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" onClick={refresh}><RefreshCw />{locale === "ar" ? "تحديث" : "Refresh"}</Button>
        <Button asChild><Link href="/inbox"><Inbox />{locale === "ar" ? "صندوق الوارد" : "Inbox"}</Link></Button>
      </div>
    </header>

    {anyError && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
      {locale === "ar" ? "تعذر تحميل بعض البيانات، والقيم «—» غير متاحة حالياً. اضغط «تحديث» لإعادة المحاولة." : "Some data could not be loaded. Values marked — are unavailable. Press Refresh to try again."}
    </div>}

    <section aria-labelledby="channels-heading">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="channels-heading" className="text-base">{locale === "ar" ? "القنوات خلال ٧ أيام" : "Channels over 7 days"}</h2>
        {canManage && <Link href="/channels" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">{locale === "ar" ? "إدارة القنوات" : "Manage channels"}<ArrowUpRight size={15} /></Link>}
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[...BOARD, ...(statuses.data?.find(s => s.id === "whatsapp_cloud")?.connected ? ["whatsapp_cloud" as ChannelId] : [])].map(id => {
          const status = statuses.data?.find(s => s.id === id);
          const vol = volume.data?.channels.find(c => c.platform === id);
          const week = vol?.week ?? Array(7).fill(0);
          const info = CHANNELS[id];
          return <Link key={id} href={`/inbox?platform=${id}`}
            className="group relative overflow-hidden rounded-2xl border bg-card p-5 transition-colors hover:border-foreground/20">
            <span className="absolute inset-x-0 top-0 h-[3px]" style={{ background: info.color }} aria-hidden />
            <div className="flex items-center gap-3">
              <ChannelMark platform={id} size={32} />
              <div className="min-w-0 flex-1">
                <p className="font-display font-medium">{info.label}</p>
                <p className={cn("truncate text-xs", status?.connected ? "text-success" : "text-muted-foreground")}>
                  {statuses.isLoading ? (locale === "ar" ? "جارٍ التحقق…" : "Checking…") : status ? (status.connected ? (locale === "ar" ? "متصل" : "Online") : (locale === "ar" ? "غير متصل" : "Offline")) : "—"}
                  {status?.detail && status.connected ? ` · ${status.detail}` : ""}
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-end justify-between gap-4">
              <div>
                <p className="num text-3xl font-semibold leading-none">{volume.isLoading ? "—" : (vol?.today ?? 0).toLocaleString(numLocale)}</p>
                <p className="mt-1.5 text-xs text-muted-foreground">{locale === "ar" ? "رسالة واردة اليوم" : "Inbound today"}</p>
              </div>
              <WeekBars values={week} days={volume.data?.days ?? []} color={info.color} locale={locale} />
            </div>
          </Link>;
        })}
      </div>
    </section>

    <section aria-label={locale === "ar" ? "ملخص العمل" : "Work summary"} className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border lg:grid-cols-4">
      {ledger.map(item => <Link key={item.label} href={item.href} className="bg-card p-5 hover:bg-muted/60">
        <p className="text-sm text-muted-foreground">{item.label}</p>
        <p className={cn("num mt-2 text-2xl font-semibold", item.tone)}>{item.value}</p>
      </Link>)}
    </section>

    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,1fr)]">
      <section className="overflow-hidden rounded-2xl border bg-card" aria-labelledby="waiting-heading">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div>
            <h2 id="waiting-heading" className="text-base">{locale === "ar" ? "بانتظار الرد" : "Waiting for a reply"}</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">{locale === "ar" ? "آخر رسالة فيها من العميل ولم تُغلق بعد" : "Latest message is from the customer and the chat is still open"}</p>
          </div>
          <Link href="/inbox" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">{locale === "ar" ? "الكل" : "All"}<ArrowUpRight size={15} /></Link>
        </div>
        {inbox.isLoading ? <p className="p-8 text-sm text-muted-foreground" role="status">{locale === "ar" ? "جارٍ تحميل المحادثات…" : "Loading conversations…"}</p>
          : waiting.length === 0 ? <div className="p-10 text-center">
            <p className="font-display font-medium">{locale === "ar" ? "لا أحد ينتظر ردك" : "Nobody is waiting"}</p>
            <p className="mt-1 text-sm text-muted-foreground">{locale === "ar" ? "الرسائل الجديدة من كل القنوات تظهر هنا فور وصولها." : "New messages from every channel show up here as they arrive."}</p>
          </div>
          : <ul className="divide-y">{waiting.map(c => <li key={c.id}>
            <Link href={`/inbox?c=${encodeURIComponent(c.id)}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-muted/40">
              <ContactAvatar name={c.name} platform={c.platform} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="truncate text-sm font-medium">{c.name}</p>
                  <time className="num shrink-0 text-xs text-muted-foreground">{relativeTime(c.lastAt, locale)}</time>
                </div>
                <p className="mt-0.5 truncate text-sm text-muted-foreground">{c.lastMessage || (locale === "ar" ? "رسالة وسائط" : "Media message")}</p>
              </div>
            </Link>
          </li>)}</ul>}
      </section>

      <div className="space-y-6">
        <section className="rounded-2xl border bg-card p-5" aria-labelledby="team-heading">
          <h2 id="team-heading" className="text-base">{locale === "ar" ? "توزيع المتابعة" : "Follow-up distribution"}</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <Row label={locale === "ar" ? "غير مسندة لموظف" : "Unassigned"} value={open.filter(s => !s.assignedTo).length} />
            <Row label={locale === "ar" ? "الرد الآلي متوقف (مع موظف)" : "Bot paused (with agent)"} value={workspace.states.filter(s => s.botPaused).length} />
            <Row label={locale === "ar" ? "مغلقة" : "Closed"} value={workspace.states.filter(s => s.status === "closed").length} />
          </dl>
        </section>
        {canManage && <section className="rounded-2xl border bg-card p-5">
          <h2 className="text-base">{locale === "ar" ? "اختصارات" : "Shortcuts"}</h2>
          <div className="mt-3 grid gap-2">
            <Button asChild variant="outline" className="justify-start"><Link href="/broadcast"><Send />{locale === "ar" ? "حملة جديدة" : "New campaign"}</Link></Button>
            <Button asChild variant="outline" className="justify-start"><Link href="/simulator"><FlaskConical />{locale === "ar" ? "اختبر رداً قبل اعتماده" : "Test a reply before going live"}</Link></Button>
          </div>
        </section>}
      </div>
    </div>
  </div></Layout>;

  function Row({ label, value }: { label: string; value: number }) {
    return <div className="flex items-center justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="num font-semibold">{workspace.isLoading ? "—" : value.toLocaleString(numLocale)}</dd>
    </div>;
  }
}

function WeekBars({ values, days, color, locale }: { values: number[]; days: string[]; color: string; locale: "en" | "ar" }) {
  const max = Math.max(1, ...values);
  const dayNames = locale === "ar"
    ? ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"]
    : ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const label = values.map((v, i) => `${days[i] ? dayNames[new Date(days[i]).getDay()] : ""}: ${v}`).join(", ");
  return <svg width="84" height="36" viewBox="0 0 84 36" role="img" aria-label={label} className="shrink-0">
    {values.map((v, i) => {
      const h = v === 0 ? 2 : Math.max(4, (v / max) * 34);
      return <rect key={i} x={i * 12} y={36 - h} width="8" height={h} rx="2" fill={color} opacity={i === values.length - 1 ? 1 : v === 0 ? 0.18 : 0.45} />;
    })}
  </svg>;
}
