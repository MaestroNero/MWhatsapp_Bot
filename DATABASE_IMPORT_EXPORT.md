# 📊 استيراد وتصدير قاعدة البيانات - NexusFlow

## 🎯 الملفات المتاحة

### 1. **database_schema_export.sql** ⭐
ملف SQL شامل يحتوي على:
- ✅ CREATE DATABASE statement
- ✅ 22 جدول (Users, Messages, Contacts, Products, Orders, وغيرها)
- ✅ جميع الفهارس (Indexes)
- ✅ جميع العلاقات (Foreign Keys)
- ✅ 3 Views (عروض)
- ✅ 3 Stored Procedures (إجراءات مخزنة)
- ✅ 2 Events (أحداث مجدولة)
- ✅ بيانات افتراضية (Admin user, Templates, Keyword Rules)

---

## 🚀 طرق الاستيراد والتصدير

### ⬇️ استيراد Schema الكامل (إنشاء قاعدة جديدة)

#### الطريقة 1: باستخدام mysql CLI
```bash
cd "/home/nero/Downloads/qcdma work /Chat-Enhance"
mysql -u root -p < database_schema_export.sql
```

#### الطريقة 2: استيراد لقاعدة موجودة
```bash
mysql -u root -p nexusflow < database_schema_export.sql
```

#### الطريقة 3: استيراد باستخدام npm script
```bash
npm run db:import
```

---

### ⬆️ تصدير قاعدة البيانات

#### 1. تصدير Schema فقط (بدون بيانات)
```bash
mysqldump -u root -p \
  --no-data \
  --routines \
  --events \
  --triggers \
  nexusflow > nexusflow_schema_only.sql
```

#### 2. تصدير البيانات فقط (بدون Schema)
```bash
mysqldump -u root -p \
  --no-create-info \
  --complete-insert \
  nexusflow > nexusflow_data_only.sql
```

#### 3. تصدير كامل (Schema + البيانات)
```bash
mysqldump -u root -p \
  --complete-insert \
  --routines \
  --events \
  --triggers \
  --hex-blob \
  nexusflow > nexusflow_full_backup_$(date +%Y%m%d).sql
```

#### 4. تصدير مضغوط (لحفظ المساحة)
```bash
mysqldump -u root -p nexusflow | gzip > nexusflow_backup_$(date +%Y%m%d).sql.gz
```

#### 5. استيراد من ملف مضغوط
```bash
gunzip < nexusflow_backup_20260307.sql.gz | mysql -u root -p nexusflow
```

---

### 🔄 سيناريوهات الاستخدام

#### السيناريو 1: إنشاء قاعدة بيانات جديدة
```bash
# الخطوة 1: إنشاء قاعدة البيانات والجداول
mysql -u root -p < database_schema_export.sql

# الخطوة 2: التحقق من الإنشاء
mysql -u root -p -e "USE nexusflow; SHOW TABLES;"
```

#### السيناريو 2: نسخ احتياطي يومي
```bash
# إنشاء مجلد النسخ الاحتياطية
mkdir -p backups

# نسخ احتياطي مع timestamp
mysqldump -u root -pMohammed771755612 \
  --complete-insert \
  --routines \
  --events \
  nexusflow > "backups/nexusflow_$(date +%Y%m%d_%H%M%S).sql"
```

#### السيناريو 3: نقل قاعدة البيانات لخادم آخر
```bash
# على الخادم القديم (تصدير)
mysqldump -u root -p nexusflow | gzip > nexusflow_transfer.sql.gz

# نقل الملف للخادم الجديد
scp nexusflow_transfer.sql.gz user@newserver:/tmp/

# على الخادم الجديد (استيراد)
gunzip < /tmp/nexusflow_transfer.sql.gz | mysql -u root -p nexusflow
```

#### السيناريو 4: نسخ احتياطي لجدول واحد
```bash
# تصدير جدول messages فقط
mysqldump -u root -p nexusflow messages > messages_backup.sql

# استيراده
mysql -u root -p nexusflow < messages_backup.sql
```

#### السيناريو 5: استعادة من نسخة احتياطية
```bash
# حذف قاعدة البيانات الحالية (احذر!)
mysql -u root -p -e "DROP DATABASE IF EXISTS nexusflow;"

# استعادة من النسخة الاحتياطية
mysql -u root -p < backups/nexusflow_20260307_103045.sql
```

---

## 📦 ما يحتويه database_schema_export.sql

