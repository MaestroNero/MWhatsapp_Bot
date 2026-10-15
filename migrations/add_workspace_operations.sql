CREATE TABLE IF NOT EXISTS conversation_state (
  conversation_id VARCHAR(100) PRIMARY KEY,
  status VARCHAR(20) NOT NULL DEFAULT 'new',
  assigned_to INT NULL,
  bot_paused BOOLEAN NOT NULL DEFAULT FALSE,
  pinned BOOLEAN NOT NULL DEFAULT FALSE,
  archived BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT NULL,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS campaigns (
  id VARCHAR(100) PRIMARY KEY,
  content TEXT NOT NULL,
  media_url TEXT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'sending',
  recipients JSON NOT NULL,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- Existing conversations enter the shared inbox without modifying their messages.
INSERT IGNORE INTO conversation_state (conversation_id)
SELECT DISTINCT CASE WHEN source_id LIKE '%@c.us' THEN REPLACE(source_id, '@c.us', '') ELSE source_id END
FROM (
  SELECT COALESCE(NULLIF(conversation_id, ''), NULLIF(sender_phone, '')) AS source_id FROM messages
) AS existing_conversations
WHERE source_id IS NOT NULL AND CHAR_LENGTH(source_id) <= 100;
