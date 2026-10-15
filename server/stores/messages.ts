// Storage layer: message log and headline stats.
import { db } from "../db";
import { messages, type InsertMessage } from "@shared/schema";
import { eq, desc, and, or, sql, count, like } from "drizzle-orm";
import { UsersStore } from "./users";

export class MessagesStore extends UsersStore {
  // --- MESSAGES ---
  async getMessages(filters?: {
    platform?: string;
    status?: string;
    search?: string;
    conversationId?: string;
    tenantId?: number | null;
    limit?: number;
    offset?: number;
  }) {
    const conditions: any[] = [];
    if (filters?.tenantId != null) conditions.push(eq(messages.tenantId, filters.tenantId));
    if (filters?.platform) conditions.push(eq(messages.senderPlatform, filters.platform));
    if (filters?.status) conditions.push(eq(messages.status, filters.status));
    if (filters?.conversationId) conditions.push(eq(messages.conversationId, filters.conversationId));
    if (filters?.search) conditions.push(or(
      like(messages.content, `%${filters.search}%`),
      like(messages.senderName, `%${filters.search}%`)
    ));

    let query = db.select().from(messages);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    return query.orderBy(desc(messages.createdAt)).limit(Math.min(filters?.limit || 100, 500)).offset(filters?.offset || 0);
  }

  async getMessage(id: number) {
    const [message] = await db.select().from(messages).where(eq(messages.id, id));
    return message;
  }

  async getMessageByMessageId(messageId: string) {
    const [message] = await db.select().from(messages).where(eq(messages.messageId, messageId));
    return message;
  }

  async createMessage(data: InsertMessage) {
    const result = await db.insert(messages).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getMessage(insertId);
  }

  async updateMessage(id: number, updates: Partial<InsertMessage>) {
    await db.update(messages).set(updates).where(eq(messages.id, id));
    return this.getMessage(id);
  }

  async deleteMessage(id: number) {
    await db.delete(messages).where(eq(messages.id, id));
  }

  async getMessageStats() {
    const [result] = await db.select({
      total: count(),
      success: sql<number>`SUM(CASE WHEN ${messages.status} = 'success' THEN 1 ELSE 0 END)`,
      error: sql<number>`SUM(CASE WHEN ${messages.status} = 'error' THEN 1 ELSE 0 END)`,
      processing: sql<number>`SUM(CASE WHEN ${messages.status} = 'processing' THEN 1 ELSE 0 END)`,
      today: sql<number>`SUM(CASE WHEN ${messages.createdAt} >= CURDATE() THEN 1 ELSE 0 END)`,
    }).from(messages);
    return {
      total: result?.total || 0,
      success: Number(result?.success) || 0,
      error: Number(result?.error) || 0,
      processing: Number(result?.processing) || 0,
      today: Number(result?.today) || 0,
    };
  }
}
