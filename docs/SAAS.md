# NexusFlow SaaS Platform

طبقة SaaS متعددة العملاء فوق محرك NexusFlow — **WhatsApp Web + Cloud API** معاً.

## المسارات

| المسار | الجمهور |
|--------|---------|
| `/` | موقع عام (Home / Pricing من DB) |
| `/login` `/register` | مصادقة |
| `/dashboard/*` | عميل SaaS |
| `/admin/*` | Super Admin |
| `/app` | فريق التشغيل (legacy tenant #1) |

## WhatsApp — خياران متوازيان

| النوع | الوصف |
|-------|--------|
| **web** | `whatsapp-web.js` + QR (كما كان) |
| **cloud** | Meta WhatsApp Cloud API + Webhook |

العميل يختار من `/dashboard/whatsapp`. Webhook Cloud:

```
GET/POST /api/webhooks/whatsapp/{tenantId}
```

## REST API للعملاء (v1)

مصادقة: header `X-API-Key: nx_...`

| Endpoint | الوصف |
|----------|--------|
| `GET /api/v1/health` | فحص |
| `GET /api/v1/usage` | الاستخدام |
| `GET /api/v1/whatsapp/status` | حالة واتساب |
| `POST /api/v1/whatsapp/send` | إرسال رسالة |

## قاعدة البيانات

```bash
npm run db:push
# أو
mysql … < migrations/001_saas_platform.sql
mysql … < migrations/002_saas_enhancements.sql
```

جداول جديدة في 002: `auth_sessions`, `api_keys`, `tenant_members`, `tenant_onboarding`

## متغيرات بيئة

```env
SESSION_SECRET=...
DATABASE_URL=...
SITE_URL=https://your-domain.com

# Cloud API (اختياري — legacy tenant)
WHATSAPP_PROVIDER=web|cloud
WHATSAPP_CLOUD_PHONE_NUMBER_ID=
WHATSAPP_CLOUD_ACCESS_TOKEN=
WHATSAPP_CLOUD_VERIFY_TOKEN=

# بريد (اختياري)
SMTP_HOST= SMTP_PORT=587 SMTP_USER= SMTP_PASS= SMTP_FROM=
ALLOW_RETURN_RESET_TOKEN=true   # تطوير فقط
```

## الأمان

- جلسات في DB (`auth_sessions`) + ملف fallback
- WebSocket بغرف `tenant:{id}`
- جهات اتصال: `UNIQUE(phone, tenant_id)`
- فرض حدود الخطة قبل الإرسال/API

## أوامر

```bash
npm run dev
npm run check
npm run build
```
