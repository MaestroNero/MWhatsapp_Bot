import { useState } from "react";
import { Link } from "wouter";
import { CalendarClock, ExternalLink, ImageIcon, Loader2, RotateCcw, Send, Trash2, Zap } from "lucide-react";
import { PUBLISH_TARGET_INFO, PUBLISH_TARGETS, type PublishTarget, type SocialPost } from "@shared/publishing";
import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { useConfirm } from "@/components/confirm-dialog";
import { useChannelStatuses, usePostActions, usePosts, usePublishingSettings } from "@/hooks/use-channels";
import { usePermissions } from "@/hooks/use-permissions";
import { cn } from "@/lib/utils";

const STATUS: Record<SocialPost["status"], { label: string; tone: string }> = {
  scheduled: { label: "مجدول", tone: "bg-primary/15 text-foreground" },
  publishing: { label: "يُنشر الآن", tone: "bg-muted text-muted-foreground" },
  published: { label: "منشور", tone: "bg-success/10 text-success" },
  partial: { label: "نُشر جزئياً", tone: "bg-warning/10 text-warning" },
  failed: { label: "فشل", tone: "bg-destructive/10 text-destructive" },
};

function localInputValue(d: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function PublishingPage() {
  const posts = usePosts();
  const statuses = useChannelStatuses();
  const { canAdmin } = usePermissions();
  const settings = usePublishingSettings();
  const actions = usePostActions();

  const [content, setContent] = useState("");
  const [mediaUrl, setMediaUrl] = useState("");
  const [targets, setTargets] = useState<PublishTarget[]>(["facebook"]);
  const [when, setWhen] = useState<"now" | "later">("now");
  const [at, setAt] = useState(() => localInputValue(new Date(Date.now() + 3600_000)));

  const ready: Record<PublishTarget, { ok: boolean; why?: string }> = {
    facebook: statuses.data?.find(s => s.id === "messenger")?.connected ? { ok: true } : { ok: false, why: "اربط صفحة فيسبوك" },
    instagram: statuses.data?.find(s => s.id === "instagram")?.connected ? { ok: true } : { ok: false, why: "اربط حساب إنستقرام" },
    telegram: !settings.data?.telegramChannel ? { ok: false, why: "حدد القناة من الإعدادات بالأسفل" }
      : statuses.data?.find(s => s.id === "telegram")?.connected ? { ok: true } : { ok: false, why: "شغّل بوت تليجرام" },
  };

  const limit = Math.min(...targets.map(t => PUBLISH_TARGET_INFO[t].maxLength), 63206);
  const problems = [
    !content.trim() && !mediaUrl.trim() ? "اكتب نصاً أو أضف صورة" : null,
    targets.length === 0 ? "اختر وجهة واحدة على الأقل" : null,
    targets.includes("instagram") && !mediaUrl.trim() ? "إنستقرام يتطلب صورة" : null,
    content.length > limit ? `النص أطول من ${limit.toLocaleString("ar")} حرف` : null,
    when === "later" && new Date(at).getTime() < Date.now() ? "اختر موعداً في المستقبل" : null,
  ].filter(Boolean) as string[];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (problems.length) return;
    actions.create.mutate({
      content: content.trim(),
      mediaUrl: mediaUrl.trim() || null,
      targets,
      scheduledAt: when === "later" ? new Date(at).toISOString() : null,
    }, { onSuccess: post => { if (post.status !== "failed") { setContent(""); setMediaUrl(""); } } });
  };

  const toggle = (t: PublishTarget) => setTargets(prev => prev.includes(t) ? prev.filter(x => x !== t) : [...prev, t]);
  const scheduled = (posts.data ?? []).filter(p => p.status === "scheduled").sort((a, b) => (a.scheduledAt ?? "").localeCompare(b.scheduledAt ?? ""));
  const history = (posts.data ?? []).filter(p => p.status !== "scheduled");

  return <Layout><div className="space-y-8">
    <header>
      <h1 className="text-[28px] leading-tight">النشر</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">اكتب المنشور مرة واحدة وانشره على صفحة فيسبوك وإنستقرام وقناة تليجرام، الآن أو في موعد تختاره.</p>
    </header>

    <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.25fr)_minmax(320px,0.75fr)]">
      <form onSubmit={submit} className="space-y-5 rounded-2xl border bg-card p-5" aria-label="منشور جديد">
        <fieldset>
          <legend className="mb-2 text-sm font-medium">الوجهات</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {PUBLISH_TARGETS.map(t => {
              const info = PUBLISH_TARGET_INFO[t];
              const on = targets.includes(t);
              return <label key={t} className={cn("relative flex cursor-pointer flex-col gap-1 rounded-xl border p-3 transition-colors", on ? "border-foreground/60 bg-accent" : "hover:border-foreground/25")}>
                <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(t)} />
                <span className="flex items-center gap-2 text-sm font-medium">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: info.color }} />{info.label}
                </span>
                <span className={cn("text-xs", ready[t].ok ? "text-success" : "text-muted-foreground")}>{ready[t].ok ? "جاهز" : ready[t].why}</span>
                {on && <span className="absolute left-3 top-3 h-4 w-4 rounded-full bg-foreground text-center text-[10px] leading-4 text-background" aria-hidden>✓</span>}
              </label>;
            })}
          </div>
        </fieldset>

        <label className="block">
          <span className="mb-1.5 flex items-baseline justify-between text-sm font-medium">
            النص
            <span className={cn("num text-xs font-normal", content.length > limit ? "text-destructive" : "text-muted-foreground")}>{content.length.toLocaleString("ar")} / {limit.toLocaleString("ar")}</span>
          </span>
          <textarea value={content} onChange={e => setContent(e.target.value)} rows={7} placeholder="ماذا تريد أن تنشر اليوم؟"
            className="w-full resize-y rounded-xl border bg-background p-3 text-sm leading-relaxed outline-none focus:border-ring" />
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-medium">رابط صورة <span className="font-normal text-muted-foreground">(اختياري، مطلوب لإنستقرام)</span></span>
          <input value={mediaUrl} onChange={e => setMediaUrl(e.target.value)} dir="ltr" placeholder="https://…/image.jpg"
            className="h-10 w-full rounded-lg border bg-background px-3 text-left text-sm outline-none focus:border-ring" />
          <span className="mt-1 block text-xs text-muted-foreground">يجب أن يكون الرابط عاماً؛ ميتا وتليجرام يحمّلان الصورة منه مباشرة.</span>
        </label>

        <fieldset>
          <legend className="mb-2 text-sm font-medium">الموعد</legend>
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg bg-muted p-0.5" role="radiogroup">
              {(["now", "later"] as const).map(v => <button key={v} type="button" role="radio" aria-checked={when === v} onClick={() => setWhen(v)}
                className={cn("rounded-md px-3 py-1.5 text-sm", when === v ? "bg-card shadow-sm" : "text-muted-foreground")}>
                {v === "now" ? "الآن" : "جدولة"}
              </button>)}
            </div>
            {when === "later" && <input type="datetime-local" value={at} onChange={e => setAt(e.target.value)} min={localInputValue(new Date())}
              className="h-9 rounded-lg border bg-background px-2 text-sm" aria-label="موعد النشر" />}
          </div>
        </fieldset>

        <div className="flex flex-wrap items-center gap-3 border-t pt-4">
          <Button type="submit" disabled={problems.length > 0 || actions.create.isPending}>
            {actions.create.isPending ? <Loader2 className="animate-spin" /> : when === "now" ? <Send className="-scale-x-100" /> : <CalendarClock />}
            {when === "now" ? "انشر الآن" : "جدول المنشور"}
          </Button>
          {problems[0] && <p className="text-sm text-muted-foreground">{problems[0]}</p>}
        </div>
      </form>

      <aside className="space-y-4" aria-label="معاينة">
        <p className="text-sm font-medium">معاينة</p>
        <Preview content={content} mediaUrl={mediaUrl} />
        {canAdmin && <TelegramChannelSetting key={settings.data?.telegramChannel ?? ""} value={settings.data?.telegramChannel ?? ""} onSave={v => actions.saveSettings.mutate({ telegramChannel: v || undefined })} saving={actions.saveSettings.isPending} />}
        <p className="text-xs text-muted-foreground">ربط فيسبوك وإنستقرام من <Link href="/channels" className="underline underline-offset-4">صفحة القنوات</Link>.</p>
      </aside>
    </div>

    <PostList title="المجدولة" empty="لا منشورات مجدولة." posts={scheduled} loading={posts.isLoading} actions={actions} />
    <PostList title="السجل" empty="لم يُنشر شيء بعد. منشورك الأول يظهر هنا مع رابطه في كل منصة." posts={history} loading={posts.isLoading} actions={actions} />
  </div></Layout>;
}

