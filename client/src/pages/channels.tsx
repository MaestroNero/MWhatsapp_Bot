import { useEffect, useState } from "react";
import { Link } from "wouter";
import { Copy, ExternalLink, Loader2 } from "lucide-react";
import { CHANNELS, type ChannelId } from "@shared/channels";
import { Layout } from "@/components/layout";
import { ChannelMark } from "@/components/channel-mark";
import { Button } from "@/components/ui/button";
import { useChannelStatuses, useCloudSettings, useMetaSettings, useSaveCloudSettings, useSaveMetaSettings } from "@/hooks/use-channels";
import { usePermissions } from "@/hooks/use-permissions";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

const MANAGE: Record<string, { href: string; label: string } | null> = {
  whatsapp: { href: "/whatsapp", label: "إدارة رقم واتساب" },
  whatsapp_cloud: null,
  telegram: { href: "/telegram-settings", label: "إعدادات بوت تليجرام" },
  messenger: null,
  instagram: null,
};

const ABOUT: Record<string, string> = {
  whatsapp: "الرقم المرتبط عبر رمز QR. تصل الرسائل لصفحة محادثات واتساب ولصندوق الوارد.",
  whatsapp_cloud: "رقم واتساب للأعمال عبر Cloud API الرسمي من ميتا: بلا جهاز مرتبط وبلا خطر حظر الرقم.",
  telegram: "العملاء الذين يراسلون البوت في محادثة خاصة يظهرون في صندوق الوارد، والمشرفون يديرون البوت كالمعتاد.",
  messenger: "رسائل صفحة فيسبوك عبر Meta Graph API الرسمي.",
  instagram: "رسائل Direct لحساب إنستقرام احترافي مرتبط بنفس صفحة فيسبوك.",
};

export default function ChannelsPage() {
  const statuses = useChannelStatuses();
  const { canAdmin } = usePermissions();

  return <Layout><div className="space-y-8">
    <header>
      <h1 className="text-[28px] leading-tight">القنوات</h1>
      <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
        كل قناة متصلة تمر رسائلها على نفس قواعد الرد والحماية والتدفقات، وتظهر في صندوق وارد واحد.
      </p>
    </header>

    <section className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-label="حالة القنوات">
      {(["whatsapp", "whatsapp_cloud", "telegram", "messenger", "instagram"] as ChannelId[]).map(id => {
        const s = statuses.data?.find(x => x.id === id);
        const manage = MANAGE[id];
        return <article key={id} className="flex gap-4 rounded-2xl border bg-card p-5">
          <ChannelMark platform={id} size={44} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base">{CHANNELS[id].label}</h2>
              <StatusPill loading={statuses.isLoading} connected={s?.connected} />
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{ABOUT[id]}</p>
            {s?.detail && <p className="mt-2 text-sm">{s.detail}</p>}
            {manage
              ? <Button asChild variant="outline" size="sm" className="mt-3"><Link href={manage.href}>{manage.label}</Link></Button>
              : <a href={id === "whatsapp_cloud" ? "#cloud" : "#meta"} className="mt-3 inline-block text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">الإعداد بالأسفل</a>}
          </div>
        </article>;
      })}
    </section>

    {canAdmin ? <><MetaSetup /><CloudSetup /></> : <p className="text-sm text-muted-foreground">ربط القنوات متاح للمديرين.</p>}
  </div></Layout>;
}

function StatusPill({ loading, connected }: { loading: boolean; connected?: boolean }) {
  if (loading) return <span className="text-xs text-muted-foreground">جارٍ التحقق…</span>;
  return <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs",
    connected ? "bg-success/10 text-success" : "bg-muted text-muted-foreground")}>
    <span className={cn("h-1.5 w-1.5 rounded-full", connected ? "bg-success" : "bg-muted-foreground/50")} />
    {connected ? "متصل" : "غير متصل"}
  </span>;
}

