#!/bin/bash

# ============================================================
# NexusFlow Database Backup & Restore Script
# Version: 1.0
# Date: 2026-03-07
# ============================================================

# تكوين قاعدة البيانات
DB_NAME="nexusflow"
DB_USER="root"
DB_PASS="Mohammed771755612"
DB_HOST="localhost"

# مجلدات النسخ الاحتياطي
BACKUP_DIR="./backups"
SCHEMA_FILE="./database_schema_export.sql"

# الألوان
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# ============================================================
# الدوال المساعدة
# ============================================================

print_header() {
    echo ""
    echo -e "${BLUE}================================${NC}"
    echo -e "${BLUE}   $1${NC}"
    echo -e "${BLUE}================================${NC}"
    echo ""
}

print_success() {
    echo -e "${GREEN}✅ $1${NC}"
}

print_error() {
    echo -e "${RED}❌ $1${NC}"
}

print_warning() {
    echo -e "${YELLOW}⚠️  $1${NC}"
}

print_info() {
    echo -e "${BLUE}ℹ️  $1${NC}"
}

check_mysql() {
    if ! command -v mysql &> /dev/null; then
        print_error "MySQL not installed or not in PATH"
        exit 1
    fi
}

check_mysqldump() {
    if ! command -v mysqldump &> /dev/null; then
        print_error "mysqldump not installed or not in PATH"
        exit 1
    fi
}

test_connection() {
    if mysql -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASS" -e "SELECT 1;" &> /dev/null; then
        return 0
    else
        return 1
    fi
}

create_backup_dir() {
    if [ ! -d "$BACKUP_DIR" ]; then
        mkdir -p "$BACKUP_DIR"
        print_success "Created backup directory: $BACKUP_DIR"
    fi
}

# ============================================================
# النسخ الاحتياطي
# ============================================================

backup_full() {
    print_header "Full Database Backup"
    
    check_mysqldump
    create_backup_dir
    
    if ! test_connection; then
        print_error "Cannot connect to database"
        exit 1
    fi
    
    DATE=$(date +%Y%m%d_%H%M%S)
    BACKUP_FILE="$BACKUP_DIR/${DB_NAME}_full_${DATE}.sql"
    BACKUP_FILE_GZ="${BACKUP_FILE}.gz"
    
    print_info "Starting backup..."
    print_info "Database: $DB_NAME"
    print_info "File: $BACKUP_FILE_GZ"
    
    mysqldump -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASS" \
        --complete-insert \
        --routines \
        --events \
        --triggers \
        --single-transaction \
        --hex-blob \
        "$DB_NAME" 2>/dev/null | gzip > "$BACKUP_FILE_GZ"
    
    if [ $? -eq 0 ]; then
        SIZE=$(du -h "$BACKUP_FILE_GZ" | cut -f1)
        print_success "Backup completed!"
        print_info "Size: $SIZE"
        print_info "Location: $BACKUP_FILE_GZ"
    else
        print_error "Backup failed!"
        exit 1
    fi
}

backup_schema_only() {
    print_header "Schema-Only Backup"
    
    check_mysqldump
    create_backup_dir
    
    DATE=$(date +%Y%m%d_%H%M%S)
    BACKUP_FILE="$BACKUP_DIR/${DB_NAME}_schema_${DATE}.sql"
    
    print_info "Backing up schema only..."
    
    mysqldump -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASS" \
        --no-data \
        --routines \
        --events \
        --triggers \
        "$DB_NAME" 2>/dev/null > "$BACKUP_FILE"
    
    if [ $? -eq 0 ]; then
        print_success "Schema backup completed: $BACKUP_FILE"
    else
        print_error "Schema backup failed!"
        exit 1
    fi
}

backup_data_only() {
    print_header "Data-Only Backup"
    
    check_mysqldump
    create_backup_dir
    
    DATE=$(date +%Y%m%d_%H%M%S)
    BACKUP_FILE="$BACKUP_DIR/${DB_NAME}_data_${DATE}.sql.gz"
    
    print_info "Backing up data only..."
    
    mysqldump -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASS" \
        --no-create-info \
        --complete-insert \
        "$DB_NAME" 2>/dev/null | gzip > "$BACKUP_FILE"
    
    if [ $? -eq 0 ]; then
        print_success "Data backup completed: $BACKUP_FILE"
    else
        print_error "Data backup failed!"
        exit 1
    fi
}

