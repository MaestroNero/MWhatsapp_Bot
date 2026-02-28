import { pgTable, text, serial, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const messages = pgTable("messages", {
  id: serial("id").primaryKey(),
  messageId: text("message_id").notNull().unique(),
  webhookId: text("webhook_id").notNull(),
  senderName: text("sender_name"),
  senderPlatform: text("sender_platform").notNull(),
  content: text("content").notNull(),
  status: text("status").notNull().default("processing"), // processing, success, error
  aiResponse: text("ai_response"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertMessageSchema = createInsertSchema(messages).omit({
  id: true,
  createdAt: true,
  status: true,
  aiResponse: true,
});

export type Message = typeof messages.$inferSelect;
export type InsertMessage = z.infer<typeof insertMessageSchema>;

export type WebhookRequest = {
  webhook_id: string;
  timestamp: string;
  sender: {
    id: string;
    name?: string;
    platform: string;
  };
  message: {
    id: string;
    content: string;
    type: string;
  };
};