function Preview({ content, mediaUrl }: { content: string; mediaUrl: string }) {
  const url = mediaUrl.trim();
  const [brokenUrl, setBrokenUrl] = useState("");
  const broken = brokenUrl === url;
  return <article className="overflow-hidden rounded-2xl border bg-card">
    <div className="flex items-center gap-2.5 px-4 py-3">
      <span className="h-8 w-8 rounded-full bg-primary" aria-hidden />
      <div><p className="text-sm font-medium">حسابك</p><p className="text-[11px] text-muted-foreground">الآن</p></div>
    </div>
    {url && !broken ? <img src={url} alt="" onError={() => setBrokenUrl(url)} className="aspect-square w-full bg-muted object-cover" />
      : url ? <div className="flex aspect-[4/3] items-center justify-center bg-muted text-sm text-muted-foreground">تعذر تحميل الصورة من الرابط</div>
      : null}
    <p className={cn("whitespace-pre-wrap break-words px-4 py-3 text-sm leading-relaxed", !content && "text-muted-foreground")}>{content || "سيظهر نص المنشور هنا."}</p>
  </article>;
}

function TelegramChannelSetting({ value, onSave, saving }: { value: string; onSave: (v: string) => void; saving: boolean }) {
  const [v, setV] = useState(value);
  return <form className="rounded-2xl border bg-card p-4" onSubmit={e => { e.preventDefault(); onSave(v.trim()); }}>
    <label className="block">
      <span className="text-sm font-medium">قناة تليجرام للنشر</span>
      <span className="mt-0.5 block text-xs text-muted-foreground">أضف البوت مشرفاً في القناة ثم اكتب @اسمها.</span>
      <div className="mt-2 flex gap-2">
        <input value={v} onChange={e => setV(e.target.value)} dir="ltr" placeholder="@my_channel" className="h-9 min-w-0 flex-1 rounded-lg border bg-background px-3 text-left text-sm" />
        <Button type="submit" variant="outline" size="sm" disabled={saving || v === value}>حفظ</Button>
      </div>
    </label>
  </form>;
}