# ============================================================
# الاستعادة
# ============================================================

restore_from_file() {
    local RESTORE_FILE="$1"
    
    print_header "Restore Database"
    
    check_mysql
    
    if [ ! -f "$RESTORE_FILE" ]; then
        print_error "File not found: $RESTORE_FILE"
        exit 1
    fi
    
    print_warning "This will OVERWRITE the current database!"
    print_info "Database: $DB_NAME"
    print_info "File: $RESTORE_FILE"
    echo ""
    read -p "Are you sure? (yes/no): " -r
    
    if [[ ! $REPLY =~ ^[Yy][Ee][Ss]$ ]]; then
        print_info "Restore cancelled."
        exit 0
    fi
    
    print_info "Restoring database..."
    
    # Check if file is gzipped
    if [[ "$RESTORE_FILE" == *.gz ]]; then
        gunzip < "$RESTORE_FILE" | mysql -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" 2>/dev/null
    else
        mysql -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASS" "$DB_NAME" < "$RESTORE_FILE" 2>/dev/null
    fi
    
    if [ $? -eq 0 ]; then
        print_success "Database restored successfully!"
    else
        print_error "Restore failed!"
        exit 1
    fi
}

restore_schema() {
    print_header "Restore Schema (Create Tables)"
    
    if [ ! -f "$SCHEMA_FILE" ]; then
        print_error "Schema file not found: $SCHEMA_FILE"
        exit 1
    fi
    
    print_warning "This will create/recreate all tables!"
    read -p "Continue? (yes/no): " -r
    
    if [[ ! $REPLY =~ ^[Yy][Ee][Ss]$ ]]; then
        print_info "Cancelled."
        exit 0
    fi
    
    print_info "Importing schema..."
    mysql -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASS" < "$SCHEMA_FILE" 2>/dev/null
    
    if [ $? -eq 0 ]; then
        print_success "Schema imported successfully!"
    else
        print_error "Schema import failed!"
        exit 1
    fi
}

# ============================================================
# إدارة النسخ الاحتياطية
# ============================================================

