-- Migration: Add new bot settings fields
-- Date: 2026-03-07
-- Description: Add working hours, rate limiting, VIP lists, auto messages, AI context, and notifications

ALTER TABLE `bot_settings`
  -- Working Hours & Scheduling
  ADD COLUMN `working_hours_enabled` BOOLEAN NOT NULL DEFAULT FALSE AFTER `save_conversations`,
  ADD COLUMN `working_hours` TEXT AFTER `working_hours_enabled`,
  ADD COLUMN `timezone` VARCHAR(50) NOT NULL DEFAULT 'Asia/Riyadh' AFTER `working_hours`,
  ADD COLUMN `out_of_office_message` TEXT AFTER `timezone`,
  
  -- Rate Limiting
  ADD COLUMN `rate_limit_enabled` BOOLEAN NOT NULL DEFAULT FALSE AFTER `out_of_office_message`,
  ADD COLUMN `max_replies_per_hour` INT NOT NULL DEFAULT 20 AFTER `rate_limit_enabled`,
  ADD COLUMN `max_replies_per_day` INT NOT NULL DEFAULT 100 AFTER `max_replies_per_hour`,
  ADD COLUMN `cooldown_period` INT NOT NULL DEFAULT 60 AFTER `max_replies_per_day`,
  
  -- VIP & Exclusions
  ADD COLUMN `vip_numbers` TEXT AFTER `cooldown_period`,
  ADD COLUMN `excluded_numbers` TEXT AFTER `vip_numbers`,
  ADD COLUMN `banned_keywords` TEXT AFTER `excluded_numbers`,
  
  -- Auto Messages
  ADD COLUMN `bye_message_enabled` BOOLEAN NOT NULL DEFAULT FALSE AFTER `banned_keywords`,
  ADD COLUMN `bye_message` TEXT AFTER `bye_message_enabled`,
  ADD COLUMN `waiting_message_enabled` BOOLEAN NOT NULL DEFAULT FALSE AFTER `bye_message`,
  ADD COLUMN `waiting_message` TEXT AFTER `waiting_message_enabled`,
  ADD COLUMN `thank_you_message_enabled` BOOLEAN NOT NULL DEFAULT FALSE AFTER `waiting_message`,
  ADD COLUMN `thank_you_message` TEXT AFTER `thank_you_message_enabled`,
  
  -- Context & AI Settings
  ADD COLUMN `context_tracking` BOOLEAN NOT NULL DEFAULT TRUE AFTER `thank_you_message`,
  ADD COLUMN `conversation_memory_days` INT NOT NULL DEFAULT 7 AFTER `context_tracking`,
  ADD COLUMN `use_personalized_replies` BOOLEAN NOT NULL DEFAULT TRUE AFTER `conversation_memory_days`,
  ADD COLUMN `max_context_messages` INT NOT NULL DEFAULT 10 AFTER `use_personalized_replies`,
  
  -- Admin Notifications
  ADD COLUMN `notify_on_keywords` TEXT AFTER `max_context_messages`,
  ADD COLUMN `notify_email` VARCHAR(255) AFTER `notify_on_keywords`,
  ADD COLUMN `notify_telegram` VARCHAR(100) AFTER `notify_email`,
  ADD COLUMN `daily_report_enabled` BOOLEAN NOT NULL DEFAULT FALSE AFTER `notify_telegram`,
  ADD COLUMN `daily_report_time` VARCHAR(10) NOT NULL DEFAULT '18:00' AFTER `daily_report_enabled`;
