# 📊 قاعدة بيانات NexusFlow - البنية الكاملة

## نظرة عامة

قاعدة البيانات: **nexusflow**  
المحرك: **MySQL 8.0+**  
الترميز: **utf8mb4_unicode_ci**  
عدد الجداول: **21 جدول**  
ORM: **Drizzle ORM**

## 📋 قائمة الجداول

| # | اسم الجدول | الوصف | عدد الحقول |
|---|------------|-------|------------|
| 1 | `users` | المستخدمين والمصادقة | 11 |
| 2 | `audit_log` | سجل التدقيق | 8 |
| 3 | `messages` | جميع الرسائل | 16 |
| 4 | `contacts` | جهات الاتصال | 15 |
| 5 | `groups_table` | المجموعات | 9 |
| 6 | `keyword_rules` | قواعد الكلمات المفتاحية | 16 |
| 7 | `templates` | قوالب الرسائل | 11 |
| 8 | `blocked_words` | الكلمات المحظورة | 10 |
| 9 | `violations` | المخالفات | 11 |
| 10 | `ai_config` | إعدادات الذكاء الاصطناعي | 15 |
| 11 | `anti_spam_config` | مكافحة البريد العشوائي | 16 |
| 12 | `whatsapp_sessions` | جلسات WhatsApp | 9 |
| 13 | `telegram_config` | إعدادات Telegram | 25 |
| 14 | `telegram_forward_log` | سجل توجيه Telegram | 9 |
| 15 | `scheduled_messages` | الرسائل المجدولة | 16 |
| 16 | `auto_reply_schedule` | جدول الردود التلقائية | 10 |
| 17 | `bot_settings` | إعدادات البوت | 44 |
| 18 | `workflows` | سير العمل | 7 |
| 19 | `workflow_steps` | خطوات سير العمل | 8 |
| 20 | `workflow_sessions` | جلسات سير العمل | 8 |
| 21 | `products` | المنتجات (E-commerce) | 11 |

---

## 📐 البنية التفصيلية

### 1️⃣ `users` - المستخدمين

**الغرض:** إدارة المستخدمين والمصادقة

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف الفريد |
| `username` | VARCHAR(50) | UNIQUE, NOT NULL | اسم المستخدم |
| `email` | VARCHAR(100) | UNIQUE | البريد الإلكتروني |
| `password` | VARCHAR(255) | NOT NULL | كلمة المرور (مشفرة) |
| `role` | VARCHAR(20) | NOT NULL, DEFAULT 'user' | الدور (admin/user) |
| `twoFactorEnabled` | BOOLEAN | NOT NULL, DEFAULT false | 2FA مفعّل |
| `twoFactorSecret` | VARCHAR(255) | | سر 2FA |
| `resetToken` | VARCHAR(255) | | رمز استعادة كلمة المرور |
| `resetTokenExpiry` | TIMESTAMP | | صلاحية رمز الاستعادة |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإنشاء |
| `lastLogin` | TIMESTAMP | | آخر تسجيل دخول |

**الصلاحيات:**
- ✅ القراءة: Admin فقط
- ✅ الإنشاء: عام (التسجيل)
- ✅ التحديث: المستخدم نفسه / Admin
- ✅ الحذف: Admin فقط

---

### 2️⃣ `audit_log` - سجل التدقيق

**الغرض:** تتبع جميع الإجراءات في النظام

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `userId` | INT | FK → users | المستخدم |
| `action` | VARCHAR(100) | NOT NULL | الإجراء (login, update, delete) |
| `details` | TEXT | | تفاصيل JSON |
| `ipAddress` | VARCHAR(50) | | عنوان IP |
| `userAgent` | TEXT | | وكيل المستخدم |
| `timestamp` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | التاريخ |
| `status` | VARCHAR(20) | DEFAULT 'success' | حالة الإجراء |

