import { Link } from "wouter";

function Page({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-[#07111f] text-white px-6 py-10" dir="rtl">
      <Link href="/"><a className="text-teal-300 font-bold">NexusFlow</a></Link>
      <h1 className="text-3xl font-bold mt-8 mb-4">{title}</h1>
      <div className="prose prose-invert max-w-2xl text-slate-300 text-sm leading-relaxed space-y-3">{children}</div>
    </div>
  );
}

export function TermsPage() {
  return (
    <Page title="شروط الاستخدام">
      <p>باستخدامك لمنصة NexusFlow فإنك توافق على الالتزام بالقوانين المحلية وسياسات واتساب وعدم إساءة استخدام الأتمتة أو الإرسال العشوائي.</p>
      <p>يحق لإدارة المنصة إيقاف أي حساب يخالف الشروط أو يتجاوز حدود الاستخدام بسوء نية.</p>
    </Page>
  );
}

export function PrivacyPage() {
  return (
    <Page title="سياسة الخصوصية">
      <p>نحتفظ ببيانات حسابك ورسائل واتساب المرتبطة بمساحتك لتشغيل الخدمة. لا نبيع بياناتك لأطراف ثالثة.</p>
      <p>يمكنك طلب حذف الحساب عبر التواصل مع الدعم.</p>
    </Page>
  );
}

export function ContactPage() {
  return (
    <Page title="تواصل معنا">
      <p>راسلنا عبر البريد الظاهر في إعدادات الموقع أو من داخل لوحة التحكم بعد تسجيل الدخول.</p>
      <Link href="/register"><a className="text-teal-300 underline">إنشاء حساب</a></Link>
    </Page>
  );
}
