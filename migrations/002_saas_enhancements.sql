-- SaaS Enhancements: sessions, API keys, team, WhatsApp provider config
-- Run: mysql -u USER -p DB < migrations/002_saas_enhancements.sql

-- Auth sessions (replaces file-based sessions.json)
CREATE TABLE IF NOT EXISTS auth_sessions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  token_hash VARCHAR(128) NOT NULL UNIQUE,
  user_id INT NOT NULL,
  role VARCHAR(30) NOT NULL,
  username VARCHAR(100) NOT NULL,
  tenant_id INT NULL,
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_sess_user (user_id),
  INDEX idx_sess_expires (expires_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Customer API keys
CREATE TABLE IF NOT EXISTS api_keys (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  user_id INT NOT NULL,
  name VARCHAR(100) NOT NULL,
  key_prefix VARCHAR(16) NOT NULL,
  key_hash VARCHAR(128) NOT NULL UNIQUE,
  scopes TEXT NULL,
  last_used_at TIMESTAMP NULL,
  expires_at TIMESTAMP NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_apikey_tenant (tenant_id),
  INDEX idx_apikey_prefix (key_prefix)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Team members per tenant
CREATE TABLE IF NOT EXISTS tenant_members (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  user_id INT NOT NULL,
  role VARCHAR(30) NOT NULL DEFAULT 'member',
  invited_by INT NULL,
  joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_tenant_member (tenant_id, user_id),
  INDEX idx_tm_tenant (tenant_id),
  INDEX idx_tm_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Tenant onboarding progress
CREATE TABLE IF NOT EXISTS tenant_onboarding (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL UNIQUE,
  step VARCHAR(50) NOT NULL DEFAULT 'welcome',
  completed_steps TEXT NULL,
  metadata TEXT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Contacts: per-tenant phone uniqueness (drop global unique if exists)
-- Note: run manually if ALTER fails on your MySQL version
ALTER TABLE contacts DROP INDEX phone;
ALTER TABLE contacts ADD UNIQUE KEY uq_contact_phone_tenant (phone, tenant_id);

-- WhatsApp provider on tenants
ALTER TABLE tenants
  ADD COLUMN IF NOT EXISTS whatsapp_provider VARCHAR(20) NOT NULL DEFAULT 'web' AFTER whatsapp_session_path;
