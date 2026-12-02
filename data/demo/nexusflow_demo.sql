-- NexusFlow public demo database
-- Fictional sample only. No accounts, passwords, sessions, API keys, or real customer data.
-- Import: mysql -u USER -p nexusflow < data/demo/nexusflow_demo.sql
CREATE DATABASE IF NOT EXISTS nexusflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE nexusflow;

/*M!999999\- enable the sandbox mode */ 

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
DROP TABLE IF EXISTS `activity_logs`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `activity_logs` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(11) DEFAULT NULL,
  `user_id` int(11) DEFAULT NULL,
  `category` varchar(50) NOT NULL DEFAULT 'system',
  `action` varchar(100) NOT NULL,
  `target` varchar(255) DEFAULT NULL,
  `details` text DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_act_tenant` (`tenant_id`),
  KEY `idx_act_user` (`user_id`),
  KEY `idx_act_category` (`category`),
  KEY `idx_act_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `ai_config`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `ai_config` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `provider` varchar(30) NOT NULL DEFAULT 'openai',
  `api_key` text DEFAULT NULL,
  `base_url` varchar(255) DEFAULT NULL,
  `model` varchar(50) NOT NULL DEFAULT 'gpt-4o-mini',
  `system_prompt` text NOT NULL,
  `temperature` varchar(10) NOT NULL DEFAULT '0.7',
  `max_tokens` int(11) NOT NULL DEFAULT 500,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `fallback_response` text NOT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `announcements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `announcements` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `title` varchar(200) NOT NULL,
  `body` text NOT NULL,
  `type` varchar(40) NOT NULL DEFAULT 'announcement',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `starts_at` timestamp NULL DEFAULT NULL,
  `ends_at` timestamp NULL DEFAULT NULL,
  `created_by` int(11) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `announcements_created_by_users_id_fk` (`created_by`),
  CONSTRAINT `announcements_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `anti_spam_config`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `anti_spam_config` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `max_messages_per_minute` int(11) NOT NULL DEFAULT 10,
  `max_messages_per_hour` int(11) NOT NULL DEFAULT 100,
  `duplicate_message_window` int(11) NOT NULL DEFAULT 60,
  `max_message_length` int(11) NOT NULL DEFAULT 5000,
  `block_duration` int(11) NOT NULL DEFAULT 3600,
  `warnings_before_block` int(11) NOT NULL DEFAULT 3,
  `block_links_from_unknown` tinyint(1) NOT NULL DEFAULT 0,
  `block_delay_seconds` int(11) NOT NULL DEFAULT 5,
  `send_block_notification` tinyint(1) NOT NULL DEFAULT 1,
  `block_notification_message` text DEFAULT NULL,
  `warning_message` text DEFAULT NULL,
  `warning_expiry_days` int(11) NOT NULL DEFAULT 7,
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `api_keys`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `api_keys` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `name` varchar(100) NOT NULL,
  `key_prefix` varchar(16) NOT NULL,
  `key_hash` varchar(128) NOT NULL,
  `scopes` text DEFAULT NULL,
  `last_used_at` timestamp NULL DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `api_keys_key_hash_unique` (`key_hash`),
  KEY `api_keys_user_id_users_id_fk` (`user_id`),
  KEY `idx_apikey_tenant` (`tenant_id`),
  KEY `idx_apikey_prefix` (`key_prefix`),
  CONSTRAINT `api_keys_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT `api_keys_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `audit_log`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `audit_log` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `user_id` int(11) DEFAULT NULL,
  `action` varchar(100) NOT NULL,
  `target` varchar(255) DEFAULT NULL,
  `details` text DEFAULT NULL,
  `ip_address` varchar(45) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_audit_user` (`user_id`),
  CONSTRAINT `audit_log_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `auth_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `auth_sessions` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `token_hash` varchar(128) NOT NULL,
  `user_id` int(11) NOT NULL,
  `role` varchar(30) NOT NULL,
  `username` varchar(100) NOT NULL,
  `tenant_id` int(11) DEFAULT NULL,
  `expires_at` timestamp NOT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `auth_sessions_token_hash_unique` (`token_hash`),
  KEY `idx_sess_user` (`user_id`),
  KEY `idx_sess_expires` (`expires_at`)
) ENGINE=InnoDB AUTO_INCREMENT=8 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `auto_reply_schedule`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `auto_reply_schedule` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `is_active` tinyint(1) NOT NULL DEFAULT 0,
  `timezone` varchar(50) NOT NULL DEFAULT 'Asia/Riyadh',
  `work_start_hour` int(11) NOT NULL DEFAULT 9,
  `work_end_hour` int(11) NOT NULL DEFAULT 17,
  `work_days` varchar(30) NOT NULL DEFAULT '0,1,2,3,4',
  `outside_hours_message` text NOT NULL,
  `holiday_message` text NOT NULL,
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `blocked_words`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `blocked_words` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `word` varchar(255) NOT NULL,
  `match_type` varchar(30) NOT NULL DEFAULT 'contains',
  `severity` varchar(20) NOT NULL DEFAULT 'medium',
  `action` varchar(30) NOT NULL DEFAULT 'warn',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `hit_count` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `bot_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `bot_settings` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `reply_to_groups` tinyint(1) NOT NULL DEFAULT 1,
  `allowed_groups` text DEFAULT NULL,
  `reply_to_private` tinyint(1) NOT NULL DEFAULT 1,
  `reply_to_new_contacts_only` tinyint(1) NOT NULL DEFAULT 0,
  `ignore_blocked_contacts` tinyint(1) NOT NULL DEFAULT 1,
  `reply_to_old_messages` tinyint(1) NOT NULL DEFAULT 0,
  `max_message_age` int(11) NOT NULL DEFAULT 300,
  `welcome_message` text DEFAULT NULL,
  `welcome_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `reply_delay` int(11) NOT NULL DEFAULT 1000,
  `show_typing_indicator` tinyint(1) NOT NULL DEFAULT 1,
  `save_conversations` tinyint(1) NOT NULL DEFAULT 1,
  `working_hours_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `working_hours` text DEFAULT NULL,
  `timezone` varchar(50) NOT NULL DEFAULT 'Asia/Riyadh',
  `out_of_office_message` text DEFAULT NULL,
  `rate_limit_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `max_replies_per_hour` int(11) NOT NULL DEFAULT 20,
  `max_replies_per_day` int(11) NOT NULL DEFAULT 100,
  `cooldown_period` int(11) NOT NULL DEFAULT 60,
  `vip_numbers` text DEFAULT NULL,
  `excluded_numbers` text DEFAULT NULL,
  `banned_keywords` text DEFAULT NULL,
  `bye_message_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `bye_message` text DEFAULT NULL,
  `waiting_message_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `waiting_message` text DEFAULT NULL,
  `thank_you_message_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `thank_you_message` text DEFAULT NULL,
  `context_tracking` tinyint(1) NOT NULL DEFAULT 1,
  `conversation_memory_days` int(11) NOT NULL DEFAULT 7,
  `use_personalized_replies` tinyint(1) NOT NULL DEFAULT 1,
  `max_context_messages` int(11) NOT NULL DEFAULT 10,
  `notify_on_keywords` text DEFAULT NULL,
  `notify_email` varchar(255) DEFAULT NULL,
  `notify_telegram` varchar(100) DEFAULT NULL,
  `daily_report_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `daily_report_time` varchar(10) NOT NULL DEFAULT '18:00',
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `campaigns`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `campaigns` (
  `id` varchar(100) NOT NULL,
  `content` text NOT NULL,
  `media_url` text DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'sending',
  `recipients` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`recipients`)),
  `created_by` int(11) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `channel_connections`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `channel_connections` (
  `platform` varchar(30) NOT NULL,
  `config` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`config`)),
  `is_active` tinyint(1) NOT NULL DEFAULT 0,
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`platform`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `contacts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `contacts` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `phone` varchar(30) NOT NULL,
  `name` varchar(100) DEFAULT NULL,
  `platform` varchar(30) NOT NULL DEFAULT 'whatsapp',
  `category` varchar(30) NOT NULL DEFAULT 'normal',
  `tags` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `total_messages` int(11) NOT NULL DEFAULT 0,
  `last_message_at` timestamp NULL DEFAULT NULL,
  `is_blocked` tinyint(1) NOT NULL DEFAULT 0,
  `block_reason` text DEFAULT NULL,
  `blocked_at` timestamp NULL DEFAULT NULL,
  `block_expires_at` timestamp NULL DEFAULT NULL,
  `warnings` int(11) NOT NULL DEFAULT 0,
  `tenant_id` int(11) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_contact_phone_tenant` (`phone`,`tenant_id`),
  KEY `idx_contact_phone` (`phone`),
  KEY `idx_contact_blocked` (`is_blocked`),
  KEY `idx_contact_tenant` (`tenant_id`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `conversation_state`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `conversation_state` (
  `conversation_id` varchar(100) NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'new',
  `assigned_to` int(11) DEFAULT NULL,
  `bot_paused` tinyint(1) NOT NULL DEFAULT 0,
  `pinned` tinyint(1) NOT NULL DEFAULT 0,
  `archived` tinyint(1) NOT NULL DEFAULT 0,
  `notes` text DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`conversation_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `groups_table`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `groups_table` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `group_id` varchar(100) NOT NULL,
  `name` varchar(255) NOT NULL,
  `platform` varchar(30) NOT NULL DEFAULT 'whatsapp',
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `reply_mode` varchar(30) NOT NULL DEFAULT 'all',
  `custom_prompt` text DEFAULT NULL,
  `total_messages` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `groups_table_group_id_unique` (`group_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `keyword_rules`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `keyword_rules` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `priority` int(11) NOT NULL DEFAULT 0,
  `match_type` varchar(30) NOT NULL DEFAULT 'contains',
  `match_value` text NOT NULL,
  `case_sensitive` tinyint(1) NOT NULL DEFAULT 0,
  `action` varchar(30) NOT NULL DEFAULT 'reply_text',
  `response_text` text DEFAULT NULL,
  `template_id` int(11) DEFAULT NULL,
  `platform` varchar(30) DEFAULT NULL,
  `apply_to_groups` tinyint(1) NOT NULL DEFAULT 1,
  `apply_to_private` tinyint(1) NOT NULL DEFAULT 1,
  `cooldown_seconds` int(11) NOT NULL DEFAULT 0,
  `schedule_start` varchar(5) DEFAULT NULL,
  `schedule_end` varchar(5) DEFAULT NULL,
  `schedule_days` varchar(30) DEFAULT NULL,
  `reply_delay` int(11) NOT NULL DEFAULT 0,
  `target_contacts` text DEFAULT NULL,
  `target_groups` text DEFAULT NULL,
  `random_responses` tinyint(1) NOT NULL DEFAULT 0,
  `message_type_filter` varchar(100) DEFAULT NULL,
  `hit_count` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_rules_active` (`is_active`)
) ENGINE=InnoDB AUTO_INCREMENT=9 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `messages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `messages` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `message_id` varchar(100) NOT NULL,
  `webhook_id` varchar(100) NOT NULL,
  `sender_name` varchar(100) DEFAULT NULL,
  `sender_phone` varchar(30) DEFAULT NULL,
  `sender_platform` varchar(30) NOT NULL,
  `content` text NOT NULL,
  `message_type` varchar(30) NOT NULL DEFAULT 'text',
  `status` varchar(30) NOT NULL DEFAULT 'processing',
  `ai_response` text DEFAULT NULL,
  `response_method` varchar(50) DEFAULT NULL,
  `matched_rule_id` int(11) DEFAULT NULL,
  `conversation_id` varchar(100) DEFAULT NULL,
  `is_group` tinyint(1) NOT NULL DEFAULT 0,
  `group_name` varchar(255) DEFAULT NULL,
  `direction` varchar(10) NOT NULL DEFAULT 'inbound',
  `metadata` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin DEFAULT NULL CHECK (json_valid(`metadata`)),
  `tenant_id` int(11) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `messages_message_id_unique` (`message_id`),
  KEY `idx_msg_phone` (`sender_phone`),
  KEY `idx_msg_status` (`status`),
  KEY `idx_msg_created` (`created_at`),
  KEY `idx_msg_platform` (`sender_platform`),
  KEY `idx_msg_conversation` (`conversation_id`),
  KEY `idx_msg_conversation_created` (`conversation_id`,`created_at`),
  KEY `idx_msg_tenant` (`tenant_id`)
) ENGINE=InnoDB AUTO_INCREMENT=19 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `notifications`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `notifications` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `user_id` int(11) NOT NULL,
  `tenant_id` int(11) DEFAULT NULL,
  `type` varchar(50) NOT NULL DEFAULT 'info',
  `title` varchar(200) NOT NULL,
  `body` text DEFAULT NULL,
  `link` varchar(255) DEFAULT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `notifications_tenant_id_tenants_id_fk` (`tenant_id`),
  KEY `idx_notif_user` (`user_id`),
  KEY `idx_notif_read` (`is_read`),
  CONSTRAINT `notifications_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `notifications_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `orders`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `orders` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `order_number` varchar(30) NOT NULL,
  `phone` varchar(30) NOT NULL,
  `customer_name` varchar(100) DEFAULT NULL,
  `product_id` int(11) DEFAULT NULL,
  `product_name` varchar(200) DEFAULT NULL,
  `quantity` int(11) NOT NULL DEFAULT 1,
  `total_price` varchar(30) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'pending',
  `payment_method` varchar(50) DEFAULT NULL,
  `payment_proof` text DEFAULT NULL,
  `admin_notes` text DEFAULT NULL,
  `workflow_session_id` int(11) DEFAULT NULL,
  `approved_by` int(11) DEFAULT NULL,
  `approved_at` timestamp NULL DEFAULT NULL,
  `metadata` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `orders_order_number_unique` (`order_number`),
  KEY `orders_product_id_products_id_fk` (`product_id`),
  KEY `orders_approved_by_users_id_fk` (`approved_by`),
  KEY `idx_order_phone` (`phone`),
  KEY `idx_order_status` (`status`),
  CONSTRAINT `orders_approved_by_users_id_fk` FOREIGN KEY (`approved_by`) REFERENCES `users` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `orders_product_id_products_id_fk` FOREIGN KEY (`product_id`) REFERENCES `products` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `password_reset_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `password_reset_tokens` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `user_id` int(11) NOT NULL,
  `token_hash` varchar(128) NOT NULL,
  `expires_at` timestamp NOT NULL,
  `used_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `password_reset_tokens_token_hash_unique` (`token_hash`),
  KEY `idx_reset_user` (`user_id`),
  CONSTRAINT `password_reset_tokens_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `payments`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `payments` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `payment_number` varchar(40) NOT NULL,
  `user_id` int(11) NOT NULL,
  `tenant_id` int(11) NOT NULL,
  `subscription_id` int(11) DEFAULT NULL,
  `plan_id` int(11) DEFAULT NULL,
  `amount` decimal(12,2) NOT NULL,
  `currency` varchar(10) NOT NULL DEFAULT 'USD',
  `provider` varchar(40) NOT NULL DEFAULT 'manual',
  `status` varchar(30) NOT NULL DEFAULT 'pending',
  `transaction_ref` varchar(120) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `paid_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `payments_payment_number_unique` (`payment_number`),
  KEY `payments_subscription_id_subscriptions_id_fk` (`subscription_id`),
  KEY `payments_plan_id_plans_id_fk` (`plan_id`),
  KEY `idx_pay_tenant` (`tenant_id`),
  KEY `idx_pay_user` (`user_id`),
  KEY `idx_pay_status` (`status`),
  CONSTRAINT `payments_plan_id_plans_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `plans` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `payments_subscription_id_subscriptions_id_fk` FOREIGN KEY (`subscription_id`) REFERENCES `subscriptions` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `payments_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `payments_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `plans`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `plans` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `slug` varchar(80) NOT NULL,
  `description` text DEFAULT NULL,
  `price` decimal(12,2) NOT NULL DEFAULT 0.00,
  `currency` varchar(10) NOT NULL DEFAULT 'USD',
  `duration_days` int(11) NOT NULL DEFAULT 30,
  `features` text DEFAULT NULL,
  `limits` text DEFAULT NULL,
  `sort_order` int(11) NOT NULL DEFAULT 0,
  `is_public` tinyint(1) NOT NULL DEFAULT 1,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `plans_slug_unique` (`slug`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `products`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `products` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(200) NOT NULL,
  `description` text DEFAULT NULL,
  `price` varchar(30) DEFAULT NULL,
  `category` varchar(50) DEFAULT NULL,
  `image_url` text DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `metadata` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `scheduled_messages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `scheduled_messages` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `job_id` varchar(60) DEFAULT NULL,
  `type` varchar(30) NOT NULL DEFAULT 'scheduled_message',
  `label` varchar(150) DEFAULT NULL,
  `recipient_phone` varchar(30) DEFAULT NULL,
  `recipient_group` varchar(100) DEFAULT NULL,
  `platform` varchar(30) NOT NULL DEFAULT 'whatsapp',
  `content` text NOT NULL,
  `priority` int(11) NOT NULL DEFAULT 0,
  `payload` text DEFAULT NULL,
  `retries` int(11) NOT NULL DEFAULT 0,
  `max_retries` int(11) NOT NULL DEFAULT 3,
  `scheduled_at` timestamp NOT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'pending',
  `sent_at` timestamp NULL DEFAULT NULL,
  `completed_at` timestamp NULL DEFAULT NULL,
  `error` text DEFAULT NULL,
  `recurring_pattern` varchar(30) DEFAULT NULL,
  `recurring_end` timestamp NULL DEFAULT NULL,
  `created_by` int(11) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `scheduled_messages_created_by_users_id_fk` (`created_by`),
  KEY `idx_sched_at_status` (`scheduled_at`,`status`),
  KEY `idx_sched_status` (`status`),
  CONSTRAINT `scheduled_messages_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `social_posts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `social_posts` (
  `id` varchar(36) NOT NULL,
  `content` text NOT NULL,
  `media_url` text DEFAULT NULL,
  `targets` longtext CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL CHECK (json_valid(`targets`)),
  `status` varchar(20) NOT NULL DEFAULT 'scheduled',
  `scheduled_at` datetime DEFAULT NULL,
  `created_by` int(11) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_posts_due` (`status`,`scheduled_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `subscriptions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `subscriptions` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `plan_id` int(11) NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'active',
  `start_date` timestamp NOT NULL,
  `end_date` timestamp NULL DEFAULT NULL,
  `auto_renew` tinyint(1) NOT NULL DEFAULT 1,
  `payment_status` varchar(30) NOT NULL DEFAULT 'paid',
  `cancelled_at` timestamp NULL DEFAULT NULL,
  `metadata` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `subscriptions_plan_id_plans_id_fk` (`plan_id`),
  KEY `idx_sub_tenant` (`tenant_id`),
  KEY `idx_sub_user` (`user_id`),
  KEY `idx_sub_status` (`status`),
  CONSTRAINT `subscriptions_plan_id_plans_id_fk` FOREIGN KEY (`plan_id`) REFERENCES `plans` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `subscriptions_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT `subscriptions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `system_settings`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `system_settings` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `key` varchar(100) NOT NULL,
  `value` text DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `system_settings_key_unique` (`key`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `telegram_config`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `telegram_config` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `bot_token` varchar(255) DEFAULT NULL,
  `admin_chat_id` varchar(50) DEFAULT NULL,
  `admin_chat_ids` text DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 0,
  `notify_on_new_message` tinyint(1) NOT NULL DEFAULT 1,
  `notify_on_error` tinyint(1) NOT NULL DEFAULT 1,
  `notify_on_block` tinyint(1) NOT NULL DEFAULT 1,
  `forward_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `forward_keywords` text DEFAULT NULL,
  `forward_all_messages` tinyint(1) NOT NULL DEFAULT 0,
  `include_contact_info` tinyint(1) NOT NULL DEFAULT 1,
  `custom_welcome_message` text DEFAULT NULL,
  `daily_report_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `daily_report_time` varchar(10) DEFAULT '09:00',
  `weekly_report_enabled` tinyint(1) NOT NULL DEFAULT 0,
  `enable_inline_keyboards` tinyint(1) NOT NULL DEFAULT 1,
  `allow_send_to_whatsapp` tinyint(1) NOT NULL DEFAULT 1,
  `allow_contact_management` tinyint(1) NOT NULL DEFAULT 1,
  `allow_broadcast` tinyint(1) NOT NULL DEFAULT 1,
  `reply_signature` varchar(100) DEFAULT NULL,
  `enable_quick_replies` tinyint(1) NOT NULL DEFAULT 1,
  `enable_analytics` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `telegram_forward_log`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `telegram_forward_log` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `message_id` varchar(100) NOT NULL,
  `sender_phone` varchar(30) DEFAULT NULL,
  `sender_name` varchar(100) DEFAULT NULL,
  `message_content` text NOT NULL,
  `matched_keyword` varchar(255) DEFAULT NULL,
  `telegram_message_id` varchar(100) DEFAULT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'pending',
  `error` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `templates`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `templates` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `content` text NOT NULL,
  `category` varchar(50) NOT NULL DEFAULT 'general',
  `variables` text DEFAULT NULL,
  `tags` varchar(255) DEFAULT NULL,
  `language` varchar(10) DEFAULT 'ar',
  `shortcut` varchar(50) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `usage_count` int(11) NOT NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `templates_name_unique` (`name`)
) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `tenant_members`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `tenant_members` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(11) NOT NULL,
  `user_id` int(11) NOT NULL,
  `role` varchar(30) NOT NULL DEFAULT 'member',
  `invited_by` int(11) DEFAULT NULL,
  `joined_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tenant_member` (`tenant_id`,`user_id`),
  KEY `idx_tm_tenant` (`tenant_id`),
  KEY `idx_tm_user` (`user_id`),
  CONSTRAINT `tenant_members_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT `tenant_members_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `tenant_onboarding`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `tenant_onboarding` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(11) NOT NULL,
  `step` varchar(50) NOT NULL DEFAULT 'welcome',
  `completed_steps` text DEFAULT NULL,
  `metadata` text DEFAULT NULL,
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `tenant_onboarding_tenant_id_unique` (`tenant_id`),
  CONSTRAINT `tenant_onboarding_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `tenant_resources`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `tenant_resources` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(11) NOT NULL,
  `resource_type` varchar(40) NOT NULL,
  `resource_key` varchar(100) NOT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'active',
  `config` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_tenant_resource` (`tenant_id`,`resource_type`,`resource_key`),
  KEY `idx_tres_tenant` (`tenant_id`),
  CONSTRAINT `tenant_resources_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `tenants`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `tenants` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `slug` varchar(80) NOT NULL,
  `owner_user_id` int(11) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'active',
  `whatsapp_session_path` varchar(255) DEFAULT NULL,
  `whatsapp_provider` varchar(20) NOT NULL DEFAULT 'web',
  `metadata` text DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `tenants_slug_unique` (`slug`),
  KEY `idx_tenants_owner` (`owner_user_id`),
  KEY `idx_tenants_status` (`status`),
  CONSTRAINT `tenants_owner_user_id_users_id_fk` FOREIGN KEY (`owner_user_id`) REFERENCES `users` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `usage_counters`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `usage_counters` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tenant_id` int(11) NOT NULL,
  `metric` varchar(60) NOT NULL,
  `period_key` varchar(20) NOT NULL,
  `used` int(11) NOT NULL DEFAULT 0,
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_usage_tenant_metric_period` (`tenant_id`,`metric`,`period_key`),
  KEY `idx_usage_tenant` (`tenant_id`),
  CONSTRAINT `usage_counters_tenant_id_tenants_id_fk` FOREIGN KEY (`tenant_id`) REFERENCES `tenants` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `username` varchar(100) NOT NULL,
  `password` varchar(255) NOT NULL,
  `display_name` varchar(100) NOT NULL,
  `email` varchar(150) DEFAULT NULL,
  `role` varchar(30) NOT NULL DEFAULT 'viewer',
  `tenant_id` int(11) DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `email_verified_at` timestamp NULL DEFAULT NULL,
  `last_login` timestamp NULL DEFAULT NULL,
  `login_attempts` int(11) NOT NULL DEFAULT 0,
  `locked_until` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_username_unique` (`username`),
  KEY `idx_users_email` (`email`),
  KEY `idx_users_tenant` (`tenant_id`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `violations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `violations` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `contact_phone` varchar(30) DEFAULT NULL,
  `contact_name` varchar(100) DEFAULT NULL,
  `platform` varchar(30) DEFAULT NULL,
  `message_content` text DEFAULT NULL,
  `violation_type` varchar(50) NOT NULL,
  `matched_word` varchar(255) DEFAULT NULL,
  `severity` varchar(20) NOT NULL DEFAULT 'medium',
  `action_taken` varchar(50) NOT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_violation_phone` (`contact_phone`),
  KEY `idx_violation_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `whatsapp_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `whatsapp_sessions` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `session_name` varchar(100) NOT NULL,
  `phone_number` varchar(30) DEFAULT NULL,
  `status` varchar(30) NOT NULL DEFAULT 'disconnected',
  `qr_code` text DEFAULT NULL,
  `session_data` text DEFAULT NULL,
  `is_default` tinyint(1) NOT NULL DEFAULT 0,
  `last_connected` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `whatsapp_sessions_session_name_unique` (`session_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `workflow_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `workflow_sessions` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `workflow_id` int(11) NOT NULL,
  `phone` varchar(30) NOT NULL,
  `current_step_id` int(11) DEFAULT NULL,
  `status` varchar(20) NOT NULL DEFAULT 'active',
  `variables` text DEFAULT NULL,
  `started_at` timestamp NULL DEFAULT current_timestamp(),
  `last_activity_at` timestamp NULL DEFAULT current_timestamp(),
  `completed_at` timestamp NULL DEFAULT NULL,
  `expires_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_wfsess_phone` (`phone`),
  KEY `idx_wfsess_workflow` (`workflow_id`),
  KEY `idx_wfsess_status` (`status`),
  CONSTRAINT `workflow_sessions_workflow_id_workflows_id_fk` FOREIGN KEY (`workflow_id`) REFERENCES `workflows` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `workflow_steps`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `workflow_steps` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `workflow_id` int(11) NOT NULL,
  `step_order` int(11) NOT NULL DEFAULT 0,
  `type` varchar(40) NOT NULL,
  `label` varchar(150) DEFAULT NULL,
  `config` text DEFAULT NULL,
  `enabled` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_wfstep_workflow` (`workflow_id`),
  CONSTRAINT `workflow_steps_workflow_id_workflows_id_fk` FOREIGN KEY (`workflow_id`) REFERENCES `workflows` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
DROP TABLE IF EXISTS `workflows`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8mb4 */;
CREATE TABLE `workflows` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name` varchar(150) NOT NULL,
  `description` text DEFAULT NULL,
  `trigger_type` varchar(30) NOT NULL DEFAULT 'keyword',
  `trigger_config` text DEFAULT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 0,
  `run_count` int(11) NOT NULL DEFAULT 0,
  `last_run_at` timestamp NULL DEFAULT NULL,
  `tenant_id` int(11) DEFAULT NULL,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_wf_tenant` (`tenant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;


-- Sample rows (credential tables omitted)
/*M!999999\- enable the sandbox mode */ 

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

LOCK TABLES `ai_config` WRITE;
/*!40000 ALTER TABLE `ai_config` DISABLE KEYS */;
INSERT INTO `ai_config` (`id`, `provider`, `api_key`, `base_url`, `model`, `system_prompt`, `temperature`, `max_tokens`, `is_active`, `fallback_response`, `created_at`, `updated_at`) VALUES (1,'openai',NULL,NULL,'gpt-4o-mini','أنت مساعد ذكي وودود. أجب على الأسئلة بوضوح وباللغة العربية.','0.7',500,1,'عذراً، لم أتمكن من معالجة طلبك حالياً. يرجى المحاولة لاحقاً.','2026-12-02 18:03:00','2026-12-02 18:03:00');
/*!40000 ALTER TABLE `ai_config` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `announcements` WRITE;
/*!40000 ALTER TABLE `announcements` DISABLE KEYS */;
/*!40000 ALTER TABLE `announcements` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `anti_spam_config` WRITE;
/*!40000 ALTER TABLE `anti_spam_config` DISABLE KEYS */;
INSERT INTO `anti_spam_config` (`id`, `is_active`, `max_messages_per_minute`, `max_messages_per_hour`, `duplicate_message_window`, `max_message_length`, `block_duration`, `warnings_before_block`, `block_links_from_unknown`, `block_delay_seconds`, `send_block_notification`, `block_notification_message`, `warning_message`, `warning_expiry_days`, `updated_at`) VALUES (1,1,10,100,60,5000,3600,3,0,5,1,NULL,NULL,7,'2026-12-02 18:03:00');
/*!40000 ALTER TABLE `anti_spam_config` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `auto_reply_schedule` WRITE;
/*!40000 ALTER TABLE `auto_reply_schedule` DISABLE KEYS */;
INSERT INTO `auto_reply_schedule` (`id`, `is_active`, `timezone`, `work_start_hour`, `work_end_hour`, `work_days`, `outside_hours_message`, `holiday_message`, `updated_at`) VALUES (1,0,'Asia/Riyadh',9,17,'0,1,2,3,4','شكراً لتواصلك. نحن متاحون من 9 صباحاً حتى 5 مساءً. سنرد عليك في أقرب وقت.','شكراً لتواصلك. نحن في إجازة حالياً وسنعود قريباً.','2026-12-02 18:03:00');
/*!40000 ALTER TABLE `auto_reply_schedule` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `blocked_words` WRITE;
/*!40000 ALTER TABLE `blocked_words` DISABLE KEYS */;
/*!40000 ALTER TABLE `blocked_words` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `bot_settings` WRITE;
/*!40000 ALTER TABLE `bot_settings` DISABLE KEYS */;
INSERT INTO `bot_settings` (`id`, `is_active`, `reply_to_groups`, `allowed_groups`, `reply_to_private`, `reply_to_new_contacts_only`, `ignore_blocked_contacts`, `reply_to_old_messages`, `max_message_age`, `welcome_message`, `welcome_enabled`, `reply_delay`, `show_typing_indicator`, `save_conversations`, `working_hours_enabled`, `working_hours`, `timezone`, `out_of_office_message`, `rate_limit_enabled`, `max_replies_per_hour`, `max_replies_per_day`, `cooldown_period`, `vip_numbers`, `excluded_numbers`, `banned_keywords`, `bye_message_enabled`, `bye_message`, `waiting_message_enabled`, `waiting_message`, `thank_you_message_enabled`, `thank_you_message`, `context_tracking`, `conversation_memory_days`, `use_personalized_replies`, `max_context_messages`, `notify_on_keywords`, `notify_email`, `notify_telegram`, `daily_report_enabled`, `daily_report_time`, `updated_at`) VALUES (1,1,1,NULL,1,0,1,0,300,NULL,0,1000,1,1,0,NULL,'Asia/Riyadh',NULL,0,20,100,60,NULL,NULL,NULL,0,NULL,0,NULL,0,NULL,1,7,1,10,NULL,NULL,NULL,0,'18:00','2026-12-02 18:03:00');
/*!40000 ALTER TABLE `bot_settings` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `campaigns` WRITE;
/*!40000 ALTER TABLE `campaigns` DISABLE KEYS */;
/*!40000 ALTER TABLE `campaigns` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `channel_connections` WRITE;
/*!40000 ALTER TABLE `channel_connections` DISABLE KEYS */;
/*!40000 ALTER TABLE `channel_connections` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `contacts` WRITE;
/*!40000 ALTER TABLE `contacts` DISABLE KEYS */;
INSERT INTO `contacts` (`id`, `phone`, `name`, `platform`, `category`, `tags`, `notes`, `total_messages`, `last_message_at`, `is_blocked`, `block_reason`, `blocked_at`, `block_expires_at`, `warnings`, `tenant_id`, `created_at`, `updated_at`) VALUES (5,'966500000001','Demo Customer','whatsapp','vip','public-demo','Fictional record — not a real customer',2,NULL,0,NULL,NULL,NULL,0,NULL,'2026-12-02 18:18:03','2026-12-02 18:18:03');
INSERT INTO `contacts` (`id`, `phone`, `name`, `platform`, `category`, `tags`, `notes`, `total_messages`, `last_message_at`, `is_blocked`, `block_reason`, `blocked_at`, `block_expires_at`, `warnings`, `tenant_id`, `created_at`, `updated_at`) VALUES (6,'966500000002','Sara Sample','whatsapp','normal','public-demo','Placeholder data for screenshots',2,NULL,0,NULL,NULL,NULL,0,NULL,'2026-12-02 18:18:03','2026-12-02 18:18:03');
INSERT INTO `contacts` (`id`, `phone`, `name`, `platform`, `category`, `tags`, `notes`, `total_messages`, `last_message_at`, `is_blocked`, `block_reason`, `blocked_at`, `block_expires_at`, `warnings`, `tenant_id`, `created_at`, `updated_at`) VALUES (7,'tg:100000001','Demo Channel','telegram','normal','public-demo','Fictional id',2,NULL,0,NULL,NULL,NULL,0,NULL,'2026-12-02 18:18:03','2026-12-02 18:18:03');
INSERT INTO `contacts` (`id`, `phone`, `name`, `platform`, `category`, `tags`, `notes`, `total_messages`, `last_message_at`, `is_blocked`, `block_reason`, `blocked_at`, `block_expires_at`, `warnings`, `tenant_id`, `created_at`, `updated_at`) VALUES (8,'fb:100000002','Sample Page','messenger','normal','public-demo','Fictional id',2,NULL,0,NULL,NULL,NULL,0,NULL,'2026-12-02 18:18:03','2026-12-02 18:18:03');
/*!40000 ALTER TABLE `contacts` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `conversation_state` WRITE;
/*!40000 ALTER TABLE `conversation_state` DISABLE KEYS */;
/*!40000 ALTER TABLE `conversation_state` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `groups_table` WRITE;
/*!40000 ALTER TABLE `groups_table` DISABLE KEYS */;
/*!40000 ALTER TABLE `groups_table` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `keyword_rules` WRITE;
/*!40000 ALTER TABLE `keyword_rules` DISABLE KEYS */;
INSERT INTO `keyword_rules` (`id`, `name`, `is_active`, `priority`, `match_type`, `match_value`, `case_sensitive`, `action`, `response_text`, `template_id`, `platform`, `apply_to_groups`, `apply_to_private`, `cooldown_seconds`, `schedule_start`, `schedule_end`, `schedule_days`, `reply_delay`, `target_contacts`, `target_groups`, `random_responses`, `message_type_filter`, `hit_count`, `created_at`, `updated_at`) VALUES (1,'Greeting',1,1,'contains','hi,hello,hey',0,'reply_text','Hello! How can I help you?',NULL,NULL,1,1,0,NULL,NULL,NULL,0,NULL,NULL,0,NULL,0,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `keyword_rules` (`id`, `name`, `is_active`, `priority`, `match_type`, `match_value`, `case_sensitive`, `action`, `response_text`, `template_id`, `platform`, `apply_to_groups`, `apply_to_private`, `cooldown_seconds`, `schedule_start`, `schedule_end`, `schedule_days`, `reply_delay`, `target_contacts`, `target_groups`, `random_responses`, `message_type_filter`, `hit_count`, `created_at`, `updated_at`) VALUES (2,'Business hours',1,2,'contains','hours,open,when',0,'reply_text','We are open Sat–Thu, 9 AM to 6 PM.',NULL,NULL,1,1,0,NULL,NULL,NULL,0,NULL,NULL,0,NULL,0,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `keyword_rules` (`id`, `name`, `is_active`, `priority`, `match_type`, `match_value`, `case_sensitive`, `action`, `response_text`, `template_id`, `platform`, `apply_to_groups`, `apply_to_private`, `cooldown_seconds`, `schedule_start`, `schedule_end`, `schedule_days`, `reply_delay`, `target_contacts`, `target_groups`, `random_responses`, `message_type_filter`, `hit_count`, `created_at`, `updated_at`) VALUES (3,'Pricing',1,3,'contains','price,cost,how much',0,'reply_text','Thanks for asking — our team can share the latest pricing.',NULL,NULL,0,1,0,NULL,NULL,NULL,0,NULL,NULL,0,NULL,0,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `keyword_rules` (`id`, `name`, `is_active`, `priority`, `match_type`, `match_value`, `case_sensitive`, `action`, `response_text`, `template_id`, `platform`, `apply_to_groups`, `apply_to_private`, `cooldown_seconds`, `schedule_start`, `schedule_end`, `schedule_days`, `reply_delay`, `target_contacts`, `target_groups`, `random_responses`, `message_type_filter`, `hit_count`, `created_at`, `updated_at`) VALUES (4,'Location',1,4,'contains','address,location,where',0,'reply_text','Our demo address is listed on example.com.',NULL,NULL,1,1,0,NULL,NULL,NULL,0,NULL,NULL,0,NULL,0,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `keyword_rules` (`id`, `name`, `is_active`, `priority`, `match_type`, `match_value`, `case_sensitive`, `action`, `response_text`, `template_id`, `platform`, `apply_to_groups`, `apply_to_private`, `cooldown_seconds`, `schedule_start`, `schedule_end`, `schedule_days`, `reply_delay`, `target_contacts`, `target_groups`, `random_responses`, `message_type_filter`, `hit_count`, `created_at`, `updated_at`) VALUES (5,'Thanks',1,5,'contains','thanks,thank you',0,'reply_text','You are welcome!',NULL,NULL,1,1,0,NULL,NULL,NULL,0,NULL,NULL,0,NULL,0,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `keyword_rules` (`id`, `name`, `is_active`, `priority`, `match_type`, `match_value`, `case_sensitive`, `action`, `response_text`, `template_id`, `platform`, `apply_to_groups`, `apply_to_private`, `cooldown_seconds`, `schedule_start`, `schedule_end`, `schedule_days`, `reply_delay`, `target_contacts`, `target_groups`, `random_responses`, `message_type_filter`, `hit_count`, `created_at`, `updated_at`) VALUES (6,'Help request',1,6,'contains','help,need help,problem',0,'reply_text','Of course — tell us what you need and we will assist.',NULL,NULL,0,1,0,NULL,NULL,NULL,0,NULL,NULL,0,NULL,0,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `keyword_rules` (`id`, `name`, `is_active`, `priority`, `match_type`, `match_value`, `case_sensitive`, `action`, `response_text`, `template_id`, `platform`, `apply_to_groups`, `apply_to_private`, `cooldown_seconds`, `schedule_start`, `schedule_end`, `schedule_days`, `reply_delay`, `target_contacts`, `target_groups`, `random_responses`, `message_type_filter`, `hit_count`, `created_at`, `updated_at`) VALUES (7,'Suspicious link',1,0,'contains_link','http',0,'ignore',NULL,NULL,NULL,1,0,0,NULL,NULL,NULL,0,NULL,NULL,0,NULL,0,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `keyword_rules` (`id`, `name`, `is_active`, `priority`, `match_type`, `match_value`, `case_sensitive`, `action`, `response_text`, `template_id`, `platform`, `apply_to_groups`, `apply_to_private`, `cooldown_seconds`, `schedule_start`, `schedule_end`, `schedule_days`, `reply_delay`, `target_contacts`, `target_groups`, `random_responses`, `message_type_filter`, `hit_count`, `created_at`, `updated_at`) VALUES (8,'Farewell',1,10,'contains','bye,goodbye,see you',0,'reply_text','Goodbye! Have a great day.',NULL,NULL,1,1,0,NULL,NULL,NULL,0,NULL,NULL,0,NULL,0,'2026-12-02 18:03:00','2026-12-02 18:03:00');
/*!40000 ALTER TABLE `keyword_rules` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `messages` WRITE;
/*!40000 ALTER TABLE `messages` DISABLE KEYS */;
INSERT INTO `messages` (`id`, `message_id`, `webhook_id`, `sender_name`, `sender_phone`, `sender_platform`, `content`, `message_type`, `status`, `ai_response`, `response_method`, `matched_rule_id`, `conversation_id`, `is_group`, `group_name`, `direction`, `metadata`, `tenant_id`, `created_at`) VALUES (10,'public-demo-1','public-demo','Demo Customer','966500000001','whatsapp','Hi, what are your business hours?','text','success',NULL,NULL,NULL,'966500000001',0,NULL,'inbound',NULL,NULL,'2026-12-02 18:18:03');
INSERT INTO `messages` (`id`, `message_id`, `webhook_id`, `sender_name`, `sender_phone`, `sender_platform`, `content`, `message_type`, `status`, `ai_response`, `response_method`, `matched_rule_id`, `conversation_id`, `is_group`, `group_name`, `direction`, `metadata`, `tenant_id`, `created_at`) VALUES (11,'public-demo-2','public-demo','NexusFlow','966500000001','whatsapp','Hello! Demo hours are 9 AM to 6 PM.','text','success',NULL,'manual',NULL,'966500000001',0,NULL,'outbound',NULL,NULL,'2026-12-02 18:18:03');
INSERT INTO `messages` (`id`, `message_id`, `webhook_id`, `sender_name`, `sender_phone`, `sender_platform`, `content`, `message_type`, `status`, `ai_response`, `response_method`, `matched_rule_id`, `conversation_id`, `is_group`, `group_name`, `direction`, `metadata`, `tenant_id`, `created_at`) VALUES (12,'public-demo-3','public-demo','Demo Customer','966500000001','whatsapp','Perfect, thanks','text','success',NULL,NULL,NULL,'966500000001',0,NULL,'inbound',NULL,NULL,'2026-12-02 18:18:03');
INSERT INTO `messages` (`id`, `message_id`, `webhook_id`, `sender_name`, `sender_phone`, `sender_platform`, `content`, `message_type`, `status`, `ai_response`, `response_method`, `matched_rule_id`, `conversation_id`, `is_group`, `group_name`, `direction`, `metadata`, `tenant_id`, `created_at`) VALUES (13,'public-demo-4','public-demo','Sara Sample','966500000002','whatsapp','How much is the demo plan?','text','success',NULL,NULL,NULL,'966500000002',0,NULL,'inbound',NULL,NULL,'2026-12-02 18:18:03');
INSERT INTO `messages` (`id`, `message_id`, `webhook_id`, `sender_name`, `sender_phone`, `sender_platform`, `content`, `message_type`, `status`, `ai_response`, `response_method`, `matched_rule_id`, `conversation_id`, `is_group`, `group_name`, `direction`, `metadata`, `tenant_id`, `created_at`) VALUES (14,'public-demo-5','public-demo','NexusFlow','966500000002','whatsapp','The demo plan is for display only — no real charge.','text','success','The demo plan is for display only — no real charge.','rule',NULL,'966500000002',0,NULL,'outbound',NULL,NULL,'2026-12-02 18:18:03');
INSERT INTO `messages` (`id`, `message_id`, `webhook_id`, `sender_name`, `sender_phone`, `sender_platform`, `content`, `message_type`, `status`, `ai_response`, `response_method`, `matched_rule_id`, `conversation_id`, `is_group`, `group_name`, `direction`, `metadata`, `tenant_id`, `created_at`) VALUES (15,'public-demo-6','public-demo','Demo Channel','tg:100000001','telegram','Hello, did the sample order arrive?','text','success',NULL,NULL,NULL,'tg:100000001',0,NULL,'inbound',NULL,NULL,'2026-12-02 18:18:03');
INSERT INTO `messages` (`id`, `message_id`, `webhook_id`, `sender_name`, `sender_phone`, `sender_platform`, `content`, `message_type`, `status`, `ai_response`, `response_method`, `matched_rule_id`, `conversation_id`, `is_group`, `group_name`, `direction`, `metadata`, `tenant_id`, `created_at`) VALUES (16,'public-demo-7','public-demo','NexusFlow','tg:100000001','telegram','Yes — this is a sample reply in the unified inbox.','text','success',NULL,'manual',NULL,'tg:100000001',0,NULL,'outbound',NULL,NULL,'2026-12-02 18:18:03');
INSERT INTO `messages` (`id`, `message_id`, `webhook_id`, `sender_name`, `sender_phone`, `sender_platform`, `content`, `message_type`, `status`, `ai_response`, `response_method`, `matched_rule_id`, `conversation_id`, `is_group`, `group_name`, `direction`, `metadata`, `tenant_id`, `created_at`) VALUES (17,'public-demo-8','public-demo','Sample Page','fb:100000002','messenger','Can I get the demo site link?','text','success',NULL,NULL,NULL,'fb:100000002',0,NULL,'inbound',NULL,NULL,'2026-12-02 18:18:03');
INSERT INTO `messages` (`id`, `message_id`, `webhook_id`, `sender_name`, `sender_phone`, `sender_platform`, `content`, `message_type`, `status`, `ai_response`, `response_method`, `matched_rule_id`, `conversation_id`, `is_group`, `group_name`, `direction`, `metadata`, `tenant_id`, `created_at`) VALUES (18,'public-demo-9','public-demo','NexusFlow','fb:100000002','messenger','Sample only: https://example.com','text','success',NULL,'manual',NULL,'fb:100000002',0,NULL,'outbound',NULL,NULL,'2026-12-02 18:18:03');
/*!40000 ALTER TABLE `messages` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `orders` WRITE;
/*!40000 ALTER TABLE `orders` DISABLE KEYS */;
/*!40000 ALTER TABLE `orders` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `payments` WRITE;
/*!40000 ALTER TABLE `payments` DISABLE KEYS */;
/*!40000 ALTER TABLE `payments` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `plans` WRITE;
/*!40000 ALTER TABLE `plans` DISABLE KEYS */;
INSERT INTO `plans` (`id`, `name`, `slug`, `description`, `price`, `currency`, `duration_days`, `features`, `limits`, `sort_order`, `is_public`, `is_active`, `created_at`, `updated_at`) VALUES (1,'Free','free','For getting started',0.00,'USD',30,'[\"جلسة واتساب واحدة\",\"ردود تلقائية أساسية\",\"لوحة تحكم\"]','{\"whatsappSessions\":1,\"messagesPerMonth\":500,\"apiRequests\":10000,\"contacts\":100,\"workflows\":2,\"broadcastsPerMonth\":2,\"teamMembers\":1}',1,1,1,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `plans` (`id`, `name`, `slug`, `description`, `price`, `currency`, `duration_days`, `features`, `limits`, `sort_order`, `is_public`, `is_active`, `created_at`, `updated_at`) VALUES (2,'Starter','basic','Small teams getting started',19.00,'USD',30,'[\"حتى 2 جلسات واتساب\",\"عمليات تفاعلية\",\"بث جماعي محدود\"]','{\"whatsappSessions\":2,\"messagesPerMonth\":5000,\"apiRequests\":20000,\"contacts\":2000,\"workflows\":10,\"broadcastsPerMonth\":10,\"teamMembers\":3}',2,1,1,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `plans` (`id`, `name`, `slug`, `description`, `price`, `currency`, `duration_days`, `features`, `limits`, `sort_order`, `is_public`, `is_active`, `created_at`, `updated_at`) VALUES (3,'Pro','pro','Growing teams with higher limits',49.00,'USD',30,'[\"حتى 5 جلسات\",\"AI متقدم\",\"أولوية دعم\",\"تحليلات\"]','{\"whatsappSessions\":5,\"messagesPerMonth\":25000,\"apiRequests\":100000,\"contacts\":10000,\"workflows\":50,\"broadcastsPerMonth\":50,\"teamMembers\":10}',3,1,1,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `plans` (`id`, `name`, `slug`, `description`, `price`, `currency`, `duration_days`, `features`, `limits`, `sort_order`, `is_public`, `is_active`, `created_at`, `updated_at`) VALUES (4,'Enterprise','enterprise','Custom limits and dedicated support',199.00,'USD',30,'[\"حدود مخصصة\",\"مدير حساب\",\"SLA\",\"تكاملات خاصة\"]','{\"whatsappSessions\":20,\"messagesPerMonth\":200000,\"apiRequests\":1000000,\"contacts\":100000,\"workflows\":200,\"broadcastsPerMonth\":500,\"teamMembers\":50}',4,1,1,'2026-12-02 18:03:00','2026-12-02 18:03:00');
/*!40000 ALTER TABLE `plans` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `products` WRITE;
/*!40000 ALTER TABLE `products` DISABLE KEYS */;
/*!40000 ALTER TABLE `products` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `scheduled_messages` WRITE;
/*!40000 ALTER TABLE `scheduled_messages` DISABLE KEYS */;
/*!40000 ALTER TABLE `scheduled_messages` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `social_posts` WRITE;
/*!40000 ALTER TABLE `social_posts` DISABLE KEYS */;
/*!40000 ALTER TABLE `social_posts` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `subscriptions` WRITE;
/*!40000 ALTER TABLE `subscriptions` DISABLE KEYS */;
/*!40000 ALTER TABLE `subscriptions` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `system_settings` WRITE;
/*!40000 ALTER TABLE `system_settings` DISABLE KEYS */;
INSERT INTO `system_settings` (`id`, `key`, `value`, `updated_at`) VALUES (1,'site_name','NexusFlow','2026-12-02 18:03:00');
INSERT INTO `system_settings` (`id`, `key`, `value`, `updated_at`) VALUES (2,'site_tagline','Multi-tenant WhatsApp automation platform','2026-12-02 18:03:00');
INSERT INTO `system_settings` (`id`, `key`, `value`, `updated_at`) VALUES (3,'registration_enabled','true','2026-12-02 18:03:00');
INSERT INTO `system_settings` (`id`, `key`, `value`, `updated_at`) VALUES (4,'maintenance_mode','false','2026-12-02 18:03:00');
INSERT INTO `system_settings` (`id`, `key`, `value`, `updated_at`) VALUES (5,'contact_email','support@example.com','2026-12-02 18:03:00');
INSERT INTO `system_settings` (`id`, `key`, `value`, `updated_at`) VALUES (6,'default_plan_slug','free','2026-12-02 18:03:00');
/*!40000 ALTER TABLE `system_settings` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `telegram_config` WRITE;
/*!40000 ALTER TABLE `telegram_config` DISABLE KEYS */;
INSERT INTO `telegram_config` (`id`, `bot_token`, `admin_chat_id`, `admin_chat_ids`, `is_active`, `notify_on_new_message`, `notify_on_error`, `notify_on_block`, `forward_enabled`, `forward_keywords`, `forward_all_messages`, `include_contact_info`, `custom_welcome_message`, `daily_report_enabled`, `daily_report_time`, `weekly_report_enabled`, `enable_inline_keyboards`, `allow_send_to_whatsapp`, `allow_contact_management`, `allow_broadcast`, `reply_signature`, `enable_quick_replies`, `enable_analytics`, `created_at`, `updated_at`) VALUES (1,NULL,NULL,NULL,0,1,1,1,0,NULL,0,1,NULL,0,'09:00',0,1,1,1,1,NULL,1,1,'2026-12-02 18:03:00','2026-12-02 18:03:00');
/*!40000 ALTER TABLE `telegram_config` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `telegram_forward_log` WRITE;
/*!40000 ALTER TABLE `telegram_forward_log` DISABLE KEYS */;
/*!40000 ALTER TABLE `telegram_forward_log` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `templates` WRITE;
/*!40000 ALTER TABLE `templates` DISABLE KEYS */;
INSERT INTO `templates` (`id`, `name`, `content`, `category`, `variables`, `tags`, `language`, `shortcut`, `is_active`, `usage_count`, `created_at`, `updated_at`) VALUES (1,'Welcome','Welcome! How can we help you today?','welcome',NULL,NULL,'ar',NULL,1,0,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `templates` (`id`, `name`, `content`, `category`, `variables`, `tags`, `language`, `shortcut`, `is_active`, `usage_count`, `created_at`, `updated_at`) VALUES (2,'Business hours','Hours: Sat–Thu 9 AM – 6 PM. Friday closed.','info',NULL,NULL,'ar',NULL,1,0,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `templates` (`id`, `name`, `content`, `category`, `variables`, `tags`, `language`, `shortcut`, `is_active`, `usage_count`, `created_at`, `updated_at`) VALUES (3,'Thanks','Thank you for reaching out.','general',NULL,NULL,'ar',NULL,1,0,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `templates` (`id`, `name`, `content`, `category`, `variables`, `tags`, `language`, `shortcut`, `is_active`, `usage_count`, `created_at`, `updated_at`) VALUES (4,'Pricing','Ask our sales team for the latest offers.','sales',NULL,NULL,'ar',NULL,1,0,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `templates` (`id`, `name`, `content`, `category`, `variables`, `tags`, `language`, `shortcut`, `is_active`, `usage_count`, `created_at`, `updated_at`) VALUES (5,'After hours','We are currently offline. We will reply soon.','auto_reply',NULL,NULL,'ar',NULL,1,0,'2026-12-02 18:03:00','2026-12-02 18:03:00');
INSERT INTO `templates` (`id`, `name`, `content`, `category`, `variables`, `tags`, `language`, `shortcut`, `is_active`, `usage_count`, `created_at`, `updated_at`) VALUES (6,'Location','Find us at https://maps.google.com','info',NULL,NULL,'ar',NULL,1,0,'2026-12-02 18:03:00','2026-12-02 18:03:00');
/*!40000 ALTER TABLE `templates` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `tenant_members` WRITE;
/*!40000 ALTER TABLE `tenant_members` DISABLE KEYS */;
/*!40000 ALTER TABLE `tenant_members` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `tenant_onboarding` WRITE;
/*!40000 ALTER TABLE `tenant_onboarding` DISABLE KEYS */;
/*!40000 ALTER TABLE `tenant_onboarding` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `tenants` WRITE;
/*!40000 ALTER TABLE `tenants` DISABLE KEYS */;
INSERT INTO `tenants` (`id`, `name`, `slug`, `owner_user_id`, `status`, `whatsapp_session_path`, `whatsapp_provider`, `metadata`, `created_at`, `updated_at`) VALUES (1,'Primary Workspace','primary',NULL,'active','./data/whatsapp-sessions','web',NULL,'2026-12-02 18:03:00','2026-12-02 18:03:00');
/*!40000 ALTER TABLE `tenants` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `usage_counters` WRITE;
/*!40000 ALTER TABLE `usage_counters` DISABLE KEYS */;
/*!40000 ALTER TABLE `usage_counters` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `violations` WRITE;
/*!40000 ALTER TABLE `violations` DISABLE KEYS */;
/*!40000 ALTER TABLE `violations` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `workflow_sessions` WRITE;
/*!40000 ALTER TABLE `workflow_sessions` DISABLE KEYS */;
/*!40000 ALTER TABLE `workflow_sessions` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `workflow_steps` WRITE;
/*!40000 ALTER TABLE `workflow_steps` DISABLE KEYS */;
/*!40000 ALTER TABLE `workflow_steps` ENABLE KEYS */;
UNLOCK TABLES;

LOCK TABLES `workflows` WRITE;
/*!40000 ALTER TABLE `workflows` DISABLE KEYS */;
/*!40000 ALTER TABLE `workflows` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

