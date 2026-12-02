# WMNBot

Unified inbox and automation for WhatsApp, Telegram, Messenger, and Instagram, with keyword rules, workflows, and an optional multi-tenant SaaS layer.

[![Version](https://img.shields.io/badge/version-2.1.0-blue.svg)](https://github.com/MaestroNero/chat_enhance)
[![Node](https://img.shields.io/badge/node-%3E%3D18.0.0-brightgreen.svg)](https://nodejs.org)
[![MySQL](https://img.shields.io/badge/mysql-%3E%3D8.0-orange.svg)](https://www.mysql.com)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

Original author: **[Maestro Nero](https://github.com/MaestroNero)**. You may use, modify, and redistribute this project under the [MIT License](LICENSE). Keep the copyright notice and this attribution in any substantial copy.

Screenshots below are from a local run loaded with the fictional demo database. They contain no real customers, phone numbers, or credentials.

## Screenshots

| | |
|---|---|
| Public site | Login |
| ![Public homepage](docs/screenshots/01-home.png) | ![Login](docs/screenshots/02-login.png) |
| Operations dashboard | Unified inbox |
| ![Dashboard](docs/screenshots/04-dashboard.png) | ![Inbox](docs/screenshots/05-inbox.png) |
| Keyword rules | Contacts |
| ![Rules](docs/screenshots/06-rules.png) | ![Contacts](docs/screenshots/07-contacts.png) |
| Analytics | Platform admin |
| ![Analytics](docs/screenshots/08-analytics.png) | ![Admin](docs/screenshots/03-admin.png) |

## What it does

Every channel goes through the same pipeline: contact lookup, blocks, blocked words, staff handoff, workflows, keyword rules, optional AI, then a reply on the same channel.

| Channel | How it connects | Contact key |
|---|---|---|
| WhatsApp | QR from the WhatsApp page, or the official Cloud API | phone, or `wa:<number>` for Cloud API |
| Telegram | Customers message the bot in a private chat | `tg:<chat id>` |
| Messenger | Page token and app secret on the Channels page | `fb:<PSID>` |
| Instagram | Professional account linked to the same page | `ig:<IGSID>` |

The SaaS layer adds customer signup, plans, subscriptions, a customer home at `/dashboard`, and a super-admin home at `/admin`. Details: [`docs/SAAS.md`](docs/SAAS.md).

## Features

- Unified inbox and per-channel reply
- Keyword rules, templates, and a visual workflow builder
- Scheduled messages and broadcasts
- Spam controls, blocked words, audit log
- Optional OpenAI-compatible replies
- Social publishing to a Facebook Page, Instagram, and a Telegram channel
- Products and orders on the contact profile

## Requirements

| Requirement | Minimum |
|---|---|
| Node.js | 18 |
| MySQL or MariaDB | 8.0 / 10.6 |
| npm | 9 |

## Install

```bash
git clone https://github.com/MaestroNero/chat_enhance.git
cd chat_enhance
npm install
cp .env.example .env
```

Create an empty database, point `DATABASE_URL` at it, and set `SESSION_SECRET` (at least 16 characters) and `WEBHOOK_SECRET` (at least 8 characters).

Apply the current schema, then load the fictional demo rows if you want the screens above:

```bash
npm run db:push
mysql -u USER -p nexusflow < data/demo/nexusflow_demo.sql
```

`data/demo/nexusflow_demo.sql` is safe to publish. It has sample plans, rules, templates, and made-up conversations. It does **not** include user accounts, password hashes, sessions, or API tokens.

Create your own admin locally. Do not commit the password:

```bash
ALLOW_DEFAULT_ADMIN_SEED=true DEFAULT_ADMIN_PASSWORD='choose-a-strong-password' npx tsx scripts/bootstrap-admin.ts
npm run dev
```

Open `http://localhost:5000`.

To regenerate the fictional rows on an empty workspace: `npx tsx script/seed-public-demo.ts`.

The older file `database_schema_export.sql` is a legacy schema export. Prefer `npm run db:push` for the tables this server actually uses.

## Configuration

Copy names from [`.env.example`](.env.example). Typical values:

```env
DATABASE_URL=mysql://user:password@localhost:3306/nexusflow
SESSION_SECRET=change_me_to_a_long_random_string
WEBHOOK_SECRET=change_me_too
PORT=5000
OPENAI_API_KEY=
TELEGRAM_BOT_TOKEN=
TELEGRAM_ADMIN_CHAT_ID=
```

Channel tokens and bot settings can also be saved from the UI. They stay in your database and should not be committed.

| Topic | Doc |
|---|---|
| Database shape | [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) |
| Import and export | [DATABASE_IMPORT_EXPORT.md](DATABASE_IMPORT_EXPORT.md) |
| Database manager | [DB_MANAGER_GUIDE.md](DB_MANAGER_GUIDE.md) |
| Telegram bot | [TELEGRAM_BOT_ENHANCED_GUIDE.md](TELEGRAM_BOT_ENHANCED_GUIDE.md) |
| SaaS layer | [docs/SAAS.md](docs/SAAS.md) |

## Project layout

```
client/          React + Vite UI
server/          Express API, inbox, channels, WhatsApp, Telegram
shared/          Drizzle schema and shared route types
migrations/      Extra SQL
data/demo/       Fictional demo database (no credentials)
docs/screenshots Screenshots used in this README
```

## License and attribution

MIT License. Copyright (c) 2026 Maestro Nero.

You may use, copy, modify, merge, publish, and distribute this software. Any substantial copy must keep the [LICENSE](LICENSE) copyright notice and credit the original author, **Maestro Nero** ([github.com/MaestroNero](https://github.com/MaestroNero)).

---

# العربية

**WMNBot** صندوق وارد موحّد وأتمتة لواتساب وتليجرام وماسنجر وإنستقرام، مع قواعد كلمات، وتدفقات، وطبقة SaaS اختيارية متعددة العملاء.

المطوّر الأصلي: **[Maestro Nero](https://github.com/MaestroNero)**. الاستخدام والتعديل وإعادة النشر مسموحة برخصة [MIT](LICENSE)، مع الإبقاء على إشعار حقوق النشر واسم المطوّر الأصلي في أي نسخة جوهرية.

الصور في الأعلى من تشغيل محلي على قاعدة البيانات التجريبية الوهمية. لا عملاء حقيقيين ولا أرقام ولا كلمات مرور.

## ماذا يفعل النظام

كل القنوات تمر على نفس المسار: جهة الاتصال، الحظر، الكلمات المحظورة، التحويل لموظف، التدفقات، قواعد الرد، الذكاء الاصطناعي إن وُجد، ثم الرد عبر القناة نفسها.

| القناة | الربط | مفتاح جهة الاتصال |
|---|---|---|
| واتساب | رمز QR أو Cloud API الرسمي | رقم الهاتف، أو `wa:<رقم>` لـ Cloud API |
| تليجرام | العميل يراسل البوت في محادثة خاصة | `tg:<chat id>` |
| ماسنجر | رمز الصفحة وسر التطبيق من صفحة القنوات | `fb:<PSID>` |
| إنستقرام | حساب احترافي مرتبط بنفس الصفحة | `ig:<IGSID>` |

طبقة SaaS تضيف تسجيل العملاء والخطط والاشتراكات، ولوحة العميل على `/dashboard`، ولوحة مدير المنصة على `/admin`. التفاصيل في [`docs/SAAS.md`](docs/SAAS.md).

## الميزات

- صندوق وارد موحّد ورد من نفس القناة
- قواعد كلمات، قوالب، ومنشئ تدفقات
- رسائل مجدولة وإذاعة
- مكافحة إزعاج، كلمات محظورة، وسجل مراجعة
- ردود اختيارية عبر واجهة متوافقة مع OpenAI
- نشر على صفحة فيسبوك وإنستقرام وقناة تليجرام
- منتجات وطلبات ضمن ملف العميل

## المتطلبات

Node.js 18 أو أحدث، وMySQL 8 أو MariaDB 10.6 أو أحدث، وnpm 9 أو أحدث.

## التثبيت

```bash
git clone https://github.com/MaestroNero/chat_enhance.git
cd chat_enhance
npm install
cp .env.example .env
```

أنشئ قاعدة فارغة، واضبط `DATABASE_URL`، وضع `SESSION_SECRET` (16 حرفاً على الأقل) و`WEBHOOK_SECRET` (8 أحرف على الأقل).

```bash
npm run db:push
mysql -u USER -p nexusflow < data/demo/nexusflow_demo.sql
```

ملف `data/demo/nexusflow_demo.sql` آمن للنشر. فيه خطط وقواعد وقوالب ومحادثات مخترعة. لا حسابات، ولا تجزئات كلمات مرور، ولا جلسات، ولا رموز API.

أنشئ المدير على جهازك، ولا ترفع كلمة المرور إلى المستودع:

```bash
ALLOW_DEFAULT_ADMIN_SEED=true DEFAULT_ADMIN_PASSWORD='اختر-كلمة-قوية' npx tsx scripts/bootstrap-admin.ts
npm run dev
```

الواجهة على `http://localhost:5000`.

لإعادة توليد الصفوف الوهمية على مساحة فارغة: `npx tsx script/seed-public-demo.ts`.

ملف `database_schema_export.sql` تصدير قديم للبنية. للجداول التي يستخدمها الخادم الحالي اعتمد `npm run db:push`.

## الإعداد

انسخ الأسماء من [`.env.example`](.env.example). رموز القنوات وإعدادات البوت يمكن حفظها من الواجهة، وتبقى في قاعدة بياناتك ولا تُرفع مع الكود.

| الموضوع | الملف |
|---|---|
| شكل قاعدة البيانات | [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) |
| الاستيراد والتصدير | [DATABASE_IMPORT_EXPORT.md](DATABASE_IMPORT_EXPORT.md) |
| مدير قاعدة البيانات | [DB_MANAGER_GUIDE.md](DB_MANAGER_GUIDE.md) |
| بوت تليجرام | [TELEGRAM_BOT_ENHANCED_GUIDE.md](TELEGRAM_BOT_ENHANCED_GUIDE.md) |
| طبقة SaaS | [docs/SAAS.md](docs/SAAS.md) |

## الترخيص والنسبة

رخصة MIT. حقوق النشر (c) 2026 Maestro Nero.

يحق لك الاستخدام والنسخ والتعديل والدمج والنشر والتوزيع. أي نسخة جوهرية يجب أن تبقي إشعار الحقوق في [LICENSE](LICENSE) وتنسب العمل إلى المطوّر الأصلي **Maestro Nero** ([github.com/MaestroNero](https://github.com/MaestroNero)).
