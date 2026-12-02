import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { AdminShell } from "@/components/saas-shell";
import { saasApi } from "@/lib/saas-api";
import { useLocale } from "@/lib/i18n";
import { Loader2 } from "lucide-react";

export function AdminOverviewPage() {
  const { t } = useLocale();
  const { data, isLoading } = useQuery({ queryKey: ["admin-overview"], queryFn: saasApi.adminOverview, refetchInterval: 20000 });
  const cards = [
    [t("admin.users"), data?.totalUsers],
    [t("admin.spaces"), data?.totalTenants],
    [t("admin.new7d"), data?.newUsers7d],
    [t("admin.activeSubs"), data?.activeSubscriptions],
    [t("admin.expired"), data?.expiredSubscriptions],
    [t("admin.pendingPayments"), data?.pendingPayments],
    [t("admin.revenue"), data?.revenue],
    [t("admin.waSessions"), data?.activeWhatsAppSessions],
  ];

  return (
    <AdminShell>
      <h1 className="text-2xl font-bold mb-6">{t("admin.overview")}</h1>
      {isLoading ? <Loader2 className="animate-spin" /> : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cards.map(([label, val]) => (
            <div key={String(label)} className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
              <p className="text-xs text-slate-500">{label}</p>
              <p className="text-2xl font-bold mt-2">{val ?? "—"}</p>
            </div>
          ))}
        </div>
      )}
      <p className="text-sm text-slate-500 mt-6">{t("admin.systemStatus")}: {data?.systemStatus || "—"}</p>
    </AdminShell>
  );
}

