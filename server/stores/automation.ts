// Storage layer: groups, keyword rules, templates, blocked words and violations.
import { db } from "../db";
import { groups, keywordRules, templates, blockedWords, violations, type InsertGroup, type InsertKeywordRule, type InsertTemplate, type InsertBlockedWord, type InsertViolation } from "@shared/schema";
import { eq, desc, asc, sql } from "drizzle-orm";
import { cleanUpdates } from "./helpers";
import { ContactsStore } from "./contacts";

export class AutomationStore extends ContactsStore {
  // --- GROUPS ---
  async getGroups() {
    return db.select().from(groups).orderBy(desc(groups.createdAt));
  }

  async getGroup(id: number) {
    const [g] = await db.select().from(groups).where(eq(groups.id, id));
    return g;
  }

  async getGroupByGroupId(groupId: string) {
    const [g] = await db.select().from(groups).where(eq(groups.groupId, groupId));
    return g;
  }

  async createGroup(data: InsertGroup) {
    const result = await db.insert(groups).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getGroup(insertId);
  }

  async updateGroup(id: number, updates: Partial<InsertGroup>) {
    const clean = cleanUpdates(updates);
    await db.update(groups).set({ ...clean, updatedAt: new Date() }).where(eq(groups.id, id));
    return this.getGroup(id);
  }

  async deleteGroup(id: number) {
    await db.delete(groups).where(eq(groups.id, id));
  }

  // --- KEYWORD RULES ---
  async getKeywordRules() {
    return db.select().from(keywordRules).orderBy(asc(keywordRules.priority), desc(keywordRules.createdAt));
  }

  async getActiveKeywordRules() {
    return db.select().from(keywordRules).where(eq(keywordRules.isActive, true)).orderBy(asc(keywordRules.priority));
  }

  async getKeywordRule(id: number) {
    const [r] = await db.select().from(keywordRules).where(eq(keywordRules.id, id));
    return r;
  }

  async createKeywordRule(data: InsertKeywordRule) {
    const result = await db.insert(keywordRules).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getKeywordRule(insertId);
  }

  async updateKeywordRule(id: number, updates: Partial<InsertKeywordRule>) {
    const clean = cleanUpdates(updates);
    await db.update(keywordRules).set({ ...clean, updatedAt: new Date() }).where(eq(keywordRules.id, id));
    return this.getKeywordRule(id);
  }

  async deleteKeywordRule(id: number) {
    await db.delete(keywordRules).where(eq(keywordRules.id, id));
  }

  async incrementRuleHitCount(id: number) {
    await db.update(keywordRules).set({ hitCount: sql`${keywordRules.hitCount} + 1` }).where(eq(keywordRules.id, id));
  }

  async resetRuleHitCount(id: number) {
    await db.update(keywordRules).set({ hitCount: 0 }).where(eq(keywordRules.id, id));
  }

  // --- TEMPLATES ---
  async getTemplates() {
    return db.select().from(templates).orderBy(desc(templates.createdAt));
  }

  async getTemplate(id: number) {
    const [t] = await db.select().from(templates).where(eq(templates.id, id));
    return t;
  }

  async createTemplate(data: InsertTemplate) {
    const result = await db.insert(templates).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getTemplate(insertId);
  }

  async updateTemplate(id: number, updates: Partial<InsertTemplate>) {
    const clean = cleanUpdates(updates);
    await db.update(templates).set({ ...clean, updatedAt: new Date() }).where(eq(templates.id, id));
    return this.getTemplate(id);
  }

  async deleteTemplate(id: number) {
    await db.delete(templates).where(eq(templates.id, id));
  }

  async incrementTemplateUsage(id: number) {
    await db.update(templates).set({ usageCount: sql`${templates.usageCount} + 1` }).where(eq(templates.id, id));
  }

  async resetTemplateUsage(id: number) {
    await db.update(templates).set({ usageCount: 0 }).where(eq(templates.id, id));
  }

  async cloneTemplate(id: number) {
    const original = await this.getTemplate(id);
    if (!original) return null;
    const { id: _, createdAt, updatedAt, usageCount, name, ...rest } = original as any;
    const cloneName = `${name} (نسخة)`;
    return this.createTemplate({ ...rest, name: cloneName, usageCount: 0 });
  }

  async bulkUpdateTemplates(ids: number[], updates: { isActive?: boolean; category?: string }) {
    for (const id of ids) {
      await db.update(templates).set({ ...updates, updatedAt: new Date() }).where(eq(templates.id, id));
    }
  }

  async bulkDeleteTemplates(ids: number[]) {
    for (const id of ids) {
      await db.delete(templates).where(eq(templates.id, id));
    }
  }

  // --- BLOCKED WORDS ---
  async getBlockedWords() {
    return db.select().from(blockedWords).orderBy(desc(blockedWords.createdAt));
  }

  async getActiveBlockedWords() {
    return db.select().from(blockedWords).where(eq(blockedWords.isActive, true));
  }

  async getBlockedWord(id: number) {
    const [w] = await db.select().from(blockedWords).where(eq(blockedWords.id, id));
    return w;
  }

  async createBlockedWord(data: InsertBlockedWord) {
    const result = await db.insert(blockedWords).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getBlockedWord(insertId);
  }

  async updateBlockedWord(id: number, updates: Partial<InsertBlockedWord>) {
    await db.update(blockedWords).set(updates).where(eq(blockedWords.id, id));
    return this.getBlockedWord(id);
  }

  async deleteBlockedWord(id: number) {
    await db.delete(blockedWords).where(eq(blockedWords.id, id));
  }

  async incrementBlockedWordHitCount(id: number) {
    await db.update(blockedWords).set({ hitCount: sql`${blockedWords.hitCount} + 1` }).where(eq(blockedWords.id, id));
  }

  // --- VIOLATIONS ---
  async getViolations(limit = 500) {
    return db.select().from(violations).orderBy(desc(violations.createdAt)).limit(limit);
  }

  async createViolation(data: InsertViolation) {
    const result = await db.insert(violations).values(data);
    const insertId = (result as any)[0]?.insertId;
    const [v] = await db.select().from(violations).where(eq(violations.id, insertId));
    return v;
  }

  async deleteViolation(id: number) {
    await db.delete(violations).where(eq(violations.id, id));
  }

  async clearViolations() {
    await db.delete(violations);
  }

  async deleteViolationsByPhone(phone: string) {
    await db.delete(violations).where(eq(violations.contactPhone, phone));
  }
}