**الصلاحيات:**
- ✅ القراءة: Admin فقط
- ✅ الإنشاء: النظام تلقائياً
- ❌ التحديث: غير مسموح
- ❌ الحذف: غير مسموح

---

### 3️⃣ `messages` - الرسائل

**الغرض:** تخزين جميع الرسائل (WhatsApp/Telegram)

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `platform` | VARCHAR(20) | NOT NULL | المنصة (whatsapp/telegram) |
| `messageId` | VARCHAR(100) | UNIQUE | معرف الرسالة الخارجي |
| `chatId` | VARCHAR(100) | NOT NULL | معرف المحادثة |
| `phone` | VARCHAR(30) | | رقم الهاتف |
| `sender` | VARCHAR(100) | | المرسل |
| `content` | TEXT | | محتوى الرسالة |
| `mediaType` | VARCHAR(20) | | نوع الوسائط (image/video) |
| `mediaUrl` | TEXT | | رابط الوسائط |
| `direction` | VARCHAR(10) | NOT NULL | الاتجاه (incoming/outgoing) |
| `status` | VARCHAR(20) | NOT NULL, DEFAULT 'pending' | الحالة (sent/delivered/failed) |
| `replyTo` | INT | FK → messages | الرد على رسالة |
| `isFromGroup` | BOOLEAN | DEFAULT false | من مجموعة |
| `groupName` | VARCHAR(100) | | اسم المجموعة |
| `timestamp` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | التاريخ |
| `metadata` | JSON | | بيانات إضافية |

**الفهارس:**
- `idx_platform` على `platform`
- `idx_chatId` على `chatId`
- `idx_phone` على `phone`
- `idx_timestamp` على `timestamp`

**الصلاحيات:**
- ✅ القراءة: Admin / User (رسائله فقط)
- ✅ الإنشاء: Admin / User
- ✅ التحديث: Admin / User
- ✅ الحذف: Admin فقط

---

### 4️⃣ `contacts` - جهات الاتصال

**الغرض:** إدارة جهات الاتصال

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `phone` | VARCHAR(30) | UNIQUE, NOT NULL | رقم الهاتف |
| `name` | VARCHAR(100) | | الاسم |
| `email` | VARCHAR(100) | | البريد |
| `platform` | VARCHAR(20) | NOT NULL | المنصة |
| `category` | VARCHAR(50) | DEFAULT 'general' | التصنيف (vip/blocked) |
| `tags` | TEXT | | الوسوم (JSON) |
| `notes` | TEXT | | ملاحظات |
| `lastMessageAt` | TIMESTAMP | | آخر رسالة |
| `messageCount` | INT | DEFAULT 0 | عدد الرسائل |
| `isBlocked` | BOOLEAN | DEFAULT false | محظور |
| `blockReason` | VARCHAR(255) | | سبب الحظر |
| `customFields` | JSON | | حقول مخصصة |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإضافة |
| `updatedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | آخر تحديث |

**الفهارس:**
- `idx_phone` على `phone`
- `idx_category` على `category`

**الصلاحيات:**
- ✅ القراءة: Admin / User
- ✅ الإنشاء: Admin / User
- ✅ التحديث: Admin / User
- ✅ الحظر: Admin فقط

---

### 5️⃣ `groups_table` - المجموعات

**الغرض:** إدارة مجموعات WhatsApp/Telegram

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `groupId` | VARCHAR(100) | UNIQUE, NOT NULL | معرف المجموعة |
| `name` | VARCHAR(100) | NOT NULL | اسم المجموعة |
| `platform` | VARCHAR(20) | NOT NULL | المنصة |
| `description` | TEXT | | الوصف |
| `memberCount` | INT | DEFAULT 0 | عدد الأعضاء |
| `isActive` | BOOLEAN | DEFAULT true | نشطة |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإنشاء |
| `updatedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | آخر تحديث |

---

### 6️⃣ `keyword_rules` - قواعد الكلمات المفتاحية