function PostList({ title, empty, posts, loading, actions }: { title: string; empty: string; posts: SocialPost[]; loading: boolean; actions: ReturnType<typeof usePostActions> }) {
  const confirm = useConfirm();
  return <section aria-labelledby={`h-${title}`}>
    <h2 id={`h-${title}`} className="mb-3 text-base">{title}</h2>
    {loading ? <p className="text-sm text-muted-foreground">جارٍ التحميل…</p>
      : posts.length === 0 ? <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">{empty}</p>
      : <ul className="divide-y overflow-hidden rounded-2xl border bg-card">{posts.map(p => {
        const st = STATUS[p.status];
        const when = p.scheduledAt && p.status === "scheduled" ? p.scheduledAt : p.targets.find(t => t.publishedAt)?.publishedAt ?? p.createdAt;
        return <li key={p.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
          {p.mediaUrl ? <img src={p.mediaUrl} alt="" className="h-16 w-16 shrink-0 rounded-lg bg-muted object-cover" loading="lazy" />
            : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground"><ImageIcon size={20} /></span>}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className={cn("rounded-full px-2 py-0.5 text-xs", st.tone)}>{st.label}</span>
              <time className="num text-xs text-muted-foreground">{new Date(when).toLocaleString("ar", { dateStyle: "medium", timeStyle: "short" })}</time>
            </div>
            <p className="mt-1.5 line-clamp-2 text-sm">{p.content || "صورة بدون نص"}</p>
            <ul className="mt-2 flex flex-wrap gap-1.5">
              {p.targets.map(t => <li key={t.target} title={t.error}
                className={cn("inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs", t.status === "failed" && "border-destructive/40 text-destructive")}>
                <span className="h-2 w-2 rounded-full" style={{ background: PUBLISH_TARGET_INFO[t.target].color }} />
                {PUBLISH_TARGET_INFO[t.target].label}
                {t.status === "published" && t.url && <a href={t.url} target="_blank" rel="noreferrer" aria-label="فتح المنشور" className="text-muted-foreground hover:text-foreground"><ExternalLink size={12} /></a>}
                {t.status === "failed" && <span className="max-w-[16rem] truncate">: {t.error}</span>}
              </li>)}
            </ul>
          </div>
          <div className="flex shrink-0 gap-1.5">
            {p.status === "scheduled" && <Button size="sm" variant="outline" onClick={() => actions.publishNow.mutate(p.id)} disabled={actions.publishNow.isPending}><Zap />انشر الآن</Button>}
            {(p.status === "failed" || p.status === "partial") && <Button size="sm" variant="outline" onClick={() => actions.retry.mutate(p.id)} disabled={actions.retry.isPending}><RotateCcw />أعد المحاولة</Button>}
            {p.status !== "publishing" && <Button size="sm" variant="ghost" aria-label="حذف" onClick={async () => {
              if (await confirm(p.status === "scheduled" ? "إلغاء هذا المنشور المجدول؟" : "حذف المنشور من السجل؟ لن يُحذف من المنصات.")) actions.remove.mutate(p.id);
            }}><Trash2 /></Button>}
          </div>
        </li>;
      })}</ul>}
  </section>;
}
