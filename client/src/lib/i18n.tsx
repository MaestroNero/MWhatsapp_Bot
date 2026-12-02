import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Locale = "en" | "ar";

type Dict = Record<string, string>;

const en: Dict = {
  "brand.tagline": "Unified Conversation Center",
  "nav.workspace": "Workspace",
  "nav.home": "Home",
  "nav.inbox": "Inbox",
  "nav.whatsappChats": "WhatsApp chats",
  "nav.contacts": "Contacts",
  "nav.automation": "Automation",
  "nav.rules": "Reply rules",
  "nav.templates": "Templates",
  "nav.workflows": "Workflows",
  "nav.ai": "AI",
  "nav.simulator": "Reply tester",
  "nav.campaigns": "Campaigns & publishing",
  "nav.publishing": "Publishing",
  "nav.broadcast": "Broadcast",
  "nav.scheduled": "Scheduling",
  "nav.reports": "Reports",
  "nav.analytics": "Analytics",
  "nav.logs": "Activity log",
  "nav.settings": "Settings",
  "nav.channels": "Channels",
  "nav.whatsapp": "WhatsApp connection",
  "nav.telegram": "Telegram bot",
  "nav.botSettings": "Bot behavior",
  "nav.security": "Security",
  "nav.account": "Account & system",
  "nav.admin": "Platform admin",
  "nav.main": "Main menu",
  "nav.channelsStatus": "Channels",
  "nav.connectedOf": "{n} of {total} connected",
  "nav.connected": "Connected",
  "nav.disconnected": "Offline",
  "nav.logout": "Log out",
  "nav.skip": "Skip to content",
  "nav.openMenu": "Open menu",
  "nav.closeMenu": "Close menu",
  "nav.expand": "Expand sidebar",
  "nav.collapse": "Collapse sidebar",
  "role.customer": "Customer",
  "role.viewer": "Viewer",
  "role.moderator": "Moderator",
  "role.admin": "Admin",
  "role.super_admin": "Super admin",
  "admin.brand": "NexusFlow Admin",
  "admin.subtitle": "Platform management",
  "admin.overview": "Platform dashboard",
  "admin.customers": "Customers",
  "admin.plans": "Plans",
  "admin.subscriptions": "Subscriptions",
  "admin.payments": "Payments",
  "admin.announcements": "Updates",
  "admin.activity": "Logs",
  "admin.settings": "System settings",
  "admin.run": "Operations console",
  "admin.users": "Users",
  "admin.spaces": "Workspaces",
  "admin.new7d": "New (7 days)",
  "admin.activeSubs": "Active subscriptions",
  "admin.expired": "Expired",
  "admin.pendingPayments": "Pending payments",
  "admin.revenue": "Revenue",
  "admin.waSessions": "WhatsApp sessions",
  "admin.systemStatus": "System status",
  "customer.mine": "My workspace",
  "customer.overview": "Overview",
  "customer.whatsapp": "WhatsApp",
  "customer.onboarding": "Getting started",
  "customer.api": "API",
  "customer.team": "Team",
  "customer.conversations": "Conversations",
  "customer.billing": "Billing",
  "customer.notifications": "Notifications",
  "customer.bot": "Bot settings",
  "login.title": "Sign in",
  "login.subtitle": "Follow customer conversations across every channel.",
  "login.username": "Username",
  "login.password": "Password",
  "login.submit": "Sign in",
  "login.forgot": "Forgot password?",
  "login.register": "Create account",
  "login.error": "Incorrect username or password.",
  "login.hero": "WhatsApp, Telegram, Messenger, and Instagram in one inbox.",
  "login.heroSub": "The same reply rules, protection, and workflows run on every channel — your team answers from one place.",
  "home.features": "Features",
  "home.pricing": "Pricing",
  "home.faq": "FAQ",
  "home.login": "Sign in",
  "home.start": "Start free",
  "home.register": "Create account",
  "home.seePricing": "See pricing",
  "home.taglineFallback": "Multi-tenant WhatsApp automation platform",
  "home.support": "Connect your number, build replies and workflows, and manage customers from one dashboard — with flexible plans and clear limits.",
  "home.why": "Why {site}?",
  "home.whySub": "A ready WhatsApp engine plus a multi-tenant SaaS layer on top.",
  "loading": "Opening…",
  "lang.en": "EN",
  "lang.ar": "AR",
  "lang.switch": "Language",
};

