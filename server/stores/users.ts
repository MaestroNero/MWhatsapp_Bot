// Storage layer: dashboard users and login bookkeeping.
import { db } from "../db";
import { users, type InsertUser } from "@shared/schema";
import { eq, desc } from "drizzle-orm";
import { cleanUpdates } from "./helpers";
import { hashPassword } from "./passwords";

export class UsersStore {
  // --- USERS ---
  async getUsers() {
    return db.select().from(users).orderBy(desc(users.createdAt));
  }

  async getUser(id: number) {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string) {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async getUserByEmail(email: string) {
    const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
    return user;
  }

  async createUser(data: InsertUser) {
    const hashed = hashPassword(data.password);
    const result = await db.insert(users).values({ ...data, password: hashed });
    const insertId = (result as any)[0]?.insertId;
    return this.getUser(insertId);
  }

  async updateUser(id: number, updates: Partial<InsertUser>) {
    const clean = cleanUpdates(updates);
    if (clean.password) clean.password = hashPassword(clean.password);
    await db.update(users).set({ ...clean, updatedAt: new Date() }).where(eq(users.id, id));
    return this.getUser(id);
  }

  async deleteUser(id: number) {
    await db.delete(users).where(eq(users.id, id));
  }

  async recordLogin(id: number) {
    await db.update(users).set({ lastLogin: new Date(), loginAttempts: 0, lockedUntil: null }).where(eq(users.id, id));
  }

  async recordFailedLogin(id: number) {
    const user = await this.getUser(id);
    if (!user) return;
    const attempts = (user.loginAttempts || 0) + 1;
    const lockedUntil = attempts >= 5 ? new Date(Date.now() + 30 * 60 * 1000) : null;
    await db.update(users).set({ loginAttempts: attempts, lockedUntil }).where(eq(users.id, id));
  }
}