**الغرض:** القواعد التلقائية بناءً على الكلمات

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `name` | VARCHAR(100) | NOT NULL | اسم القاعدة |
| `keywords` | TEXT | NOT NULL | الكلمات المفتاحية (JSON) |
| `matchType` | VARCHAR(20) | DEFAULT 'contains' | نوع المطابقة (exact/contains) |
| `caseSensitive` | BOOLEAN | DEFAULT false | حساس لحالة الأحرف |
| `action` | VARCHAR(50) | NOT NULL | الإجراء (reply/forward) |
| `replyMessage` | TEXT | | رسالة الرد |
| `forwardTo` | VARCHAR(100) | | التوجيه إلى |
| `priority` | INT | DEFAULT 0 | الأولوية |
| `isActive` | BOOLEAN | DEFAULT true | مفعّلة |
| `conditions` | JSON | | شروط إضافية |
| `executionCount` | INT | DEFAULT 0 | عدد التنفيذات |
| `lastExecuted` | TIMESTAMP | | آخر تنفيذ |
| `createdBy` | INT | FK → users | المنشئ |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإنشاء |
| `updatedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | آخر تحديث |

**الصلاحيات:**
- ✅ القراءة: Admin / User
- ✅ الإنشاء: Admin فقط
- ✅ التحديث: Admin فقط
- ✅ الحذف: Admin فقط

---

### 7️⃣ `templates` - قوالب الرسائل

**الغرض:** قوالب رسائل جاهزة

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `name` | VARCHAR(100) | NOT NULL | اسم القالب |
| `content` | TEXT | NOT NULL | المحتوى |
| `category` | VARCHAR(50) | DEFAULT 'general' | التصنيف |
| `variables` | JSON | | المتغيرات |
| `language` | VARCHAR(10) | DEFAULT 'ar' | اللغة |
| `platform` | VARCHAR(20) | | المنصة المحددة |
| `usageCount` | INT | DEFAULT 0 | عدد الاستخدام |
| `isActive` | BOOLEAN | DEFAULT true | مفعّل |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإنشاء |
| `updatedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | آخر تحديث |

---

### 8️⃣ `blocked_words` - الكلمات المحظورة

**الغرض:** فلترة الكلمات غير المرغوبة

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `word` | VARCHAR(100) | NOT NULL | الكلمة |
| `matchType` | VARCHAR(20) | DEFAULT 'exact' | نوع المطابقة |
| `severity` | VARCHAR(20) | DEFAULT 'medium' | الخطورة (low/medium/high) |
| `action` | VARCHAR(50) | DEFAULT 'warn' | الإجراء (warn/block/delete) |
| `category` | VARCHAR(50) | | التصنيف |
| `isActive` | BOOLEAN | DEFAULT true | مفعّلة |
| `matchCount` | INT | DEFAULT 0 | عدد المطابقات |
| `lastMatched` | TIMESTAMP | | آخر مطابقة |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإضافة |

---

### 9️⃣ `violations` - المخالفات

**الغرض:** تسجيل مخالفات الكلمات المحظورة

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `contactId` | INT | FK → contacts | جهة الاتصال |
| `messageId` | INT | FK → messages | الرسالة |
| `blockedWordId` | INT | FK → blocked_words | الكلمة المحظورة |
| `phone` | VARCHAR(30) | NOT NULL | رقم الهاتف |
| `senderName` | VARCHAR(100) | | اسم المرسل |
| `violationType` | VARCHAR(50) | NOT NULL | نوع المخالفة |
| `content` | TEXT | | المحتوى |
| `action` | VARCHAR(50) | | الإجراء المتخذ |
| `resolvedAt` | TIMESTAMP | | تاريخ الحل |
| `timestamp` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | التاريخ |

---

### 🔟 `ai_config` - إعدادات الذكاء الاصطناعي