list_backups() {
    print_header "Available Backups"
    
    if [ ! -d "$BACKUP_DIR" ] || [ -z "$(ls -A $BACKUP_DIR)" ]; then
        print_warning "No backups found in $BACKUP_DIR"
        exit 0
    fi
    
    echo ""
    echo "Full Backups:"
    ls -lh "$BACKUP_DIR"/*_full_*.sql.gz 2>/dev/null | awk '{printf "  %s  %s  %s %s %s\n", $9, $5, $6, $7, $8}'
    
    echo ""
    echo "Schema Backups:"
    ls -lh "$BACKUP_DIR"/*_schema_*.sql 2>/dev/null | awk '{printf "  %s  %s  %s %s %s\n", $9, $5, $6, $7, $8}'
    
    echo ""
    echo "Data Backups:"
    ls -lh "$BACKUP_DIR"/*_data_*.sql.gz 2>/dev/null | awk '{printf "  %s  %s  %s %s %s\n", $9, $5, $6, $7, $8}'
    echo ""
}

clean_old_backups() {
    print_header "Clean Old Backups"
    
    local DAYS="${1:-30}"
    
    print_info "Removing backups older than $DAYS days..."
    
    DELETED=$(find "$BACKUP_DIR" -name "${DB_NAME}_*.sql*" -mtime +$DAYS -delete -print | wc -l)
    
    if [ $DELETED -gt 0 ]; then
        print_success "Deleted $DELETED old backup(s)"
    else
        print_info "No old backups to delete"
    fi
}

# ============================================================
# معلومات قاعدة البيانات
# ============================================================

show_info() {
    print_header "Database Information"
    
    check_mysql
    
    if ! test_connection; then
        print_error "Cannot connect to database"
        exit 1
    fi
    
    print_info "Fetching database information..."
    echo ""
    
    # حجم قاعدة البيانات
    SIZE=$(mysql -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASS" -N -B -e "
        SELECT ROUND(SUM(data_length + index_length) / 1024 / 1024, 2)
        FROM information_schema.TABLES 
        WHERE table_schema = '$DB_NAME';
    " 2>/dev/null)
    
    # عدد الجداول
    TABLES=$(mysql -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASS" -N -B -e "
        SELECT COUNT(*) 
        FROM information_schema.TABLES 
        WHERE table_schema = '$DB_NAME';
    " 2>/dev/null)
    
    echo "Database Name: $DB_NAME"
    echo "Size: ${SIZE} MB"
    echo "Tables: $TABLES"
    echo ""
    
    # عرض أكبر 10 جداول
    echo "Top 10 Largest Tables:"
    mysql -h "$DB_HOST" -u "$DB_USER" -p"$DB_PASS" -e "
        SELECT 
            TABLE_NAME,
            TABLE_ROWS,
            ROUND((DATA_LENGTH + INDEX_LENGTH) / 1024 / 1024, 2) AS 'Size (MB)'
        FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = '$DB_NAME'
        ORDER BY (DATA_LENGTH + INDEX_LENGTH) DESC
        LIMIT 10;
    " 2>/dev/null
}

# ============================================================
# القائمة الرئيسية
# ============================================================

show_menu() {
    print_header "NexusFlow Database Manager"
    echo "1. Full Backup (Schema + Data)"
    echo "2. Schema-Only Backup"
    echo "3. Data-Only Backup"
    echo "4. Restore from File"
    echo "5. Import Schema (Create Tables)"
    echo "6. List Backups"
    echo "7. Clean Old Backups (30+ days)"
    echo "8. Show Database Info"
    echo "9. Test Connection"
    echo "0. Exit"
    echo ""
    read -p "Choose option: " -r OPTION
    
    case $OPTION in
        1) backup_full ;;
        2) backup_schema_only ;;
        3) backup_data_only ;;
        4)
            read -p "Enter backup file path: " -r FILE_PATH
            restore_from_file "$FILE_PATH"
            ;;
        5) restore_schema ;;
        6) list_backups ;;
        7) clean_old_backups 30 ;;
        8) show_info ;;
        9)
            print_info "Testing connection..."
            if test_connection; then
                print_success "Connection successful!"
            else
                print_error "Connection failed!"
            fi
            ;;
        0) print_info "Goodbye!"; exit 0 ;;
        *) print_error "Invalid option!"; show_menu ;;
    esac
}

# ============================================================
# معالج الأوامر السريعة
# ============================================================

if [ $# -eq 0 ]; then
    # لا توجد معاملات - عرض القائمة التفاعلية
    show_menu
else
    # معاملات من سطر الأوامر
    case "$1" in
        backup)
            backup_full
            ;;
        backup-schema)
            backup_schema_only
            ;;
        backup-data)
            backup_data_only
            ;;
        restore)
            if [ -z "$2" ]; then
                print_error "Usage: $0 restore <backup-file>"
                exit 1
            fi
            restore_from_file "$2"
            ;;
        import-schema)
            restore_schema
            ;;
        list)
            list_backups
            ;;
        clean)
            DAYS="${2:-30}"
            clean_old_backups "$DAYS"
            ;;
        info)
            show_info
            ;;
        test)
            print_info "Testing connection..."
            if test_connection; then
                print_success "Connection successful!"
            else
                print_error "Connection failed!"
                exit 1
            fi
            ;;
        help|--help|-h)
            print_header "NexusFlow Database Manager - Help"
            echo "Usage: $0 [command] [options]"
            echo ""
            echo "Commands:"
            echo "  backup              Create full backup (schema + data)"
            echo "  backup-schema       Create schema-only backup"
            echo "  backup-data         Create data-only backup"
            echo "  restore <file>      Restore from backup file"
            echo "  import-schema       Import schema from database_schema_export.sql"
            echo "  list                List all backups"
            echo "  clean [days]        Remove backups older than [days] (default: 30)"
            echo "  info                Show database information"
            echo "  test                Test database connection"
            echo "  help                Show this help"
            echo ""
            echo "Examples:"
            echo "  $0 backup"
            echo "  $0 restore backups/nexusflow_full_20260307.sql.gz"
            echo "  $0 clean 7"
            echo "  $0 import-schema"
            echo ""
            echo "Interactive Mode:"
            echo "  $0                  (no arguments - shows menu)"
            echo ""
            ;;
        *)
            print_error "Unknown command: $1"
            print_info "Use '$0 help' for usage information"
            exit 1
            ;;
    esac
fi
