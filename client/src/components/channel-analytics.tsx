import { useQuery } from "@tanstack/react-query";
import { channelInfo } from "@shared/channels";
import { ChannelMark } from "./channel-mark";

interface ChannelAnalytics {
  days: string[];
  channels: { platform: string; inbound: number; conversations: number; botReplies: number; manualReplies: number; handoffs: number; blocked: number; failed: number; automationRate: number }[];
  series: Record<string, number[]>;
  methods: { method: string; count: number }[];
}

const METHOD_LABEL: Record<string, string> = {
  keyword: "قواعد الرد", template: "قوالب", ai: "ذكاء اصطناعي", ai_fallback: "رد احتياطي", welcome: "ترحيب",
  workflow: "تدفقات المحادثة", no_match: "بلا قاعدة مطابقة", none: "غير مصنفة", human_handoff: "مع موظف",
  blocked_word: "كلمة محظورة", contact_blocked: "جهة محظورة", ignore: "تجاهل", notify_admin: "تنبيه المشرف", escalate: "تصعيد",
  sync: "مزامنة", history: "سجل سابق", bot_disabled: "البوت متوقف", groups_disabled: "المجموعات متوقفة", private_disabled: "الخاص متوقف",
  old_message: "رسالة قديمة", existing_contact: "عميل سابق", group_not_allowed: "مجموعة غير مسموحة", from_me: "منك",
};

const fmt = (n: number) => n.toLocaleString("ar");

/** Per-channel performance: volume, automation and the reasons behind each reply. */
export function ChannelAnalyticsSection({ days }: { days: number }) {
  const q = useQuery<ChannelAnalytics>({ queryKey: [`/api/inbox/analytics?days=${days}`], refetchInterval: 60000 });
  const data = q.data;
  const totalMethods = data?.methods.reduce((s, m) => s + m.count, 0) ?? 0;

  return <section aria-labelledby="by-channel" className="space-y-4">
    <h2 id="by-channel" className="text-base">حسب القناة</h2>
    {q.isLoading ? <p className="text-sm text-muted-foreground">جارٍ التحميل…</p>
      : q.isError ? <p className="text-sm text-destructive">تعذر تحميل تحليلات القنوات.</p>
      : !data?.channels.length ? <p className="rounded-2xl border border-dashed p-6 text-center text-sm text-muted-foreground">لا رسائل واردة في هذه الفترة.</p>
      : <div className="grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
        <div className="overflow-x-auto rounded-2xl border bg-card">
          <table className="w-full min-w-[620px] text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr className="border-b">
                <th className="px-4 py-3 text-right font-medium">القناة</th>
                <th className="px-3 py-3 text-right font-medium">واردة</th>
                <th className="px-3 py-3 text-right font-medium">محادثات</th>
                <th className="px-3 py-3 text-right font-medium">رد آلي</th>
                <th className="px-3 py-3 text-right font-medium">رد الفريق</th>
                <th className="px-3 py-3 text-right font-medium">فشل/حظر</th>
                <th className="px-4 py-3 text-right font-medium">الحركة اليومية</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {data.channels.map(c => {
                const info = channelInfo(c.platform);
                return <tr key={c.platform}>
                  <td className="px-4 py-3"><span className="flex items-center gap-2.5"><ChannelMark platform={c.platform} size={24} />{info.label}</span></td>
                  <td className="num px-3 py-3 font-semibold">{fmt(c.inbound)}</td>
                  <td className="num px-3 py-3">{fmt(c.conversations)}</td>
                  <td className="px-3 py-3">
                    <span className="num">{Math.round(c.automationRate * 100)}٪</span>
                    <span className="mt-1 block h-1.5 w-20 overflow-hidden rounded-full bg-muted">
                      <span className="block h-full rounded-full" style={{ width: `${Math.min(100, c.automationRate * 100)}%`, background: info.color }} />
                    </span>
                  </td>
                  <td className="num px-3 py-3">{fmt(c.manualReplies)}</td>
                  <td className="num px-3 py-3 text-muted-foreground">{fmt(c.failed)} / {fmt(c.blocked)}</td>
                  <td className="px-4 py-3"><Spark values={data.series[c.platform] ?? []} color={info.color} /></td>
                </tr>;
              })}
            </tbody>
          </table>
        </div>
        <div className="rounded-2xl border bg-card p-5">
          <h3 className="text-sm font-medium">كيف عولجت الرسائل الواردة</h3>
          <ul className="mt-4 space-y-2.5">
            {data.methods.slice(0, 8).map(m => {
              const share = totalMethods ? m.count / totalMethods : 0;
              return <li key={m.method}>
                <div className="flex justify-between text-sm"><span>{METHOD_LABEL[m.method] ?? m.method}</span><span className="num text-muted-foreground">{fmt(m.count)}</span></div>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-foreground/70" style={{ width: `${share * 100}%` }} /></span>
              </li>;
            })}
          </ul>
        </div>
      </div>}
  </section>;
}

function Spark({ values, color }: { values: number[]; color: string }) {
  if (!values.length) return <span className="text-xs text-muted-foreground">—</span>;
  const max = Math.max(1, ...values);
  const w = 120, h = 28, step = w / Math.max(1, values.length - 1);
  const points = values.map((v, i) => `${(i * step).toFixed(1)},${(h - (v / max) * (h - 2) - 1).toFixed(1)}`).join(" ");
  return <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="-scale-x-100" role="img" aria-label={`أعلى يوم: ${max}`}>
    <polyline points={points} fill="none" stroke={color} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
  </svg>;
}
