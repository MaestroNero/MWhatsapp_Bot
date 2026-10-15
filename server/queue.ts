import { runCampaign } from "./campaign-runner";
import { createCampaign, saveCampaign, recordCampaignDelivery } from "./campaign-store";
import { campaignOutcome, type CampaignRecipient } from "../shared/campaigns";
/**
 * Message Queue System with Database Persistence
 * Persists all jobs to scheduled_messages table. Loads pending jobs on startup.
 * Supports: recurring, pause/resume, edit, retry, history, bulk cancel
 */

import { EventEmitter } from "events";
import { db } from "./db";
import { messages, contacts, groups, scheduledMessages } from "../shared/schema";
import { eq, or, desc, sql } from "drizzle-orm";
import { whatsappService } from "./integrations/whatsapp";

export interface QueuedJob {
  id: string;          // job_id string key
  dbId?: number;       // auto-increment id from DB
  type: "send_message" | "broadcast" | "scheduled_reply" | "reminder" | "scheduled_message";
  payload: any;
  scheduledAt: Date;
  priority: number;
  retries: number;
  maxRetries: number;
  createdAt: Date;
  status: "pending" | "processing" | "completed" | "failed" | "cancelled" | "paused";
  lastError?: string;
  label?: string;
  recurringPattern?: string | null;
  recurringEnd?: Date | null;
}

class MessageQueue extends EventEmitter {
  private queue: Map<string, QueuedJob> = new Map();
  private processing = false;
  private paused = false;
  private checkInterval: NodeJS.Timeout | null = null;
  private readonly CHECK_INTERVAL_MS = 5000;

  constructor() {
    super();
  }

  /** Start the queue processor */
  async start() {
    if (this.checkInterval) return;
    await this.loadPendingJobs();
    console.log("📬 Message Queue started");
    this.checkInterval = setInterval(() => { this.processQueue(); }, this.CHECK_INTERVAL_MS);
    this.processQueue();
  }

