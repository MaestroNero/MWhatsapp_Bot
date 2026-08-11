# NexusFlow SaaS Platform

طبقة SaaS متعددة العملاء فوق محرك NexusFlow الحالي (بدون إعادة كتابة WhatsApp engine).

## المسارات

| المسار | الجمهور |
|--------|---------|
| `/` | موقع عام (Home / Pricing من DB) |
| `/login` `/register` `/forgot-password` `/reset-password` | مصادقة |
| `/dashboard/*` | عميل SaaS (customer) |
| `/admin/*` | Super Admin فقط |
| `/app` + باقي صفحات التشغيل | فريق المنصة (admin/moderator/viewer) |

## الأدوار

- `super_admin` — إدارة المنصة
- `admin` / `moderator` / `viewer` — تشغيل النظام (مساحة legacy #1)
- `customer` — عميل له `tenantId` واشتراك وحدود

## قاعدة البيانات

شغّل إحدى الطريقتين:

```bash
# المفضّلة مع Drizzle
npm run db:push

# أو SQL مباشر
mysql -u USER -p DB < migrations/001_saas_platform.sql
```

جداول جديدة: `tenants`, `plans`, `subscriptions`, `payments`, `usage_counters`,
`notifications`, `announcements`, `system_settings`, `password_reset_tokens`,
`activity_logs`, `tenant_resources`

أعمدة على `users`: `email`, `tenant_id`, `email_verified_at`

## متغيرات بيئة إضافية

```env
ALLOW_RETURN_RESET_TOKEN=true   # يظهر توكن إعادة التعيين في JSON (تطوير فقط)
```

المطلوبة كما هي: `DATABASE_URL`, `SESSION_SECRET`, `WEBHOOK_SECRET`, …

## WhatsApp متعدد المستأجرين

- المساحة `#1` (primary) تستخدم `whatsappService` الحالي ومسار `WHATSAPP_SESSION_PATH`
- كل عميل جديد يحصل على مسار: `./data/whatsapp-sessions/tenant-{userId}`
- السجل: `server/integrations/whatsapp-tenant.ts` فوق نفس `WhatsAppService`

## المدفوعات

طبقة `manual` حالياً: العميل يطلب خطة مدفوعة → دفعة `pending` → الأدمن يؤكّد من `/admin/payments`.

## أوامر

```bash
npm run dev
npm run build
npm start
npm run check
npm run db:push
```

## ملاحظات إنتاج

1. عطّل `ALLOW_RETURN_RESET_TOKEN`
2. اربط مزوّد بريد لإرسال روابط إعادة التعيين
3. ضع reverse proxy يدعم WebSocket (`/ws`) ومهل طويلة لـ Puppeteer
4. راقب استهلاك RAM لكل جلسة Chromium وفرض حدود الخطة
