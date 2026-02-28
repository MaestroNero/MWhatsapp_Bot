import { db } from "./db";
import { messages, type InsertMessage } from "@shared/schema";
import { eq, desc } from "drizzle-orm";

export interface IStorage {
  getMessages(): Promise<typeof messages.$inferSelect[]>;
  getMessage(id: number): Promise<typeof messages.$inferSelect | undefined>;
  createMessage(message: InsertMessage): Promise<typeof messages.$inferSelect>;
  updateMessage(id: number, updates: Partial<InsertMessage>): Promise<typeof messages.$inferSelect>;
}

export class DatabaseStorage implements IStorage {
  async getMessages() {
    return await db.select().from(messages).orderBy(desc(messages.createdAt));
  }

  async getMessage(id: number) {
    const [message] = await db.select().from(messages).where(eq(messages.id, id));
    return message;
  }

  async createMessage(insertMessage: InsertMessage) {
    const [message] = await db.insert(messages).values(insertMessage).returning();
    return message;
  }

  async updateMessage(id: number, updates: Partial<InsertMessage>) {
    const [message] = await db.update(messages).set(updates).where(eq(messages.id, id)).returning();
    return message;
  }
}

export const storage = new DatabaseStorage();