  /** Stop the queue processor */
  stop() {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
      console.log("📭 Message Queue stopped");
    }
  }

  /** Pause processing */
  pauseQueue() { this.paused = true; console.log("⏸️ Queue paused"); }
  /** Resume processing */
  resumeQueue() { this.paused = false; console.log("▶️ Queue resumed"); this.processQueue(); }
  isPaused() { return this.paused; }

  /** Add a job — persists to DB and keeps in memory */
  async addJob(job: Omit<QueuedJob, "id" | "dbId" | "createdAt" | "retries" | "status" | "lastError"> & {
    maxRetries?: number; label?: string; recurringPattern?: string; recurringEnd?: Date;
  }): Promise<string> {
    const id = `job_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    const now = new Date();

    const dbRecord = await db.insert(scheduledMessages).values({
      jobId: id,
      type: job.type,
      label: job.label || null,
      recipientPhone: job.payload.phone || null,
      recipientGroup: job.payload.groupId?.toString() || null,
      platform: job.payload.channel || "whatsapp",
      content: job.payload.content || "",
      priority: job.priority || 0,
      payload: JSON.stringify(job.payload),
      retries: 0,
      maxRetries: job.maxRetries || 3,
      scheduledAt: job.scheduledAt,
      status: "pending",
      recurringPattern: job.recurringPattern || null,
      recurringEnd: job.recurringEnd || null,
      createdAt: now,
    });
    const insertId = (dbRecord as any)[0]?.insertId;

    const fullJob: QueuedJob = {
      ...job, id, dbId: insertId, createdAt: now, retries: 0,
      maxRetries: job.maxRetries || 3, status: "pending",
      label: job.label, recurringPattern: job.recurringPattern || null,
      recurringEnd: job.recurringEnd || null,
    };

    this.queue.set(id, fullJob);
    console.log(`📥 Job ${id} added (DB #${insertId}), scheduled for ${job.scheduledAt}`);
    this.emit("job:added", fullJob);
    return id;
  }

  /** Edit a pending job */
  async editJob(jobId: string, updates: {
    content?: string; scheduledAt?: Date; priority?: number;
    label?: string; recurringPattern?: string; recurringEnd?: Date;
  }): Promise<boolean> {
    const job = this.queue.get(jobId);
    if (!job || job.status !== "pending") return false;

    if (updates.content !== undefined) job.payload.content = updates.content;
    if (updates.scheduledAt) job.scheduledAt = updates.scheduledAt;
    if (updates.priority !== undefined) job.priority = updates.priority;
    if (updates.label !== undefined) job.label = updates.label;
    if (updates.recurringPattern !== undefined) job.recurringPattern = updates.recurringPattern;
    if (updates.recurringEnd !== undefined) job.recurringEnd = updates.recurringEnd;

    if (job.dbId) {
      const dbUp: any = {};
      if (updates.content !== undefined) { dbUp.content = updates.content; dbUp.payload = JSON.stringify(job.payload); }
      if (updates.scheduledAt) dbUp.scheduledAt = updates.scheduledAt;
      if (updates.priority !== undefined) dbUp.priority = updates.priority;
      if (updates.label !== undefined) dbUp.label = updates.label;
      if (updates.recurringPattern !== undefined) dbUp.recurringPattern = updates.recurringPattern;
      if (updates.recurringEnd !== undefined) dbUp.recurringEnd = updates.recurringEnd;
      await db.update(scheduledMessages).set(dbUp).where(eq(scheduledMessages.id, job.dbId));
    }
    this.emit("job:updated", job);
    return true;
  }

  /** Cancel a scheduled job */
  async cancelJob(jobId: string): Promise<boolean> {
    const job = this.queue.get(jobId);
    if (!job || job.status !== "pending") return false;
    if (job.dbId) {
      await db.update(scheduledMessages).set({ status: "cancelled", completedAt: new Date() }).where(eq(scheduledMessages.id, job.dbId));
    }
    this.queue.delete(jobId);
    console.log(`🚫 Job ${jobId} cancelled`);
    this.emit("job:cancelled", jobId);
    return true;
  }

  /** Bulk cancel jobs */
  async bulkCancelJobs(jobIds: string[]): Promise<number> {
    let cancelled = 0;
    for (const jid of jobIds) { if (await this.cancelJob(jid)) cancelled++; }
    return cancelled;
  }

  /** Retry a failed job from DB */
  async retryJob(dbId: number): Promise<boolean> {
    const [row] = await db.select().from(scheduledMessages).where(eq(scheduledMessages.id, dbId));
    if (!row || row.status !== "failed") return false;

    const newJobId = `job_${Date.now()}_${Math.random().toString(36).substring(7)}`;
    await db.update(scheduledMessages).set({
      jobId: newJobId, status: "pending", retries: 0,
      error: null, completedAt: null,
      scheduledAt: new Date(Date.now() + 10000),
    }).where(eq(scheduledMessages.id, dbId));

    const payload = row.payload ? JSON.parse(row.payload as string) : { content: row.content };
    const retryJob: QueuedJob = {
      id: newJobId, dbId: row.id,
      type: (row.type as any) || "scheduled_message",
      payload, scheduledAt: new Date(Date.now() + 10000),
      priority: row.priority || 0, retries: 0,
      maxRetries: row.maxRetries || 3,
      createdAt: row.createdAt || new Date(), status: "pending",
      label: row.label || undefined,
      recurringPattern: row.recurringPattern,
      recurringEnd: row.recurringEnd,
    };
    this.queue.set(newJobId, retryJob);
    console.log(`🔄 Job DB#${dbId} re-queued as ${newJobId}`);
    return true;
  }

  /** Get all pending jobs (in-memory) */
  getPendingJobs(): QueuedJob[] {
    return Array.from(this.queue.values()).sort((a, b) => {
      if (a.priority !== b.priority) return b.priority - a.priority;
      return a.scheduledAt.getTime() - b.scheduledAt.getTime();
    });
  }

  /** Get job by ID */
  getJob(jobId: string): QueuedJob | undefined { return this.queue.get(jobId); }

  /** Get history (completed/failed/cancelled from DB) */
  async getHistory(limit = 100, statusFilter?: string): Promise<any[]> {
    if (statusFilter && ["completed", "failed", "cancelled"].includes(statusFilter)) {
      return db.select().from(scheduledMessages)
        .where(eq(scheduledMessages.status, statusFilter))
        .orderBy(desc(scheduledMessages.completedAt)).limit(limit);
    }
    return db.select().from(scheduledMessages)
      .where(or(
        eq(scheduledMessages.status, "completed"),
        eq(scheduledMessages.status, "failed"),
        eq(scheduledMessages.status, "cancelled"),
      ))
      .orderBy(desc(scheduledMessages.completedAt)).limit(limit);
  }

  /** Get queue statistics (includes DB history counts) */
  async getStats() {
    const jobs = Array.from(this.queue.values());
    const now = new Date();
    const [historyStats] = await db.select({
      completed: sql<number>`SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END)`,
      failed: sql<number>`SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END)`,
      cancelled: sql<number>`SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END)`,
    }).from(scheduledMessages);

    return {
      total: jobs.length,
      pending: jobs.filter((j) => j.scheduledAt > now).length,
      ready: jobs.filter((j) => j.scheduledAt <= now).length,
      paused: this.paused,
      byType: {
        send_message: jobs.filter((j) => j.type === "send_message").length,
        broadcast: jobs.filter((j) => j.type === "broadcast").length,
        reminder: jobs.filter((j) => j.type === "reminder").length,
        scheduled_reply: jobs.filter((j) => j.type === "scheduled_reply").length,
        scheduled_message: jobs.filter((j) => j.type === "scheduled_message").length,
      },
      history: {
        completed: Number(historyStats?.completed || 0),
        failed: Number(historyStats?.failed || 0),
        cancelled: Number(historyStats?.cancelled || 0),
      },
    };
  }

  // ========== LEGACY HELPERS ==========
  scheduleMessage(contactId: number, content: string, scheduledAt: Date, channel = "whatsapp", priority = 0) {
    return this.addJob({ type: "send_message", payload: { contactId, content, channel }, scheduledAt, priority, maxRetries: 3 });
  }
  scheduleBroadcast(groupId: number, content: string, scheduledAt: Date, priority = 0) {
    return this.addJob({ type: "broadcast", payload: { groupId, content }, scheduledAt, priority, maxRetries: 3 });
  }
  scheduleReminder(contactId: number, message: string, scheduledAt: Date) {
    return this.addJob({ type: "reminder", payload: { contactId, message }, scheduledAt, priority: 1, maxRetries: 2 });
  }

  // ========== INTERNAL ==========

  /** Process the queue — run ready jobs */
  private async processQueue() {
    if (this.processing || this.paused) return;
    this.processing = true;

    const now = new Date();
    const readyJobs = Array.from(this.queue.values())
      .filter((job) => job.scheduledAt <= now && job.status === "pending")
      .sort((a, b) => {
        if (a.priority !== b.priority) return b.priority - a.priority;
        return a.scheduledAt.getTime() - b.scheduledAt.getTime();
      });

    try {
    for (const job of readyJobs) {
      if (this.paused) break;
      if (!this.queue.has(job.id) || job.status !== "pending") continue;
      try {
        job.status = "processing";
        if (job.dbId) await db.update(scheduledMessages).set({ status: "processing" }).where(eq(scheduledMessages.id, job.dbId));

        await this.executeJob(job);

        const completedAt = new Date();
        if (job.dbId) await db.update(scheduledMessages).set({ status: "completed", sentAt: completedAt, completedAt }).where(eq(scheduledMessages.id, job.dbId));

        // Handle recurring
        if (job.recurringPattern && job.recurringPattern !== "none") {
          await this.createNextRecurring(job);
        }

        this.queue.delete(job.id);
        this.emit("job:completed", job);
        console.log(`✅ Job ${job.id} completed`);
      } catch (error: any) {
        console.error(`❌ Job ${job.id} failed:`, error);
        job.retries++;
        job.lastError = error.message || String(error);

        if (job.retries >= job.maxRetries) {
          if (job.dbId) await db.update(scheduledMessages).set({ status: "failed", retries: job.retries, error: job.lastError, completedAt: new Date() }).where(eq(scheduledMessages.id, job.dbId));
          this.queue.delete(job.id);
          this.emit("job:failed", { job, error });
          console.log(`💀 Job ${job.id} permanently failed after ${job.retries} retries`);
        } else {
          const delay = Math.pow(2, job.retries) * 60000;
          job.scheduledAt = new Date(now.getTime() + delay);
          job.status = "pending";
          if (job.dbId) await db.update(scheduledMessages).set({ retries: job.retries, error: job.lastError, scheduledAt: job.scheduledAt, status: "pending" }).where(eq(scheduledMessages.id, job.dbId));
          this.emit("job:retry", { job, error, nextRetry: job.scheduledAt });
          console.log(`🔄 Job ${job.id} will retry at ${job.scheduledAt}`);
        }
      }
    }
    } finally { this.processing = false; }
  }

  /** Create the next recurring job occurrence */
  private async createNextRecurring(job: QueuedJob) {
    if (!job.recurringPattern || job.recurringPattern === "none") return;
    let nextDate = new Date(job.scheduledAt);
    switch (job.recurringPattern) {
      case "daily": nextDate.setDate(nextDate.getDate() + 1); break;
      case "weekly": nextDate.setDate(nextDate.getDate() + 7); break;
      case "monthly": nextDate.setMonth(nextDate.getMonth() + 1); break;
      default: return;
    }
    if (job.recurringEnd && nextDate > new Date(job.recurringEnd)) {
      console.log(`🔁 Recurring job ${job.id} reached end date`);
      return;
    }
    console.log(`🔁 Creating next recurring job for ${nextDate}`);
    await this.addJob({
      type: job.type, payload: { ...job.payload, recipients: undefined, campaignId: undefined }, scheduledAt: nextDate,
      priority: job.priority, maxRetries: job.maxRetries, label: job.label,
      recurringPattern: job.recurringPattern!,
      recurringEnd: job.recurringEnd instanceof Date ? job.recurringEnd : (job.recurringEnd ? new Date(job.recurringEnd) : undefined),
    });
  }

  /** Execute a single job */
  private async executeJob(job: QueuedJob): Promise<void> {
    switch (job.type) {
      case "send_message":
      case "scheduled_message":
        await this.executeSendMessage(job.payload);
        break;
      case "broadcast":
        await this.executeBroadcast(job);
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

  /** Send a single message via WhatsApp */
  private async executeSendMessage(payload: { contactId?: number; phone?: string; content: string; channel?: string; groupId?: string }) {
    let phone = payload.phone;
    if (payload.groupId) {
      const group = await db.query.groups.findFirst({ where: /^\d+$/.test(payload.groupId) ? eq(groups.id, Number(payload.groupId)) : eq(groups.groupId, payload.groupId) });
      if (!group || !group.isActive) throw new Error("المجموعة غير متاحة");
      phone = group.groupId;
    }
    let contactName = "";

    if (payload.contactId && !phone) {
      const contact = await db.query.contacts.findFirst({ where: eq(contacts.id, payload.contactId) });
      if (!contact) throw new Error(`Contact ${payload.contactId} not found`);
      phone = contact.phone;
      contactName = contact.name || "";
    }
    if (!phone) throw new Error("No phone number provided");

    const status = whatsappService.getStatus();
    if (!status.isReady) throw new Error("WhatsApp is not connected");

    const formattedPhone = phone.replace(/[^0-9]/g, "");
    const chatId = phone.includes("@") ? phone : `${formattedPhone}@c.us`;

    // Variable substitution
    let finalContent = payload.content
      .replace(/\{\{name\}\}/gi, contactName)
      .replace(/\{\{phone\}\}/gi, phone)
      .replace(/\{\{date\}\}/gi, new Date().toLocaleDateString("ar-SA"))
      .replace(/\{\{time\}\}/gi, new Date().toLocaleTimeString("ar-SA"));

    console.log(`📤 Sending scheduled message to ${chatId}`);
    await whatsappService.sendMessage({ to: chatId, message: finalContent });

    await db.insert(messages).values({
      messageId: `scheduled-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      webhookId: "queue-system",
      senderName: "System (Scheduled)",
      senderPhone: phone,
      senderPlatform: payload.channel || "whatsapp",
      content: finalContent,
      messageType: "text",
      status: "sent",
      metadata: { scheduled: true, outbound: true },
    });
    console.log(`✅ Scheduled message sent to ${phone}`);
  }

  /** Broadcast to multiple contacts */
  private async executeBroadcast(job: QueuedJob) {
    const payload = job.payload;
    if (!whatsappService.getStatus().isReady) throw new Error("واتساب غير متصل");
    let recipients: CampaignRecipient[] = payload.recipients;
    if (!recipients) {
      recipients = [];
      for (const id of payload.contactIds || []) {
        const contact = await db.query.contacts.findFirst({ where: eq(contacts.id, id) });
        if (!contact) throw new Error(`جهة الاتصال ${id} غير موجودة`);
        if (contact.isBlocked) continue;
        recipients.push({ phone: contact.phone, name: contact.name || undefined, status: "pending" });
      }
      for (const id of payload.groupIds || (payload.groupId ? [payload.groupId] : [])) {
        const group = await db.query.groups.findFirst({ where: typeof id === "number" || /^\d+$/.test(String(id)) ? eq(groups.id, Number(id)) : eq(groups.groupId, String(id)) });
        if (!group || !group.isActive) throw new Error(`المجموعة ${id} غير متاحة`);
        recipients.push({ phone: group.groupId, name: group.name, status: "pending" });
      }
      recipients = Array.from(new Map(recipients.map(r => [r.phone, r])).values());
      if (!recipients.length) throw new Error("لا يوجد مستلمون متاحون لهذه الحملة");
      payload.recipients = recipients;
      payload.campaignId = await createCampaign(payload.content, recipients, payload.mediaUrl);
    }
    const persist = async () => {
      if (job.dbId) await db.update(scheduledMessages).set({ payload: JSON.stringify(payload) }).where(eq(scheduledMessages.id, job.dbId));
      await saveCampaign(payload.campaignId, recipients, "sending");
    };
    await persist();
    await runCampaign({ recipients, control: { aborted: false, paused: false }, delay: payload.delayBetweenMessages || 3000,
      send: async recipient => {
        const contact = await db.query.contacts.findFirst({ where: eq(contacts.phone, recipient.phone) });
        if (contact?.isBlocked) throw new Error("جهة الاتصال محظورة");
        const content = payload.content.replace(/\{\{name\}\}/gi, recipient.name || recipient.phone)
          .replace(/\{\{phone\}\}/gi, recipient.phone).replace(/\{\{date\}\}/gi, new Date().toLocaleDateString("ar-SA"))
          .replace(/\{\{time\}\}/gi, new Date().toLocaleTimeString("ar-SA"));
        await whatsappService.sendMessage({ to: recipient.phone, message: content, mediaUrl: payload.mediaUrl });
      },
      persist: async recipient => {
        await persist();
        if (recipient.status === "sent") await recordCampaignDelivery(payload.campaignId, recipient, payload.content, payload.mediaUrl).catch(error => console.error("Scheduled campaign log failed:", error.message));
      },
    });
    const outcome = campaignOutcome(recipients);
    await saveCampaign(payload.campaignId, recipients, outcome);
    if (recipients.some(r => r.status === "failed")) throw new Error(`فشل إرسال ${recipients.filter(r => r.status === "failed").length} رسالة؛ ستُعاد محاولة الفاشل فقط`);
  }

  private async executeReminder(payload: { contactId: number; message: string }) {
    this.emit("send:reminder", { contactId: payload.contactId, message: payload.message });
  }

  private async executeScheduledReply(payload: any) {
    this.emit("send:scheduled_reply", payload);
  }

  /** Load pending jobs from database on startup */
  private async loadPendingJobs() {
    try {
      const rows = await db.select().from(scheduledMessages)
        .where(or(eq(scheduledMessages.status, "pending"), eq(scheduledMessages.status, "processing")));

      for (const row of rows) {
        const jobId = row.jobId || `job_restored_${row.id}`;
        const payload = row.payload ? JSON.parse(row.payload as string) : { content: row.content };
        if (!payload.content && row.content) payload.content = row.content;
        if (row.recipientPhone && !payload.phone) payload.phone = row.recipientPhone;
        if (row.recipientGroup && !payload.groupId) payload.groupId = row.recipientGroup;

        const job: QueuedJob = {
          id: jobId, dbId: row.id,
          type: (row.type as any) || "scheduled_message",
          payload, scheduledAt: row.scheduledAt,
          priority: row.priority || 0, retries: row.retries || 0,
          maxRetries: row.maxRetries || 3,
          createdAt: row.createdAt || new Date(), status: "pending",
          label: row.label || undefined,
          recurringPattern: row.recurringPattern,
          recurringEnd: row.recurringEnd,
        };
        this.queue.set(jobId, job);
      }
      console.log(`📂 Queue initialized — loaded ${rows.length} pending jobs from DB`);
    } catch (error) {
      console.error("Failed to load pending jobs:", error);
    }
  }
}

// Singleton instance
export const messageQueue = new MessageQueue();

// Start queue when module is loaded
messageQueue.start();
