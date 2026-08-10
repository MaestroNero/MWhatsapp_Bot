/**
 * قوالب عمليات جاهزة — تسهّل إنشاء مسار محادثة كامل بنقرة واحدة
 */

export type WorkflowTemplateStep = {
  stepOrder: number;
  type: string;
  label: string;
  config: Record<string, unknown>;
};

export type WorkflowTemplate = {
  id: string;
  name: string;
  description: string;
  icon: string;
  keywords: string[];
  matchType: "contains" | "exact" | "starts_with";
  steps: WorkflowTemplateStep[];
};

export const WORKFLOW_TEMPLATES: WorkflowTemplate[] = [
  {
    id: "order_with_approval",
    name: "طلب + موافقة المدير",
    description: "يعرض المنتجات → يختار العميل → يطلب دفع → موافقة/رفض بأزرار تيليجرام → رد تلقائي",
    icon: "🛒",
    keywords: ["طلب", "شراء", "اطلب"],
    matchType: "contains",
    steps: [
      {
        stepOrder: 1,
        type: "send_message",
        label: "ترحيب",
        config: {
          message: "أهلاً {{_name}} 👋\nراح نساعدك تكمل طلبك خطوة بخطوة.\n\n💡 اكتب «إلغاء» في أي وقت لإيقاف العملية.",
        },
      },
      {
        stepOrder: 2,
        type: "list_products",
        label: "عرض المنتجات",
        config: { message: "📋 المنتجات المتاحة:" },
      },
      {
        stepOrder: 3,
        type: "collect_input",
        label: "اختيار المنتج",
        config: {
          message: "اختر رقم المنتج اللي تبيه:",
          variableName: "selectedProduct",
          invalidMessage: "❌ اختيار غير صحيح. أرسل رقم المنتج من القائمة، أو اكتب «إلغاء».",
        },
      },
      {
        stepOrder: 4,
        type: "send_payment",
        label: "طلب الدفع",
        config: {
          paymentAmount: "",
          currency: "ريال",
          paymentDetails: "💰 يرجى تحويل مبلغ المنتج إلى الحساب التالي:\n[ضع تفاصيل الحساب هنا]\n\nالمنتج: {{selectedProduct}}",
          proofMessage: "بعد التحويل أرسل إثبات الدفع (صورة أو نص).",
          variableName: "payment_proof",
        },
      },
      {
        stepOrder: 5,
        type: "admin_approval",
        label: "موافقة المدير",
        config: {
          approvalMessage: "🔔 طلب جديد بانتظار الموافقة\n\n👤 {{_name}}\n📱 {{_phone}}\n🛒 {{selectedProduct}}\n📎 إثبات: {{payment_proof}}",
          message: "✅ استلمنا طلبك رقم {{_orderNumber}}. قيد المراجعة الآن وبنرد عليك فوراً.",
        },
      },
      {
        stepOrder: 6,
        type: "condition",
        label: "نتيجة الموافقة",
        config: {
          conditionVariable: "_approvalResult",
          conditionOperator: "equals",
          conditionValue: "approve",
          trueGotoStep: 7,
          falseGotoStep: 8,
        },
      },
      {
        stepOrder: 7,
        type: "end_flow",
        label: "رسالة الموافقة",
        config: {
          message: "✅ تمت الموافقة على طلبك {{_orderNumber}} للمنتج «{{selectedProduct}}». شكراً لك!",
        },
      },
      {
        stepOrder: 8,
        type: "end_flow",
        label: "رسالة الرفض",
        config: {
          message: "❌ للأسف تم رفض الطلب {{_orderNumber}}.\n{{_adminNote}}\nتواصل معنا للمساعدة.",
        },
      },
    ],
  },
  {
    id: "simple_menu",
    name: "قائمة خيارات بسيطة",
    description: "رسالة ترحيب + قائمة أرقام + رد حسب الاختيار (بدون موافقة)",
    icon: "📋",
    keywords: ["قائمة", "خدمات", "menu"],
    matchType: "contains",
    steps: [
      {
        stepOrder: 1,
        type: "collect_input",
        label: "القائمة",
        config: {
          message: "مرحباً {{_name}}! اختر من القائمة:",
          variableName: "choice",
          options: ["الاستفسار عن الأسعار", "الدعم الفني", "التحدث مع موظف"],
          invalidMessage: "❌ أرسل رقم من 1 إلى 3، أو اكتب «إلغاء».",
        },
      },
      {
        stepOrder: 2,
        type: "condition",
        label: "فرع الأسعار",
        config: {
          conditionVariable: "choice",
          conditionOperator: "equals",
          conditionValue: "الاستفسار عن الأسعار",
          trueGotoStep: 3,
          falseGotoStep: 4,
        },
      },
      {
        stepOrder: 3,
        type: "end_flow",
        label: "رد الأسعار",
        config: {
          message: "💰 الأسعار تتحدث دورياً. اكتب «طلب» لبدء طلب شراء، أو راسلنا برقم المنتج.",
        },
      },
      {
        stepOrder: 4,
        type: "condition",
        label: "فرع الدعم",
        config: {
          conditionVariable: "choice",
          conditionOperator: "equals",
          conditionValue: "الدعم الفني",
          trueGotoStep: 5,
          falseGotoStep: 6,
        },
      },
      {
        stepOrder: 5,
        type: "end_flow",
        label: "رد الدعم",
        config: {
          message: "🛠️ صف مشكلتك باختصار وسنساعدك في أقرب وقت.",
        },
      },
      {
        stepOrder: 6,
        type: "telegram_alert",
        label: "تنبيه موظف",
        config: {
          telegramMessage: "📞 عميل يطلب التحدث مع موظف\n👤 {{_name}}\n📱 {{_phone}}",
        },
      },
      {
        stepOrder: 7,
        type: "end_flow",
        label: "تأكيد التحويل",
        config: {
          message: "✅ تم إبلاغ الفريق. بيردوا عليك قريباً.",
        },
      },
    ],
  },
  {
    id: "support_ticket",
    name: "تذكرة دعم",
    description: "يجمع وصف المشكلة → ينبّه الإدارة بأزرار موافقة على المتابعة",
    icon: "🎫",
    keywords: ["دعم", "مشكلة", "مساعدة"],
    matchType: "contains",
    steps: [
      {
        stepOrder: 1,
        type: "send_message",
        label: "ترحيب",
        config: {
          message: "أهلاً {{_name}}، نحن هنا للمساعدة.\nاكتب «إلغاء» متى ما حبيت توقف.",
        },
      },
      {
        stepOrder: 2,
        type: "collect_input",
        label: "وصف المشكلة",
        config: {
          message: "اكتب وصف المشكلة باختصار:",
          variableName: "issue",
        },
      },
      {
        stepOrder: 3,
        type: "admin_approval",
        label: "مراجعة الإدارة",
        config: {
          approvalMessage: "🎫 تذكرة دعم جديدة\n\n👤 {{_name}}\n📱 {{_phone}}\n📝 {{issue}}",
          message: "تم فتح تذكرة {{_orderNumber}}. فريق الدعم بيراجعها الآن.",
        },
      },
      {
        stepOrder: 4,
        type: "condition",
        label: "نتيجة المراجعة",
        config: {
          conditionVariable: "_approvalResult",
          conditionOperator: "equals",
          conditionValue: "approve",
          trueGotoStep: 5,
          falseGotoStep: 6,
        },
      },
      {
        stepOrder: 5,
        type: "end_flow",
        label: "تم الاستلام",
        config: {
          message: "✅ تم استلام تذكرتك وسيتم التواصل معك قريباً.\n{{_adminNote}}",
        },
      },
      {
        stepOrder: 6,
        type: "end_flow",
        label: "إغلاق",
        config: {
          message: "تم إغلاق التذكرة.\n{{_adminNote}}\nلو احتجت مساعدة ثانية راسلنا.",
        },
      },
    ],
  },
  {
    id: "collect_info",
    name: "جمع بيانات سريع",
    description: "يسأل عن الاسم والطلب ثم يرسل تنبيه لتيليجرام",
    icon: "📝",
    keywords: ["تسجيل", "بيانات"],
    matchType: "contains",
    steps: [
      {
        stepOrder: 1,
        type: "collect_input",
        label: "الاسم",
        config: {
          message: "ما اسمك الكريم؟",
          variableName: "customer_name",
        },
      },
      {
        stepOrder: 2,
        type: "collect_input",
        label: "الطلب",
        config: {
          message: "وش تبي بالضبط؟",
          variableName: "request_text",
        },
      },
      {
        stepOrder: 3,
        type: "telegram_alert",
        label: "تنبيه الإدارة",
        config: {
          telegramMessage: "📝 بيانات جديدة\n👤 {{customer_name}}\n📱 {{_phone}}\n💬 {{request_text}}",
        },
      },
      {
        stepOrder: 4,
        type: "send_message",
        label: "تأكيد",
        config: {
          message: "شكراً {{customer_name}}! استلمنا طلبك وبنرجع لك قريب.",
        },
      },
    ],
  },
];

export function getWorkflowTemplate(id: string): WorkflowTemplate | undefined {
  return WORKFLOW_TEMPLATES.find((t) => t.id === id);
}
