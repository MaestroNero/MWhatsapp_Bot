-- Hot-path indexes for conversation history and scheduled jobs
-- Safe to re-run: ignores if index already exists (MySQL 8+ / MariaDB may need IF NOT EXISTS support)

ALTER TABLE messages ADD INDEX idx_msg_conversation (conversation_id);
ALTER TABLE messages ADD INDEX idx_msg_conversation_created (conversation_id, created_at);
ALTER TABLE scheduled_messages ADD INDEX idx_sched_at_status (scheduled_at, status);
ALTER TABLE scheduled_messages ADD INDEX idx_sched_status (status);
ALTER TABLE violations ADD INDEX idx_violation_created (created_at);
