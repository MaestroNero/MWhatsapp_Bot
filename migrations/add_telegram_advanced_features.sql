-- Add advanced features to telegram_config table
-- Migration: Add Telegram Bot Advanced Features
-- Date: 2026-03-07

USE nexusflow;

-- Add new columns to telegram_config table
ALTER TABLE telegram_config ADD COLUMN IF NOT EXISTS custom_welcome_message TEXT DEFAULT NULL;
ALTER TABLE telegram_config ADD COLUMN IF NOT EXISTS daily_report_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE telegram_config ADD COLUMN IF NOT EXISTS daily_report_time VARCHAR(10) DEFAULT '09:00';
ALTER TABLE telegram_config ADD COLUMN IF NOT EXISTS weekly_report_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE telegram_config ADD COLUMN IF NOT EXISTS enable_inline_keyboards BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE telegram_config ADD COLUMN IF NOT EXISTS allow_send_to_whatsapp BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE telegram_config ADD COLUMN IF NOT EXISTS allow_contact_management BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE telegram_config ADD COLUMN IF NOT EXISTS allow_broadcast BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE telegram_config ADD COLUMN IF NOT EXISTS reply_signature VARCHAR(100) DEFAULT NULL;
ALTER TABLE telegram_config ADD COLUMN IF NOT EXISTS enable_quick_replies BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE telegram_config ADD COLUMN IF NOT EXISTS enable_analytics BOOLEAN NOT NULL DEFAULT true;

-- Verify the changes
SELECT 'Telegram config advanced features added successfully!' AS Status;
