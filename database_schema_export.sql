-- ============================================================
-- NexusFlow Database Schema - Complete Export
-- Version: 2.0
-- Date: 2026-03-07
-- Database: nexusflow
-- Charset: utf8mb4_unicode_ci
-- ============================================================

-- Drop database if exists (WARNING: This will delete all data!)
-- DROP DATABASE IF EXISTS nexusflow;

-- Create database
CREATE DATABASE IF NOT EXISTS nexusflow
CHARACTER SET utf8mb4
COLLATE utf8mb4_unicode_ci;

USE nexusflow;

-- ============================================================
-- 1. USERS TABLE - المستخدمين والمصادقة
-- ============================================================
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(50) NOT NULL UNIQUE,
  `email` VARCHAR(100) UNIQUE,
  `password` VARCHAR(255) NOT NULL,
  `role` VARCHAR(20) NOT NULL DEFAULT 'user',
  `isActive` BOOLEAN NOT NULL DEFAULT TRUE,
  `twoFactorEnabled` BOOLEAN NOT NULL DEFAULT FALSE,
  `twoFactorSecret` VARCHAR(255),
  `resetToken` VARCHAR(255),
  `resetTokenExpiry` TIMESTAMP NULL,
  `lastLogin` TIMESTAMP NULL,
  `failedLoginAttempts` INT DEFAULT 0,
  `lockedUntil` TIMESTAMP NULL,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_username` (`username`),
  INDEX `idx_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 2. AUDIT_LOG TABLE - سجل التدقيق
