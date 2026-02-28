#!/bin/bash

# ==========================================
# NexusFlow - Linux Setup Script
# تثبيت المتطلبات على Linux مباشرة
# ==========================================

set -e

echo "🚀 بدء تثبيت NexusFlow..."
echo ""

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

# Check if running as root
if [ "$EUID" -eq 0 ]; then
    echo -e "${YELLOW}⚠️  يُفضل عدم التشغيل كـ root${NC}"
fi

# Detect package manager
if command -v apt &> /dev/null; then
    PKG_MANAGER="apt"
    INSTALL_CMD="sudo apt install -y"
elif command -v dnf &> /dev/null; then
    PKG_MANAGER="dnf"
    INSTALL_CMD="sudo dnf install -y"
elif command -v pacman &> /dev/null; then
    PKG_MANAGER="pacman"
    INSTALL_CMD="sudo pacman -S --noconfirm"
else
    echo -e "${RED}❌ لم يتم التعرف على مدير الحزم${NC}"
    exit 1
fi

echo -e "${GREEN}✓ تم التعرف على مدير الحزم: $PKG_MANAGER${NC}"

# ==========================================
# 1. Install Node.js (if not installed)
# ==========================================
echo ""
echo "📦 التحقق من Node.js..."

if ! command -v node &> /dev/null; then
    echo "⏳ جاري تثبيت Node.js..."
    
    if [ "$PKG_MANAGER" = "apt" ]; then
        curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
        sudo apt install -y nodejs
    elif [ "$PKG_MANAGER" = "dnf" ]; then
        curl -fsSL https://rpm.nodesource.com/setup_20.x | sudo bash -
        sudo dnf install -y nodejs
    elif [ "$PKG_MANAGER" = "pacman" ]; then
        sudo pacman -S --noconfirm nodejs npm
    fi
else
    NODE_VERSION=$(node -v)
    echo -e "${GREEN}✓ Node.js مثبت: $NODE_VERSION${NC}"
fi

# ==========================================
# 2. Install PostgreSQL
# ==========================================
echo ""
echo "🐘 التحقق من PostgreSQL..."

if ! command -v psql &> /dev/null; then
    echo "⏳ جاري تثبيت PostgreSQL..."
    
    if [ "$PKG_MANAGER" = "apt" ]; then
        sudo apt install -y postgresql postgresql-contrib
    elif [ "$PKG_MANAGER" = "dnf" ]; then
        sudo dnf install -y postgresql-server postgresql-contrib
        sudo postgresql-setup --initdb
    elif [ "$PKG_MANAGER" = "pacman" ]; then
        sudo pacman -S --noconfirm postgresql
        sudo -u postgres initdb -D /var/lib/postgres/data
    fi
    
    sudo systemctl enable postgresql
    sudo systemctl start postgresql
    echo -e "${GREEN}✓ تم تثبيت PostgreSQL${NC}"
else
    echo -e "${GREEN}✓ PostgreSQL مثبت${NC}"
fi

# ==========================================
# 3. Install Chromium (for WhatsApp)
# ==========================================
echo ""
echo "🌐 التحقق من Chromium (لـ WhatsApp)..."

if ! command -v chromium-browser &> /dev/null && ! command -v chromium &> /dev/null && ! command -v google-chrome &> /dev/null; then
    echo "⏳ جاري تثبيت Chromium..."
    
    if [ "$PKG_MANAGER" = "apt" ]; then
        sudo apt install -y chromium-browser || sudo apt install -y chromium
    elif [ "$PKG_MANAGER" = "dnf" ]; then
        sudo dnf install -y chromium
    elif [ "$PKG_MANAGER" = "pacman" ]; then
        sudo pacman -S --noconfirm chromium
    fi
    echo -e "${GREEN}✓ تم تثبيت Chromium${NC}"
else
    echo -e "${GREEN}✓ Chromium/Chrome مثبت${NC}"
fi

# ==========================================
# 4. Create PostgreSQL Database
# ==========================================
echo ""
echo "🗄️  إعداد قاعدة البيانات..."

# Default values
DB_NAME="nexusflow"
DB_USER="nexusflow"
DB_PASS="nexusflow123"

# Create user and database
sudo -u postgres psql -c "CREATE USER $DB_USER WITH PASSWORD '$DB_PASS';" 2>/dev/null || true
sudo -u postgres psql -c "CREATE DATABASE $DB_NAME OWNER $DB_USER;" 2>/dev/null || true
sudo -u postgres psql -c "GRANT ALL PRIVILEGES ON DATABASE $DB_NAME TO $DB_USER;" 2>/dev/null || true

echo -e "${GREEN}✓ تم إعداد قاعدة البيانات${NC}"

# ==========================================
# 5. Create .env file
# ==========================================
echo ""
echo "📝 إنشاء ملف .env..."

if [ ! -f .env ]; then
    cat > .env << EOF
# Database
DATABASE_URL=postgresql://$DB_USER:$DB_PASS@localhost:5432/$DB_NAME

# OpenAI API (for AI features)
AI_INTEGRATIONS_OPENAI_API_KEY=your_openai_api_key_here
AI_INTEGRATIONS_OPENAI_BASE_URL=https://api.openai.com/v1

# Telegram Bot (optional)
TELEGRAM_BOT_TOKEN=
TELEGRAM_ADMIN_CHAT_ID=

# WhatsApp Session Path
WHATSAPP_SESSION_PATH=./data/whatsapp-sessions

# Server
PORT=5000
NODE_ENV=development
EOF
    echo -e "${GREEN}✓ تم إنشاء .env${NC}"
    echo -e "${YELLOW}⚠️  يرجى تحديث API keys في ملف .env${NC}"
else
    echo -e "${YELLOW}⚠️  ملف .env موجود بالفعل${NC}"
fi

# ==========================================
# 6. Install npm dependencies
# ==========================================
echo ""
echo "📦 تثبيت حزم npm..."

npm install

echo -e "${GREEN}✓ تم تثبيت الحزم${NC}"

# ==========================================
# 7. Create data directories
# ==========================================
echo ""
echo "📁 إنشاء المجلدات..."

mkdir -p data/whatsapp-sessions
mkdir -p logs

echo -e "${GREEN}✓ تم إنشاء المجلدات${NC}"

# ==========================================
# 8. Push database schema
# ==========================================
echo ""
echo "🗄️  تحديث schema قاعدة البيانات..."

npm run db:push

echo -e "${GREEN}✓ تم تحديث schema${NC}"

# ==========================================
# Done!
# ==========================================
echo ""
echo "=========================================="
echo -e "${GREEN}🎉 تم التثبيت بنجاح!${NC}"
echo "=========================================="
echo ""
echo "لتشغيل التطبيق:"
echo -e "  ${YELLOW}npm run dev${NC}"
echo ""
echo "ستجد التطبيق على:"
echo -e "  ${YELLOW}http://localhost:5000${NC}"
echo ""
echo "بيانات الدخول الافتراضية:"
echo -e "  المستخدم: ${YELLOW}admin${NC}"
echo -e "  كلمة المرور: ${YELLOW}admin123${NC}"
echo ""
