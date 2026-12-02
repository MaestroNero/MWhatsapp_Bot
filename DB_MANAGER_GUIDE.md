# 🗄️ دليل استخدام مدير قاعدة البيانات NexusFlow
# NexusFlow Database Manager Guide

> سكريبت قوي ومتكامل لإدارة النسخ الاحتياطي والاستعادة لقاعدة بيانات NexusFlow
> Powerful and comprehensive script for managing NexusFlow database backups and restoration

---

## 📋 المحتويات | Table of Contents

1. [البداية السريعة](#-البداية-السريعة--quick-start)
2. [الميزات](#-الميزات--features)
3. [التثبيت](#-التثبيت--installation)
4. [الاستخدام](#-الاستخدام--usage)
5. [الأوامر](#-الأوامر--commands)
6. [الوضع التفاعلي](#-الوضع-التفاعلي--interactive-mode)
7. [الجدولة التلقائية](#-الجدولة-التلقائية--automated-scheduling)
8. [الأمثلة العملية](#-الأمثلة-العملية--practical-examples)
9. [استكشاف الأخطاء](#-استكشاف-الأخطاء--troubleshooting)
10. [الأمان](#-الأمان--security)

---

## 🚀 البداية السريعة | Quick Start

### إعداد أولي | Initial Setup

```bash
# 1. جعل السكريبت قابلاً للتنفيذ
chmod +x db-manager.sh

# 2. تحرير بيانات الاتصال (إذا لزم الأمر)
nano db-manager.sh
# عدل: DB_USER, DB_PASS, DB_HOST, DB_NAME

# 3. اختبار الاتصال
./db-manager.sh test
```

### أوامر أساسية | Basic Commands

```bash
# نسخة احتياطية كاملة
./db-manager.sh backup

# استعادة من ملف
./db-manager.sh restore backups/nexusflow_full_20260307_143045.sql.gz

# عرض جميع النسخ الاحتياطية
./db-manager.sh list

# الوضع التفاعلي (قائمة)
./db-manager.sh
```

---

## ✨ الميزات | Features

### 🔐 نسخ احتياطي متعدد الأنواع
- **Full Backup**: كامل السكيما والبيانات
- **Schema-Only**: الجداول والتراكيب فقط
- **Data-Only**: البيانات فقط بدون تراكيب

### 📦 ضغط تلقائي
- ضغط gzip تلقائي للملفات الكبيرة
- توفير المساحة حتى 90%

### ♻️ إدارة ذكية
- حذف تلقائي للنسخ القديمة (30+ يوم)
- عرض معلومات تفصيلية عن قاعدة البيانات
- قائمة بجميع النسخ المتاحة مع الأحجام

### 🎨 واجهة جميلة
- ألوان واضحة للنجاح/الخطأ/التحذير
- رسائل مفصلة باللغتين
- شريط تقدم وتأكيدات للعمليات الحساسة

### 🔁 وضعان للعمل
1. **CLI Mode**: أوامر سريعة من Terminal
2. **Interactive Mode**: قائمة تفاعلية سهلة

### 🔒 حماية البيانات
- تأكيد قبل الحذف/الاستبدال
- تحقق من الاتصال قبل كل عملية
- معالجة أخطاء شاملة

---

## 💾 التثبيت | Installation

### المتطلبات | Requirements

```bash
# تأكد من تثبيت MySQL/MariaDB
mysql --version
mysqldump --version

# تأكد من صلاحيات التنفيذ
ls -lh db-manager.sh
# يجب أن ترى: -rwxr-xr-x
```

### تكوين بيانات الاتصال | Configure Connection

افتح السكريبت وعدل هذه الأسطر في الأعلى:

```bash
nano db-manager.sh
```

```bash
# تكوين قاعدة البيانات
DB_NAME="nexusflow"          # اسم قاعدة البيانات
DB_USER="root"               # اسم المستخدم
DB_PASS="Mohammed771755612"  # كلمة المرور
DB_HOST="localhost"          # عنوان الخادم

# مجلدات النسخ الاحتياطي
BACKUP_DIR="./backups"                        # مجلد حفظ النسخ
SCHEMA_FILE="./database_schema_export.sql"    # ملف السكيما
```

### اختبار الإعداد | Test Setup

```bash
# اختبار الاتصال
./db-manager.sh test

# يجب أن ترى:
# ✅ Connection successful!
```

---

## 📖 الاستخدام | Usage

### الصيغة العامة | General Syntax

```bash
./db-manager.sh [command] [options]
```

### عرض المساعدة | Show Help

```bash
./db-manager.sh help
# أو
./db-manager.sh --help
# أو
./db-manager.sh -h
```

---

## 🛠️ الأوامر | Commands

### 1. النسخ الاحتياطي الكامل | Full Backup

```bash
./db-manager.sh backup
```

**ماذا يفعل:**
- ينشئ نسخة كاملة من قاعدة البيانات
- يشمل: الجداول، البيانات، الـ Triggers، Events، Stored Procedures
- يضغط الملف تلقائياً بصيغة `.sql.gz`
- يحفظ في: `backups/nexusflow_full_YYYYMMDD_HHMMSS.sql.gz`

**المخرجات:**
```
================================
   Full Database Backup
================================

ℹ️  Starting backup...
ℹ️  Database: nexusflow
ℹ️  File: backups/nexusflow_full_20260307_143045.sql.gz
✅ Backup completed!
ℹ️  Size: 2.3M
ℹ️  Location: backups/nexusflow_full_20260307_143045.sql.gz
```

---

### 2. نسخ السكيما فقط | Schema-Only Backup

```bash
./db-manager.sh backup-schema
```

**ماذا يفعل:**
- ينشئ نسخة من البنية فقط (بدون بيانات)
- مفيد لـ: إنشاء قاعدة بيانات فارغة في بيئة جديدة
- حجم صغير جداً (KB)

**يشمل:**
- CREATE TABLE statements
- Indexes & Foreign Keys
- Views
- Stored Procedures
- Triggers
- Events

**الملف:** `backups/nexusflow_schema_YYYYMMDD_HHMMSS.sql`

---

### 3. نسخ البيانات فقط | Data-Only Backup

```bash
./db-manager.sh backup-data
```

**ماذا يفعل:**
- ينسخ البيانات فقط (بدون CREATE TABLE)
- مفيد لـ: نقل البيانات بين قواعد بيانات بنفس البنية
- يستخدم `--complete-insert` لضمان التوافق

**الملف:** `backups/nexusflow_data_YYYYMMDD_HHMMSS.sql.gz`

---

### 4. الاستعادة من ملف | Restore from File

```bash
./db-manager.sh restore <backup-file>
```

**أمثلة:**

```bash
# استعادة من نسخة كاملة مضغوطة
./db-manager.sh restore backups/nexusflow_full_20260307_143045.sql.gz

# استعادة من ملف SQL عادي
./db-manager.sh restore backups/nexusflow_schema_20260307.sql
```

**⚠️ تحذير:**
- سيستبدل جميع البيانات الحالية!
- يطلب تأكيد قبل التنفيذ: `Are you sure? (yes/no):`
- اكتب `yes` بالكامل للمتابعة

**المخرجات:**
```
================================
   Restore Database
================================

⚠️  This will OVERWRITE the current database!
ℹ️  Database: nexusflow
ℹ️  File: backups/nexusflow_full_20260307_143045.sql.gz

Are you sure? (yes/no): yes

ℹ️  Restoring database...
✅ Database restored successfully!
```

---

### 5. استيراد السكيما | Import Schema

```bash
./db-manager.sh import-schema
```

**ماذا يفعل:**
- يستورد من ملف `database_schema_export.sql`
- ينشئ جميع الجداول والعلاقات
- يضيف البيانات الافتراضية:
  - لا يُشحن حساب افتراضي (أنشئ المدير عبر `scripts/bootstrap-admin.ts`)
  - 5 قوالب رسائل
  - 5 قواعد keywords
  - إعدادات افتراضية

**متى تستخدمه:**
- إعداد قاعدة بيانات جديدة لأول مرة
- إعادة بناء البنية بعد تجارب فاشلة
- إنشاء بيئة تطوير جديدة

---

### 6. قائمة النسخ الاحتياطية | List Backups

```bash
./db-manager.sh list
```

**المخرجات:**
```
================================
   Available Backups
================================

Full Backups:
  backups/nexusflow_full_20260307_143045.sql.gz  2.3M  Mar 7 14:30
  backups/nexusflow_full_20260306_120000.sql.gz  2.1M  Mar 6 12:00

Schema Backups:
  backups/nexusflow_schema_20260307_140000.sql  45K  Mar 7 14:00

Data Backups:
  backups/nexusflow_data_20260305_100000.sql.gz  1.8M  Mar 5 10:00
```

---

### 7. تنظيف النسخ القديمة | Clean Old Backups

```bash
./db-manager.sh clean [days]
```

**أمثلة:**

```bash
# حذف النسخ الأقدم من 30 يوم (افتراضي)
./db-manager.sh clean

# حذف النسخ الأقدم من 7 أيام
./db-manager.sh clean 7

# حذف النسخ الأقدم من 90 يوم
./db-manager.sh clean 90
```

**المخرجات:**
```
================================
   Clean Old Backups
================================

ℹ️  Removing backups older than 7 days...
✅ Deleted 3 old backup(s)
```

---

### 8. معلومات قاعدة البيانات | Database Info

```bash
./db-manager.sh info
```

**المخرجات:**
```
================================
   Database Information
================================

ℹ️  Fetching database information...

Database Name: nexusflow
Size: 45.67 MB
Tables: 22

Top 10 Largest Tables:
+-------------------------+-------------+-----------+
| TABLE_NAME              | TABLE_ROWS  | Size (MB) |
+-------------------------+-------------+-----------+
| messages                |      15420  |    12.45  |
| audit_log               |       8901  |     8.23  |
| telegram_forward_log    |       5632  |     5.67  |
| contacts                |       2341  |     3.45  |
| scheduled_messages      |       1203  |     2.34  |
| keyword_rules           |        156  |     0.89  |
| templates               |         78  |     0.45  |
| users                   |         12  |     0.23  |
| bot_settings            |          1  |     0.12  |
| telegram_config         |          1  |     0.08  |
+-------------------------+-------------+-----------+
```

---

### 9. اختبار الاتصال | Test Connection

```bash
./db-manager.sh test
```

**نجح:**
```
ℹ️  Testing connection...
✅ Connection successful!
```

**فشل:**
```
ℹ️  Testing connection...
❌ Connection failed!
```

**الأسباب المحتملة للفشل:**
- بيانات اتصال خاطئة (username/password)
- MySQL غير مشغل
- قاعدة البيانات غير موجودة
- صلاحيات غير كافية

---

## 🎮 الوضع التفاعلي | Interactive Mode

### تشغيل القائمة | Launch Menu

```bash
./db-manager.sh
# (بدون أي معاملات)
```

### شاشة القائمة | Menu Screen

```
================================
   NexusFlow Database Manager
================================

1. Full Backup (Schema + Data)
2. Schema-Only Backup
3. Data-Only Backup
4. Restore from File
5. Import Schema (Create Tables)
6. List Backups
7. Clean Old Backups (30+ days)
8. Show Database Info
9. Test Connection
0. Exit

Choose option: _
```

### الاستخدام | Usage

1. اختر رقم العملية (0-9)
2. اضغط Enter
3. اتبع التعليمات (إن وُجِدت)
4. تعود للقائمة تلقائياً

**مثال - استعادة من الوضع التفاعلي:**

```
Choose option: 4

Enter backup file path: backups/nexusflow_full_20260307_143045.sql.gz

================================
   Restore Database
================================

⚠️  This will OVERWRITE the current database!
ℹ️  Database: nexusflow
ℹ️  File: backups/nexusflow_full_20260307_143045.sql.gz

Are you sure? (yes/no): yes

ℹ️  Restoring database...
✅ Database restored successfully!

[Press Enter to return to menu]
```

---

## ⏰ الجدولة التلقائية | Automated Scheduling

### إعداد Cron Job

#### نسخة احتياطية يومية في 2 صباحاً

```bash
# فتح محرر crontab
crontab -e

# أضف هذا السطر:
0 2 * * * /home/nero/Downloads/qcdma\ work\ /Chat-Enhance/db-manager.sh backup >> /home/nero/Downloads/qcdma\ work\ /Chat-Enhance/backup.log 2>&1
```

#### نسخة احتياطية كل 6 ساعات

```bash
0 */6 * * * /path/to/db-manager.sh backup
```

#### تنظيف أسبوعي (كل أحد 3 صباحاً)

```bash
0 3 * * 0 /path/to/db-manager.sh clean 30
```

### سكريبت جدولة متقدم | Advanced Scheduling Script

أنشئ ملف `auto-backup.sh`:

```bash
#!/bin/bash

# مسار السكريبت
SCRIPT_DIR="/home/nero/Downloads/qcdma work /Chat-Enhance"
DB_MANAGER="$SCRIPT_DIR/db-manager.sh"
LOG_FILE="$SCRIPT_DIR/logs/backup.log"

# إنشاء مجلد اللوجات
mkdir -p "$SCRIPT_DIR/logs"

# تاريخ للوج
DATE=$(date +"%Y-%m-%d %H:%M:%S")

# تسجيل البداية
echo "[$DATE] Starting automated backup..." >> "$LOG_FILE"

# تنفيذ النسخ الاحتياطي
"$DB_MANAGER" backup >> "$LOG_FILE" 2>&1

# تسجيل النتيجة
if [ $? -eq 0 ]; then
    echo "[$DATE] ✅ Backup completed successfully" >> "$LOG_FILE"
    
    # تنظيف النسخ القديمة (أكثر من 30 يوم)
    "$DB_MANAGER" clean 30 >> "$LOG_FILE" 2>&1
    echo "[$DATE] ✅ Old backups cleaned" >> "$LOG_FILE"
else
    echo "[$DATE] ❌ Backup FAILED" >> "$LOG_FILE"
fi

echo "" >> "$LOG_FILE"
```

**جعله قابلاً للتنفيذ:**
```bash
chmod +x auto-backup.sh
```

**إضافته لـ Cron:**
```bash
crontab -e

# نسخة احتياطية يومية 2 صباحاً
0 2 * * * /path/to/auto-backup.sh
```

### مراقبة اللوجات | Monitor Logs

```bash
# عرض آخر 50 سطر
tail -n 50 logs/backup.log

# مراقبة حية
tail -f logs/backup.log
```

---

## 💡 الأمثلة العملية | Practical Examples

### 1. نسخة احتياطية قبل التحديث

```bash
# قبل تحديث التطبيق أو السكيما
./db-manager.sh backup

# تنفيذ التحديث
npm run migrate

# إذا فشل، استعادة النسخة
./db-manager.sh restore backups/nexusflow_full_YYYYMMDD_HHMMSS.sql.gz
```

---

### 2. نقل من بيئة تطوير لإنتاج

```bash
# في سيرفر التطوير (Development)
./db-manager.sh backup

# نسخ الملف للسيرفر الآخر
scp backups/nexusflow_full_20260307.sql.gz user@production-server:/tmp/

# في سيرفر الإنتاج (Production)
./db-manager.sh restore /tmp/nexusflow_full_20260307.sql.gz
```

---

### 3. إنشاء نسخة تجريبية للاختبار

```bash
# نسخة احتياطية من الإنتاج
./db-manager.sh backup

# إنشاء قاعدة بيانات جديدة للاختبار
mysql -u root -p -e "CREATE DATABASE nexusflow_test;"

# تعديل DB_NAME في السكريبت مؤقتاً أو:
mysql -u root -p nexusflow_test < backups/nexusflow_full_20260307_143045.sql.gz
```

---

### 4. استعادة جدول واحد فقط

```bash
# استخراج جدول معين من النسخة
gunzip -c backups/nexusflow_full_20260307.sql.gz | sed -n '/CREATE TABLE `contacts`/,/UNLOCK TABLES/p' > contacts_only.sql

# استعادة الجدول
mysql -u root -p nexusflow < contacts_only.sql
```

---

### 5. نسخة احتياطية سريعة قبل تجربة خطيرة

```bash
# نسخة احتياطية فورية
./db-manager.sh backup

# تجربة الكود الخطير
npm run dangerous-operation

# إذا حصل خطأ:
./db-manager.sh list  # اختر آخر ملف
./db-manager.sh restore backups/nexusflow_full_20260307_143045.sql.gz
```

---

### 6. مقارنة نسختين

```bash
# استخراج النسختين
gunzip backups/nexusflow_full_20260307.sql.gz
gunzip backups/nexusflow_full_20260306.sql.gz

# مقارنة البنية
diff backups/nexusflow_full_20260307.sql backups/nexusflow_full_20260306.sql > changes.txt

# مراجعة التغييرات
less changes.txt
```

---

### 7. نسخ احتياطي اختياري لجداول معينة

```bash
# تعديل مؤقت للسكريبت أو تنفيذ مباشر:
mysqldump -u root -p nexusflow \
  contacts messages templates \
  --complete-insert \
  --single-transaction \
  | gzip > backups/critical_tables_only.sql.gz
```

---

## 🔧 استكشاف الأخطاء | Troubleshooting

### المشكلة: `❌ Connection failed!`

**الأسباب المحتملة:**

1. **بيانات اتصال خاطئة**
   ```bash
   # تحقق من بيانات الاتصال
   mysql -u root -p -e "SHOW DATABASES;"
   
   # إذا نجح، تأكد من تطابق بيانات DB_USER و DB_PASS في السكريبت
   ```

2. **MySQL غير مشغل**
   ```bash
   # تحقق من حالة MySQL
   sudo systemctl status mysql
   # أو
   sudo systemctl status mariadb
   
   # تشغيل إذا كان متوقف
   sudo systemctl start mysql
   ```

3. **قاعدة البيانات غير موجودة**
   ```bash
   # عرض قواعد البيانات المتاحة
   mysql -u root -p -e "SHOW DATABASES;"
   
   # إنشاء قاعدة البيانات
   mysql -u root -p -e "CREATE DATABASE nexusflow;"
   ```

---

### المشكلة: `❌ Backup failed!`

**الحلول:**

1. **صلاحيات غير كافية**
   ```bash
   # منح صلاحيات كاملة للمستخدم
   mysql -u root -p -e "GRANT ALL PRIVILEGES ON nexusflow.* TO 'root'@'localhost';"
   mysql -u root -p -e "FLUSH PRIVILEGES;"
   ```

2. **مساحة القرص ممتلئة**
   ```bash
   # فحص المساحة المتاحة
   df -h
   
   # حذف نسخ قديمة
   ./db-manager.sh clean 7
   ```

3. **مشكلة في أذونات مجلد backups**
   ```bash
   # إصلاح الأذونات
   chmod 755 backups
   chown $USER:$USER backups
   ```

---

### المشكلة: `File not found: database_schema_export.sql`

**الحل:**
```bash
# تأكد من وجود الملف
ls -lh database_schema_export.sql

# إذا كان مفقوداً، اطلب من المطور إعادة إنشائه أو:
./db-manager.sh backup-schema
mv backups/nexusflow_schema_*.sql database_schema_export.sql
```

---

### المشكلة: `Permission denied` عند تشغيل السكريبت

**الحل:**
```bash
# إضافة صلاحيات التنفيذ
chmod +x db-manager.sh

# تأكد من الصلاحيات
ls -lh db-manager.sh
# يجب أن ترى: -rwxr-xr-x
```

---

### المشكلة: عملية Restore بطيئة جداً

**الأسباب:**

1. **ملف كبير جداً**
   - الحل: استخدم `pv` لعرض التقدم
   ```bash
   pv backups/large_file.sql.gz | gunzip | mysql -u root -p nexusflow
   ```

2. **Foreign Keys تبطئ العملية**
   - الحل: تعطيل مؤقت
   ```bash
   mysql -u root -p nexusflow -e "SET FOREIGN_KEY_CHECKS=0;"
   # تنفيذ الاستعادة
   mysql -u root -p nexusflow < backup.sql
   mysql -u root -p nexusflow -e "SET FOREIGN_KEY_CHECKS=1;"
   ```

---

### المشكلة: خطأ في استيراد السكيما

```
ERROR 1050 (42S01): Table 'users' already exists
```

**الحل 1 - حذف الجداول الموجودة:**
```bash
mysql -u root -p nexusflow -e "DROP DATABASE nexusflow;"
mysql -u root -p -e "CREATE DATABASE nexusflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
./db-manager.sh import-schema
```

**الحل 2 - إنشاء قاعدة بيانات جديدة:**
```bash
# تعديل DB_NAME في السكريبت لقاعدة جديدة
nano db-manager.sh
# غير DB_NAME="nexusflow" إلى DB_NAME="nexusflow_new"

# استيراد
./db-manager.sh import-schema
```

---

## 🔒 الأمان | Security

### 1. حماية بيانات الاتصال | Protect Credentials

**❌ لا تفعل:**
```bash
# كلمة المرور واضحة في السكريبت
DB_PASS="Mohammed771755612"

# تشغيل git commit مباشرة
git add db-manager.sh
git commit -m "Add db manager"
```

**✅ افعل:**

#### الطريقة 1: ملف `.my.cnf`

```bash
# إنشاء ملف إعدادات MySQL
cat > ~/.my.cnf << EOF
[client]
user=root
password=Mohammed771755612
host=localhost
EOF

# حماية الملف
chmod 600 ~/.my.cnf

# تعديل السكريبت لاستخدامه
# استبدل:
mysql -u "$DB_USER" -p"$DB_PASS" ...
# بـ:
mysql --defaults-file=~/.my.cnf ...
```

#### الطريقة 2: متغيرات البيئة

```bash
# في ملف .env
echo 'export DB_PASS="Mohammed771755612"' >> ~/.bashrc
source ~/.bashrc

# في السكريبت:
DB_PASS="${DB_PASS:-}"  # يقرأ من متغير البيئة
```

#### الطريقة 3: طلب كلمة المرور

```bash
# تعديل في السكريبت:
read -sp "Enter MySQL password: " DB_PASS
echo ""
```

---

### 2. حماية النسخ الاحتياطية | Secure Backups

```bash
# تشفير النسخة الاحتياطية
./db-manager.sh backup
openssl enc -aes-256-cbc -salt \
  -in backups/nexusflow_full_20260307.sql.gz \
  -out backups/nexusflow_full_20260307.sql.gz.enc
  
# حذف النسخة غير المشفرة
rm backups/nexusflow_full_20260307.sql.gz

# فك التشفير عند الحاجة
openssl enc -d -aes-256-cbc \
  -in backups/nexusflow_full_20260307.sql.gz.enc \
  -out backups/nexusflow_full_20260307.sql.gz
```

---

### 3. أذونات الملفات | File Permissions

```bash
# حماية السكريبت (قراءة وتنفيذ للمالك فقط)
chmod 700 db-manager.sh

# حماية مجلد النسخ الاحتياطية
chmod 700 backups

# حماية ملفات النسخ الاحتياطية
chmod 600 backups/*
```

---

### 4. تدقيق العمليات | Audit Operations

أضف تسجيل لجميع العمليات:

```bash
# في السكريبت، أضف في بداية كل دالة:
log_operation() {
    local OPERATION="$1"
    local LOG_FILE="audit.log"
    local TIMESTAMP=$(date +"%Y-%m-%d %H:%M:%S")
    local USER=$(whoami)
    
    echo "[$TIMESTAMP] USER=$USER OPERATION=$OPERATION" >> "$LOG_FILE"
}

# استخدام:
backup_full() {
    log_operation "FULL_BACKUP_START"
    # ... كود النسخ الاحتياطي
    log_operation "FULL_BACKUP_END"
}
```

---

### 5. نسخ احتياطي خارج الموقع | Off-site Backups

```bash
# نسخ تلقائي لسيرفر بعيد
./db-manager.sh backup

# رفع للسيرفر البعيد
LATEST_BACKUP=$(ls -t backups/nexusflow_full_*.sql.gz | head -1)
scp "$LATEST_BACKUP" user@remote-server:/backups/nexusflow/

# أو استخدام rsync
rsync -avz backups/ user@remote-server:/backups/nexusflow/
```

**استخدام S3 (AWS):**
```bash
# تثبيت AWS CLI
sudo apt install awscli

# تكوين
aws configure

# رفع للـ S3
LATEST_BACKUP=$(ls -t backups/nexusflow_full_*.sql.gz | head -1)
aws s3 cp "$LATEST_BACKUP" s3://my-backup-bucket/nexusflow/
```

---

## 📊 المراقبة والتنبيهات | Monitoring & Alerts

### إرسال تنبيه بريد إلكتروني عند فشل النسخ الاحتياطي

```bash
#!/bin/bash

# في auto-backup.sh
./db-manager.sh backup

if [ $? -ne 0 ]; then
    # إرسال بريد إلكتروني
    echo "Backup failed at $(date)" | mail -s "NexusFlow Backup FAILED" admin@example.com
fi
```

### استخدام Telegram للتنبيهات

```bash
#!/bin/bash

TELEGRAM_BOT_TOKEN="YOUR_BOT_TOKEN"
TELEGRAM_CHAT_ID="YOUR_CHAT_ID"

send_telegram() {
    local MESSAGE="$1"
    curl -s -X POST "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/sendMessage" \
        -d "chat_id=$TELEGRAM_CHAT_ID" \
        -d "text=$MESSAGE"
}

# في السكريبت
./db-manager.sh backup

if [ $? -eq 0 ]; then
    send_telegram "✅ NexusFlow backup completed successfully"
else
    send_telegram "❌ NexusFlow backup FAILED!"
fi
```

---

## 📝 الملاحظات النهائية | Final Notes

### نصائح للاستخدام الأمثل | Best Practices

1. **نسخ احتياطية منتظمة**: على الأقل يومياً
2. **اختبر الاستعادة**: جرب استعادة نسخة احتياطية شهرياً
3. **نسخ متعددة**: احتفظ بنسخ في أماكن مختلفة
4. **مراقبة اللوجات**: راجع سجلات النسخ الاحتياطي دورياً
5. **تحديث كلمات المرور**: غير كلمة مرور admin بعد الاستيراد

### الملفات المهمة | Important Files

```
Chat-Enhance/
├── db-manager.sh                      # السكريبت الرئيسي
├── database_schema_export.sql         # السكيما الكاملة
├── DATABASE_IMPORT_EXPORT.md          # دليل الاستيراد/التصدير
├── DB_MANAGER_GUIDE.md               # هذا الدليل
├── backups/                          # مجلد النسخ الاحتياطية
│   ├── nexusflow_full_*.sql.gz       # نسخ كاملة
│   ├── nexusflow_schema_*.sql        # نسخ السكيما
│   └── nexusflow_data_*.sql.gz       # نسخ البيانات
└── logs/                             # سجلات العمليات
    └── backup.log                    # سجل النسخ الاحتياطي
```

### الدعم | Support

إذا واجهت مشاكل:

1. **راجع هذا الدليل** - معظم المشاكل موثقة هنا
2. **تحقق من اللوجات** - `logs/backup.log`
3. **اختبر الاتصال** - `./db-manager.sh test`
4. **راجع صلاحيات MySQL** - تأكد من وجود GRANT للمستخدم

---

## 📞 الخلاصة | Summary

هذا السكريبت يوفر:

✅ **نسخ احتياطي تلقائي** - كامل، سكيما فقط، بيانات فقط  
✅ **استعادة سهلة** - من أي نسخة احتياطية  
✅ **إدارة ذكية** - حذف تلقائي للنسخ القديمة  
✅ **واجهتان** - CLI و Interactive Menu  
✅ **أمان** - تأكيدات وحماية بيانات  
✅ **مراقبة** - معلومات تفصيلية عن قاعدة البيانات  
✅ **جدولة** - دعم كامل لـ Cron Jobs  
✅ **توثيق شامل** - هذا الدليل!  

**ابدأ الآن:**
```bash
chmod +x db-manager.sh
./db-manager.sh test
./db-manager.sh backup
```

---

> **تحديث أخير:** 2026-03-07  
> **الإصدار:** 1.0  
> **المطور:** GitHub Copilot (Claude Sonnet 4.5)  
> **الترخيص:** MIT

---

**🎉 استمتع بإدارة قاعدة بياناتك بسهولة واحترافية!**
