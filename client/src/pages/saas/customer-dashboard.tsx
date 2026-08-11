import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CustomerShell } from "@/components/saas-shell";
import { saasApi } from "@/lib/saas-api";
import { Link } from "wouter";
import { Loader2, Smartphone, CreditCard, Bell, ArrowUpRight } from "lucide-react";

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

  return (
    <CustomerShell>
      {isLoading ? (
        <div className="flex justify-center py-20"><Loader2 className="w-6 h-6 animate-spin text-teal-400" /></div>
      ) : (
        <div className="space-y-6">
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
              {data?.subscription?.endDate && (
                <p className="text-xs text-slate-500 mt-1">ينتهي: {new Date(data.subscription.endDate).toLocaleDateString("ar")}</p>
              )}
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <p className="text-xs text-slate-500">إشعارات غير مقروءة</p>
              <p className="text-xl font-bold mt-1">{data?.unreadNotifications ?? 0}</p>
              <Link href="/dashboard/notifications"><a className="text-xs text-teal-300 mt-2 inline-flex items-center gap-1">عرض <ArrowUpRight className="w-3 h-3" /></a></Link>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <p className="text-xs text-slate-500">حالة المساحة</p>
              <p className="text-xl font-bold mt-1">{data?.tenant?.status || "active"}</p>
              <Link href="/dashboard/whatsapp"><a className="text-xs text-teal-300 mt-2 inline-flex items-center gap-1"><Smartphone className="w-3 h-3" /> ربط واتساب</a></Link>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-4">
            <h2 className="font-bold">الاستخدام — {data?.period}</h2>
            <UsageBar label="الرسائل" used={data?.usage?.messages || 0} limit={data?.limits?.messagesPerMonth || 0} />
            <UsageBar label="طلبات API" used={data?.usage?.api_requests || 0} limit={data?.limits?.apiRequests || 0} />
            <UsageBar label="جهات الاتصال" used={data?.usage?.contacts || 0} limit={data?.limits?.contacts || 0} />
            <UsageBar label="العمليات" used={data?.usage?.workflows || 0} limit={data?.limits?.workflows || 0} />
          </div>

          {data?.announcements?.length > 0 && (
            <div className="rounded-2xl border border-teal-500/20 bg-teal-500/5 p-5">
              <h2 className="font-bold mb-3">إعلانات المنصة</h2>
              <div className="space-y-3">
                {data.announcements.map((a: any) => (
                  <div key={a.id}>
                    <p className="text-sm font-semibold text-teal-200">{a.title}</p>
                    <p className="text-xs text-slate-400 mt-0.5">{a.body}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <Link href="/conversations"><a className="px-4 py-2 rounded-xl bg-teal-500 text-[#07111f] text-sm font-bold">فتح المحادثات</a></Link>
            <Link href="/dashboard/billing"><a className="px-4 py-2 rounded-xl border border-white/15 text-sm flex items-center gap-1"><CreditCard className="w-4 h-4" /> ترقية الخطة</a></Link>
            <Link href="/dashboard/notifications"><a className="px-4 py-2 rounded-xl border border-white/15 text-sm flex items-center gap-1"><Bell className="w-4 h-4" /> الإشعارات</a></Link>
          </div>
        </div>
      )}
    </CustomerShell>
  );
}

export function CustomerWhatsAppPage() {
  const { data: status, refetch, isLoading } = useQuery({ queryKey: ["saas-wa"], queryFn: saasApi.waStatus, refetchInterval: 5000 });
  const connect = useMutation({
    mutationFn: saasApi.waConnect,
    onSuccess: () => refetch(),
  });

  return (
    <CustomerShell>
      <div className="max-w-xl space-y-5">
        <h1 className="text-2xl font-bold">واتساب</h1>
        <p className="text-sm text-slate-400">جلسة معزولة لمساحتك — يعتمد على محرك واتساب الحالي في النظام.</p>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5 space-y-3">
          {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : (
            <>
              <p className="text-sm">الحالة: <span className="text-teal-300">{status?.connectionState || "—"}</span></p>
              <p className="text-sm">جاهز: {status?.isReady ? "✅" : "❌"}</p>
              {status?.phoneNumber && <p className="text-sm">الرقم: {status.phoneNumber}</p>}
              {status?.qrCode && (
                <div className="bg-white p-3 rounded-xl inline-block">
                  <img src={status.qrCode} alt="QR" className="w-56 h-56" />
                </div>
              )}
            </>
          )}
          <button
            onClick={() => connect.mutate()}
            disabled={connect.isPending}
            className="px-4 py-2 rounded-xl bg-teal-500 text-[#07111f] text-sm font-bold disabled:opacity-50"
          >
            {connect.isPending ? "جاري..." : "اتصال / تحديث QR"}
          </button>
          {connect.isError && <p className="text-sm text-red-400">{(connect.error as Error).message}</p>}
          <p className="text-xs text-slate-500">للمحادثات المتقدمة بعد الاتصال استخدم صفحة المحادثات في النظام.</p>
          <Link href="/whatsapp"><a className="text-xs text-teal-300 underline">فتح واجهة واتساب الكاملة</a></Link>
        </div>
      </div>
    </CustomerShell>
  );
}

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
              <button
                onClick={() => subscribe.mutate(p.id)}
                disabled={subscribe.isPending || sub?.plan?.id === p.id}
                className="mt-4 py-2 rounded-xl bg-teal-500/90 text-[#07111f] text-xs font-bold disabled:opacity-40"
              >
                {sub?.plan?.id === p.id ? "الحالية" : "اختيار"}
              </button>
            </div>
          ))}
        </div>
        {subscribe.isError && <p className="text-sm text-red-400">{(subscribe.error as Error).message}</p>}
        {subscribe.isSuccess && <p className="text-sm text-teal-300">تم تحديث طلب الاشتراك</p>}

        <div>
          <h2 className="font-bold mb-3">المدفوعات</h2>
          <div className="space-y-2">
            {payments.length === 0 && <p className="text-sm text-slate-500">لا توجد مدفوعات بعد</p>}
            {payments.map((p: any) => (
              <div key={p.id} className="flex justify-between text-sm border border-white/10 rounded-xl px-4 py-3">
                <span>{p.paymentNumber}</span>
                <span>{p.amount} {p.currency}</span>
                <span className="text-slate-400">{p.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </CustomerShell>
  );
}

export function CustomerNotificationsPage() {
  const qc = useQueryClient();
  const { data: items = [], isLoading } = useQuery({ queryKey: ["saas-notif"], queryFn: () => saasApi.notifications() });
  const readAll = useMutation({
    mutationFn: saasApi.markAllNotifsRead,
    onSuccess: () => qc.invalidateQueries({ queryKey: ["saas-notif"] }),
  });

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
