import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Layout } from "@/components/layout";
import { Button } from "@/components/ui/button";
import { apiRequest } from "@/lib/queryClient";
import { FlaskConical, CheckCircle2 } from "lucide-react";
export default function Simulator() {
  const [content, setContent] = useState("");
  const [platform, setPlatform] = useState("whatsapp");
  const [isGroup, setIsGroup] = useState(false);
  const test = useMutation({ mutationFn: async () => (await apiRequest("POST", "/api/rules/test", { content, platform, isGroup })).json() });
  return <Layout><div className="max-w-4xl mx-auto space-y-6"><header><p className="text-sm text-muted-foreground">الأتمتة / اختبار الردود</p><h1 className="text-2xl font-bold mt-2">اختبر القاعدة قبل اعتمادها</h1><p className="text-sm text-muted-foreground mt-2">معاينة مطابقة القواعد والحماية دون إرسال رسالة أو تغيير عدادات الاستخدام. توليد رد الذكاء الاصطناعي وتدفقات المحادثة ليسا جزءًا من هذه المعاينة.</p></header>
    <form onSubmit={e => { e.preventDefault(); if (!test.isPending) test.mutate(); }} className="rounded-2xl border bg-card p-6 space-y-4">
      <div className="flex flex-wrap gap-4"><label className="text-sm">المنصة<select className="block mt-2 border rounded-xl p-2 bg-background" value={platform} onChange={e => setPlatform(e.target.value)}><option value="whatsapp">واتساب</option><option value="telegram">تليجرام</option></select></label><label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={isGroup} onChange={e => setIsGroup(e.target.checked)} />رسالة من مجموعة</label></div>
      <label className="block text-sm">الرسالة التجريبية<textarea required maxLength={5000} className="mt-2 w-full min-h-36 rounded-xl border bg-background p-4" placeholder="اكتب رسالة مثل: كم سعر الخدمة؟" value={content} onChange={e => setContent(e.target.value)} /></label>
      <Button disabled={test.isPending || !content.trim()} type="submit"><FlaskConical />{test.isPending ? "جارٍ الاختبار…" : "اختبار الرسالة"}</Button>
      {test.isError && <p role="alert" className="text-destructive text-sm">{test.error.message}</p>}
    </form>
    {test.data && <section aria-live="polite" className="rounded-2xl border bg-card p-6 space-y-4"><h2 className="font-semibold flex gap-2 items-center"><CheckCircle2 className="text-primary" />نتيجة المعاينة</h2><p className="text-sm leading-7">{test.data.explanation}</p>
      {test.data.keywordMatch?.response && <div className="rounded-xl bg-primary/5 border border-primary/15 p-4"><p className="text-xs text-muted-foreground mb-2">الرد المقترح</p><p className="whitespace-pre-wrap">{test.data.keywordMatch.response}</p></div>}
      {test.data.keywordMatch?.rule && <dl className="grid grid-cols-2 gap-4 text-sm"><div><dt className="text-muted-foreground">الأولوية</dt><dd>{test.data.keywordMatch.rule.priority}</dd></div><div><dt className="text-muted-foreground">الإجراء</dt><dd>{test.data.keywordMatch.action}</dd></div></dl>}
    </section>}
  </div></Layout>;
}
