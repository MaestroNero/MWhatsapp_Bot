// Storage layer: contacts and blocking.
import { db } from "../db";
import { contacts, type InsertContact } from "@shared/schema";
import { eq, desc, and, or, sql, like } from "drizzle-orm";
import { cleanUpdates } from "./helpers";
import { AnalyticsStore } from "./analytics";

export class ContactsStore extends AnalyticsStore {
  // --- CONTACTS ---
  async getContacts(filters?: { search?: string; category?: string; isBlocked?: boolean; tenantId?: number | null }) {
    const conditions: any[] = [];
    if (filters?.tenantId != null) conditions.push(eq(contacts.tenantId, filters.tenantId));
    if (filters?.search) conditions.push(or(
      like(contacts.name, `%${filters.search}%`),
      like(contacts.phone, `%${filters.search}%`)
    ));
    if (filters?.category) conditions.push(eq(contacts.category, filters.category));
    if (filters?.isBlocked !== undefined) conditions.push(eq(contacts.isBlocked, filters.isBlocked));
    let query = db.select().from(contacts);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    return query.orderBy(desc(contacts.createdAt));
  }

  async getContact(id: number) {
    const [c] = await db.select().from(contacts).where(eq(contacts.id, id));
    return c;
  }

  async getContactByPhone(phone: string, tenantId?: number | null) {
    const conditions = [eq(contacts.phone, phone)];
    if (tenantId != null) conditions.push(eq(contacts.tenantId, tenantId));
    const [c] = await db.select().from(contacts).where(and(...conditions)).limit(1);
    return c;
  }

  async createContact(data: InsertContact) {
    const result = await db.insert(contacts).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getContact(insertId);
  }

  async updateContact(id: number, updates: Partial<InsertContact>) {
    const clean = cleanUpdates(updates);
    await db.update(contacts).set({ ...clean, updatedAt: new Date() }).where(eq(contacts.id, id));
    return this.getContact(id);
  }

  // Atomic increment for totalMessages + update lastMessageAt (prevents race conditions)
  async incrementContactMessages(id: number, extras?: { name?: string | null }) {
    const sets: any = {
      totalMessages: sql`${contacts.totalMessages} + 1`,
      lastMessageAt: new Date(),
      updatedAt: new Date(),
    };
    if (extras?.name) sets.name = extras.name;
    await db.update(contacts).set(sets).where(eq(contacts.id, id));
  }

  async deleteContact(id: number) {
    await db.delete(contacts).where(eq(contacts.id, id));
  }

  async blockContact(id: number, reason?: string, duration?: number) {
    const expiresAt = duration ? new Date(Date.now() + duration * 1000) : null;
    await db.update(contacts).set({
      isBlocked: true,
      blockReason: reason || "Manual block",
      blockedAt: new Date(),
      blockExpiresAt: expiresAt,
      updatedAt: new Date()
    }).where(eq(contacts.id, id));
    return this.getContact(id);
  }

  async unblockContact(id: number) {
    await db.update(contacts).set({
      isBlocked: false,
      blockReason: null,
      blockedAt: null,
      blockExpiresAt: null,
      updatedAt: new Date()
    }).where(eq(contacts.id, id));
    return this.getContact(id);
  }
}