**الغرض:** إعدادات OpenAI

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `isActive` | BOOLEAN | DEFAULT false | مفعّل |
| `provider` | VARCHAR(50) | DEFAULT 'openai' | المزود |
| `model` | VARCHAR(50) | DEFAULT 'gpt-3.5-turbo' | النموذج |
| `temperature` | DECIMAL(2,1) | DEFAULT 0.7 | درجة الحرارة |
| `maxTokens` | INT | DEFAULT 150 | الحد الأقصى للرموز |
| `systemPrompt` | TEXT | | System Prompt |
| `contextWindow` | INT | DEFAULT 5 | نافذة السياق |
| `replyDelay` | INT | DEFAULT 2 | تأخير الرد (ثواني) |
| `personalityTone` | VARCHAR(50) | DEFAULT 'professional' | النبرة |
| `enableEmojis` | BOOLEAN | DEFAULT true | استخدام الإيموجي |
| `fallbackMessage` | TEXT | | رسالة احتياطية |
| `maxRetries` | INT | DEFAULT 3 | عدد المحاولات |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإنشاء |
| `updatedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | آخر تحديث |

**الصلاحيات:**
- ✅ القراءة: Admin فقط
- ✅ التحديث: Admin فقط

---

### 1️⃣1️⃣ `anti_spam_config` - مكافحة البريد العشوائي

**الغرض:** حماية من الرسائل العشوائية

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `isActive` | BOOLEAN | DEFAULT true | مفعّل |
| `maxMessagesPerMinute` | INT | DEFAULT 5 | الحد الأقصى للرسائل/دقيقة |
| `maxMessagesPerHour` | INT | DEFAULT 50 | الحد الأقصى/ساعة |
| `blockDuration` | INT | DEFAULT 3600 | مدة الحظر (ثواني) |
| `whitelist` | TEXT | | القائمة البيضاء (JSON) |
| `blacklist` | TEXT | | القائمة السوداء (JSON) |
| `detectDuplicates` | BOOLEAN | DEFAULT true | كشف التكرار |
| `duplicateThreshold` | INT | DEFAULT 3 | عتبة التكرار |
| `detectLinks` | BOOLEAN | DEFAULT true | كشف الروابط |
| `detectPhoneNumbers` | BOOLEAN | DEFAULT false | كشف الأرقام |
| `autoBlockSpammers` | BOOLEAN | DEFAULT true | حظر تلقائي |
| `notifyAdmin` | BOOLEAN | DEFAULT true | إشعار المدير |
| `logViolations` | BOOLEAN | DEFAULT true | تسجيل المخالفات |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإنشاء |
| `updatedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | آخر تحديث |

---

### 1️⃣2️⃣ `whatsapp_sessions` - جلسات WhatsApp

