# 🚀 WMNBot - Chat Enhancement System

نظام متكامل لإدارة المحادثات والردود التلقائية عبر WhatsApp و Telegram مع ذكاء اصطناعي متقدم.

> **SaaS Layer:** المنصة تدعم الآن تسجيل العملاء، الخطط، الاشتراكات، لوحة عميل `/dashboard`، ولوحة Super Admin `/admin`، مع موقع عام على `/`.  
> التفاصيل: [`docs/SAAS.md`](./docs/SAAS.md)

[![Version](https://img.shields.io/badge/version-2.1.0-blue.svg)](https://github.com/yourusername/chat-enhance)
[![Node](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](https://nodejs.org)
[![MySQL](https://img.shields.io/badge/mysql-%3E%3D8.0-orange.svg)](https://www.mysql.com)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

## 📋 المحتويات

- [نظرة عامة](#نظرة-عامة)
- [الميزات الرئيسية](#الميزات-الرئيسية)
- [المتطلبات](#المتطلبات)
- [التثبيت](#التثبيت)
- [الإعداد](#الإعداد)
- [بنية المشروع](#بنية-المشروع)
- [قاعدة البيانات](#قاعدة-البيانات)
- [بوت Telegram](#بوت-telegram)
- [متغيرات البيئة](#متغيرات-البيئة)
- [API السريع](#api-السريع)

---

## 🌟 نظرة عامة

**WMNBot** هو نظام شامل لإدارة المحادثات يجمع بين:

| الرمز | الوصف |
|-------|-------|
| 💬 | **ردود تلقائية ذكية** مدعومة بالذكاء الاصطناعي (OpenAI / GitHub Copilot) |
| 📱 | **تكامل WhatsApp** كامل عبر WhatsApp Web |
| 🤖 | **بوت Telegram** متطور مع أزرار تفاعلية وتوجيه رسائل بكلمات مفتاحية |
| 📊 | **تحليلات وإحصائيات** متقدمة في الوقت الفعلي |
| 🔒 | **أمان متعدد المستويات**: مكافحة الإسبام، حظر الكلمات، TFA |
| 🎯 | **محرك قواعد** قابل للتخصيص بالكامل |
| 🔄 | **Workflow Builder** لبناء تدفقات المحادثة |
| 🛒 | **إدارة منتجات وطلبات** |
| 📅 | **رسائل مجدولة وإذاعة جماعية** |

---

## ✨ الميزات الرئيسية

### 📥 صندوق الوارد الموحد والقنوات

كل القنوات تمر على نفس المحرك (`server/message-pipeline.ts`): جهة الاتصال، الحظر، الكلمات المحظورة، التحويل لموظف، التدفقات، قواعد الرد، الذكاء الاصطناعي، ثم الرد عبر نفس القناة.

| القناة | طريقة الربط | المفتاح في جهات الاتصال |
|---|---|---|
| واتساب | رمز QR من صفحة «اتصال واتساب» | رقم الهاتف |
| تليجرام | العملاء يراسلون البوت في محادثة خاصة (غير المشرفين) | `tg:<chat id>` |
| ماسنجر | صفحة «القنوات» ← رمز الصفحة + سر التطبيق | `fb:<PSID>` |
| إنستقرام | حساب احترافي مرتبط بنفس الصفحة | `ig:<IGSID>` |

**ربط ميتا (ماسنجر + إنستقرام):**
1. أنشئ تطبيقاً في [Meta for Developers](https://developers.facebook.com/apps) وأضف منتجي Messenger وInstagram.
2. من صفحة «القنوات» الصق رمز وصول الصفحة وسر التطبيق، ثم احفظ.
3. انسخ «رابط الاستقبال» و«رمز التحقق» إلى إعداد Webhooks في ميتا واشترك في `messages` و`messaging_postbacks`.
4. للاستخدام العام يحتاج التطبيق مراجعة ميتا (App Review) لصلاحيات الرسائل.

**واتساب الرسمي (Cloud API):** يعمل بجانب رقم QR كقناة مستقلة (`wa:<رقم>`). من صفحة «القنوات» أدخل Phone number ID ورمز وصول دائم، وانسخ رابط `/api/channels/whatsapp-cloud/webhook` ورمز التحقق إلى إعداد WhatsApp في ميتا. الرد الحر متاح خلال 24 ساعة من آخر رسالة للعميل.

### النشر على المنصات
صفحة «النشر على المنصات» تنشر منشوراً واحداً على صفحة فيسبوك وإنستقرام (يتطلب صورة برابط عام) وقناة تليجرام (البوت مشرف في القناة)، فوراً أو بجدولة. المجدول يُفحص كل 30 ثانية؛ كل وجهة تُحفظ نتيجتها على حدة، وإعادة المحاولة تشمل الفاشلة فقط. جدول `social_posts` يُنشأ تلقائياً.

### ملف العميل والطلبات
لوحة جانبية في صندوق الوارد تعرض بيانات العميل وطلباته من أي قناة. ردود التدفقات (موافقة الطلب، إرسال صورة) تصل للعميل عبر قناته نفسها.

جدول `channel_connections` يُنشأ تلقائياً عند تشغيل الخادم (أو يدوياً: `migrations/add_channel_connections.sql`).

**واجهات API:** `GET /api/channels` · `GET|PUT /api/channels/meta` · `GET|POST /api/channels/meta/webhook` · `GET /api/inbox/conversations` · `GET /api/inbox/conversations/:id/messages` · `POST /api/inbox/conversations/:id/reply` · `GET /api/inbox/volume` · `GET /api/inbox/analytics` · `GET /api/inbox/conversations/:id/profile` · `GET|PUT /api/channels/whatsapp-cloud` · `GET|POST /api/channels/whatsapp-cloud/webhook` · `GET|POST /api/posts` · `POST /api/posts/:id/retry` · `POST /api/posts/:id/publish-now` · `DELETE /api/posts/:id` · `GET|PUT /api/posts/settings`

## 🤖 بوت Telegram المتطور (v2.1)
- ✅ **18+ أمر** للتحكم الكامل بالنظام من Telegram
- ✅ **توجيه رسائل تلقائي** بناءً على كلمات مفتاحية من WhatsApp → Telegram
- ✅ **أزرار Reply Keyboard و Inline Keyboards** تفاعلية
- ✅ لوحة تحكم Dashboard تفاعلية
- ✅ إدارة جهات الاتصال مباشرة من Telegram
- ✅ إرسال رسائل لـ WhatsApp بامر `/reply`
- ✅ بث جماعي Broadcast عبر Telegram
- ✅ تقارير يومية وأسبوعية
- ✅ دعم متعدد الأدمن (admin_chat_ids)
- ✅ إعادة تحميل الإعدادات تلقائياً من قاعدة البيانات

### 📱 WhatsApp Integration
- ✅ اتصال مباشر عبر WhatsApp Web (baileys)
- ✅ ردود تلقائية بالذكاء الاصطناعي
- ✅ دعم المجموعات مع إعدادات منفصلة
- ✅ إدارة متعددة الجلسات
- ✅ إرسال صور، فيديو، مستندات

### 🧠 محرك الذكاء الاصطناعي
- ✅ دعم OpenAI (gpt-4o-mini و gpt-4o)
- ✅ دعم GitHub Copilot
- ✅ System Prompt قابل للتخصيص
- ✅ ذاكرة المحادثة (Context Tracking)

### 🔒 الأمان ومكافحة الإسبام
- ✅ حد رسائل في الدقيقة/الساعة
- ✅ كشف رسائل مكررة
- ✅ قائمة كلمات محظورة
- ✅ نظام تحذيرات وحظر تلقائي
- ✅ سجل مراجعة (Audit Log)
- ✅ تشفير الجلسات | 2FA

### ⚙️ الأتمتة
- ✅ محرك قواعد الكلمات المفتاحية متعدد الشروط
- ✅ ردود عشوائية بين أكثر من رد
- ✅ Workflow Builder مرئي
- ✅ جدولة رسائل ومهام متكررة
- ✅ رسائل ترحيب / وداع / انتظار تلقائية
- ✅ ردود خارج ساعات العمل

---

## 📦 المتطلبات

| المتطلب | الإصدار الأدنى |
|---------|----------------|
| Node.js | >= 18.0.0 |
| MySQL   | >= 8.0 |
| npm     | >= 9.0 |
| RAM     | >= 512 MB |

---

## 🚀 التثبيت

```bash
# 1. استنساخ المشروع
git clone https://github.com/yourusername/chat-enhance.git
cd chat-enhance

# 2. تثبيت الحزم
npm install

# 3. إنشاء قاعدة البيانات
mysql -u root -p -e "CREATE DATABASE nexusflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"

# 4. تطبيق Schema الكامل
mysql -u root -p nexusflow < database_schema_export.sql

# أو عبر Drizzle
npm run db:push

# 5. تطبيق Migrations الإضافية
mysql -u root -p nexusflow < migrations/add_bot_settings_fields.sql
mysql -u root -p nexusflow < migrations/add_telegram_advanced_features.sql

# 6. إعداد متغيرات البيئة
cp .env.example .env
nano .env   # أو أي محرر آخر

# 7. تشغيل النظام
npm run dev
```

> الواجهة متاحة على: `http://localhost:5000`

---

## 🔧 الإعداد

### 1. ربط WhatsApp
1. اذهب إلى صفحة **WhatsApp** في النظام.
2. امسح QR Code بهاتفك.
3. انتظر حتى يصبح الاتصال نشطاً.

### 2. إعداد Telegram Bot
1. احصل على Token من [@BotFather](https://t.me/BotFather) في Telegram.
2. احصل على Chat ID الخاص بك عبر [@userinfobot](https://t.me/userinfobot).
3. اذهب إلى **إعدادات Telegram** في النظام.
4. أدخل Token و Admin Chat ID واحفظ.
5. افتح البوت في Telegram وأرسل `/start`.
6. فعّل **توجيه الرسائل** وأضف الكلمات المفتاحية المطلوبة.

### 3. إعداد الذكاء الاصطناعي
1. احصل على OpenAI API Key من [platform.openai.com](https://platform.openai.com).
2. اذهب إلى **الإعدادات → إعدادات AI**.
3. أدخل المفتاح واختر الموديل.

### 4. إعداد قواعد الكلمات المفتاحية
1. اذهب إلى صفحة **القواعد**.
2. أنشئ قاعدة جديدة، حدد نوع المطابقة والرد.

---

## 📁 بنية المشروع

```
├── client/              # واجهة المستخدم (React + Vite + TailwindCSS)
│   └── src/
│       ├── pages/       # صفحات النظام
│       ├── components/  # مكونات مشتركة
│       ├── hooks/       # React Hooks
│       └── lib/         # أدوات مساعدة
│
├── server/              # الخادم (Express + TypeScript)
│   ├── index.ts         # نقطة الدخول
│   ├── routes.ts        # جميع API Routes
│   ├── storage.ts       # طبقة البيانات
│   ├── keyword-engine.ts # محرك الكلمات المفتاحية
│   ├── telegram-bot.ts  # بوت Telegram الأساسي
│   ├── queue.ts         # قائمة انتظار الرسائل
│   ├── websocket.ts     # WebSocket للتحديث الفوري
│   └── integrations/
│       ├── telegram-bot-enhanced.ts  # بوت Telegram المتطور (مُستخدم)
│       ├── whatsapp.ts               # خدمة WhatsApp
│       ├── telegram-routes.ts        # Telegram API Routes
│       └── whatsapp-routes.ts        # WhatsApp API Routes
│
├── shared/
│   ├── schema.ts        # Drizzle ORM Schema (22 جدول)
│   └── routes.ts        # API Routes المشتركة
│
├── migrations/          # ملفات SQL للتحديثات
├── data/                # بيانات الجلسات والملفات
├── .env                 # متغيرات البيئة
└── database_schema_export.sql  # Schema الكامل للاستيراد
```

---

## 🗄️ قاعدة البيانات

النظام يستخدم **MySQL** مع **Drizzle ORM** ويتضمن **22 جدول**:

| # | اسم الجدول | الوصف |
|---|-----------|-------|
| 1 | `users` | المستخدمون وصلاحياتهم |
| 2 | `audit_log` | سجل جميع الأحداث |
| 3 | `messages` | الرسائل الواردة والصادرة |
| 4 | `contacts` | جهات الاتصال |
| 5 | `groups_table` | مجموعات WhatsApp |
| 6 | `keyword_rules` | قواعد الكلمات المفتاحية |
| 7 | `templates` | قوالب الردود |
| 8 | `blocked_words` | الكلمات المحظورة |
| 9 | `violations` | سجل المخالفات |
| 10 | `ai_config` | إعدادات الذكاء الاصطناعي |
| 11 | `anti_spam_config` | إعدادات مكافحة الإسبام |
| 12 | `whatsapp_sessions` | جلسات WhatsApp |
| 13 | `telegram_config` | إعدادات بوت Telegram |
| 14 | `telegram_forward_log` | سجل تحويلات Telegram |
| 15 | `scheduled_messages` | الرسائل المجدولة |
| 16 | `auto_reply_schedule` | جدولة الردود التلقائية |
| 17 | `bot_settings` | إعدادات البوت العامة |
| 18 | `workflows` | تدفقات المحادثة |
| 19 | `workflow_steps` | خطوات التدفق |
| 20 | `workflow_sessions` | جلسات التدفق |
| 21 | `products` | المنتجات |
| 22 | `orders` | الطلبات |

📘 للتفاصيل الكاملة: **[DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md)**

---

## 🤖 بوت Telegram

### الأوامر المتاحة

| الأمر | الوصف |
|-------|-------|
| `/start` | القائمة الرئيسية مع أزرار التنقل |
| `/dashboard` | لوحة تحكم تفاعلية |
| `/status` | حالة النظام (WhatsApp / AI / Queue) |
| `/stats` | إحصائيات الرسائل والجهات |
| `/contacts` | عرض وإدارة جهات الاتصال |
| `/reply <رقم> <رسالة>` | الرد على عميل عبر WhatsApp |
| `/broadcast <رسالة>` | بث رسالة لجميع جهات الاتصال |
| `/block <رقم>` | حظر جهة اتصال |
| `/unblock <رقم>` | إلغاء حظر جهة اتصال |
| `/quick` | قائمة أزرار سريعة |
| `/help` | قائمة جميع الأوامر |

### توجيه الرسائل بالكلمات المفتاحية
تُرسَل رسائل WhatsApp تلقائياً إلى Telegram إذا:
1. كان **توجيه الرسائل** مفعّلاً في الإعدادات.
2. احتوت الرسالة على إحدى **الكلمات المفتاحية** المسجّلة (مفصولة بفاصلة).
3. أو كان خيار **توجيه كل الرسائل** مفعّلاً.

---

## 🌍 متغيرات البيئة

أنشئ ملف `.env` من `.env.example` وأضف:

```env
# قاعدة البيانات
DATABASE_URL=mysql://user:password@localhost:3306/nexusflow

# WhatsApp
WHATSAPP_SESSION_DIR=./data/whatsapp-sessions

# Telegram (اختياري - يمكن الإعداد من الواجهة)
TELEGRAM_BOT_TOKEN=
TELEGRAM_ADMIN_CHAT_ID=

# OpenAI (اختياري)
OPENAI_API_KEY=

# البورت
PORT=5000
NODE_ENV=development
```

---

## 🔌 API السريع

جميع نقاط الـ API تتطلب مصادقة (Session Cookie):

```
POST /api/auth/login         - تسجيل الدخول
GET  /api/messages           - الرسائل
GET  /api/contacts           - جهات الاتصال
GET  /api/telegram/status    - حالة بوت Telegram
POST /api/telegram/test      - اختبار اتصال Telegram
POST /api/whatsapp/send      - إرسال رسالة WhatsApp
GET  /api/stats              - الإحصائيات
```

---

## 📚 مصادر إضافية

| الملف | المحتوى |
|-------|---------|
| [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) | بنية قاعدة البيانات الكاملة |
| [TELEGRAM_BOT_ENHANCED_GUIDE.md](./TELEGRAM_BOT_ENHANCED_GUIDE.md) | دليل بوت Telegram المتطور |
| [TELEGRAM_BOT_UPDATES.md](./TELEGRAM_BOT_UPDATES.md) | تحديثات البوت |
| [DATABASE_IMPORT_EXPORT.md](./DATABASE_IMPORT_EXPORT.md) | استيراد/تصدير قاعدة البيانات |
| [DB_MANAGER_GUIDE.md](./DB_MANAGER_GUIDE.md) | إدارة قاعدة البيانات |

---

## 📄 الترخيص

MIT License

---

<div align="center">
  <b>Made with ❤️ by Maestro Nero</b><br>
  <sub>WMNBot v2.1 — WhatsApp + Telegram + AI</sub>
</div>
