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

/** Save sessions to file */
export function saveSessions() {
  try {
    const dir = path.dirname(SESSIONS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(SESSIONS_FILE, JSON.stringify(sessionsData, null, 2));
  } catch (err) {
    console.error("Failed to save sessions:", err);
  }
}

/** Get a session by token */
export function getSession(token: string): SessionData | undefined {
  return sessionsData.sessions[token];
}

/** Create a new session */
export function createSession(data: Omit<SessionData, "expiresAt">, ttlMs = 7 * 24 * 60 * 60 * 1000): string {
  const token = generateToken();
  sessionsData.sessions[token] = {
    ...data,
    expiresAt: Date.now() + ttlMs,
  };
  saveSessions();
  return token;
}

/** Delete a session by token */
export function deleteSession(token: string) {
  delete sessionsData.sessions[token];
  saveSessions();
}

/** Generate a cryptographically random token */
export function generateToken(): string {
  return crypto.randomUUID() + "-" + Date.now().toString(36);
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

    const session = sessionsData.sessions[token];
    if (!session || session.expiresAt < Date.now()) {
      delete sessionsData.sessions[token];
      saveSessions();
      return res.status(401).json({ message: "انتهت الجلسة - يرجى تسجيل الدخول مجدداً" });
    }

    if (requiredRole) {
      const roleHierarchy: Record<string, number> = { super_admin: 4, admin: 3, moderator: 2, viewer: 1 };
      if ((roleHierarchy[session.role] || 0) < (roleHierarchy[requiredRole] || 0)) {
        return res.status(403).json({ message: "لا تملك صلاحية لهذا الإجراء" });
      }
    }

    (req as any).user = session;
    next();
  };
}