**الغرض:** إدارة جلسات WhatsApp

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `sessionId` | VARCHAR(100) | UNIQUE, NOT NULL | معرف الجلسة |
| `phone` | VARCHAR(30) | | رقم الهاتف |
| `status` | VARCHAR(20) | DEFAULT 'disconnected' | الحالة |
| `qrCode` | TEXT | | QR Code |
| `isActive` | BOOLEAN | DEFAULT false | نشطة |
| `lastConnected` | TIMESTAMP | | آخر اتصال |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإنشاء |
| `updatedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | آخر تحديث |

---

### 1️⃣3️⃣ `telegram_config` - إعدادات Telegram ⭐

**الغرض:** إعدادات بوت Telegram الشاملة

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `botToken` | VARCHAR(255) | | توكن البوت |
| `adminChatId` | VARCHAR(50) | | معرف المشرف الأساسي |
| `adminChatIds` | TEXT | | مشرفين إضافيين (مفصولة بفاصلة) |
| `isActive` | BOOLEAN | DEFAULT false | البوت مفعّل |
| `notifyOnNewMessage` | BOOLEAN | DEFAULT true | إشعار رسالة جديدة |
| `notifyOnError` | BOOLEAN | DEFAULT true | إشعار خطأ |
| `notifyOnBlock` | BOOLEAN | DEFAULT true | إشعار حظر |
| `forwardEnabled` | BOOLEAN | DEFAULT false | إعادة التوجيه مفعّلة |
| `forwardKeywords` | TEXT | | الكلمات المفتاحية (مفصولة بفاصلة) |
| `forwardAllMessages` | BOOLEAN | DEFAULT false | توجيه جميع الرسائل |
| `includeContactInfo` | BOOLEAN | DEFAULT true | تضمين معلومات العميل |
| `customWelcomeMessage` | TEXT | | رسالة ترحيب مخصصة |
| `dailyReportEnabled` | BOOLEAN | DEFAULT false | تقرير يومي |
| `dailyReportTime` | VARCHAR(10) | DEFAULT '09:00' | وقت التقرير اليومي |
| `weeklyReportEnabled` | BOOLEAN | DEFAULT false | تقرير أسبوعي |
| `enableInlineKeyboards` | BOOLEAN | DEFAULT true | الأزرار التفاعلية |
| `allowSendToWhatsapp` | BOOLEAN | DEFAULT true | السماح بإرسال لـ WhatsApp |
| `allowContactManagement` | BOOLEAN | DEFAULT true | السماح بإدارة جهات الاتصال |
| `allowBroadcast` | BOOLEAN | DEFAULT true | السماح بالبث |
| `replySignature` | VARCHAR(100) | | التوقيع في الردود |
| `enableQuickReplies` | BOOLEAN | DEFAULT true | الردود السريعة |
| `enableAnalytics` | BOOLEAN | DEFAULT true | التحليلات |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإنشاء |
| `updatedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | آخر تحديث |

**الصلاحيات:**
- ✅ القراءة: Admin فقط
- ✅ التحديث: Admin فقط

---

### 1️⃣4️⃣ `telegram_forward_log` - سجل توجيه Telegram

**الغرض:** تتبع الرسائل الموجهة

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `messageId` | VARCHAR(100) | NOT NULL | معرف الرسالة |
| `senderPhone` | VARCHAR(30) | | رقم المرسل |
| `senderName` | VARCHAR(100) | | اسم المرسل |
| `messageContent` | TEXT | NOT NULL | المحتوى |
| `matchedKeyword` | VARCHAR(255) | | الكلمة المطابقة |
| `telegramMessageId` | VARCHAR(100) | | معرف رسالة Telegram |
| `status` | VARCHAR(20) | DEFAULT 'pending' | الحالة (sent/failed) |
| `error` | TEXT | | رسالة الخطأ |
| `timestamp` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | التاريخ |

---

### 1️⃣5️⃣ `scheduled_messages` - الرسائل المجدولة

**الغرض:** جدولة رسائل للإرسال لاحقاً

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `platform` | VARCHAR(20) | NOT NULL | المنصة |
| `recipient` | VARCHAR(100) | NOT NULL | المستلم |
| `recipientType` | VARCHAR(20) | DEFAULT 'individual' | نوع (individual/group/broadcast) |
| `message` | TEXT | NOT NULL | الرسالة |
| `mediaUrl` | TEXT | | رابط الوسائط |
| `scheduledFor` | TIMESTAMP | NOT NULL | موعد الإرسال |
| `status` | VARCHAR(20) | DEFAULT 'pending' | الحالة (pending/sent/failed) |
| `sentAt` | TIMESTAMP | | تاريخ الإرسال |
| `error` | TEXT | | رسالة الخطأ |
| `repeatType` | VARCHAR(20) | DEFAULT 'once' | نوع التكرار (once/daily/weekly) |
| `repeatUntil` | TIMESTAMP | | التكرار حتى |
| `executionCount` | INT | DEFAULT 0 | عدد التنفيذات |
| `createdBy` | INT | FK → users | المنشئ |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإنشاء |
| `updatedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | آخر تحديث |

---

### 1️⃣6️⃣ `auto_reply_schedule` - جدول الردود التلقائية

**الغرض:** ساعات العمل والردود التلقائية

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `isActive` | BOOLEAN | DEFAULT true | مفعّل |
| `timezone` | VARCHAR(50) | DEFAULT 'Asia/Riyadh' | المنطقة الزمنية |
| `workStartHour` | INT | DEFAULT 9 | بداية الدوام |
| `workEndHour` | INT | DEFAULT 17 | نهاية الدوام |
| `workDays` | VARCHAR(30) | DEFAULT '1,2,3,4,5' | أيام العمل |
| `outsideHoursMessage` | TEXT | | رسالة خارج الدوام |
| `holidayMessage` | TEXT | | رسالة العطلات |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإنشاء |
| `updatedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | آخر تحديث |