function MetaSetup() {
  const meta = useMetaSettings();
  const save = useSaveMetaSettings();
  const { toast } = useToast();
  const [token, setToken] = useState("");
  const [secret, setSecret] = useState("");
  const [messenger, setMessenger] = useState(true);
  const [instagram, setInstagram] = useState(true);
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!meta.data) return;
    setMessenger(meta.data.messengerEnabled);
    setInstagram(meta.data.instagramEnabled);
    setActive(meta.data.isActive);
  }, [meta.data]);

  const copy = async (text: string | null | undefined, what: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: `نُسخ ${what}` });
    } catch {
      toast({ title: "تعذر النسخ", description: "انسخ النص يدوياً.", variant: "destructive" });
    }
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    save.mutate(
      { pageAccessToken: token || undefined, appSecret: secret || undefined, messengerEnabled: messenger, instagramEnabled: instagram, isActive: active },
      { onSuccess: () => { setToken(""); setSecret(""); } },
    );
  };

  const d = meta.data;
  return <section id="meta" className="overflow-hidden rounded-2xl border bg-card" aria-labelledby="meta-heading">
    <div className="flex flex-wrap items-center gap-3 border-b px-5 py-4">
      <div className="flex -space-x-1.5 space-x-reverse"><ChannelMark platform="messenger" size={30} className="ring-2 ring-card" /><ChannelMark platform="instagram" size={30} className="ring-2 ring-card" /></div>
      <div className="flex-1">
        <h2 id="meta-heading" className="text-base">ربط ماسنجر وإنستقرام</h2>
        <p className="text-xs text-muted-foreground">تطبيق ميتا واحد وصفحة فيسبوك واحدة يكفيان للقناتين.</p>
      </div>
      {d?.pageName && <span className="text-sm">الصفحة: <strong className="font-medium">{d.pageName}</strong></span>}
    </div>

    {meta.isLoading ? <div className="p-8 text-center text-muted-foreground"><Loader2 className="mx-auto animate-spin" /></div>
      : meta.isError ? <p className="p-5 text-sm text-destructive">تعذر تحميل إعدادات ميتا.</p>
      : <div className="grid gap-0 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <ol className="space-y-5 border-b p-5 text-sm lg:border-b-0 lg:border-l">
          <Step n={1} title="أنشئ تطبيقاً في Meta for Developers">
            أضف منتجي <b>Messenger</b> و<b>Instagram</b>، واربط حساب إنستقرام الاحترافي بصفحة فيسبوك.
            <a href="https://developers.facebook.com/apps" target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1 text-foreground underline underline-offset-4">فتح لوحة المطورين<ExternalLink size={13} /></a>
          </Step>
          <Step n={2} title="الصق رمز الصفحة وسر التطبيق">
            رمز الوصول للصفحة من إعدادات Messenger، وسر التطبيق من الإعدادات الأساسية. نتحقق من الرمز ونقرأ اسم الصفحة تلقائياً.
          </Step>
          <Step n={3} title="أضف رابط الاستقبال في ميتا">
            في إعداد Webhooks انسخ الرابط ورمز التحقق، واشترك في <span dir="ltr" className="font-mono text-xs">messages</span> و<span dir="ltr" className="font-mono text-xs">messaging_postbacks</span>.
            <CopyRow label="رابط الاستقبال" value={d?.webhookUrl} onCopy={v => copy(v, "الرابط")} />
            <CopyRow label="رمز التحقق" value={d?.verifyToken ?? "يُنشأ عند أول حفظ"} onCopy={v => d?.verifyToken && copy(v, "رمز التحقق")} />
          </Step>
          <Step n={4} title="فعّل الاستقبال">جرّب بإرسال رسالة لصفحتك من حساب آخر؛ ستظهر في صندوق الوارد.</Step>
        </ol>

        <form onSubmit={submit} className="space-y-4 p-5">
          <Field label="رمز وصول الصفحة" hint={d?.hasPageToken ? "محفوظ. اتركه فارغاً للإبقاء عليه." : "يبدأ عادة بـ EAA"}>
            <input type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} dir="ltr"
              placeholder={d?.hasPageToken ? "••••••••" : "EAA…"} className="h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus:border-ring" />
          </Field>
          <Field label="سر التطبيق (App Secret)" hint={d?.hasAppSecret ? "محفوظ. يُستخدم للتحقق من أن الرسائل قادمة من ميتا." : "يُستخدم للتحقق من أن الرسائل قادمة من ميتا."}>
            <input type="password" autoComplete="off" value={secret} onChange={e => setSecret(e.target.value)} dir="ltr"
              placeholder={d?.hasAppSecret ? "••••••••" : ""} className="h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus:border-ring" />
          </Field>
          <fieldset className="space-y-2">
            <legend className="mb-1 text-sm font-medium">القنوات المستقبِلة</legend>
            <Check checked={messenger} onChange={setMessenger} label="ماسنجر" color={CHANNELS.messenger.color} />
            <Check checked={instagram} onChange={setInstagram} label="إنستقرام" color={CHANNELS.instagram.color}
              note={d?.hasPageToken && !d.instagramAccountId ? "لم نجد حساب إنستقرام مرتبطاً بالصفحة." : undefined} />
          </fieldset>
          <label className="flex items-center justify-between gap-3 rounded-xl border p-3">
            <span>
              <span className="block text-sm font-medium">تشغيل الاستقبال</span>
              <span className="text-xs text-muted-foreground">عند الإيقاف تُتجاهل الرسائل الواردة من ميتا.</span>
            </span>
            <input type="checkbox" className="h-5 w-5 accent-[hsl(var(--primary))]" checked={active} onChange={e => setActive(e.target.checked)} />
          </label>
          <Button type="submit" disabled={save.isPending} className="w-full sm:w-auto">
            {save.isPending && <Loader2 className="animate-spin" />}حفظ وربط
          </Button>
        </form>
      </div>}
  </section>;
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return <li className="flex gap-3">
    <span className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-foreground text-xs text-background">{n}</span>
    <div className="min-w-0 flex-1">
      <p className="font-medium">{title}</p>
      <div className="mt-1 text-muted-foreground">{children}</div>
    </div>
  </li>;
}