const ar: Dict = {
  "brand.tagline": "مركز المحادثات الموحد",
  "nav.workspace": "مساحة العمل",
  "nav.home": "الرئيسية",
  "nav.inbox": "صندوق الوارد",
  "nav.whatsappChats": "محادثات واتساب",
  "nav.contacts": "جهات الاتصال",
  "nav.automation": "الأتمتة",
  "nav.rules": "قواعد الرد",
  "nav.templates": "قوالب الرسائل",
  "nav.workflows": "تدفقات المحادثة",
  "nav.ai": "الذكاء الاصطناعي",
  "nav.simulator": "اختبار الردود",
  "nav.campaigns": "الحملات والنشر",
  "nav.publishing": "النشر على المنصات",
  "nav.broadcast": "الإرسال الجماعي",
  "nav.scheduled": "الجدولة",
  "nav.reports": "التقارير",
  "nav.analytics": "التحليلات",
  "nav.logs": "سجل العمليات",
  "nav.settings": "الإعدادات",
  "nav.channels": "القنوات",
  "nav.whatsapp": "اتصال واتساب",
  "nav.telegram": "بوت تليجرام",
  "nav.botSettings": "سلوك البوت",
  "nav.security": "الحماية",
  "nav.account": "الحساب والنظام",
  "nav.admin": "إدارة المنصة",
  "nav.main": "القائمة الرئيسية",
  "nav.channelsStatus": "القنوات",
  "nav.connectedOf": "{n} من {total} متصلة",
  "nav.connected": "متصل",
  "nav.disconnected": "غير متصل",
  "nav.logout": "تسجيل الخروج",
  "nav.skip": "تجاوز القائمة إلى المحتوى",
  "nav.openMenu": "فتح القائمة",
  "nav.closeMenu": "إغلاق القائمة",
  "nav.expand": "توسيع القائمة",
  "nav.collapse": "طي القائمة",
  "role.customer": "عميل",
  "role.viewer": "مشاهد",
  "role.moderator": "مشرف",
  "role.admin": "مدير",
  "role.super_admin": "مدير أعلى",
  "admin.brand": "NexusFlow Admin",
  "admin.subtitle": "إدارة المنصة",
  "admin.overview": "لوحة المنصة",
  "admin.customers": "العملاء",
  "admin.plans": "الخطط",
  "admin.subscriptions": "الاشتراكات",
  "admin.payments": "المدفوعات",
  "admin.announcements": "التحديثات",
  "admin.activity": "السجلات",
  "admin.settings": "إعدادات النظام",
  "admin.run": "تشغيل النظام",
  "admin.users": "المستخدمون",
  "admin.spaces": "مساحات",
  "admin.new7d": "جدد (7 أيام)",
  "admin.activeSubs": "اشتراكات نشطة",
  "admin.expired": "منتهية",
  "admin.pendingPayments": "مدفوعات معلّقة",
  "admin.revenue": "إيرادات",
  "admin.waSessions": "جلسات واتساب",
  "admin.systemStatus": "حالة النظام",
  "customer.mine": "مساحتي",
  "customer.overview": "نظرة عامة",
  "customer.whatsapp": "واتساب",
  "customer.onboarding": "دليل البدء",
  "customer.api": "API",
  "customer.team": "الفريق",
  "customer.conversations": "المحادثات",
  "customer.billing": "الاشتراك والفوترة",
  "customer.notifications": "الإشعارات",
  "customer.bot": "إعدادات البوت",
  "login.title": "تسجيل الدخول",
  "login.subtitle": "ادخل لمتابعة محادثات عملائك من كل القنوات.",
  "login.username": "اسم المستخدم",
  "login.password": "كلمة المرور",
  "login.submit": "دخول",
  "login.forgot": "نسيت كلمة المرور؟",
  "login.register": "إنشاء حساب",
  "login.error": "اسم المستخدم أو كلمة المرور غير صحيحة.",
  "login.hero": "رسائل واتساب وتليجرام وماسنجر وإنستقرام في صندوق وارد واحد.",
  "login.heroSub": "نفس قواعد الرد والحماية والتدفقات تعمل على كل قناة، وفريقك يرد من مكان واحد.",
  "home.features": "الميزات",
  "home.pricing": "الأسعار",
  "home.faq": "الأسئلة",
  "home.login": "دخول",
  "home.start": "ابدأ مجاناً",
  "home.register": "إنشاء حساب",
  "home.seePricing": "شاهد الأسعار",
  "home.taglineFallback": "منصة أتمتة واتساب متعددة العملاء",
  "home.support": "اربط رقمك، ابنِ ردودك وعملياتك، وأدر عملاءك من لوحة واحدة — مع خطط مرنة وحدود واضحة.",
  "home.why": "لماذا {site}؟",
  "home.whySub": "محرك واتساب جاهز + طبقة SaaS متعددة العملاء فوقه مباشرة.",
  "loading": "جارٍ فتح الصفحة…",
  "lang.en": "EN",
  "lang.ar": "AR",
  "lang.switch": "اللغة",
};