---

### 1️⃣7️⃣ `bot_settings` - إعدادات البوت ⭐

**الغرض:** إعدادات شاملة للبوت (44 حقل!)

#### المجموعة الأساسية:
| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `isActive` | BOOLEAN | DEFAULT true | البوت مفعّل |
| `replyToGroups` | BOOLEAN | DEFAULT false | الرد في المجموعات |
| `welcomeMessage` | TEXT | | رسالة الترحيب |
| `defaultReply` | TEXT | | الرد الافتراضي |
| `errorMessage` | TEXT | | رسالة الخطأ |

#### ساعات العمل:
| `workingHoursEnabled` | BOOLEAN | DEFAULT false | ساعات العمل مفعّلة |
| `workingHours` | JSON | | ساعات العمل |
| `timezone` | VARCHAR(50) | DEFAULT 'Asia/Riyadh' | المنطقة الزمنية |
| `outOfOfficeMessage` | TEXT | | رسالة خارج الدوام |

#### حد المعدل:
| `rateLimitEnabled` | BOOLEAN | DEFAULT false | حد المعدل مفعّل |
| `maxRepliesPerHour` | INT | DEFAULT 60 | الحد الأقصى/ساعة |
| `maxRepliesPerDay` | INT | DEFAULT 500 | الحد الأقصى/يوم |
| `cooldownPeriod` | INT | DEFAULT 300 | فترة التهدئة (ثواني) |

#### قوائم VIP والاستبعاد:
| `vipNumbers` | TEXT | | أرقام VIP (JSON) |
| `excludedNumbers` | TEXT | | أرقام مستبعدة (JSON) |
| `bannedKeywords` | TEXT | | كلمات محظورة (JSON) |

#### رسائل تلقائية:
| `byeMessageEnabled` | BOOLEAN | DEFAULT false | رسالة الوداع |
| `byeMessage` | TEXT | | محتوى رسالة الوداع |
| `waitingMessageEnabled` | BOOLEAN | DEFAULT false | رسالة الانتظار |
| `waitingMessage` | TEXT | | محتوى رسالة الانتظار |
| `thankYouMessageEnabled` | BOOLEAN | DEFAULT false | رسالة الشكر |
| `thankYouMessage` | TEXT | | محتوى رسالة الشكر |

#### ذكاء اصطناعي ومتابعة:
| `contextTracking` | BOOLEAN | DEFAULT true | تتبع السياق |
| `conversationMemoryDays` | INT | DEFAULT 7 | أيام الذاكرة |
| `usePersonalizedReplies` | BOOLEAN | DEFAULT true | ردود مخصصة |
| `maxContextMessages` | INT | DEFAULT 10 | الحد الأقصى لسياق الرسائل |

#### الإشعارات والتقارير:
| `notifyOnKeywords` | TEXT | | كلمات الإشعار (JSON) |
| `notifyEmail` | VARCHAR(100) | | بريد الإشعارات |
| `dailyReportEnabled` | BOOLEAN | DEFAULT false | تقرير يومي |
| `dailyReportTime` | VARCHAR(10) | DEFAULT '09:00' | وقت التقرير |

