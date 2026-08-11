-- SaaS Platform Migration (additive, backward-compatible)
-- Run: mysql -u USER -p DB < migrations/001_saas_platform.sql

-- Extend users
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email VARCHAR(150) NULL AFTER display_name,
  ADD COLUMN IF NOT EXISTS tenant_id INT NULL AFTER role,
  ADD COLUMN IF NOT EXISTS email_verified_at TIMESTAMP NULL AFTER is_active;

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id);

-- Tenants
CREATE TABLE IF NOT EXISTS tenants (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  slug VARCHAR(80) NOT NULL UNIQUE,
  owner_user_id INT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'active',
  whatsapp_session_path VARCHAR(255) NULL,
  metadata TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tenants_owner (owner_user_id),
  INDEX idx_tenants_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Plans
CREATE TABLE IF NOT EXISTS plans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  slug VARCHAR(80) NOT NULL UNIQUE,
  description TEXT NULL,
  price DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  currency VARCHAR(10) NOT NULL DEFAULT 'USD',
  duration_days INT NOT NULL DEFAULT 30,
  features TEXT NULL,
  limits TEXT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  is_public TINYINT(1) NOT NULL DEFAULT 1,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Subscriptions
CREATE TABLE IF NOT EXISTS subscriptions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  user_id INT NOT NULL,
  plan_id INT NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'active',
  start_date TIMESTAMP NOT NULL,
  end_date TIMESTAMP NULL,
  auto_renew TINYINT(1) NOT NULL DEFAULT 1,
  payment_status VARCHAR(30) NOT NULL DEFAULT 'paid',
  cancelled_at TIMESTAMP NULL,
  metadata TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_sub_tenant (tenant_id),
  INDEX idx_sub_user (user_id),
  INDEX idx_sub_status (status),
  CONSTRAINT fk_sub_tenant FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  CONSTRAINT fk_sub_plan FOREIGN KEY (plan_id) REFERENCES plans(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Payments
CREATE TABLE IF NOT EXISTS payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  payment_number VARCHAR(40) NOT NULL UNIQUE,
  user_id INT NOT NULL,
  tenant_id INT NOT NULL,
  subscription_id INT NULL,
  plan_id INT NULL,
  amount DECIMAL(12,2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'USD',
  provider VARCHAR(40) NOT NULL DEFAULT 'manual',
  status VARCHAR(30) NOT NULL DEFAULT 'pending',
  transaction_ref VARCHAR(120) NULL,
  notes TEXT NULL,
  paid_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_pay_tenant (tenant_id),
  INDEX idx_pay_user (user_id),
  INDEX idx_pay_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Usage
CREATE TABLE IF NOT EXISTS usage_counters (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  metric VARCHAR(60) NOT NULL,
  period_key VARCHAR(20) NOT NULL,
  used INT NOT NULL DEFAULT 0,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_usage_tenant_metric_period (tenant_id, metric, period_key),
  INDEX idx_usage_tenant (tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  tenant_id INT NULL,
  type VARCHAR(50) NOT NULL DEFAULT 'info',
  title VARCHAR(200) NOT NULL,
  body TEXT NULL,
  link VARCHAR(255) NULL,
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notif_user (user_id),
  INDEX idx_notif_read (is_read)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Announcements
CREATE TABLE IF NOT EXISTS announcements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  body TEXT NOT NULL,
  type VARCHAR(40) NOT NULL DEFAULT 'announcement',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  starts_at TIMESTAMP NULL,
  ends_at TIMESTAMP NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- System settings
CREATE TABLE IF NOT EXISTS system_settings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  `key` VARCHAR(100) NOT NULL UNIQUE,
  value TEXT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Password reset
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  token_hash VARCHAR(128) NOT NULL UNIQUE,
  expires_at TIMESTAMP NOT NULL,
  used_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_reset_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Activity logs
CREATE TABLE IF NOT EXISTS activity_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NULL,
  user_id INT NULL,
  category VARCHAR(50) NOT NULL DEFAULT 'system',
  action VARCHAR(100) NOT NULL,
  target VARCHAR(255) NULL,
  details TEXT NULL,
  ip_address VARCHAR(45) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_act_tenant (tenant_id),
  INDEX idx_act_user (user_id),
  INDEX idx_act_category (category),
  INDEX idx_act_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Tenant resources
CREATE TABLE IF NOT EXISTS tenant_resources (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  resource_type VARCHAR(40) NOT NULL,
  resource_key VARCHAR(100) NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'active',
  config TEXT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tenant_resource (tenant_id, resource_type, resource_key),
  INDEX idx_tres_tenant (tenant_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Seed legacy tenant
INSERT INTO tenants (id, name, slug, status, whatsapp_session_path)
VALUES (1, 'Primary Workspace', 'primary', 'active', './data/whatsapp-sessions')
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- Seed default plans
INSERT INTO plans (name, slug, description, price, currency, duration_days, features, limits, sort_order, is_public, is_active)
VALUES
('Free', 'free', 'للتجربة والبدء السريع', 0.00, 'USD', 30,
 '["جلسة واتساب واحدة","ردود تلقائية أساسية","لوحة تحكم"]',
 '{"whatsappSessions":1,"messagesPerMonth":500,"apiRequests":2000,"contacts":100,"workflows":2,"broadcastsPerMonth":1,"teamMembers":1}',
 1, 1, 1),
('Basic', 'basic', 'للأعمال الصغيرة', 19.00, 'USD', 30,
 '["حتى 2 جلسات واتساب","عمليات تفاعلية","بث جماعي محدود"]',
 '{"whatsappSessions":2,"messagesPerMonth":5000,"apiRequests":20000,"contacts":2000,"workflows":10,"broadcastsPerMonth":10,"teamMembers":3}',
 2, 1, 1),
('Pro', 'pro', 'للنمو والأتمتة المتقدمة', 49.00, 'USD', 30,
 '["حتى 5 جلسات","AI متقدم","أولوية دعم","تحليلات"]',
 '{"whatsappSessions":5,"messagesPerMonth":25000,"apiRequests":100000,"contacts":10000,"workflows":50,"broadcastsPerMonth":50,"teamMembers":10}',
 3, 1, 1),
('Enterprise', 'enterprise', 'حدود مخصصة وخدمات خاصة', 199.00, 'USD', 30,
 '["حدود مخصصة","مدير حساب","SLA","تكاملات خاصة"]',
 '{"whatsappSessions":20,"messagesPerMonth":200000,"apiRequests":1000000,"contacts":100000,"workflows":200,"broadcastsPerMonth":500,"teamMembers":50}',
 4, 1, 1)
ON DUPLICATE KEY UPDATE description = VALUES(description);

-- System settings defaults
INSERT INTO system_settings (`key`, value) VALUES
('site_name', 'NexusFlow'),
('site_tagline', 'منصة أتمتة واتساب متعددة العملاء'),
('registration_enabled', 'true'),
('maintenance_mode', 'false'),
('contact_email', 'support@example.com'),
('default_plan_slug', 'free')
ON DUPLICATE KEY UPDATE `key` = VALUES(`key`);