### الجداول (22 جدول):
1. **users** - المستخدمين (14 حقل)
2. **audit_log** - سجل التدقيق (8 حقول)
3. **contacts** - جهات الاتصال (19 حقل)
4. **messages** - الرسائل (18 حقل)
5. **groups_table** - المجموعات (9 حقول)
6. **keyword_rules** - قواعد الكلمات (16 حقل)
7. **templates** - القوالب (11 حقل)
8. **blocked_words** - الكلمات المحظورة (10 حقول)
9. **violations** - المخالفات (14 حقل)
10. **ai_config** - إعدادات AI (17 حقل)
11. **anti_spam_config** - مكافحة Spam (19 حقل)
12. **whatsapp_sessions** - جلسات WhatsApp (10 حقول)
13. **telegram_config** - إعدادات Telegram (25 حقل) ⭐
14. **telegram_forward_log** - سجل Telegram (10 حقول)
15. **scheduled_messages** - الرسائل المجدولة (18 حقل)
16. **auto_reply_schedule** - جدول الردود (10 حقول)
17. **bot_settings** - إعدادات البوت (44 حقل) ⭐
18. **workflows** - سير العمل (8 حقول)
19. **workflow_steps** - خطوات Workflow (10 حقول)
20. **workflow_sessions** - جلسات Workflow (9 حقول)
21. **products** - المنتجات (12 حقل)
22. **orders** - الطلبات (17 حقل)

### Views (3 عروض):
- **v_message_stats** - إحصائيات الرسائل
- **v_contact_summary** - ملخص جهات الاتصال
- **v_daily_stats** - إحصائيات يومية

### Stored Procedures (3 إجراءات):
- **sp_clean_old_messages** - تنظيف الرسائل القديمة
- **sp_block_contact** - حظر جهة اتصال
- **sp_get_contact_report** - تقرير جهة اتصال

### Events (2 أحداث مجدولة):
- **evt_unblock_expired** - إلغاء الحظر المنتهي (كل ساعة)
- **evt_clean_old_audit_logs** - تنظيف السجلات القديمة (شهرياً)

### البيانات الافتراضية:
- لا يُشحن حساب افتراضي. أنشئ المدير محلياً عبر `scripts/bootstrap-admin.ts`
- ✅ 5 قوالب رسائل جاهزة
- ✅ 5 قواعد كلمات مفتاحية
- ✅ إعدادات افتراضية للبوت وTelegram وAI

---

## 🔐 الأمان

### تغيير كلمة مرور Admin بعد الاستيراد:
```sql
USE nexusflow;

-- عرض المستخدمين
SELECT id, username, role FROM users;

-- تغيير كلمة المرور (استخدم التطبيق لتشفير صحيح)
-- أو من واجهة التطبيق في Settings > Security
```

### إنشاء مستخدم قاعدة بيانات محدود الصلاحيات:
```sql
-- إنشاء مستخدم
CREATE USER 'nexusflow_app'@'localhost' IDENTIFIED BY 'كلمة_مرور_قوية';

-- منح صلاحيات
GRANT SELECT, INSERT, UPDATE, DELETE ON nexusflow.* TO 'nexusflow_app'@'localhost';
GRANT EXECUTE ON nexusflow.* TO 'nexusflow_app'@'localhost';

-- تطبيق التغييرات
FLUSH PRIVILEGES;
```

---

## 🛠️ أوامر مفيدة

### التحقق من حجم قاعدة البيانات:
```sql
SELECT 
  table_schema AS 'Database',
  ROUND(SUM(data_length + index_length) / 1024 / 1024, 2) AS 'Size (MB)'
FROM information_schema.TABLES 
WHERE table_schema = 'nexusflow'
GROUP BY table_schema;
```

### عرض جميع الجداول مع عدد الصفوف:
```sql
SELECT 
  TABLE_NAME,
  TABLE_ROWS,
  ROUND((DATA_LENGTH + INDEX_LENGTH) / 1024 / 1024, 2) AS 'Size (MB)'
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = 'nexusflow'
ORDER BY TABLE_ROWS DESC;
```

### تحسين جميع الجداول:
```sql
USE nexusflow;
-- تشغيل OPTIMIZE لكل جدول
OPTIMIZE TABLE users, contacts, messages, groups_table, keyword_rules,
  templates, blocked_words, violations, ai_config, anti_spam_config,
  whatsapp_sessions, telegram_config, scheduled_messages, bot_settings,
  workflows, products, orders;
```

### إعادة بناء الفهارس:
```sql
USE nexusflow;
ANALYZE TABLE users, contacts, messages;
```

---

## 📅 جدولة نسخ احتياطي تلقائي (Cron)

### إضافة Cron Job للنسخ الاحتياطي اليومي:
```bash
# تحرير crontab
crontab -e

# إضافة السطر التالي (نسخ احتياطي في 2 صباحاً يومياً)
0 2 * * * /usr/bin/mysqldump -u root -pMohammed771755612 --complete-insert nexusflow > /home/nero/backups/nexusflow_$(date +\%Y\%m\%d).sql 2>&1
```