#### الأمان:
| `securityLevel` | VARCHAR(20) | DEFAULT 'medium' | مستوى الأمان |
| `allowAnonymous` | BOOLEAN | DEFAULT true | السماح للمجهولين |
| `requireVerification` | BOOLEAN | DEFAULT false | يتطلب تحقق |
| `verificationMessage` | TEXT | | رسالة التحقق |
| `blockedMessageResponse` | TEXT | | رد المحظورين |

#### متقدم:
| `maxMessageLength` | INT | DEFAULT 1000 | الحد الأقصى لطول الرسالة |
| `enableAnalytics` | BOOLEAN | DEFAULT true | التحليلات |
| `enableLogging` | BOOLEAN | DEFAULT true | السجلات |
| `debugMode` | BOOLEAN | DEFAULT false | وضع التصحيح |
| `customSettings` | JSON | | إعدادات مخصصة |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإنشاء |
| `updatedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | آخر تحديث |

**الصلاحيات:**
- ✅ القراءة: Admin / User
- ✅ التحديث: Admin فقط

---

### 1️⃣8️⃣ `workflows` - سير العمل

**الغرض:** سير عمل مخصص للأتمتة

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `name` | VARCHAR(100) | NOT NULL | اسم السير |
| `description` | TEXT | | الوصف |
| `trigger` | VARCHAR(50) | NOT NULL | المحفز (keyword/schedule) |
| `isActive` | BOOLEAN | DEFAULT true | مفعّل |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإنشاء |
| `updatedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | آخر تحديث |

---

### 1️⃣9️⃣ `workflow_steps` - خطوات سير العمل

**الغرض:** خطوات كل سير عمل

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `workflowId` | INT | FK → workflows | السير |
| `stepOrder` | INT | NOT NULL | الترتيب |
| `action` | VARCHAR(50) | NOT NULL | الإجراء (send/wait/condition) |
| `config` | JSON | NOT NULL | الإعدادات |
| `nextStepId` | INT | FK → workflow_steps | الخطوة التالية |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإنشاء |
| `updatedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | آخر تحديث |

---

### 2️⃣0️⃣ `workflow_sessions` - جلسات سير العمل

**الغرض:** تتبع تنفيذ سير العمل

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `workflowId` | INT | FK → workflows | السير |
| `contactId` | INT | FK → contacts | جهة الاتصال |
| `currentStepId` | INT | FK → workflow_steps | الخطوة الحالية |
| `status` | VARCHAR(20) | DEFAULT 'active' | الحالة (active/completed/failed) |
| `sessionData` | JSON | | بيانات الجلسة |
| `startedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | بداية الجلسة |
| `completedAt` | TIMESTAMP | | نهاية الجلسة |

---

### 2️⃣1️⃣ `products` - المنتجات (E-commerce)

**الغرض:** إدارة منتجات للبيع عبر البوت

| الحقل | النوع | القيود | الوصف |
|-------|------|--------|-------|
| `id` | INT | PK, AI | المعرف |
| `name` | VARCHAR(200) | NOT NULL | اسم المنتج |
| `description` | TEXT | | الوصف |
| `price` | DECIMAL(10,2) | NOT NULL | السعر |
| `currency` | VARCHAR(10) | DEFAULT 'SAR' | العملة |
| `stock` | INT | DEFAULT 0 | الكمية المتاحة |
| `category` | VARCHAR(50) | | التصنيف |
| `imageUrl` | TEXT | | رابط الصورة |
| `isActive` | BOOLEAN | DEFAULT true | متاح للبيع |
| `createdAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | تاريخ الإضافة |
| `updatedAt` | TIMESTAMP | DEFAULT CURRENT_TIMESTAMP | آخر تحديث |

---

## 🔐 ملخص الصلاحيات

### Admin (المدير):
- ✅ **كامل الصلاحيات** على جميع الجداول
- ✅ قراءة/كتابة/تحديث/حذف
- ✅ إدارة المستخدمين
- ✅ تغيير الإعدادات
- ✅ الوصول للسجلات

### User (المستخدم):
- ✅ القراءة: رسائله وجهات اتصاله
- ✅ الإنشاء: رسائل، جهات اتصال
- ❌ لا يمكن: تغيير الإعدادات، حذف البيانات، الوصول للسجلات

### System (النظام):
- ✅ إنشاء سجلات التدقيق تلقائياً
- ✅ تتبع التنفيذ
- ✅ سجل المخالفات

---

## 📊 العلاقات (Foreign Keys)

```
users ←→ audit_log (userId)
users ←→ keyword_rules (createdBy)
users ←→ scheduled_messages (createdBy)

