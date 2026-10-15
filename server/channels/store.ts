// Persistence for channel connection settings (table created on startup if missing).
import { eq } from "drizzle-orm";
import { channelConnections } from "@shared/schema";
import type { ChannelId } from "@shared/channels";
import { db, pool } from "../db";

const ensured = new Map<string, Promise<void>>();

/** Runs an idempotent CREATE TABLE once per process; retried on the next call if it failed. */
export function ensureTable(name: string, createSql: string): Promise<void> {
  let p = ensured.get(name);
  if (!p) {
    p = pool.query(createSql).then(() => undefined);
    p.catch(() => ensured.delete(name));
    ensured.set(name, p);
  }
  return p;
}

/** Creates channel tables on first use so new installs need no manual migration step. */
export function ensureChannelTables(): Promise<void> {
  return ensureTable("channel_connections", CREATE_SQL);
}

// Same statement as migrations/add_channel_connections.sql (inlined so the bundle needs no files).
const CREATE_SQL = `CREATE TABLE IF NOT EXISTS channel_connections (
  platform VARCHAR(30) PRIMARY KEY,
  config JSON NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`;

export async function getChannelConfig<T extends object>(platform: ChannelId | "meta" | "publishing" | "whatsapp_cloud"): Promise<{ config: T; isActive: boolean } | null> {
  await ensureChannelTables();
  const [row] = await db.select().from(channelConnections).where(eq(channelConnections.platform, platform)).limit(1);
  if (!row) return null;
  const config = typeof row.config === "string" ? JSON.parse(row.config) : row.config;
  return { config: (config ?? {}) as T, isActive: row.isActive };
}

export async function saveChannelConfig(platform: ChannelId | "meta" | "publishing" | "whatsapp_cloud", config: object, isActive: boolean): Promise<void> {
  await ensureChannelTables();
  await db.insert(channelConnections)
    .values({ platform, config, isActive, updatedAt: new Date() })
    .onDuplicateKeyUpdate({ set: { config, isActive, updatedAt: new Date() } });
}