### سكريبت نسخ احتياطي متقدم:
```bash
#!/bin/bash
# backup.sh

BACKUP_DIR="/home/nero/backups"
DATE=$(date +%Y%m%d_%H%M%S)
DB_NAME="nexusflow"
DB_USER="root"
DB_PASS="Mohammed771755612"

# إنشاء مجلد النسخ الاحتياطية
mkdir -p "$BACKUP_DIR"

# نسخ احتياطي
mysqldump -u "$DB_USER" -p"$DB_PASS" \
  --complete-insert \
  --routines \
  --events \
  --single-transaction \
  "$DB_NAME" | gzip > "$BACKUP_DIR/${DB_NAME}_${DATE}.sql.gz"

# حذف النسخ الاحتياطية الأقدم من 30 يوم
find "$BACKUP_DIR" -name "${DB_NAME}_*.sql.gz" -mtime +30 -delete

echo "✅ Backup completed: ${DB_NAME}_${DATE}.sql.gz"
```

جعل السكريبت قابل للتنفيذ:
```bash
chmod +x backup.sh
```

---

## 🔧 استكشاف الأخطاء

### خطأ: "Access denied"
```bash
# تأكد من كلمة المرور
mysql -u root -p

# أو حدد كلمة المرور مباشرة (غير آمن!)
mysql -u root -pMohammed771755612
```

### خطأ: "Database already exists"
```sql
-- حذف قاعدة البيانات الموجودة (احذر!)
DROP DATABASE IF EXISTS nexusflow;

-- ثم استيراد من جديد
```

### خطأ: "Table already exists"
```sql
-- حذف جدول واحد
DROP TABLE IF EXISTS table_name;

-- أو إفراغه فقط
TRUNCATE TABLE table_name;
```

### استعادة جدول واحد فقط من النسخة الاحتياطية:
```bash
# استخراج جدول واحد
sed -n '/CREATE TABLE.*`messages`/,/UNLOCK TABLES/p' nexusflow_backup.sql > messages_only.sql

# استيراده
mysql -u root -p nexusflow < messages_only.sql
```

---

## 📊 مقارنة النسخ الاحتياطية

### المقارنة بين نسختين:
```bash
# عرض الفروقات
diff nexusflow_backup1.sql nexusflow_backup2.sql

# أو باستخدام أداة مرئية
meld nexusflow_backup1.sql nexusflow_backup2.sql
```

---

## 🎓 أمثلة عملية

### مثال 1: نسخ احتياطي سريع قبل تحديث
```bash
# قبل التحديث
mysqldump -u root -p nexusflow > pre_update_backup.sql

# تشغيل التحديثات
npm run db:migrate

# إذا حدثت مشكلة، استعادة
mysql -u root -p nexusflow < pre_update_backup.sql
```

### مثال 2: نقل البيانات من Development إلى Production
```bash
# في Development
mysqldump -u root -p nexusflow_dev > dev_data.sql

# تعديل اسم قاعدة البيانات في الملف
sed -i 's/nexusflow_dev/nexusflow_prod/g' dev_data.sql

# في Production
mysql -u root -p nexusflow_prod < dev_data.sql
```

### مثال 3: استيراد بيانات من CSV
```sql
LOAD DATA LOCAL INFILE '/path/to/contacts.csv'
INTO TABLE contacts
FIELDS TERMINATED BY ','
ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 ROWS
(phone, name, email, category);
```

---

## 📚 الملفات ذات الصلة

- 📄 [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) - توثيق كامل للبنية
- 📄 [README.md](./README.md) - دليل المشروع
- 📄 [TELEGRAM_BOT_UPDATES.md](./TELEGRAM_BOT_UPDATES.md) - توثيق بوت Telegram

---

## ✅ checklist قبل الاستيراد

- [ ] نسخ احتياطي من قاعدة البيانات الحالية (إن وجدت)
- [ ] التحقق من إصدار MySQL (8.0+)
- [ ] التأكد من الصلاحيات (CREATE, INSERT, ALTER)
- [ ] التحقق من المساحة المتاحة على القرص
- [ ] اختبار الاتصال بقاعدة البيانات
- [ ] تحديث ملف `.env` بمعلومات الاتصال الصحيحة

---

## 🆘 الدعم

إذا واجهت مشاكل:
1. تحقق من السجلات: `/var/log/mysql/error.log`
2. راجع صلاحيات المستخدم
3. تأكد من نسخة MySQL 8.0+
4. تحقق من UTF8MB4 support

---

<div align="center">
  <b>📊 NexusFlow Database Management</b>
  <br>
  <i>آخر تحديث: 2026-03-07</i>
</div>
