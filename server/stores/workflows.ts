// Storage layer: workflows, their steps and live sessions.
import { db } from "../db";
import { workflows, workflowSteps, workflowSessions, type InsertWorkflow, type InsertWorkflowStep } from "@shared/schema";
import { eq, desc, asc, and, or, sql } from "drizzle-orm";
import { cleanUpdates } from "./helpers";
import { SettingsStore } from "./settings";

export class WorkflowsStore extends SettingsStore {
  // ========================
  // WORKFLOWS
  // ========================
  async getWorkflows(tenantId?: number | null) {
    if (tenantId != null) {
      return db.select().from(workflows).where(eq(workflows.tenantId, tenantId)).orderBy(desc(workflows.createdAt));
    }
    return db.select().from(workflows).orderBy(desc(workflows.createdAt));
  }

  async getActiveWorkflows(tenantId?: number | null) {
    const base = eq(workflows.isActive, true);
    if (tenantId != null) {
      return db.select().from(workflows).where(and(base, eq(workflows.tenantId, tenantId)));
    }
    return db.select().from(workflows).where(base);
  }

  async getWorkflow(id: number) {
    const [w] = await db.select().from(workflows).where(eq(workflows.id, id));
    return w;
  }

  async createWorkflow(data: InsertWorkflow) {
    const result = await db.insert(workflows).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getWorkflow(insertId);
  }

  async updateWorkflow(id: number, updates: any) {
    const clean = cleanUpdates(updates);
    await db.update(workflows).set({ ...clean, updatedAt: new Date() }).where(eq(workflows.id, id));
    return this.getWorkflow(id);
  }

  async deleteWorkflow(id: number) {
    // Delete related sessions first (FK has no CASCADE)
    await db.delete(workflowSessions).where(eq(workflowSessions.workflowId, id));
    // Steps have ON DELETE CASCADE, but delete explicitly for safety
    await db.delete(workflowSteps).where(eq(workflowSteps.workflowId, id));
    await db.delete(workflows).where(eq(workflows.id, id));
  }

  async incrementWorkflowRunCount(id: number) {
    await db.update(workflows).set({
      runCount: sql`${workflows.runCount} + 1`,
      lastRunAt: new Date(),
    }).where(eq(workflows.id, id));
  }

  // --- WORKFLOW STEPS ---
  async getWorkflowSteps(workflowId: number) {
    return db.select().from(workflowSteps)
      .where(eq(workflowSteps.workflowId, workflowId))
      .orderBy(asc(workflowSteps.stepOrder));
  }

  async getWorkflowStep(id: number) {
    const [s] = await db.select().from(workflowSteps).where(eq(workflowSteps.id, id));
    return s;
  }

  async createWorkflowStep(data: InsertWorkflowStep) {
    const result = await db.insert(workflowSteps).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getWorkflowStep(insertId);
  }

  async updateWorkflowStep(id: number, updates: any) {
    await db.update(workflowSteps).set(updates).where(eq(workflowSteps.id, id));
    return this.getWorkflowStep(id);
  }

  async deleteWorkflowStep(id: number) {
    await db.delete(workflowSteps).where(eq(workflowSteps.id, id));
  }

  async replaceWorkflowSteps(workflowId: number, steps: InsertWorkflowStep[]) {
    // Delete all existing steps and insert new ones
    await db.delete(workflowSteps).where(eq(workflowSteps.workflowId, workflowId));
    for (const step of steps) {
      await db.insert(workflowSteps).values({ ...step, workflowId });
    }
    return this.getWorkflowSteps(workflowId);
  }

  // --- WORKFLOW SESSIONS ---
  async getWorkflowSessions(filters?: { workflowId?: number; phone?: string; status?: string }) {
    const conditions: any[] = [];
    if (filters?.workflowId) conditions.push(eq(workflowSessions.workflowId, filters.workflowId));
    if (filters?.phone) conditions.push(eq(workflowSessions.phone, filters.phone));
    if (filters?.status) conditions.push(eq(workflowSessions.status, filters.status));
    let query = db.select().from(workflowSessions);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    return query.orderBy(desc(workflowSessions.startedAt)).limit(200);
  }

  async getActiveSessionForPhone(phone: string) {
    const [s] = await db.select().from(workflowSessions)
      .where(and(
        eq(workflowSessions.phone, phone),
        or(
          eq(workflowSessions.status, "active"),
          eq(workflowSessions.status, "waiting_reply"),
          eq(workflowSessions.status, "waiting_approval"),
        )
      ))
      .orderBy(desc(workflowSessions.startedAt))
      .limit(1);
    return s;
  }

  async cancelActiveSessionsForPhone(phone: string) {
    await db.update(workflowSessions)
      .set({ status: "cancelled", completedAt: new Date(), lastActivityAt: new Date() })
      .where(and(
        eq(workflowSessions.phone, phone),
        or(
          eq(workflowSessions.status, "active"),
          eq(workflowSessions.status, "waiting_reply"),
          eq(workflowSessions.status, "waiting_approval"),
        )
      ));
  }

  async getWorkflowSession(id: number) {
    const [s] = await db.select().from(workflowSessions).where(eq(workflowSessions.id, id));
    return s;
  }

  async createWorkflowSession(data: any) {
    const result = await db.insert(workflowSessions).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getWorkflowSession(insertId);
  }

  async updateWorkflowSession(id: number, updates: any) {
    await db.update(workflowSessions).set({ ...updates, lastActivityAt: new Date() }).where(eq(workflowSessions.id, id));
    return this.getWorkflowSession(id);
  }

  async deleteWorkflowSession(id: number) {
    await db.delete(workflowSessions).where(eq(workflowSessions.id, id));
  }
}