const catalogs: Record<Locale, Dict> = { en, ar };

interface LocaleContextValue {
  locale: Locale;
  dir: "ltr" | "rtl";
  setLocale: (locale: Locale) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const LocaleContext = createContext<LocaleContextValue | undefined>(undefined);
const STORAGE_KEY = "wmnbot-locale";

function applyDocumentLocale(locale: Locale) {
  const dir = locale === "ar" ? "rtl" : "ltr";
  document.documentElement.lang = locale;
  document.documentElement.dir = dir;
}

export function LocaleProvider({ children, defaultLocale = "en" }: { children: ReactNode; defaultLocale?: Locale }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    if (typeof window === "undefined") return defaultLocale;
    const saved = localStorage.getItem(STORAGE_KEY) as Locale | null;
    return saved === "ar" || saved === "en" ? saved : defaultLocale;
  });

  useEffect(() => {
    applyDocumentLocale(locale);
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    localStorage.setItem(STORAGE_KEY, next);
    setLocaleState(next);
  }, []);

  const t = useCallback((key: string, vars?: Record<string, string | number>) => {
    const table = catalogs[locale] || en;
    let value = table[key] ?? en[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        value = value.replaceAll(`{${k}}`, String(v));
      }
    }
    return value;
  }, [locale]);

  const value = useMemo<LocaleContextValue>(() => ({
    locale,
    dir: locale === "ar" ? "rtl" : "ltr",
    setLocale,
    t,
  }), [locale, setLocale, t]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLocale() {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useLocale must be used within LocaleProvider");
  return ctx;
}

export function LanguageToggle({ className = "" }: { className?: string }) {
  const { locale, setLocale, t } = useLocale();
  return (
    <div className={`inline-flex items-center rounded-lg border bg-card p-0.5 text-xs ${className}`} role="group" aria-label={t("lang.switch")}>
      <button
        type="button"
        className={`rounded-md px-2 py-1 font-medium ${locale === "en" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
        onClick={() => setLocale("en")}
      >
        {t("lang.en")}
      </button>
      <button
        type="button"
        className={`rounded-md px-2 py-1 font-medium ${locale === "ar" ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}
        onClick={() => setLocale("ar")}
      >
        {t("lang.ar")}
      </button>
    </div>
  );
}