export function AdminCustomersPage() {
  const [search, setSearch] = useState("");
  const qc = useQueryClient();
  const { data = [], isLoading } = useQuery({
    queryKey: ["admin-customers", search],
    queryFn: () => saasApi.adminCustomers(search || undefined),
  });
  const patch = useMutation({
    mutationFn: ({ id, body }: { id: number; body: object }) => saasApi.patchCustomer(id, body),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-customers"] }),
  });

  return (
    <AdminShell>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
        <h1 className="text-2xl font-bold">العملاء</h1>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="بحث..." className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm" />
      </div>
      {isLoading ? <Loader2 className="animate-spin" /> : (
        <div className="overflow-x-auto rounded-2xl border border-white/10">
          <table className="w-full text-sm">
            <thead className="bg-white/5 text-slate-400">
              <tr>
                <th className="text-right p-3">المستخدم</th>
                <th className="text-right p-3">البريد</th>
                <th className="text-right p-3">الخطة</th>
                <th className="text-right p-3">الاشتراك</th>
                <th className="text-right p-3">الحالة</th>
                <th className="text-right p-3">إجراء</th>
              </tr>
            </thead>
            <tbody>
              {data.map((u: any) => (
                <tr key={u.id} className="border-t border-white/5">
                  <td className="p-3">{u.displayName}<div className="text-xs text-slate-500">@{u.username}</div></td>
                  <td className="p-3">{u.email || "—"}</td>
                  <td className="p-3">{u.planName || "—"}</td>
                  <td className="p-3">{u.subscriptionStatus || "—"}</td>
                  <td className="p-3">{u.isActive ? "نشط" : "موقوف"}</td>
                  <td className="p-3">
                    <button
                      onClick={() => patch.mutate({ id: u.id, body: { isActive: !u.isActive, tenantStatus: u.isActive ? "suspended" : "active" } })}
                      className="text-xs text-amber-300 hover:underline"
                    >
                      {u.isActive ? "إيقاف" : "تفعيل"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </AdminShell>
  );
}

export function AdminPlansPage() {
  const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["admin-plans"], queryFn: saasApi.adminPlans });
  const [form, setForm] = useState({ name: "", price: "0", description: "" });
  const create = useMutation({
    mutationFn: () => saasApi.createPlan({ name: form.name, price: form.price, description: form.description }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-plans"] });
      setForm({ name: "", price: "0", description: "" });
    },
  });
  const toggle = useMutation({
    mutationFn: ({ id, isActive }: { id: number; isActive: boolean }) => saasApi.updatePlan(id, { isActive }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-plans"] }),
  });
  const remove = useMutation({
    mutationFn: (id: number) => saasApi.deletePlan(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-plans"] }),
  });

  return (
    <AdminShell>
      <h1 className="text-2xl font-bold mb-5">الخطط</h1>
      <div className="rounded-2xl border border-white/10 p-4 mb-6 grid md:grid-cols-4 gap-2">
        <input placeholder="اسم الخطة" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm" />
        <input placeholder="السعر" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm" />
        <input placeholder="الوصف" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm" />
        <button onClick={() => create.mutate()} disabled={!form.name || create.isPending} className="rounded-xl bg-teal-500 text-[#07111f] text-sm font-bold">إضافة</button>
      </div>
      <div className="space-y-2">
        {data.map((p: any) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border border-white/10 rounded-xl px-4 py-3">
            <div>
              <p className="font-semibold">{p.name} <span className="text-slate-500 text-xs">/{p.slug}</span></p>
              <p className="text-xs text-slate-400">{p.price} {p.currency} · {p.isActive ? "مفعّلة" : "معطّلة"}</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => toggle.mutate({ id: p.id, isActive: !p.isActive })} className="text-xs text-amber-300">تبديل</button>
              <button onClick={() => remove.mutate(p.id)} className="text-xs text-red-400">حذف</button>
            </div>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}

export function AdminSubscriptionsPage() {
  const [status, setStatus] = useState("");
  const { data = [] } = useQuery({
    queryKey: ["admin-subs", status],
    queryFn: () => saasApi.adminSubscriptions(status || undefined),
  });
  return (
    <AdminShell>
      <div className="flex items-center justify-between mb-5">
        <h1 className="text-2xl font-bold">الاشتراكات</h1>
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm">
          <option value="">الكل</option>
          <option value="active">active</option>
          <option value="pending">pending</option>
          <option value="expired">expired</option>
          <option value="cancelled">cancelled</option>
          <option value="suspended">suspended</option>
        </select>
      </div>
      <div className="space-y-2">
        {data.map((s: any) => (
          <div key={s.id} className="border border-white/10 rounded-xl px-4 py-3 text-sm flex justify-between gap-2">
            <span>#{s.id} · tenant {s.tenantId} · plan {s.planId}</span>
            <span className="text-teal-300">{s.status}</span>
            <span className="text-slate-500">{s.endDate ? new Date(s.endDate).toLocaleDateString("ar") : "—"}</span>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}

export function AdminPaymentsPage() {
  const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["admin-payments"], queryFn: () => saasApi.adminPayments() });
  const mark = useMutation({
    mutationFn: ({ id, status }: { id: number; status: string }) => saasApi.paymentStatus(id, status),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-payments"] }),
  });
  return (
    <AdminShell>
      <h1 className="text-2xl font-bold mb-5">المدفوعات</h1>
      <div className="space-y-2">
        {data.map((p: any) => (
          <div key={p.id} className="border border-white/10 rounded-xl px-4 py-3 text-sm flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-semibold">{p.paymentNumber}</p>
              <p className="text-xs text-slate-500">{p.amount} {p.currency} · {p.provider} · tenant {p.tenantId}</p>
            </div>
            <span className="text-amber-300">{p.status}</span>
            {p.status === "pending" && (
              <div className="flex gap-2">
                <button onClick={() => mark.mutate({ id: p.id, status: "paid" })} className="text-xs text-teal-300">تأكيد دفع</button>
                <button onClick={() => mark.mutate({ id: p.id, status: "failed" })} className="text-xs text-red-400">فشل</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </AdminShell>
  );
}

export function AdminAnnouncementsPage() {
  const qc = useQueryClient();
  const { data = [] } = useQuery({ queryKey: ["admin-ann"], queryFn: saasApi.adminAnnouncements });
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const create = useMutation({
    mutationFn: () => saasApi.createAnnouncement({ title, body, type: "announcement" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["admin-ann"] });
      setTitle("");
      setBody("");
    },
  });
  const remove = useMutation({
    mutationFn: (id: number) => saasApi.deleteAnnouncement(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-ann"] }),
  });

  return (
    <AdminShell>
      <h1 className="text-2xl font-bold mb-5">التحديثات والإعلانات</h1>
      <div className="rounded-2xl border border-white/10 p-4 mb-6 space-y-2">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="العنوان" className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm" />
        <textarea value={body} onChange={(e) => setBody(e.target.value)} placeholder="النص" className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm" rows={3} />
        <button onClick={() => create.mutate()} disabled={!title || !body} className="px-4 py-2 rounded-xl bg-teal-500 text-[#07111f] text-sm font-bold">نشر</button>
      </div>
      <div className="space-y-2">
        {data.map((a: any) => (
          <div key={a.id} className="border border-white/10 rounded-xl px-4 py-3 flex justify-between gap-2">
            <div>
              <p className="font-semibold text-sm">{a.title}</p>
              <p className="text-xs text-slate-400">{a.body}</p>
            </div>
            <button onClick={() => remove.mutate(a.id)} className="text-xs text-red-400">حذف</button>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}

export function AdminActivityPage() {
  const { data = [] } = useQuery({ queryKey: ["admin-activity"], queryFn: () => saasApi.adminActivity() });
  return (
    <AdminShell>
      <h1 className="text-2xl font-bold mb-5">سجلات النشاط</h1>
      <div className="space-y-2 max-h-[70vh] overflow-y-auto">
        {data.map((a: any) => (
          <div key={a.id} className="border border-white/5 rounded-lg px-3 py-2 text-xs">
            <span className="text-teal-300">{a.category}</span> · {a.action}
            {a.details && <span className="text-slate-500"> — {a.details}</span>}
            <span className="text-slate-600 float-left">{a.createdAt ? new Date(a.createdAt).toLocaleString("ar") : ""}</span>
          </div>
        ))}
      </div>
    </AdminShell>
  );
}

export function AdminSettingsPage() {
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ["admin-settings"], queryFn: saasApi.adminSettings });
  const [form, setForm] = useState<Record<string, string>>({});
  const merged = { ...(data || {}), ...form };
  const save = useMutation({
    mutationFn: () => saasApi.saveSettings(merged),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin-settings"] }),
  });

  const fields = ["site_name", "site_tagline", "contact_email", "registration_enabled", "maintenance_mode", "default_plan_slug"];

  return (
    <AdminShell>
      <h1 className="text-2xl font-bold mb-5">إعدادات النظام</h1>
      <div className="max-w-lg space-y-3">
        {fields.map((key) => (
          <div key={key}>
            <label className="text-xs text-slate-500">{key}</label>
            <input
              value={merged[key] || ""}
              onChange={(e) => setForm({ ...form, [key]: e.target.value })}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-sm mt-1"
            />
          </div>
        ))}
        <button onClick={() => save.mutate()} className="px-4 py-2 rounded-xl bg-teal-500 text-[#07111f] text-sm font-bold">
          حفظ
        </button>
        {save.isSuccess && <p className="text-xs text-teal-300">تم الحفظ</p>}
      </div>
    </AdminShell>
  );
}
