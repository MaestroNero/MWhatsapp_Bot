# 🚀 NexusFlow - Chat Enhancement System

نظام متكامل لإدارة المحادثات والردود التلقائية عبر WhatsApp و Telegram مع ذكاء اصطناعي متقدم.

[![Version](https://img.shields.io/badge/version-2.0.0-blue.svg)](https://github.com/yourusername/chat-enhance)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

## 📋 المحتويات

- [نظرة عامة](#نظرة-عامة)
- [الميزات الرئيسية](#الميزات-الرئيسية)
- [المتطلبات](#المتطلبات)
- [التثبيت](#التثبيت)
- [الإعداد](#الإعداد)
- [الاستخدام](#الاستخدام)
- [قاعدة البيانات](#قاعدة-البيانات)
- [API](#api)
- [البوتات](#البوتات)

## 🌟 نظرة عامة

**NexusFlow** هو نظام شامل لإدارة المحادثات يوفر:

- 💬 **ردود تلقائية ذكية** مدعومة بالذكاء الاصطناعي
- 📱 **تكامل WhatsApp** كامل
- 🤖 **بوت Telegram** تفاعلي مع أزرار
- 📊 **تحليلات وإحصائيات** متقدمة
- 🔒 **أمان متعدد المستويات**
- 🎯 **قواعد وأتمتة** قابلة للتخصيص

## ✨ الميزات الرئيسية

### 🤖 بوت Telegram المتطور
- ✅ **18 أمر** للتحكم الكامل
- ✅ **أزرار تفاعلية** (Inline Keyboards)
- ✅ لوحة تحكم Dashboard
- ✅ إدارة جهات الاتصال من تلجرام
- ✅ إرسال رسائل لـ WhatsApp
- ✅ تقارير يومية وأسبوعية

### 📱 WhatsApp Integration
- ✅ اتصال مباشر عبر WhatsApp Web
- ✅ ردود تلقائية بالذكاء الاصطناعي
- ✅ دعم المجموعات
- ✅ إدارة الجلسات

## 📦 المتطلبات

- **Node.js:** >= 18.0.0
- **MySQL:** >= 8.0
- **npm:** أحدث إصدار

## 🚀 التثبيت

```bash
# 1. استنساخ المشروع
git clone https://github.com/yourusername/chat-enhance.git
cd chat-enhance

# 2. تثبيت الحزم
npm install

# 3. إنشاء قاعدة البيانات
mysql -u root -p
CREATE DATABASE nexusflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
exit;

# 4. تطبيق Schema
npm run db:push

# 5. تطبيق Migrations
mysql -u root -p nexusflow < migrations/add_bot_settings_fields.sql
mysql -u root -p nexusflow < migrations/add_telegram_advanced_features.sql

# 6. إعداد متغيرات البيئة
cp .env.example .env
# عدّل .env بمعلوماتك

# 7. التشغيل
npm run dev
```

الموقع: `http://localhost:5000`

## 🔧 الإعداد

### 1. ربط WhatsApp
- اذهب إلى `/whatsapp`
- امسح QR Code

### 2. إعداد Telegram Bot
- احصل على Token من @BotFather
- اذهب إلى `/telegram-settings`
- فعّل البوت

### 3. إعداد AI
- احصل على OpenAI API Key
- أضفه في `/settings`

## 📊 قاعدة البيانات

النظام يستخدم **21 جدول**. للتفاصيل:

📘 **[DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md)** - البنية الكاملة

## 🤖 أوامر Telegram Bot

```
/start          - القائمة الرئيسية
/dashboard      - لوحة تحكم تفاعلية
/quick          - أزرار سريعة
/status         - حالة النظام
/stats          - إحصائيات
/contacts       - جهات الاتصال
/reply          - الرد على عميل
/broadcast      - بث رسالة
/help           - المساعدة
```

## 📚 مصادر إضافية

- 📘 [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) - قاعدة البيانات
- 📘 [TELEGRAM_BOT_UPDATES.md](./TELEGRAM_BOT_UPDATES.md) - البوت
- 📘 [REQUIREMENTS.md](./REQUIREMENTS.md) - المتطلبات

## 📄 الترخيص

MIT License

---

<div align="center">
  <b>Made with ❤️ by NexusFlow Team</b>
</div>