contacts ←→ messages (phone)
contacts ←→ violations (contactId)
contacts ←→ workflow_sessions (contactId)

messages ←→ violations (messageId)
messages ←→ messages (replyTo - self reference)

blocked_words ←→ violations (blockedWordId)

workflows ←→ workflow_steps (workflowId)
workflows ←→ workflow_sessions (workflowId)
workflow_steps ←→ workflow_steps (nextStepId - self reference)
workflow_steps ←→ workflow_sessions (currentStepId)
```

---

## 🚀 إنشاء قاعدة البيانات

### 1. إنشاء قاعدة البيانات:
```sql
CREATE DATABASE nexusflow 
CHARACTER SET utf8mb4 
COLLATE utf8mb4_unicode_ci;

USE nexusflow;
```

### 2. تطبيق Schema:
```bash
npm run db:push
```

### 3. تطبيق Migrations:
```bash
mysql -u root -p nexusflow < migrations/add_bot_settings_fields.sql
mysql -u root -p nexusflow < migrations/add_telegram_advanced_features.sql
```

### 4. صلاحيات المستخدم (اختياري):
```sql
-- إنشاء مستخدم للتطبيق
CREATE USER 'nexusflow_user'@'localhost' IDENTIFIED BY 'secure_password';

-- منح الصلاحيات
GRANT SELECT, INSERT, UPDATE, DELETE ON nexusflow.* TO 'nexusflow_user'@'localhost';

-- تطبيق التغييرات
FLUSH PRIVILEGES;
```

---

## 📈 إحصائيات قاعدة البيانات

| البيان | العدد |
|--------|-------|
| **إجمالي الجداول** | 21 |
| **إجمالي الحقول** | ~290 حقل |
| **العلاقات (FK)** | 15 علاقة |
| **الفهارس** | ~25 فهرس |
| **الإعدادات القابلة للتخصيص** | 100+ إعداد |

---

## 🔧 صيانة قاعدة البيانات

### نسخ احتياطي:
```bash
mysqldump -u root -p nexusflow > backup_$(date +%Y%m%d).sql
```

### استعادة:
```bash
mysql -u root -p nexusflow < backup_20260307.sql
```

### تنظيف:
```sql
-- حذف الرسائل القديمة (أكثر من 6 أشهر)
DELETE FROM messages WHERE timestamp < DATE_SUB(NOW(), INTERVAL 6 MONTH);

-- حذف السجلات المؤقتة
TRUNCATE TABLE telegram_forward_log;
```

---

## 📚 موارد إضافية

- 📘 [README.md](./README.md) - دليل المشروع
- 📘 [TELEGRAM_BOT_UPDATES.md](./TELEGRAM_BOT_UPDATES.md) - البوت
- 📘 [REQUIREMENTS.md](./REQUIREMENTS.md) - المتطلبات

---

<div align="center">
  <b>📊 Database Schema v2.0 - NexusFlow</b>
  <br>
  <i>آخر تحديث: 2026-03-07</i>
</div>
