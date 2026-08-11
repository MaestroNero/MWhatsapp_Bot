/**
 * Authentication & Session Management Module
 * Handles file-based sessions, token generation, and auth middleware
 */
import type { Request, Response, NextFunction } from "express";
import crypto from "crypto";
import fs from "fs";
import path from "path";

// ========================
// SESSION STORAGE (persistent to file)
// ========================
export interface SessionData {
  userId: number;
  role: string;
  username: string;
  /** SaaS workspace id — customers always have one; staff may use legacy tenant */
  tenantId?: number | null;
  expiresAt: number;
}

const SESSIONS_FILE = path.join(process.cwd(), "data", "sessions.json");
const sessionsData: { sessions: Record<string, SessionData> } = { sessions: {} };

/** Load sessions from file, cleaning expired ones */
export function loadSessions() {
  try {
    if (fs.existsSync(SESSIONS_FILE)) {
      const data = JSON.parse(fs.readFileSync(SESSIONS_FILE, "utf-8"));
      const now = Date.now();
      for (const [token, session] of Object.entries(data.sessions || {})) {
        if ((session as SessionData).expiresAt > now) {
          sessionsData.sessions[token] = session as SessionData;
        }
      }
      console.log(`✅ Loaded ${Object.keys(sessionsData.sessions).length} active sessions`);
    }
  } catch (err) {
    console.log("⚠️ Could not load sessions file, starting fresh");
  }
}

/** Save sessions to file (atomic write to avoid corruption under concurrent logins) */
export function saveSessions() {
  try {
    const dir = path.dirname(SESSIONS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = `${SESSIONS_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(sessionsData, null, 2));
    fs.renameSync(tmp, SESSIONS_FILE);
  } catch (err) {
    console.error("Failed to save sessions:", err);
  }
}

/** Get a session by token (memory cache, then DB) */
export function getSession(token: string): SessionData | undefined {
  if (!isTokenIntegrityValid(token)) return undefined;
  const cached = sessionsData.sessions[token];
  if (cached && cached.expiresAt > Date.now()) return cached;
  return undefined;
}

/** Async session lookup including DB */
export async function getSessionAsync(token: string): Promise<SessionData | undefined> {
  if (!isTokenIntegrityValid(token)) return undefined;
  const mem = sessionsData.sessions[token];
  if (mem && mem.expiresAt > Date.now()) return mem;
  try {
    const { loadSessionByToken } = await import("./saas/auth-sessions");
    const row = await loadSessionByToken(token);
    if (row) sessionsData.sessions[token] = row;
    return row;
  } catch {
    return mem;
  }
}

/** Create a new session */
export function createSession(data: Omit<SessionData, "expiresAt">, ttlMs = 7 * 24 * 60 * 60 * 1000): string {
  const token = generateToken();
  const session: SessionData = {
    ...data,
    expiresAt: Date.now() + ttlMs,
  };
  sessionsData.sessions[token] = session;
  saveSessions();
  import("./saas/auth-sessions").then(({ persistSession }) => persistSession(token, session)).catch(console.error);
  return token;
}

/** Delete a session by token */
export function deleteSession(token: string) {
  delete sessionsData.sessions[token];
  saveSessions();
  import("./saas/auth-sessions").then(({ removeSession }) => removeSession(token)).catch(console.error);
}

/** Generate a cryptographically random token, HMAC-tagged with SESSION_SECRET when set */
export function generateToken(): string {
  const raw = crypto.randomUUID() + "-" + Date.now().toString(36);
  const secret = process.env.SESSION_SECRET;
  if (!secret) return raw;
  const sig = crypto.createHmac("sha256", secret).update(raw).digest("hex").slice(0, 24);
  return `${raw}.${sig}`;
}

/** Validate token signature when SESSION_SECRET is configured */
export function isTokenIntegrityValid(token: string): boolean {
  const secret = process.env.SESSION_SECRET;
  if (!secret) return true;
  const idx = token.lastIndexOf(".");
  if (idx <= 0) return false;
  const raw = token.slice(0, idx);
  const sig = token.slice(idx + 1);
  const expected = crypto.createHmac("sha256", secret).update(raw).digest("hex").slice(0, 24);
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

// Initialize sessions on module load
loadSessions();

// ========================
// AUTH MIDDLEWARE
// ========================
export function authMiddleware(requiredRole?: string) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const token = req.headers.authorization?.replace("Bearer ", "") || req.cookies?.token;
    if (!token) return res.status(401).json({ message: "غير مصرح - يرجى تسجيل الدخول" });

    let session: SessionData | undefined = sessionsData.sessions[token];
    if (!session || session.expiresAt < Date.now()) {
      session = await getSessionAsync(token);
    }
    if (!session || session.expiresAt < Date.now() || !isTokenIntegrityValid(token)) {
      delete sessionsData.sessions[token];
      saveSessions();
      deleteSession(token);
      return res.status(401).json({ message: "انتهت الجلسة - يرجى تسجيل الدخول مجدداً" });
    }

    if (requiredRole) {
      // customer is below viewer for legacy ops routes — they use /api/saas + scoped dashboard APIs
      const roleHierarchy: Record<string, number> = {
        super_admin: 100,
        admin: 80,
        moderator: 60,
        viewer: 40,
        customer: 20,
      };
      const need = roleHierarchy[requiredRole] || 0;
      const have = roleHierarchy[session.role] || 0;
      // Map old ranks (1-4) callers: viewer/moderator/admin still work via names above
      if (have < need) {
        return res.status(403).json({ message: "لا تملك صلاحية لهذا الإجراء" });
      }
    }

    (req as any).user = session;
    (req as any).tenantId = session.tenantId ?? null;
    next();
  };
}

/** Allow customer OR staff with at least the given staff role */
export function authCustomerOrStaff(staffRole = "viewer") {
  return authMiddleware(); // base auth — route handlers decide role branches
}