function CopyRow({ label, value, onCopy }: { label: string; value?: string | null; onCopy: (v: string) => void }) {
  return <div className="mt-2 flex items-center gap-2 rounded-lg border bg-background p-1.5 pr-3">
    <span className="shrink-0 text-xs text-muted-foreground">{label}</span>
    <code dir="ltr" className="min-w-0 flex-1 truncate text-left font-mono text-xs text-foreground">{value || "—"}</code>
    <Button type="button" size="sm" variant="ghost" onClick={() => value && onCopy(value)} aria-label={`نسخ ${label}`}><Copy size={14} /></Button>
  </div>;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return <label className="block">
    <span className="mb-1.5 block text-sm font-medium">{label}</span>
    {children}
    {hint && <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>}
  </label>;
}

function Check({ checked, onChange, label, color, note }: { checked: boolean; onChange: (v: boolean) => void; label: string; color: string; note?: string }) {
  return <label className="flex items-start gap-2.5 text-sm">
    <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[hsl(var(--primary))]" checked={checked} onChange={e => onChange(e.target.checked)} />
    <span>
      <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: color }} />{label}</span>
      {note && <span className="block text-xs text-warning">{note}</span>}
    </span>
  </label>;
}

function CloudSetup() {
  const cloud = useCloudSettings();
  const save = useSaveCloudSettings();
  const { toast } = useToast();
  const [phoneNumberId, setPhoneNumberId] = useState("");
  const [token, setToken] = useState("");
  const [secret, setSecret] = useState("");
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!cloud.data) return;
    setPhoneNumberId(cloud.data.phoneNumberId ?? "");
    setActive(cloud.data.isActive);
  }, [cloud.data]);
  const d = cloud.data;
  const copy = async (text: string | null | undefined, what: string) => {
    if (!text) return;
    try { await navigator.clipboard.writeText(text); toast({ title: `نُسخ ${what}` }); }
    catch { toast({ title: "تعذر النسخ", variant: "destructive" }); }
  };
  return <section id="cloud" className="overflow-hidden rounded-2xl border bg-card" aria-labelledby="cloud-heading">
    <div className="flex flex-wrap items-center gap-3 border-b px-5 py-4">
      <ChannelMark platform="whatsapp_cloud" size={30} />
      <div className="flex-1">
        <h2 id="cloud-heading" className="text-base">ربط واتساب الرسمي (Cloud API)</h2>
        <p className="text-xs text-muted-foreground">يعمل بجانب الرقم المرتبط بـ QR؛ يمكنك استخدام أحدهما أو كليهما.</p>
      </div>
      {d?.displayPhone && <span className="text-sm"><strong className="font-medium">{d.verifiedName}</strong> <span className="num text-muted-foreground" dir="ltr">{d.displayPhone}</span></span>}
    </div>
    {cloud.isLoading ? <div className="p-8 text-center text-muted-foreground"><Loader2 className="mx-auto animate-spin" /></div>
      : cloud.isError ? <p className="p-5 text-sm text-destructive">تعذر تحميل الإعدادات.</p>
      : <div className="grid lg:grid-cols-2">
        <ol className="space-y-5 border-b p-5 text-sm lg:border-b-0 lg:border-l">
          <Step n={1} title="فعّل WhatsApp في تطبيق ميتا">من WhatsApp ← API Setup انسخ <b>Phone number ID</b> وأنشئ رمز وصول دائماً من مستخدم نظام (System User).</Step>
          <Step n={2} title="أضف رابط الاستقبال">
            في WhatsApp ← Configuration الصق الرابط ورمز التحقق واشترك في <span dir="ltr" className="font-mono text-xs">messages</span>.
            <CopyRow label="رابط الاستقبال" value={d?.webhookUrl} onCopy={v => copy(v, "الرابط")} />
            <CopyRow label="رمز التحقق" value={d?.verifyToken ?? "يُنشأ عند أول حفظ"} onCopy={v => d?.verifyToken && copy(v, "رمز التحقق")} />
          </Step>
          <Step n={3} title="نافذة الـ 24 ساعة">يمكنك الرد بحرية خلال 24 ساعة من آخر رسالة للعميل؛ بعدها تحتاج قالباً معتمداً من ميتا.</Step>
        </ol>
        <form className="space-y-4 p-5" onSubmit={e => { e.preventDefault(); save.mutate({ phoneNumberId, accessToken: token || undefined, appSecret: secret || undefined, isActive: active }, { onSuccess: () => { setToken(""); setSecret(""); } }); }}>
          <Field label="معرف رقم الهاتف (Phone number ID)">
            <input value={phoneNumberId} onChange={e => setPhoneNumberId(e.target.value)} dir="ltr" inputMode="numeric" className="h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus:border-ring" />
          </Field>
          <Field label="رمز الوصول" hint={d?.hasAccessToken ? "محفوظ. اتركه فارغاً للإبقاء عليه." : undefined}>
            <input type="password" autoComplete="off" value={token} onChange={e => setToken(e.target.value)} dir="ltr" placeholder={d?.hasAccessToken ? "••••••••" : "EAA…"} className="h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus:border-ring" />
          </Field>
          <Field label="سر التطبيق (App Secret)" hint={d?.hasAppSecret ? "محفوظ." : "للتحقق من أن الرسائل قادمة من ميتا."}>
            <input type="password" autoComplete="off" value={secret} onChange={e => setSecret(e.target.value)} dir="ltr" placeholder={d?.hasAppSecret ? "••••••••" : ""} className="h-10 w-full rounded-lg border bg-background px-3 text-sm outline-none focus:border-ring" />
          </Field>
          <label className="flex items-center justify-between gap-3 rounded-xl border p-3">
            <span className="text-sm font-medium">تشغيل الاستقبال</span>
            <input type="checkbox" className="h-5 w-5 accent-[hsl(var(--primary))]" checked={active} onChange={e => setActive(e.target.checked)} />
          </label>
          <Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="animate-spin" />}حفظ وربط</Button>
        </form>
      </div>}
  </section>;
}
