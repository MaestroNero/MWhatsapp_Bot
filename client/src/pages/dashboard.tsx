import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { Inbox, RefreshCw, Send, FlaskConical, ArrowUpLeft } from "lucide-react";
import { CHANNELS, type ChannelId } from "@shared/channels";
import { Layout } from "@/components/layout";
import { ChannelMark, ContactAvatar } from "@/components/channel-mark";
import { Button } from "@/components/ui/button";
import { useMessageStats } from "@/hooks/use-api";
import { useWorkspace } from "@/hooks/use-workspace";
import { usePermissions } from "@/hooks/use-permissions";
import { useChannelStatuses, useChannelVolume, useInboxConversations } from "@/hooks/use-channels";
import { useAuth } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { relativeTime } from "@/lib/time";

const BOARD: ChannelId[] = ["whatsapp", "telegram", "messenger", "instagram"];
const DAY_NAMES = ["أحد", "إثنين", "ثلاثاء", "أربعاء", "خميس", "جمعة", "سبت"];

export default function Dashboard() {
  const { user } = useAuth();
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
  const dash = (loading: boolean, error: boolean, value: number | undefined) => (loading || error ? "—" : (value ?? 0).toLocaleString("ar"));

  const ledger = [
    { label: "محادثات مفتوحة", value: dash(workspace.isLoading, workspace.isError, open.length), href: "/inbox" },
    { label: "رسائل اليوم", value: dash(stats.isLoading, stats.isError, stats.data?.today), href: "/analytics" },
    { label: "فشل الإرسال", value: dash(stats.isLoading, stats.isError, stats.data?.error), href: "/inbox", tone: (stats.data?.error ?? 0) > 0 ? "text-destructive" : "" },
    { label: "مهام مجدولة", value: canManage ? dash(jobs.isLoading, jobs.isError, jobs.data?.length) : "—", href: canManage ? "/scheduled" : "/analytics" },
  ];

  const refresh = () => {
    void workspace.refetch(); void stats.refetch(); void statuses.refetch(); void volume.refetch(); void inbox.refetch();
    if (canManage) void jobs.refetch();
  };

  const today = new Date();

  return <Layout><div className="space-y-8">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p className="text-sm text-muted-foreground">{today.toLocaleDateString("ar", { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="mt-1 text-[28px] leading-tight md:text-[32px]">أهلًا {user?.displayName}</h1>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" onClick={refresh}><RefreshCw />تحديث</Button>
        <Button asChild><Link href="/inbox"><Inbox />صندوق الوارد</Link></Button>
      </div>
    </header>

    {anyError && <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
      تعذر تحميل بعض البيانات، والقيم «—» غير متاحة حالياً. اضغط «تحديث» لإعادة المحاولة.
    </div>}

    {/* Channel board: one column per platform, each in its own color */}
    <section aria-labelledby="channels-heading">
      <div className="mb-3 flex items-center justify-between">
        <h2 id="channels-heading" className="text-base">القنوات خلال ٧ أيام</h2>
        {canManage && <Link href="/channels" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">إدارة القنوات<ArrowUpLeft size={15} /></Link>}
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
                  {statuses.isLoading ? "جارٍ التحقق…" : status ? (status.connected ? "متصل" : "غير متصل") : "—"}
                  {status?.detail && status.connected ? ` · ${status.detail}` : ""}
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-end justify-between gap-4">
              <div>
                <p className="num text-3xl font-semibold leading-none">{volume.isLoading ? "—" : (vol?.today ?? 0).toLocaleString("ar")}</p>
                <p className="mt-1.5 text-xs text-muted-foreground">رسالة واردة اليوم</p>
              </div>
              <WeekBars values={week} days={volume.data?.days ?? []} color={info.color} />
            </div>
          </Link>;
        })}
      </div>
    </section>

    {/* Ledger: the four numbers that decide what to do next */}
    <section aria-label="ملخص العمل" className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border bg-border lg:grid-cols-4">
      {ledger.map(item => <Link key={item.label} href={item.href} className="bg-card p-5 hover:bg-muted/60">
        <p className="text-sm text-muted-foreground">{item.label}</p>
        <p className={cn("num mt-2 text-2xl font-semibold", item.tone)}>{item.value}</p>
      </Link>)}
    </section>

    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.7fr)_minmax(300px,1fr)]">
      <section className="overflow-hidden rounded-2xl border bg-card" aria-labelledby="waiting-heading">
        <div className="flex items-center justify-between border-b px-5 py-4">
          <div>
            <h2 id="waiting-heading" className="text-base">بانتظار الرد</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">آخر رسالة فيها من العميل ولم تُغلق بعد</p>
          </div>
          <Link href="/inbox" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">الكل<ArrowUpLeft size={15} /></Link>
        </div>
        {inbox.isLoading ? <p className="p-8 text-sm text-muted-foreground" role="status">جارٍ تحميل المحادثات…</p>
          : waiting.length === 0 ? <div className="p-10 text-center">
            <p className="font-display font-medium">لا أحد ينتظر ردك</p>
            <p className="mt-1 text-sm text-muted-foreground">الرسائل الجديدة من كل القنوات تظهر هنا فور وصولها.</p>
          </div>
          : <ul className="divide-y">{waiting.map(c => <li key={c.id}>
            <Link href={`/inbox?c=${encodeURIComponent(c.id)}`} className="flex items-center gap-3 px-5 py-3.5 hover:bg-muted/40">
              <ContactAvatar name={c.name} platform={c.platform} />
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="truncate text-sm font-medium">{c.name}</p>
                  <time className="num shrink-0 text-xs text-muted-foreground">{relativeTime(c.lastAt)}</time>
                </div>
                <p className="mt-0.5 truncate text-sm text-muted-foreground">{c.lastMessage || "رسالة وسائط"}</p>
              </div>
            </Link>
          </li>)}</ul>}
      </section>

      <div className="space-y-6">
        <section className="rounded-2xl border bg-card p-5" aria-labelledby="team-heading">
          <h2 id="team-heading" className="text-base">توزيع المتابعة</h2>
          <dl className="mt-4 space-y-3 text-sm">
            <Row label="غير مسندة لموظف" value={open.filter(s => !s.assignedTo).length} />
            <Row label="الرد الآلي متوقف (مع موظف)" value={workspace.states.filter(s => s.botPaused).length} />
            <Row label="مغلقة" value={workspace.states.filter(s => s.status === "closed").length} />
          </dl>
        </section>
        {canManage && <section className="rounded-2xl border bg-card p-5">
          <h2 className="text-base">اختصارات</h2>
          <div className="mt-3 grid gap-2">
            <Button asChild variant="outline" className="justify-start"><Link href="/broadcast"><Send />حملة جديدة</Link></Button>
            <Button asChild variant="outline" className="justify-start"><Link href="/simulator"><FlaskConical />اختبر رداً قبل اعتماده</Link></Button>
          </div>
        </section>}
      </div>
    </div>
  </div></Layout>;

  function Row({ label, value }: { label: string; value: number }) {
    return <div className="flex items-center justify-between">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="num font-semibold">{workspace.isLoading ? "—" : value.toLocaleString("ar")}</dd>
    </div>;
  }
}

/** Seven thin bars, today last; the tallest bar sets the scale. */
function WeekBars({ values, days, color }: { values: number[]; days: string[]; color: string }) {
  const max = Math.max(1, ...values);
  const label = values.map((v, i) => `${days[i] ? DAY_NAMES[new Date(days[i]).getDay()] : ""}: ${v}`).join("، ");
  return <svg width="84" height="36" viewBox="0 0 84 36" role="img" aria-label={`الرسائل اليومية — ${label}`} className="shrink-0 -scale-x-100">
    {values.map((v, i) => {
      const h = v === 0 ? 2 : Math.max(4, (v / max) * 34);
      return <rect key={i} x={i * 12} y={36 - h} width="8" height={h} rx="2" fill={color} opacity={i === values.length - 1 ? 1 : v === 0 ? 0.18 : 0.45} />;
    })}
  </svg>;
}
