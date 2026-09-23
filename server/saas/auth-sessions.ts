/**
 * DB-backed session store with in-memory cache for fast reads
 */
import crypto from "crypto";
import { db } from "../db";
import { authSessions } from "@shared/saas-schema";
import { eq, lt } from "drizzle-orm";
import type { SessionData } from "../auth";

const cache = new Map<string, SessionData>();

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function loadSessionsFromDb(): Promise<number> {
  const now = new Date();
  const rows = await db.select().from(authSessions).where(lt(authSessions.expiresAt, now));
  // Clean expired
  if (rows.length > 0) {
    await db.delete(authSessions).where(lt(authSessions.expiresAt, now));
  }
  const active = await db.select().from(authSessions);
  cache.clear();
  let n = 0;
  for (const row of active) {
    if (row.expiresAt && row.expiresAt.getTime() <= Date.now()) continue;
    // We can't reverse token from hash — sessions created before restart need re-login
    // Cache is populated on createSession only; DB is source of truth for validation via hash lookup
    n++;
  }
  return n;
}

export function getCachedSession(token: string): SessionData | undefined {
  return cache.get(token);
}

export function setCachedSession(token: string, data: SessionData) {
  cache.set(token, data);
}

export function deleteCachedSession(token: string) {
  cache.delete(token);
}

export async function persistSession(token: string, data: SessionData): Promise<void> {
  const tokenHash = hashToken(token);
  cache.set(token, data);
  try {
    await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash));
    await db.insert(authSessions).values({
      tokenHash,
      userId: data.userId,
      role: data.role,
      username: data.username,
      tenantId: data.tenantId ?? null,
      expiresAt: new Date(data.expiresAt),
    });
  } catch (e) {
    console.error("[AuthSessions] persist error:", e);
  }
}

export async function loadSessionByToken(token: string): Promise<SessionData | undefined> {
  const cached = cache.get(token);
  if (cached && cached.expiresAt > Date.now()) return cached;

  const tokenHash = hashToken(token);
  const [row] = await db.select().from(authSessions).where(eq(authSessions.tokenHash, tokenHash)).limit(1);
  if (!row || !row.expiresAt || row.expiresAt.getTime() <= Date.now()) return undefined;

  const session: SessionData = {
    userId: row.userId,
    role: row.role,
    username: row.username,
    tenantId: row.tenantId,
    expiresAt: row.expiresAt.getTime(),
  };
  cache.set(token, session);
  return session;
}

export async function removeSession(token: string): Promise<void> {
  cache.delete(token);
  const tokenHash = hashToken(token);
  await db.delete(authSessions).where(eq(authSessions.tokenHash, tokenHash));
}

export async function purgeExpiredSessions(): Promise<void> {
  const now = new Date();
  await db.delete(authSessions).where(lt(authSessions.expiresAt, now));
  for (const [token, s] of Array.from(cache.entries())) {
    if (s.expiresAt <= Date.now()) cache.delete(token);
  }
}
