import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CustomerShell } from "@/components/saas-shell";
import { saasApi } from "@/lib/saas-api";
import { Link } from "wouter";
import { Loader2, Smartphone, CreditCard, Bell, ArrowUpRight, Key, Users, CheckCircle2 } from "lucide-react";
import { useState } from "react";

function UsageBar({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div>
      <div className="flex justify-between text-xs mb-1">
        <span className="text-slate-300">{label}</span>
        <span className="text-slate-500">{used} / {limit || "∞"}</span>
      </div>
      <div className="h-2 rounded-full bg-white/5 overflow-hidden">
        <div className={`h-full rounded-full ${pct > 90 ? "bg-red-500" : "bg-teal-500"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function CustomerOverviewPage() {
  const { data, isLoading } = useQuery({ queryKey: ["saas-dash"], queryFn: saasApi.myDashboard, refetchInterval: 15000 });
  const { data: onboarding } = useQuery({ queryKey: ["saas-onboarding"], queryFn: saasApi.onboarding });

  const needsOnboarding = onboarding && !onboarding.completedSteps?.includes("whatsapp_configured");

  return (
    <CustomerShell>
      {isLoading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-teal-400" /></div>
      ) : (
        <div className="space-y-6">
          {needsOnboarding && (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 flex items-center justify-between gap-4">
              <div>
                <p className="font-semibold text-amber-200">أكمل الإعداد</p>
                <p className="text-xs text-slate-400 mt-1">اربط واتساب (Web أو Cloud API) للبدء</p>
              </div>
              <Link href="/dashboard/onboarding"><a className="px-3 py-1.5 rounded-lg bg-amber-500 text-black text-sm font-bold">متابعة</a></Link>
            </div>
          )}

          <div>
            <h1 className="text-2xl font-bold">مرحباً — {data?.tenant?.name || "مساحتك"}</h1>
            <p className="text-sm text-slate-400 mt-1">حالة الحساب والاشتراك والاستخدام</p>
          </div>

          <div className="grid md:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <p className="text-xs text-slate-500">الخطة الحالية</p>
              <p className="text-xl font-bold mt-1">{data?.plan?.name || "—"}</p>
              <p className="text-xs text-slate-400 mt-2">
                الاشتراك: <span className="text-teal-300">{data?.subscription?.status || "لا يوجد"}</span>
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <p className="text-xs text-slate-500">إشعارات غير مقروءة</p>
              <p className="text-xl font-bold mt-1">{data?.unreadNotifications ?? 0}</p>
              <Link href="/dashboard/notifications"><a className="text-xs text-teal-300 mt-2 inline-flex items-center gap-1">عرض <ArrowUpRight className="w-3 h-3" /></a></Link>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <p className="text-xs text-slate-500">واتساب</p>
              <p className="text-xl font-bold mt-1">{data?.tenant?.whatsappProvider === "cloud" ? "Cloud API" : "WhatsApp Web"}</p>
              <Link href="/dashboard/whatsapp"><a className="text-xs text-teal-300 mt-2 inline-flex items-center gap-1"><Smartphone className="w-3 h-3" /> إعداد الاتصال</a></Link>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
            <h2 className="font-bold">الاستخدام — {data?.period}</h2>
            <UsageBar label="الرسائل" used={data?.usage?.messages || 0} limit={data?.limits?.messagesPerMonth || 0} />
            <UsageBar label="طلبات API" used={data?.usage?.api_requests || 0} limit={data?.limits?.apiRequests || 0} />
            <UsageBar label="جهات الاتصال" used={data?.usage?.contacts || 0} limit={data?.limits?.contacts || 0} />
            <UsageBar label="العمليات" used={data?.usage?.workflows || 0} limit={data?.limits?.workflows || 0} />
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/conversations"><a className="px-4 py-2 rounded-xl bg-teal-500 text-[#07111f] text-sm font-bold">فتح المحادثات</a></Link>
            <Link href="/dashboard/billing"><a className="px-4 py-2 rounded-xl border border-white/15 text-sm flex items-center gap-1"><CreditCard className="w-4 h-4" /> ترقية الخطة</a></Link>
            <Link href="/dashboard/api-keys"><a className="px-4 py-2 rounded-xl border border-white/15 text-sm flex items-center gap-1"><Key className="w-4 h-4" /> API</a></Link>
            <Link href="/dashboard/team"><a className="px-4 py-2 rounded-xl border border-white/15 text-sm flex items-center gap-1"><Users className="w-4 h-4" /> الفريق</a></Link>
          </div>
        </div>
      )}
    </CustomerShell>
  );
}

export function CustomerWhatsAppPage() {
  const qc = useQueryClient();
  const { data: status, refetch, isLoading } = useQuery({ queryKey: ["saas-wa"], queryFn: saasApi.waStatus, refetchInterval: 5000 });
  const { data: config } = useQuery({ queryKey: ["saas-wa-config"], queryFn: saasApi.waConfig });
  const [provider, setProvider] = useState<"web" | "cloud">("web");
  const [cloudForm, setCloudForm] = useState({ phoneNumberId: "", accessToken: "", verifyToken: "", businessAccountId: "" });

  const connect = useMutation({ mutationFn: saasApi.waConnect, onSuccess: () => refetch() });
  const saveConfig = useMutation({
    mutationFn: () => saasApi.saveWaConfig(provider, provider === "cloud" ? cloudForm : undefined),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["saas-wa"] });
      qc.invalidateQueries({ queryKey: ["saas-wa-config"] });
      refetch();
    },
  });

  const activeProvider = config?.provider || status?.provider || "web";

  return (
    <CustomerShell>
      <div className="max-w-2xl space-y-5">
        <h1 className="text-2xl font-bold">واتساب</h1>
        <p className="text-sm text-slate-400">اختر WhatsApp Web (QR) أو Cloud API (Meta) — كلاهما مدعوم.</p>

        <div className="flex gap-2">
          {(["web", "cloud"] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setProvider(p)}
              className={`px-4 py-2 rounded-xl text-sm font-medium border ${(provider === p || activeProvider === p) ? "border-teal-500 bg-teal-500/10 text-teal-200" : "border-white/10 text-slate-400"}`}
            >
              {p === "web" ? "WhatsApp Web" : "Cloud API"}
            </button>
          ))}
        </div>

        {provider === "cloud" ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-3">
            <p className="text-sm font-semibold">إعداد Meta Cloud API</p>
            <input placeholder="Phone Number ID" className="w-full rounded-lg bg-black/30 border border-white/10 px-3 py-2 text-sm" value={cloudForm.phoneNumberId} onChange={(e) => setCloudForm({ ...cloudForm, phoneNumberId: e.target.value })} />
            <input placeholder="Access Token" type="password" className="w-full rounded-lg bg-black/30 border border-white/10 px-3 py-2 text-sm" value={cloudForm.accessToken} onChange={(e) => setCloudForm({ ...cloudForm, accessToken: e.target.value })} />
            <input placeholder="Verify Token (للـ webhook)" className="w-full rounded-lg bg-black/30 border border-white/10 px-3 py-2 text-sm" value={cloudForm.verifyToken} onChange={(e) => setCloudForm({ ...cloudForm, verifyToken: e.target.value })} />
            {config?.webhookUrl && (
              <p className="text-xs text-slate-500 break-all">Webhook URL: {config.webhookUrl}</p>
            )}
            <button onClick={() => saveConfig.mutate()} disabled={saveConfig.isPending} className="px-4 py-2 rounded-xl bg-teal-500 text-[#07111f] text-sm font-bold">
              {saveConfig.isPending ? "جاري..." : "حفظ وتفعيل Cloud API"}
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-3">
            {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : (
              <>
                <p className="text-sm">الحالة: <span className="text-teal-300">{status?.connectionState || "—"}</span></p>
                <p className="text-sm">النوع: {activeProvider === "cloud" ? "Cloud API" : "WhatsApp Web"}</p>
                {status?.qrCode && activeProvider === "web" && (
                  <div className="bg-white p-3 rounded-xl inline-block">
                    <img src={status.qrCode} alt="QR" className="w-56 h-56" />
                  </div>
                )}
              </>
            )}
            <button onClick={() => { saveConfig.mutate(); connect.mutate(); }} disabled={connect.isPending || saveConfig.isPending} className="px-4 py-2 rounded-xl bg-teal-500 text-[#07111f] text-sm font-bold">
              {connect.isPending ? "جاري..." : "اتصال WhatsApp Web / QR"}
            </button>
          </div>
        )}
      </div>
    </CustomerShell>
  );
}

export function CustomerOnboardingPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({ queryKey: ["saas-onboarding"], queryFn: saasApi.onboarding });
  const advance = useMutation({
    mutationFn: (step: string) => saasApi.advanceOnboarding(step),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["saas-onboarding"] }),
  });

  const steps = [
    { id: "welcome", label: "مرحباً", desc: "تم إنشاء مساحتك" },
    { id: "whatsapp_configured", label: "ربط واتساب", desc: "Web أو Cloud API", href: "/dashboard/whatsapp" },
    { id: "bot_configured", label: "إعداد البوت", desc: "الردود والقواعد", href: "/bot-settings" },
    { id: "done", label: "جاهز!", desc: "ابدأ المحادثات", href: "/conversations" },
  ];

  const completed = new Set(data?.completedSteps || []);

  return (
    <CustomerShell>
      <div className="max-w-lg space-y-6">
        <h1 className="text-2xl font-bold">دليل البدء</h1>
        {isLoading ? <Loader2 className="animate-spin" /> : (
          <div className="space-y-3">
            {steps.map((s) => (
              <div key={s.id} className={`rounded-xl border p-4 flex items-start gap-3 ${completed.has(s.id) ? "border-teal-500/30 bg-teal-500/5" : "border-white/10"}`}>
                <CheckCircle2 className={`w-5 h-5 shrink-0 ${completed.has(s.id) ? "text-teal-400" : "text-slate-600"}`} />
                <div className="flex-1">
                  <p className="font-semibold text-sm">{s.label}</p>
                  <p className="text-xs text-slate-500">{s.desc}</p>
                  {s.href && !completed.has(s.id) && (
                    <Link href={s.href}><a className="text-xs text-teal-300 mt-1 inline-block">انتقل ←</a></Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
        <button onClick={() => advance.mutate("done")} className="px-4 py-2 rounded-xl border border-white/15 text-sm">تخطي — أنا جاهز</button>
      </div>
    </CustomerShell>
  );
}

export function CustomerApiKeysPage() {
  const qc = useQueryClient();
  const { data: keys = [], isLoading } = useQuery({ queryKey: ["saas-keys"], queryFn: saasApi.apiKeys });
  const [newKey, setNewKey] = useState<string | null>(null);
  const [name, setName] = useState("Production");
  const create = useMutation({
    mutationFn: () => saasApi.createApiKey(name),
    onSuccess: (d) => { setNewKey(d.key); qc.invalidateQueries({ queryKey: ["saas-keys"] }); },
  });
  const revoke = useMutation({
    mutationFn: (id: number) => saasApi.revokeApiKey(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["saas-keys"] }),
  });

  return (
    <CustomerShell>
      <div className="space-y-5 max-w-xl">
        <h1 className="text-2xl font-bold">مفاتيح API</h1>
        <p className="text-sm text-slate-400">استخدم <code className="text-teal-300">X-API-Key</code> للوصول إلى <code>/api/v1/*</code></p>
        <div className="flex gap-2">
          <input value={name} onChange={(e) => setName(e.target.value)} className="flex-1 rounded-lg bg-black/30 border border-white/10 px-3 py-2 text-sm" placeholder="اسم المفتاح" />
          <button onClick={() => create.mutate()} disabled={create.isPending} className="px-4 py-2 rounded-xl bg-teal-500 text-black text-sm font-bold">إنشاء</button>
        </div>
        {newKey && (
          <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
            <p className="text-xs text-amber-200 mb-2">انسخ المفتاح الآن — لن يُعرض مجدداً</p>
            <code className="text-xs break-all">{newKey}</code>
          </div>
        )}
        {isLoading ? <Loader2 className="animate-spin" /> : keys.map((k: any) => (
          <div key={k.id} className="rounded-xl border border-white/10 p-3 flex justify-between items-center">
            <div>
              <p className="text-sm font-medium">{k.name}</p>
              <p className="text-xs text-slate-500">{k.keyPrefix}… · {k.isActive ? "نشط" : "ملغى"}</p>
            </div>
            {k.isActive && <button onClick={() => revoke.mutate(k.id)} className="text-xs text-red-400">إلغاء</button>}
          </div>
        ))}
      </div>
    </CustomerShell>
  );
}

export function CustomerTeamPage() {
  const qc = useQueryClient();
  const { data: team = [], isLoading } = useQuery({ queryKey: ["saas-team"], queryFn: saasApi.team });
  const [email, setEmail] = useState("");
  const invite = useMutation({
    mutationFn: () => saasApi.inviteTeam(email),
    onSuccess: () => { setEmail(""); qc.invalidateQueries({ queryKey: ["saas-team"] }); },
  });

  return (
    <CustomerShell>
      <div className="space-y-5 max-w-xl">
        <h1 className="text-2xl font-bold">فريق العمل</h1>
        <div className="flex gap-2">
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="email@example.com" className="flex-1 rounded-lg bg-black/30 border border-white/10 px-3 py-2 text-sm" />
          <button onClick={() => invite.mutate()} disabled={invite.isPending} className="px-4 py-2 rounded-xl bg-teal-500 text-black text-sm font-bold">دعوة</button>
        </div>
        {invite.isError && <p className="text-sm text-red-400">{(invite.error as Error).message}</p>}
        {isLoading ? <Loader2 className="animate-spin" /> : team.map((m: any) => (
          <div key={m.id} className="rounded-xl border border-white/10 p-3 flex justify-between">
            <div>
              <p className="text-sm font-medium">{m.user?.displayName || m.user?.username}</p>
              <p className="text-xs text-slate-500">{m.role} · {m.user?.email}</p>
            </div>
          </div>
        ))}
      </div>
    </CustomerShell>
  );
}

// Keep billing and notifications from original file below...

export function CustomerBillingPage() {
  const qc = useQueryClient();
  const { data: plans = [] } = useQuery({ queryKey: ["public-plans"], queryFn: saasApi.publicPlans });
  const { data: sub } = useQuery({ queryKey: ["saas-sub"], queryFn: saasApi.mySubscription });
  const { data: payments = [] } = useQuery({ queryKey: ["saas-pay"], queryFn: saasApi.myPayments });
  const subscribe = useMutation({
    mutationFn: (planId: number) => saasApi.subscribe(planId),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["saas-sub"] });
      qc.invalidateQueries({ queryKey: ["saas-pay"] });
      qc.invalidateQueries({ queryKey: ["saas-dash"] });
    },
  });

  return (
    <CustomerShell>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold">الاشتراك والفوترة</h1>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <p className="text-sm text-slate-400">خطتك الحالية</p>
          <p className="text-xl font-bold mt-1">{sub?.plan?.name || "—"} · {sub?.subscription?.status || "لا يوجد"}</p>
        </div>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-4">
          {plans.map((p: any) => (
            <div key={p.id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 flex flex-col">
              <p className="font-bold">{p.name}</p>
              <p className="text-teal-300 text-lg mt-1">{Number(p.price) === 0 ? "مجاناً" : `${p.price} ${p.currency}`}</p>
              <ul className="text-xs text-slate-400 mt-3 space-y-1 flex-1">
                {(p.features || []).slice(0, 4).map((f: string, i: number) => <li key={i}>• {f}</li>)}
              </ul>
              <button
                onClick={() => subscribe.mutate(p.id)}
                disabled={subscribe.isPending || sub?.plan?.id === p.id}
                className="mt-4 px-3 py-2 rounded-lg bg-teal-500/90 text-black text-sm font-bold disabled:opacity-40"
              >
                {sub?.plan?.id === p.id ? "الحالية" : "اختيار"}
              </button>
            </div>
          ))}
        </div>
        {payments.length > 0 && (
          <div className="rounded-2xl border border-white/10 p-4">
            <h2 className="font-bold mb-3">سجل المدفوعات</h2>
            {payments.map((pay: any) => (
              <div key={pay.id} className="text-sm py-2 border-b border-white/5 flex justify-between">
                <span>{pay.paymentNumber}</span>
                <span className="text-slate-400">{pay.status} · {pay.amount} {pay.currency}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </CustomerShell>
  );
}

export function CustomerNotificationsPage() {
  const { data: items = [], isLoading } = useQuery({ queryKey: ["saas-notifs"], queryFn: () => saasApi.notifications() });
  const readAll = useMutation({ mutationFn: saasApi.markAllNotifsRead });

  return (
    <CustomerShell>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-bold">الإشعارات</h1>
          <button onClick={() => readAll.mutate()} className="text-xs text-teal-300">تعليم الكل كمقروء</button>
        </div>
        {isLoading && <Loader2 className="w-5 h-5 animate-spin" />}
        {items.map((n: any) => (
          <div key={n.id} className={`rounded-xl border px-4 py-3 ${n.isRead ? "border-white/5 opacity-60" : "border-teal-500/30 bg-teal-500/5"}`}>
            <p className="text-sm font-semibold">{n.title}</p>
            <p className="text-xs text-slate-400 mt-1">{n.body}</p>
          </div>
        ))}
      </div>
    </CustomerShell>
  );
}
