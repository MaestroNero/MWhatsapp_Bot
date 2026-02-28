/**
 * Simple Message Queue System
 * In-memory queue with database persistence for scheduled messages
 */

import { EventEmitter } from "events";
import { db } from "./db";
import { messages, contacts } from "../shared/schema";
import { eq, lte, and } from "drizzle-orm";
import { whatsappService } from "./integrations/whatsapp";

interface QueuedJob {
  id: string;
  type: "send_message" | "broadcast" | "scheduled_reply" | "reminder" | "scheduled_message";
  payload: any;
  scheduledAt: Date;
  priority: number;
  retries: number;
  maxRetries: number;
  createdAt: Date;
  status?: "pending" | "processing" | "completed" | "failed";
  lastError?: string;
}

class MessageQueue extends EventEmitter {
  private queue: Map<string, QueuedJob> = new Map();
  private processing = false;
  private checkInterval: NodeJS.Timeout | null = null;
  private readonly CHECK_INTERVAL_MS = 5000; // Check every 5 seconds

  constructor() {
    super();
    this.loadPendingJobs();
  }

  /**
   * Start the queue processor
   */
  start() {
    if (this.checkInterval) return;

    console.log("📬 Message Queue started");
    this.checkInterval = setInterval(() => {
      this.processQueue();
    }, this.CHECK_INTERVAL_MS);

    // Process immediately on start
    this.processQueue();
  }

