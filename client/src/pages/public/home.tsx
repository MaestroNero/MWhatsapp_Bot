import { Link } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { saasApi } from "@/lib/saas-api";
import { LanguageToggle, useLocale } from "@/lib/i18n";
import { motion } from "framer-motion";
import { ArrowRight, Check, MessageCircle, Zap, Shield, Bot } from "lucide-react";

export default function PublicHomePage() {
  const { t, dir, locale } = useLocale();
  const { data: settings } = useQuery({ queryKey: ["public-settings"], queryFn: saasApi.publicSettings });
  const { data: plans = [] } = useQuery({ queryKey: ["public-plans"], queryFn: saasApi.publicPlans });
  const site = settings?.site_name || "NexusFlow";
  const tagline = locale === "en"
    ? (settings?.site_tagline_en || t("home.taglineFallback"))
    : (settings?.site_tagline || t("home.taglineFallback"));

  const features = locale === "ar" ? [
    { icon: MessageCircle, title: "واتساب حقيقي", d: "اتصال عبر WhatsApp Web مع جلسات معزولة لكل عميل." },
    { icon: Bot, title: "أتمتة ذكية", d: "قواعد، عمليات تفاعلية، وموافقة من تيليجرام." },
    { icon: Zap, title: "لوحة لحظية", d: "محادثات، بث، جدولة، وتحليلات في مكان واحد." },
    { icon: Shield, title: "عزل وأمان", d: "كل مساحة محمية باشتراك وحدود استخدام وصلاحيات." },
  ] : [
    { icon: MessageCircle, title: "Real WhatsApp", d: "Connect through WhatsApp Web with an isolated session per tenant." },
    { icon: Bot, title: "Smart automation", d: "Keyword rules, interactive workflows, and Telegram approvals." },
    { icon: Zap, title: "Live console", d: "Inbox, broadcasts, scheduling, and analytics in one place." },
    { icon: Shield, title: "Isolation & security", d: "Every workspace is gated by subscription limits and roles." },
  ];

  const faqs = locale === "ar" ? [
    ["هل أحتاج رقم واتساب منفصل؟", "نعم — كل مساحة عميل تربط جلسة واتساب خاصة بها."],
    ["كيف أدفع؟", "حالياً تأكيد يدوي من الإدارة بعد طلب الاشتراك. بوابات الدفع جاهزة كطبقة مجردة."],
    ["هل أقدر أوقف التسجيل؟", "نعم من إعدادات النظام في لوحة Super Admin."],
  ] : [
    ["Do I need a separate WhatsApp number?", "Yes — each customer workspace connects its own WhatsApp session."],
    ["How do payments work?", "Subscription requests are confirmed by an admin for now. Payment gateways are ready as an abstract layer."],
    ["Can I disable registration?", "Yes, from system settings in the Super Admin console."],
  ];

  return (
    <div className="min-h-screen bg-[#07111f] text-white" dir={dir} style={{ fontFamily: locale === "ar" ? "'IBM Plex Sans Arabic', 'Segoe UI', sans-serif" : "'Segoe UI', system-ui, sans-serif" }}>
      {locale === "ar" && <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Arabic:wght@400;600;700&display=swap" rel="stylesheet" />}

      <header className="relative z-10 flex items-center justify-between px-6 md:px-12 py-5">
        <div className="text-2xl font-bold tracking-tight text-teal-300">{site}</div>
        <nav className="hidden md:flex items-center gap-6 text-sm text-slate-300">
          <a href="#features" className="hover:text-white">{t("home.features")}</a>
          <a href="#pricing" className="hover:text-white">{t("home.pricing")}</a>
          <a href="#faq" className="hover:text-white">{t("home.faq")}</a>
          <Link href="/login"><a className="hover:text-white">{t("home.login")}</a></Link>
          <LanguageToggle />
          <Link href="/register"><a className="px-4 py-2 rounded-xl bg-teal-500 hover:bg-teal-400 text-[#07111f] font-semibold">{t("home.start")}</a></Link>
        </nav>
        <div className="flex items-center gap-2 md:hidden">
          <LanguageToggle />
          <Link href="/register"><a className="px-3 py-1.5 rounded-lg bg-teal-500 text-[#07111f] text-sm font-semibold">{t("home.start")}</a></Link>
        </div>
      </header>

      <section className="relative min-h-[85vh] flex items-center overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_20%_20%,rgba(20,184,166,0.22),transparent_50%),radial-gradient(ellipse_at_80%_60%,rgba(14,116,144,0.25),transparent_45%),linear-gradient(180deg,#07111f_0%,#0a1628_100%)]" />
        <div className="absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg width='60' height='60' viewBox='0 0 60 60' xmlns='http://www.w3.org/2000/svg'%3E%3Cg fill='none' fill-rule='evenodd'%3E%3Cg fill='%23ffffff' fill-opacity='1'%3E%3Cpath d='M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z'/%3E%3C/g%3E%3C/g%3E%3C/svg%3E\")" }} />
        <div className="relative z-10 px-6 md:px-12 max-w-4xl">
          <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="text-5xl md:text-7xl font-bold text-teal-300 tracking-tight mb-6">
            {site}
          </motion.p>
          <motion.h1 initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="text-2xl md:text-4xl font-semibold text-white/95 leading-snug max-w-2xl">
            {tagline}
          </motion.h1>
          <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="mt-5 text-slate-300 text-lg max-w-xl">
            {t("home.support")}
          </motion.p>
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} className="mt-8 flex flex-wrap gap-3">
            <Link href="/register">
              <a className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-teal-400 text-[#07111f] font-bold hover:bg-teal-300 transition-colors">
                {t("home.register")} <ArrowRight className="w-4 h-4" />
              </a>
            </Link>
            <a href="#pricing" className="inline-flex items-center px-6 py-3 rounded-2xl border border-white/20 text-white hover:bg-white/5">
              {t("home.seePricing")}
            </a>
          </motion.div>
        </div>
      </section>

      <section id="features" className="px-6 md:px-12 py-20 border-t border-white/5">
        <h2 className="text-3xl font-bold mb-3">{t("home.why", { site })}</h2>
        <p className="text-slate-400 mb-10 max-w-xl">{t("home.whySub")}</p>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-6">
          {features.map((f, i) => (
            <motion.div key={f.title} initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }} transition={{ delay: i * 0.08 }} className="p-5 rounded-2xl bg-white/[0.03] border border-white/10">
              <f.icon className="w-8 h-8 text-teal-400 mb-3" />
              <h3 className="font-bold text-lg mb-2">{f.title}</h3>
              <p className="text-sm text-slate-400 leading-relaxed">{f.d}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section id="pricing" className="px-6 md:px-12 py-20 bg-gradient-to-b from-transparent to-teal-950/20">
        <h2 className="text-3xl font-bold mb-3">{locale === "ar" ? "الأسعار" : "Pricing"}</h2>
        <p className="text-slate-400 mb-10">{locale === "ar" ? "تُجلب مباشرة من قاعدة البيانات — قابلة للتعديل من لوحة الأدمن." : "Loaded from the database — editable from the admin console."}</p>
        <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-5">
          {plans.map((p: any) => (
            <div key={p.id} className="rounded-2xl border border-white/10 bg-[#0c1a2e] p-6 flex flex-col">
              <h3 className="text-xl font-bold">{p.name}</h3>
              <p className="text-sm text-slate-400 mt-1 min-h-[40px]">{p.description}</p>
              <p className="mt-4 text-3xl font-bold text-teal-300">
                {Number(p.price) === 0 ? (locale === "ar" ? "مجاناً" : "Free") : `${p.price} ${p.currency}`}
                {Number(p.price) > 0 && <span className="text-sm text-slate-500 font-normal"> / {p.durationDays} {locale === "ar" ? "يوم" : "days"}</span>}
              </p>
              <ul className="mt-5 space-y-2 flex-1">
                {(p.features || []).map((f: string) => (
                  <li key={f} className="flex items-start gap-2 text-sm text-slate-300">
                    <Check className="w-4 h-4 text-teal-400 mt-0.5 shrink-0" /> {f}
                  </li>
                ))}
              </ul>
              <Link href="/register">
                <a className="mt-6 block text-center py-2.5 rounded-xl bg-teal-500/90 hover:bg-teal-400 text-[#07111f] font-semibold text-sm">
                  {locale === "ar" ? `ابدأ مع ${p.name}` : `Start with ${p.name}`}
                </a>
              </Link>
            </div>
          ))}
        </div>
      </section>

      <section id="faq" className="px-6 md:px-12 py-20">
        <h2 className="text-3xl font-bold mb-8">{locale === "ar" ? "أسئلة شائعة" : "FAQ"}</h2>
        <div className="max-w-2xl space-y-4">
          {faqs.map(([q, a]) => (
            <div key={q} className="border-b border-white/10 pb-4">
              <h3 className="font-semibold mb-1">{q}</h3>
              <p className="text-sm text-slate-400">{a}</p>
            </div>
          ))}
        </div>
      </section>

      <footer className="px-6 md:px-12 py-10 border-t border-white/10 text-sm text-slate-500 flex flex-wrap gap-4 justify-between">
        <span>© {new Date().getFullYear()} {site}</span>
        <div className="flex gap-4">
          <Link href="/terms"><a className="hover:text-white">{locale === "ar" ? "الشروط" : "Terms"}</a></Link>
          <Link href="/privacy"><a className="hover:text-white">{locale === "ar" ? "الخصوصية" : "Privacy"}</a></Link>
          <Link href="/contact"><a className="hover:text-white">{locale === "ar" ? "تواصل" : "Contact"}</a></Link>
          <Link href="/login"><a className="hover:text-white">{t("home.login")}</a></Link>
        </div>
      </footer>
    </div>
  );
}
