import type { Express } from "express";
import { type Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import OpenAI from "openai";

const ai = new OpenAI({
  apiKey: process.env.AI_INTEGRATIONS_OPENAI_API_KEY,
  baseURL: process.env.AI_INTEGRATIONS_OPENAI_BASE_URL,
});

async function seedDatabase() {
  const existingMessages = await storage.getMessages();
  if (existingMessages.length === 0) {
    await storage.createMessage({
      messageId: "msg_seed_1",
      webhookId: "wh_seed_1",
      senderName: "Demo User",
      senderPlatform: "whatsapp",
      content: "Hi, I need help with my account.",
      status: "success",
      aiResponse: "Hello Demo User! I'd be happy to help you with your account. What seems to be the issue?"
    });
    
    await storage.createMessage({
      messageId: "msg_seed_2",
      webhookId: "wh_seed_1",
      senderPlatform: "telegram",
      content: "What are your business hours?",
      status: "success",
      aiResponse: "Our business hours are 9 AM to 5 PM EST, Monday through Friday."
    });
  }
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Call seed on startup
  seedDatabase().catch(console.error);

  app.get(api.messages.list.path, async (req, res) => {
    const msgs = await storage.getMessages();
    res.json(msgs);
  });

  app.get(api.messages.get.path, async (req, res) => {
    const msg = await storage.getMessage(Number(req.params.id));
    if (!msg) {
      return res.status(404).json({ message: "Message not found" });
    }
    res.json(msg);
  });

  app.post(api.webhook.receive.path, async (req, res) => {
    try {
      const input = api.webhook.receive.input.parse(req.body);
      
      // 1. Create message in DB (processing state)
      const msg = await storage.createMessage({
        messageId: input.message.id,
        webhookId: input.webhook_id,
        senderName: input.sender.name,
        senderPlatform: input.sender.platform,
        content: input.message.content,
        status: "processing"
      });

      // 2. Return 200 early to the webhook provider
      res.status(200).json({
        status: "processing",
        data: {
          message_id: msg.messageId
        }
      });

      // 3. Process AI asynchronously
      (async () => {
        try {
          const response = await ai.chat.completions.create({
            model: "gpt-4o-mini", // Use mini for faster responses in this demo
            messages: [
              { role: "system", content: "You are a helpful, professional customer support AI for an enhanced messaging application. Respond concisely to the user's message." },
              { role: "user", content: input.message.content }
            ]
          });
          
          const aiText = response.choices[0]?.message.content || "I'm sorry, I couldn't process that.";
          
          await storage.updateMessage(msg.id, {
            status: "success",
            aiResponse: aiText
          });
          
        } catch (error) {
          console.error("AI processing error:", error);
          await storage.updateMessage(msg.id, {
            status: "error",
            aiResponse: "Error communicating with AI service."
          });
        }
      })();
      
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({
          message: err.errors[0].message,
          field: err.errors[0].path.join('.'),
        });
      }
      if ((err as any).code === '23505') {
        return res.status(400).json({
          message: "Message ID already processed"
        });
      }
      return res.status(500).json({ message: "Internal server error" });
    }
  });

  return httpServer;
}