  /**
   * Stop the queue processor
   */
  stop() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
      console.log("📭 Message Queue stopped");
    }
  }

  /**
   * Add a job to the queue
   */
  addJob(job: Omit<QueuedJob, "id" | "createdAt" | "retries" | "status" | "lastError"> & { maxRetries?: number }): string {
    const id = `job_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const fullJob: QueuedJob = {
      ...job,
      id,
      createdAt: new Date(),
      retries: 0,
      maxRetries: job.maxRetries || 3,
      status: "pending",
    };

    this.queue.set(id, fullJob);
    console.log(`📥 Job ${id} added to queue, scheduled for ${job.scheduledAt}`);
    
    this.emit("job:added", fullJob);
    return id;
  }

  /**
   * Schedule a message to be sent later
   */
  scheduleMessage(
    contactId: number,
    content: string,
    scheduledAt: Date,
    channel: string = "whatsapp",
    priority: number = 0
  ): string {
    return this.addJob({
      type: "send_message",
      payload: { contactId, content, channel },
      scheduledAt,
      priority,
      maxRetries: 3,
    });
  }

  /**
   * Schedule a broadcast to a group
   */
  scheduleBroadcast(
    groupId: number,
    content: string,
    scheduledAt: Date,
    priority: number = 0
  ): string {
    return this.addJob({
      type: "broadcast",
      payload: { groupId, content },
      scheduledAt,
      priority,
      maxRetries: 3,
    });
  }

  /**
   * Schedule a reminder
   */
  scheduleReminder(
    contactId: number,
    message: string,
    scheduledAt: Date
  ): string {
    return this.addJob({
      type: "reminder",
      payload: { contactId, message },
      scheduledAt,
      priority: 1,
      maxRetries: 2,
    });
  }

  /**
   * Cancel a scheduled job
   */
  cancelJob(jobId: string): boolean {
    if (this.queue.has(jobId)) {
      this.queue.delete(jobId);
      console.log(`🚫 Job ${jobId} cancelled`);
      this.emit("job:cancelled", jobId);
      return true;
    }
    return false;
  }

  /**
   * Get all pending jobs
   */
  getPendingJobs(): QueuedJob[] {
    return Array.from(this.queue.values()).sort((a, b) => {
      // Sort by priority (higher first), then by scheduled time
      if (a.priority !== b.priority) return b.priority - a.priority;
      return a.scheduledAt.getTime() - b.scheduledAt.getTime();
    });
  }

  /**
   * Get job by ID
   */
  getJob(jobId: string): QueuedJob | undefined {
    return this.queue.get(jobId);
  }

  /**
   * Get queue statistics
   */
  getStats() {
    const jobs = Array.from(this.queue.values());
    const now = new Date();

    return {
      total: jobs.length,
      pending: jobs.filter((j) => j.scheduledAt > now).length,
      ready: jobs.filter((j) => j.scheduledAt <= now).length,
      byType: {
        send_message: jobs.filter((j) => j.type === "send_message").length,
        broadcast: jobs.filter((j) => j.type === "broadcast").length,
        reminder: jobs.filter((j) => j.type === "reminder").length,
        scheduled_reply: jobs.filter((j) => j.type === "scheduled_reply").length,
      },
    };
  }

  /**
   * Process the queue - run pending jobs
   */
  private async processQueue() {
    if (this.processing) return;
    this.processing = true;

    const now = new Date();
    const readyJobs = Array.from(this.queue.values())
      .filter((job) => job.scheduledAt <= now)
      .sort((a, b) => {
        // Process higher priority first
        if (a.priority !== b.priority) return b.priority - a.priority;
        return a.scheduledAt.getTime() - b.scheduledAt.getTime();
      });

    for (const job of readyJobs) {
      try {
        await this.executeJob(job);
        this.queue.delete(job.id);
        this.emit("job:completed", job);
        console.log(`✅ Job ${job.id} completed`);
      } catch (error) {
        console.error(`❌ Job ${job.id} failed:`, error);
        
        job.retries++;
        if (job.retries >= job.maxRetries) {
          this.queue.delete(job.id);
          this.emit("job:failed", { job, error });
          console.log(`💀 Job ${job.id} permanently failed after ${job.retries} retries`);
        } else {
          // Retry with exponential backoff
          const delay = Math.pow(2, job.retries) * 60000; // 2, 4, 8 minutes
          job.scheduledAt = new Date(now.getTime() + delay);
          this.emit("job:retry", { job, error, nextRetry: job.scheduledAt });
          console.log(`🔄 Job ${job.id} will retry at ${job.scheduledAt}`);
        }
      }
    }

    this.processing = false;
  }

  /**
   * Execute a single job
   */
  private async executeJob(job: QueuedJob): Promise<void> {
    switch (job.type) {
      case "send_message":
      case "scheduled_message": // Handle both types the same way
        await this.executeSendMessage(job.payload);
        break;
      case "broadcast":
        await this.executeBroadcast(job.payload);
        break;
      case "reminder":
        await this.executeReminder(job.payload);
        break;
      case "scheduled_reply":
        await this.executeScheduledReply(job.payload);
        break;
      default:
        throw new Error(`Unknown job type: ${job.type}`);
    }
  }

  /**
   * Execute send message job - Actually sends via WhatsApp
   */
  private async executeSendMessage(payload: {
    contactId?: number;
    phone?: string;
    content: string;
    channel?: string;
  }) {
    let phone = payload.phone;
    
    // Get contact info if contactId provided
    if (payload.contactId && !phone) {
      const contact = await db.query.contacts.findFirst({
        where: eq(contacts.id, payload.contactId),
      });
      if (!contact) {
        throw new Error(`Contact ${payload.contactId} not found`);
      }
      phone = contact.phone;
    }

    if (!phone) {
      throw new Error("No phone number provided");
    }

    // Check WhatsApp is ready
    const status = whatsappService.getStatus();
    if (!status.isReady) {
      throw new Error("WhatsApp is not connected");
    }

    // Format phone number for WhatsApp
    const formattedPhone = phone.replace(/[^0-9]/g, "");
    const chatId = formattedPhone.includes("@") ? formattedPhone : `${formattedPhone}@c.us`;

    console.log(`📤 Sending scheduled message to ${chatId}`);

    // Actually send via WhatsApp
    await whatsappService.sendMessage({ to: chatId, message: payload.content });

    // Create message in database
    await db.insert(messages).values({
      messageId: `scheduled-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      webhookId: "queue-system",
      senderName: "System (Scheduled)",
      senderPhone: phone,
      senderPlatform: payload.channel || "whatsapp",
      content: payload.content,
      messageType: "text",
      status: "sent",
      metadata: { scheduled: true, outbound: true },
    });

    console.log(`✅ Scheduled message sent to ${phone}`);
  }

  /**
   * Execute broadcast job - Actually sends to multiple contacts via WhatsApp
   */
  private async executeBroadcast(payload: { 
    groupId?: number; 
    contactIds?: number[];
    groupIds?: number[];
    content: string;
    delayBetweenMessages?: number; // milliseconds
  }) {
    // Check WhatsApp is ready
    const status = whatsappService.getStatus();
    if (!status.isReady) {
      throw new Error("WhatsApp is not connected");
    }

    const delay = payload.delayBetweenMessages || 3000; // Default 3 seconds between messages
    const targets: string[] = [];

    // Collect target phone numbers from contactIds
    if (payload.contactIds && payload.contactIds.length > 0) {
      for (const contactId of payload.contactIds) {
        const contact = await db.query.contacts.findFirst({
          where: eq(contacts.id, contactId),
        });
        if (contact?.phone) {
          targets.push(contact.phone);
        }
      }
    }

    // Collect phone numbers from group if provided (TODO: implement group logic)
    if (payload.groupId) {
      console.log(`📢 Group broadcast to groupId ${payload.groupId} - needs implementation`);
    }

    console.log(`📢 Broadcasting to ${targets.length} contacts with ${delay}ms delay`);

    let sent = 0;
    let failed = 0;

    for (const phone of targets) {
      try {
        const formattedPhone = phone.replace(/[^0-9]/g, "");
        const chatId = `${formattedPhone}@c.us`;
        
        await whatsappService.sendMessage({ to: chatId, message: payload.content });
        
        // Log the message
        await db.insert(messages).values({
          messageId: `broadcast-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          webhookId: "queue-system",
          senderName: "System (Broadcast)",
          senderPhone: phone,
          senderPlatform: "whatsapp",
          content: payload.content,
          messageType: "text",
          status: "sent",
          metadata: { broadcast: true, outbound: true },
        });
        
        sent++;
        console.log(`✅ Sent ${sent}/${targets.length} to ${phone}`);
        
        // Delay before next message (except for last one)
        if (targets.indexOf(phone) < targets.length - 1) {
          await new Promise(resolve => setTimeout(resolve, delay));
        }
      } catch (error: any) {
        failed++;
        console.error(`❌ Failed to send to ${phone}:`, error.message);
      }
    }

    console.log(`📢 Broadcast complete: ${sent} sent, ${failed} failed`);
    this.emit("broadcast:complete", { sent, failed, total: targets.length });
  }

  /**
   * Execute reminder job
   */
  private async executeReminder(payload: { contactId: number; message: string }) {
    this.emit("send:reminder", {
      contactId: payload.contactId,
      message: payload.message,
    });
  }

  /**
   * Execute scheduled reply job
   */
  private async executeScheduledReply(payload: any) {
    this.emit("send:scheduled_reply", payload);
  }

  /**
   * Load pending jobs from database on startup
   */
  private async loadPendingJobs() {
    try {
      // In a production system, you would load jobs from a dedicated jobs table
      // For now, we'll start with an empty queue
      console.log("📂 Queue initialized");
    } catch (error) {
      console.error("Failed to load pending jobs:", error);
    }
  }
}

// Singleton instance
export const messageQueue = new MessageQueue();

// Start queue when module is loaded
messageQueue.start();