-- ============================================================
CREATE TABLE IF NOT EXISTS `audit_log` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `userId` INT,
  `action` VARCHAR(100) NOT NULL,
  `target` VARCHAR(100),
  `details` TEXT,
  `ipAddress` VARCHAR(50),
  `userAgent` TEXT,
  `status` VARCHAR(20) DEFAULT 'success',
  `timestamp` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_userId` (`userId`),
  INDEX `idx_action` (`action`),
  INDEX `idx_timestamp` (`timestamp`),
  FOREIGN KEY (`userId`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 3. CONTACTS TABLE - جهات الاتصال
-- ============================================================
CREATE TABLE IF NOT EXISTS `contacts` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `phone` VARCHAR(30) NOT NULL UNIQUE,
  `name` VARCHAR(100),
  `email` VARCHAR(100),
  `senderPlatform` VARCHAR(20) NOT NULL DEFAULT 'whatsapp',
  `category` VARCHAR(50) DEFAULT 'general',
  `tags` JSON,
  `notes` TEXT,
  `totalMessages` INT DEFAULT 0,
  `lastMessageAt` TIMESTAMP NULL,
  `isBlocked` BOOLEAN DEFAULT FALSE,
  `blockReason` VARCHAR(255),
  `blockedAt` TIMESTAMP NULL,
  `blockExpiresAt` TIMESTAMP NULL,
  `warnings` INT DEFAULT 0,
  `isVip` BOOLEAN DEFAULT FALSE,
  `customFields` JSON,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_phone` (`phone`),
  INDEX `idx_category` (`category`),
  INDEX `idx_isBlocked` (`isBlocked`),
  INDEX `idx_lastMessageAt` (`lastMessageAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 4. MESSAGES TABLE - الرسائل
-- ============================================================
CREATE TABLE IF NOT EXISTS `messages` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `senderPlatform` VARCHAR(20) NOT NULL DEFAULT 'whatsapp',
  `messageId` VARCHAR(255),
  `senderPhone` VARCHAR(30) NOT NULL,
  `recipientPhone` VARCHAR(30),
  `senderName` VARCHAR(100),
  `content` TEXT,
  `messageType` VARCHAR(20) DEFAULT 'text',
  `mediaUrl` TEXT,
  `direction` VARCHAR(20) NOT NULL DEFAULT 'inbound',
  `status` VARCHAR(20) DEFAULT 'pending',
  `aiResponse` TEXT,
  `isGroup` BOOLEAN DEFAULT FALSE,
  `groupId` VARCHAR(100),
  `groupName` VARCHAR(100),
  `replyTo` INT,
  `metadata` JSON,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_senderPhone` (`senderPhone`),
  INDEX `idx_recipientPhone` (`recipientPhone`),
  INDEX `idx_senderPlatform` (`senderPlatform`),
  INDEX `idx_direction` (`direction`),
  INDEX `idx_status` (`status`),
  INDEX `idx_createdAt` (`createdAt`),
  INDEX `idx_groupId` (`groupId`),
  FOREIGN KEY (`replyTo`) REFERENCES `messages`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 5. GROUPS_TABLE - المجموعات
-- ============================================================
CREATE TABLE IF NOT EXISTS `groups_table` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `groupId` VARCHAR(100) NOT NULL UNIQUE,
  `name` VARCHAR(100) NOT NULL,
  `senderPlatform` VARCHAR(20) NOT NULL DEFAULT 'whatsapp',
  `description` TEXT,
  `memberCount` INT DEFAULT 0,
  `isActive` BOOLEAN DEFAULT TRUE,
  `metadata` JSON,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_groupId` (`groupId`),
  INDEX `idx_senderPlatform` (`senderPlatform`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 6. KEYWORD_RULES TABLE - قواعد الكلمات المفتاحية
-- ============================================================
CREATE TABLE IF NOT EXISTS `keyword_rules` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `keywords` JSON NOT NULL,
  `matchType` VARCHAR(20) DEFAULT 'contains',
  `caseSensitive` BOOLEAN DEFAULT FALSE,
  `action` VARCHAR(50) NOT NULL,
  `replyMessage` TEXT,
  `forwardTo` VARCHAR(100),
  `priority` INT DEFAULT 0,
  `isActive` BOOLEAN DEFAULT TRUE,
  `conditions` JSON,
  `executionCount` INT DEFAULT 0,
  `lastExecuted` TIMESTAMP NULL,
  `replyDelay` INT DEFAULT 0,
  `createdBy` INT,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_isActive` (`isActive`),
  INDEX `idx_priority` (`priority`),
  FOREIGN KEY (`createdBy`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 7. TEMPLATES TABLE - قوالب الرسائل
-- ============================================================
CREATE TABLE IF NOT EXISTS `templates` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `content` TEXT NOT NULL,
  `category` VARCHAR(50) DEFAULT 'general',
  `variables` JSON,
  `language` VARCHAR(10) DEFAULT 'ar',
  `platform` VARCHAR(20),
  `usageCount` INT DEFAULT 0,
  `isActive` BOOLEAN DEFAULT TRUE,
  `metadata` JSON,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_category` (`category`),
  INDEX `idx_isActive` (`isActive`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 8. BLOCKED_WORDS TABLE - الكلمات المحظورة
-- ============================================================
CREATE TABLE IF NOT EXISTS `blocked_words` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `word` VARCHAR(100) NOT NULL,
  `matchType` VARCHAR(20) DEFAULT 'exact',
  `severity` VARCHAR(20) DEFAULT 'medium',
  `action` VARCHAR(50) DEFAULT 'warn',
  `category` VARCHAR(50),
  `isActive` BOOLEAN DEFAULT TRUE,
  `matchCount` INT DEFAULT 0,
  `lastMatched` TIMESTAMP NULL,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_word` (`word`),
  INDEX `idx_isActive` (`isActive`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 9. VIOLATIONS TABLE - المخالفات
-- ============================================================
CREATE TABLE IF NOT EXISTS `violations` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `contactId` INT,
  `messageId` INT,
  `blockedWordId` INT,
  `phone` VARCHAR(30) NOT NULL,
  `senderName` VARCHAR(100),
  `violationType` VARCHAR(50) NOT NULL,
  `content` TEXT,
  `action` VARCHAR(50),
  `severity` VARCHAR(20),
  `resolved` BOOLEAN DEFAULT FALSE,
  `resolvedAt` TIMESTAMP NULL,
  `resolvedBy` INT,
  `notes` TEXT,
  `timestamp` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_contactId` (`contactId`),
  INDEX `idx_phone` (`phone`),
  INDEX `idx_timestamp` (`timestamp`),
  FOREIGN KEY (`contactId`) REFERENCES `contacts`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`messageId`) REFERENCES `messages`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`blockedWordId`) REFERENCES `blocked_words`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 10. AI_CONFIG TABLE - إعدادات الذكاء الاصطناعي
-- ============================================================
CREATE TABLE IF NOT EXISTS `ai_config` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `isActive` BOOLEAN DEFAULT FALSE,
  `provider` VARCHAR(50) DEFAULT 'openai',
  `model` VARCHAR(50) DEFAULT 'gpt-3.5-turbo',
  `apiKey` VARCHAR(255),
  `baseUrl` VARCHAR(255),
  `temperature` DECIMAL(2,1) DEFAULT 0.7,
  `maxTokens` INT DEFAULT 150,
  `systemPrompt` TEXT,
  `contextWindow` INT DEFAULT 5,
  `replyDelay` INT DEFAULT 2,
  `personalityTone` VARCHAR(50) DEFAULT 'professional',
  `enableEmojis` BOOLEAN DEFAULT TRUE,
  `enableContext` BOOLEAN DEFAULT TRUE,
  `fallbackMessage` TEXT,
  `maxRetries` INT DEFAULT 3,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 11. ANTI_SPAM_CONFIG TABLE - مكافحة البريد العشوائي
-- ============================================================
CREATE TABLE IF NOT EXISTS `anti_spam_config` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `isActive` BOOLEAN DEFAULT TRUE,
  `maxMessagesPerMinute` INT DEFAULT 5,
  `maxMessagesPerHour` INT DEFAULT 50,
  `blockDuration` INT DEFAULT 3600,
  `whitelist` JSON,
  `blacklist` JSON,
  `detectDuplicates` BOOLEAN DEFAULT TRUE,
  `duplicateThreshold` INT DEFAULT 3,
  `duplicateTimeWindow` INT DEFAULT 300,
  `detectLinks` BOOLEAN DEFAULT TRUE,
  `detectPhoneNumbers` BOOLEAN DEFAULT FALSE,
  `autoBlockSpammers` BOOLEAN DEFAULT TRUE,
  `autoWarnBeforeBlock` BOOLEAN DEFAULT TRUE,
  `warningThreshold` INT DEFAULT 3,
  `warningExpiryDays` INT DEFAULT 7,
  `notifyAdmin` BOOLEAN DEFAULT TRUE,
  `logViolations` BOOLEAN DEFAULT TRUE,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 12. WHATSAPP_SESSIONS TABLE - جلسات WhatsApp
-- ============================================================
CREATE TABLE IF NOT EXISTS `whatsapp_sessions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `sessionId` VARCHAR(100) NOT NULL UNIQUE,
  `phone` VARCHAR(30),
  `status` VARCHAR(20) DEFAULT 'disconnected',
  `qrCode` TEXT,
  `isActive` BOOLEAN DEFAULT FALSE,
  `authData` JSON,
  `lastConnected` TIMESTAMP NULL,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_sessionId` (`sessionId`),
  INDEX `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 13. TELEGRAM_CONFIG TABLE - إعدادات Telegram (25 حقل)
-- ============================================================
CREATE TABLE IF NOT EXISTS `telegram_config` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `botToken` VARCHAR(255),
  `adminChatId` VARCHAR(50),
  `adminChatIds` TEXT,
  `isActive` BOOLEAN DEFAULT FALSE,
  `notifyOnNewMessage` BOOLEAN DEFAULT TRUE,
  `notifyOnError` BOOLEAN DEFAULT TRUE,
  `notifyOnBlock` BOOLEAN DEFAULT TRUE,
  `forwardEnabled` BOOLEAN DEFAULT FALSE,
  `forwardKeywords` TEXT,
  `forwardAllMessages` BOOLEAN DEFAULT FALSE,
  `includeContactInfo` BOOLEAN DEFAULT TRUE,
  `customWelcomeMessage` TEXT,
  `dailyReportEnabled` BOOLEAN DEFAULT FALSE,
  `dailyReportTime` VARCHAR(10) DEFAULT '09:00',
  `weeklyReportEnabled` BOOLEAN DEFAULT FALSE,
  `enableInlineKeyboards` BOOLEAN DEFAULT TRUE,
  `allowSendToWhatsapp` BOOLEAN DEFAULT TRUE,
  `allowContactManagement` BOOLEAN DEFAULT TRUE,
  `allowBroadcast` BOOLEAN DEFAULT TRUE,
  `replySignature` VARCHAR(100),
  `enableQuickReplies` BOOLEAN DEFAULT TRUE,
  `enableAnalytics` BOOLEAN DEFAULT TRUE,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 14. TELEGRAM_FORWARD_LOG TABLE - سجل توجيه Telegram
-- ============================================================
CREATE TABLE IF NOT EXISTS `telegram_forward_log` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `messageId` VARCHAR(100) NOT NULL,
  `senderPhone` VARCHAR(30),
  `senderName` VARCHAR(100),
  `messageContent` TEXT NOT NULL,
  `matchedKeyword` VARCHAR(255),
  `telegramMessageId` VARCHAR(100),
  `status` VARCHAR(20) DEFAULT 'pending',
  `error` TEXT,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_messageId` (`messageId`),
  INDEX `idx_status` (`status`),
  INDEX `idx_createdAt` (`createdAt`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 15. SCHEDULED_MESSAGES TABLE - الرسائل المجدولة
-- ============================================================
CREATE TABLE IF NOT EXISTS `scheduled_messages` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `platform` VARCHAR(20) NOT NULL,
  `recipient` VARCHAR(100) NOT NULL,
  `recipientType` VARCHAR(20) DEFAULT 'individual',
  `message` TEXT NOT NULL,
  `mediaUrl` TEXT,
  `mediaType` VARCHAR(20),
  `scheduledFor` TIMESTAMP NOT NULL,
  `status` VARCHAR(20) DEFAULT 'pending',
  `sentAt` TIMESTAMP NULL,
  `error` TEXT,
  `repeatType` VARCHAR(20) DEFAULT 'once',
  `repeatUntil` TIMESTAMP NULL,
  `repeatDays` JSON,
  `executionCount` INT DEFAULT 0,
  `maxExecutions` INT,
  `createdBy` INT,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_scheduledFor` (`scheduledFor`),
  INDEX `idx_status` (`status`),
  INDEX `idx_platform` (`platform`),
  FOREIGN KEY (`createdBy`) REFERENCES `users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 16. AUTO_REPLY_SCHEDULE TABLE - جدول الردود التلقائية
-- ============================================================
CREATE TABLE IF NOT EXISTS `auto_reply_schedule` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `isActive` BOOLEAN DEFAULT TRUE,
  `timezone` VARCHAR(50) DEFAULT 'Asia/Riyadh',
  `workStartHour` INT DEFAULT 9,
  `workEndHour` INT DEFAULT 17,
  `workDays` VARCHAR(30) DEFAULT '1,2,3,4,5',
  `outsideHoursMessage` TEXT,
  `holidayMessage` TEXT,
  `holidays` JSON,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 17. BOT_SETTINGS TABLE - إعدادات البوت (44 حقل)
-- ============================================================
CREATE TABLE IF NOT EXISTS `bot_settings` (
  `id` INT NOT NULL AUTO_INCREMENT,
  -- Basic Settings
  `isActive` BOOLEAN DEFAULT TRUE,
  `replyToGroups` BOOLEAN DEFAULT FALSE,
  `welcomeMessage` TEXT,
  `defaultReply` TEXT,
  `errorMessage` TEXT,
  `replyDelay` INT DEFAULT 2,
  
  -- Working Hours
  `workingHoursEnabled` BOOLEAN DEFAULT FALSE,
  `workingHours` JSON,
  `timezone` VARCHAR(50) DEFAULT 'Asia/Riyadh',
  `outOfOfficeMessage` TEXT,
  
  -- Rate Limiting
  `rateLimitEnabled` BOOLEAN DEFAULT FALSE,
  `maxRepliesPerHour` INT DEFAULT 60,
  `maxRepliesPerDay` INT DEFAULT 500,
  `cooldownPeriod` INT DEFAULT 300,
  
  -- VIP & Exclusions
  `vipNumbers` JSON,
  `excludedNumbers` JSON,
  `bannedKeywords` JSON,
  
  -- Auto Messages
  `byeMessageEnabled` BOOLEAN DEFAULT FALSE,
  `byeMessage` TEXT,
  `waitingMessageEnabled` BOOLEAN DEFAULT FALSE,
  `waitingMessage` TEXT,
  `thankYouMessageEnabled` BOOLEAN DEFAULT FALSE,
  `thankYouMessage` TEXT,
  
  -- AI & Context
  `contextTracking` BOOLEAN DEFAULT TRUE,
  `conversationMemoryDays` INT DEFAULT 7,
  `usePersonalizedReplies` BOOLEAN DEFAULT TRUE,
  `maxContextMessages` INT DEFAULT 10,
  
  -- Notifications
  `notifyOnKeywords` JSON,
  `notifyEmail` VARCHAR(100),
  `dailyReportEnabled` BOOLEAN DEFAULT FALSE,
  `dailyReportTime` VARCHAR(10) DEFAULT '09:00',
  
  -- Security
  `securityLevel` VARCHAR(20) DEFAULT 'medium',
  `allowAnonymous` BOOLEAN DEFAULT TRUE,
  `requireVerification` BOOLEAN DEFAULT FALSE,
  `verificationMessage` TEXT,
  `blockedMessageResponse` TEXT,
  
  -- Advanced
  `maxMessageLength` INT DEFAULT 1000,
  `enableAnalytics` BOOLEAN DEFAULT TRUE,
  `enableLogging` BOOLEAN DEFAULT TRUE,
  `debugMode` BOOLEAN DEFAULT FALSE,
  `customSettings` JSON,
  
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 18. WORKFLOWS TABLE - سير العمل
-- ============================================================
CREATE TABLE IF NOT EXISTS `workflows` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(100) NOT NULL,
  `description` TEXT,
  `trigger` VARCHAR(50) NOT NULL,
  `triggerConfig` JSON,
  `isActive` BOOLEAN DEFAULT TRUE,
  `executionCount` INT DEFAULT 0,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_isActive` (`isActive`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 19. WORKFLOW_STEPS TABLE - خطوات سير العمل
-- ============================================================
CREATE TABLE IF NOT EXISTS `workflow_steps` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `workflowId` INT NOT NULL,
  `stepOrder` INT NOT NULL,
  `action` VARCHAR(50) NOT NULL,
  `config` JSON NOT NULL,
  `nextStepId` INT,
  `conditionField` VARCHAR(100),
  `conditionOperator` VARCHAR(20),
  `conditionValue` VARCHAR(255),
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_workflowId` (`workflowId`),
  FOREIGN KEY (`workflowId`) REFERENCES `workflows`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`nextStepId`) REFERENCES `workflow_steps`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 20. WORKFLOW_SESSIONS TABLE - جلسات سير العمل
-- ============================================================
CREATE TABLE IF NOT EXISTS `workflow_sessions` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `workflowId` INT NOT NULL,
  `contactId` INT,
  `currentStepId` INT,
  `status` VARCHAR(20) DEFAULT 'active',
  `sessionData` JSON,
  `startedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `completedAt` TIMESTAMP NULL,
  `error` TEXT,
  PRIMARY KEY (`id`),
  INDEX `idx_workflowId` (`workflowId`),
  INDEX `idx_contactId` (`contactId`),
  INDEX `idx_status` (`status`),
  FOREIGN KEY (`workflowId`) REFERENCES `workflows`(`id`) ON DELETE CASCADE,
  FOREIGN KEY (`contactId`) REFERENCES `contacts`(`id`) ON DELETE SET NULL,
  FOREIGN KEY (`currentStepId`) REFERENCES `workflow_steps`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 21. PRODUCTS TABLE - المنتجات (E-commerce)
-- ============================================================
CREATE TABLE IF NOT EXISTS `products` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(200) NOT NULL,
  `description` TEXT,
  `price` DECIMAL(10,2) NOT NULL,
  `currency` VARCHAR(10) DEFAULT 'SAR',
  `stock` INT DEFAULT 0,
  `category` VARCHAR(50),
  `sku` VARCHAR(100) UNIQUE,
  `imageUrl` TEXT,
  `images` JSON,
  `isActive` BOOLEAN DEFAULT TRUE,
  `metadata` JSON,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_category` (`category`),
  INDEX `idx_isActive` (`isActive`),
  INDEX `idx_sku` (`sku`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 22. ORDERS TABLE - الطلبات
-- ============================================================
CREATE TABLE IF NOT EXISTS `orders` (
  `id` INT NOT NULL AUTO_INCREMENT,
  `contactId` INT,
  `orderNumber` VARCHAR(50) UNIQUE NOT NULL,
  `customerPhone` VARCHAR(30) NOT NULL,
  `customerName` VARCHAR(100),
  `items` JSON NOT NULL,
  `totalAmount` DECIMAL(10,2) NOT NULL,
  `currency` VARCHAR(10) DEFAULT 'SAR',
  `status` VARCHAR(20) DEFAULT 'pending',
  `paymentMethod` VARCHAR(50),
  `paymentStatus` VARCHAR(20) DEFAULT 'pending',
  `shippingAddress` TEXT,
  `notes` TEXT,
  `processedAt` TIMESTAMP NULL,
  `completedAt` TIMESTAMP NULL,
  `createdAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  INDEX `idx_orderNumber` (`orderNumber`),
  INDEX `idx_contactId` (`contactId`),
  INDEX `idx_status` (`status`),
  INDEX `idx_createdAt` (`createdAt`),
  FOREIGN KEY (`contactId`) REFERENCES `contacts`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- INSERT DEFAULT DATA - البيانات الافتراضية
-- ============================================================

-- Default Admin User (password: admin123)
INSERT INTO `users` (`username`, `email`, `password`, `role`, `isActive`) 
VALUES ('admin', 'admin@nexusflow.com', '6c74a1d6a6d8d373c2dd77c5d47a4f3e:f45d7b7e3c4e6f9a8b1c2d3e4f5a6b7c8d9e0f1a2b3c4d5e6f7a8b9c0d1e2f3a4', 'admin', TRUE)
ON DUPLICATE KEY UPDATE `updatedAt` = CURRENT_TIMESTAMP;

-- Default AI Config
INSERT INTO `ai_config` (`isActive`, `provider`, `model`, `systemPrompt`, `fallbackMessage`) 
VALUES (
  FALSE, 
  'openai', 
  'gpt-3.5-turbo',
  'أنت مساعد ذكي محترف للرد على العملاء',
  'عذراً، لم أفهم رسالتك. يرجى إعادة الصياغة أو الاتصال بالدعم.'
)
ON DUPLICATE KEY UPDATE `updatedAt` = CURRENT_TIMESTAMP;

-- Default Anti-Spam Config
INSERT INTO `anti_spam_config` (
  `isActive`, `maxMessagesPerMinute`, `maxMessagesPerHour`, 
  `detectDuplicates`, `autoBlockSpammers`, `warningThreshold`
) 
VALUES (TRUE, 5, 50, TRUE, TRUE, 3)
ON DUPLICATE KEY UPDATE `updatedAt` = CURRENT_TIMESTAMP;

-- Default Bot Settings
INSERT INTO `bot_settings` (
  `isActive`, `welcomeMessage`, `defaultReply`, `errorMessage`,
  `timezone`, `replyDelay`, `enableAnalytics`, `enableLogging`
) 
VALUES (
  TRUE,
  'مرحباً بك! كيف يمكنني مساعدتك؟',
  'شكراً لرسالتك. سنرد عليك في أقرب وقت.',
  'عذراً، حدث خطأ. يرجى المحاولة مرة أخرى.',
  'Asia/Riyadh',
  2,
  TRUE,
  TRUE
)
ON DUPLICATE KEY UPDATE `updatedAt` = CURRENT_TIMESTAMP;

-- Default Telegram Config
INSERT INTO `telegram_config` (
  `isActive`, `enableInlineKeyboards`, `allowSendToWhatsapp`,
  `allowContactManagement`, `allowBroadcast`, `enableAnalytics`
) 
VALUES (FALSE, TRUE, TRUE, TRUE, TRUE, TRUE)
ON DUPLICATE KEY UPDATE `updatedAt` = CURRENT_TIMESTAMP;

-- Default Auto Reply Schedule
INSERT INTO `auto_reply_schedule` (
  `isActive`, `timezone`, `workStartHour`, `workEndHour`, `workDays`,
  `outsideHoursMessage`
) 
VALUES (
  FALSE,
  'Asia/Riyadh',
  9,
  17,
  '1,2,3,4,5',
  'شكراً لرسالتك. نحن خارج ساعات العمل حالياً وسنرد عليك في أقرب وقت.'
)
ON DUPLICATE KEY UPDATE `updatedAt` = CURRENT_TIMESTAMP;

-- ============================================================
-- SAMPLE TEMPLATES - قوالب عينة
-- ============================================================
INSERT INTO `templates` (`name`, `content`, `category`, `language`) VALUES
('ترحيب', 'مرحباً {{name}}! نحن سعداء بتواصلك معنا. كيف يمكنني مساعدتك اليوم؟', 'greeting', 'ar'),
('شكر', 'شكراً لك {{name}} على تواصلك معنا! نقدر وقتك. 🙏', 'gratitude', 'ar'),
('وداع', 'شكراً لتواصلك يا {{name}}. نتمنى لك يوماً سعيداً! 👋', 'farewell', 'ar'),
('خارج الدوام', 'نعتذر {{name}}، نحن خارج ساعات العمل حالياً ({{time}}). سنرد عليك خلال ساعات العمل من 9 صباحاً - 5 مساءً.', 'auto_reply', 'ar'),
('تأكيد طلب', 'تم استلام طلبك رقم #{{order_id}} بنجاح! المبلغ الإجمالي: {{amount}} ريال. سنتواصل معك قريباً للتأكيد.', 'order', 'ar')
ON DUPLICATE KEY UPDATE `updatedAt` = CURRENT_TIMESTAMP;

-- ============================================================
-- SAMPLE KEYWORD RULES - قواعد كلمات مفتاحية عينة
-- ============================================================
INSERT INTO `keyword_rules` (`name`, `keywords`, `action`, `replyMessage`, `isActive`, `priority`) VALUES
('ترحيب', '["مرحبا", "السلام عليكم", "هلا", "هاي", "hello"]', 'reply', 'مرحباً بك! كيف يمكنني مساعدتك؟ 😊', TRUE, 10),
('شكر', '["شكرا", "شكراً", "thanks", "thank you"]', 'reply', 'العفو! سعداء بخدمتك دائماً 🙏', TRUE, 5),
('وداع', '["وداعا", "باي", "bye", "مع السلامة"]', 'reply', 'مع السلامة! نتمنى لك يوماً سعيداً 👋', TRUE, 5),
('سعر', '["سعر", "كم السعر", "بكم", "الاسعار", "price"]', 'reply', 'يسعدنا تقديم عروضنا لك! يرجى تحديد المنتج أو الخدمة المطلوبة وسنرسل لك السعر.', TRUE, 8),
('طلب', '["طلب", "اطلب", "اريد", "order", "want"]', 'reply', 'بالتأكيد! يسعدنا استقبال طلبك. يرجى تحديد المنتج والكمية المطلوبة.', TRUE, 9)
ON DUPLICATE KEY UPDATE `updatedAt` = CURRENT_TIMESTAMP;

-- ============================================================
-- CREATE VIEWS - إنشاء العروض (Views)
-- ============================================================

-- View: Active Messages Stats
CREATE OR REPLACE VIEW `v_message_stats` AS
SELECT 
  DATE(createdAt) as date,
  senderPlatform,
  direction,
  COUNT(*) as total,
  SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END) as success,
  SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) as error,
  SUM(CASE WHEN aiResponse IS NOT NULL THEN 1 ELSE 0 END) as ai_responded
FROM messages
GROUP BY DATE(createdAt), senderPlatform, direction;

-- View: Contact Summary
CREATE OR REPLACE VIEW `v_contact_summary` AS
SELECT 
  c.id,
  c.phone,
  c.name,
  c.category,
  c.totalMessages,
  c.lastMessageAt,
  c.isBlocked,
  c.isVip,
  COUNT(DISTINCT m.id) as actual_message_count,
  MAX(m.createdAt) as last_message_date
FROM contacts c
LEFT JOIN messages m ON c.phone = m.senderPhone
GROUP BY c.id;

-- View: Daily Statistics
CREATE OR REPLACE VIEW `v_daily_stats` AS
SELECT 
  DATE(createdAt) as date,
  COUNT(*) as total_messages,
  COUNT(DISTINCT senderPhone) as unique_contacts,
  COUNT(CASE WHEN direction = 'inbound' THEN 1 END) as inbound,
  COUNT(CASE WHEN direction = 'outbound' THEN 1 END) as outbound,
  COUNT(CASE WHEN isGroup = TRUE THEN 1 END) as group_messages,
  COUNT(CASE WHEN aiResponse IS NOT NULL THEN 1 END) as ai_responses
FROM messages
GROUP BY DATE(createdAt)
ORDER BY date DESC;

-- ============================================================
-- STORED PROCEDURES - الإجراءات المخزنة
-- ============================================================

DELIMITER $$

-- Procedure: Clean Old Messages
CREATE PROCEDURE IF NOT EXISTS `sp_clean_old_messages`(IN days_to_keep INT)
BEGIN
  DECLARE deleted_count INT;
  
  DELETE FROM messages 
  WHERE createdAt < DATE_SUB(NOW(), INTERVAL days_to_keep DAY);
  
  SET deleted_count = ROW_COUNT();
  SELECT CONCAT('Deleted ', deleted_count, ' old messages') as result;
END$$

-- Procedure: Block Contact with Reason
CREATE PROCEDURE IF NOT EXISTS `sp_block_contact`(
  IN p_phone VARCHAR(30),
  IN p_reason VARCHAR(255),
  IN p_duration INT
)
BEGIN
  DECLARE contact_id INT;
  DECLARE expires_at TIMESTAMP;
  
  SELECT id INTO contact_id FROM contacts WHERE phone = p_phone LIMIT 1;
  
  IF contact_id IS NOT NULL THEN
    IF p_duration > 0 THEN
      SET expires_at = DATE_ADD(NOW(), INTERVAL p_duration SECOND);
    ELSE
      SET expires_at = NULL;
    END IF;
    
    UPDATE contacts 
    SET isBlocked = TRUE,
        blockReason = p_reason,
        blockedAt = NOW(),
        blockExpiresAt = expires_at,
        updatedAt = NOW()
    WHERE id = contact_id;
    
    SELECT 'Contact blocked successfully' as result, contact_id, expires_at;
  ELSE
    SELECT 'Contact not found' as result;
  END IF;
END$$

-- Procedure: Get Contact Report
CREATE PROCEDURE IF NOT EXISTS `sp_get_contact_report`(IN p_contact_id INT)
BEGIN
  SELECT 
    c.*,
    COUNT(m.id) as message_count,
    COUNT(CASE WHEN m.direction = 'inbound' THEN 1 END) as received,
    COUNT(CASE WHEN m.direction = 'outbound' THEN 1 END) as sent,
    COUNT(v.id) as violation_count
  FROM contacts c
  LEFT JOIN messages m ON c.phone = m.senderPhone
  LEFT JOIN violations v ON c.id = v.contactId
  WHERE c.id = p_contact_id
  GROUP BY c.id;
END$$

DELIMITER ;

-- ============================================================
-- EVENTS - الأحداث المجدولة
-- ============================================================

-- Enable event scheduler
SET GLOBAL event_scheduler = ON;

-- Event: Clean expired automatic blocks daily
CREATE EVENT IF NOT EXISTS `evt_unblock_expired`
ON SCHEDULE EVERY 1 HOUR
DO
  UPDATE contacts 
  SET isBlocked = FALSE,
      blockReason = NULL,
      blockedAt = NULL,
      blockExpiresAt = NULL,
      updatedAt = NOW()
  WHERE isBlocked = TRUE 
    AND blockExpiresAt IS NOT NULL 
    AND blockExpiresAt < NOW();

-- Event: Clean old audit logs monthly
CREATE EVENT IF NOT EXISTS `evt_clean_old_audit_logs`
ON SCHEDULE EVERY 1 MONTH
DO
  DELETE FROM audit_log WHERE timestamp < DATE_SUB(NOW(), INTERVAL 6 MONTH);

-- ============================================================
-- INDEXES OPTIMIZATION - تحسين الفهارس
-- ============================================================

-- Additional composite indexes for better performance
CREATE INDEX IF NOT EXISTS `idx_messages_compound` ON `messages`(`senderPhone`, `createdAt`, `status`);
CREATE INDEX IF NOT EXISTS `idx_messages_search` ON `messages`(`content`(100));
CREATE INDEX IF NOT EXISTS `idx_contacts_search` ON `contacts`(`name`, `phone`);
CREATE INDEX IF NOT EXISTS `idx_violations_compound` ON `violations`(`contactId`, `timestamp`, `resolved`);

-- ============================================================
-- GRANT PERMISSIONS - منح الصلاحيات
-- ============================================================

-- Create application user (optional - uncomment if needed)
-- CREATE USER IF NOT EXISTS 'nexusflow_app'@'localhost' IDENTIFIED BY 'YOUR_SECURE_PASSWORD';
-- GRANT SELECT, INSERT, UPDATE, DELETE ON nexusflow.* TO 'nexusflow_app'@'localhost';
-- GRANT EXECUTE ON nexusflow.* TO 'nexusflow_app'@'localhost';
-- FLUSH PRIVILEGES;

-- ============================================================
-- COMPLETION MESSAGE
-- ============================================================

SELECT '✅ Database schema created successfully!' as status,
       'Database: nexusflow' as database_name,
       '21 tables created' as tables,
       '3 views created' as views,
       '3 stored procedures created' as procedures,
       '2 events scheduled' as events,
       'UTF8MB4 unicode' as charset,
       '2026-03-07' as version_date;

-- ============================================================
-- USAGE INSTRUCTIONS
-- ============================================================
-- 
-- To import this schema:
-- mysql -u root -p < database_schema_export.sql
--
-- To export data:
-- mysqldump -u root -p nexusflow > nexusflow_backup.sql
--
-- To import with data:
-- mysqldump -u root -p --complete-insert --extended-insert nexusflow > nexusflow_full_backup.sql
--
-- To restore:
-- mysql -u root -p nexusflow < nexusflow_full_backup.sql
--
-- ============================================================
