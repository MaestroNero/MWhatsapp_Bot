// Storage layer: products and orders.
import { db } from "../db";
import { products, orders, type InsertProduct, type InsertOrder } from "@shared/schema";
import { eq, desc, and, sql, count } from "drizzle-orm";
import { cleanUpdates } from "./helpers";
import { WorkflowsStore } from "./workflows";

export class CommerceStore extends WorkflowsStore {
  // ========================
  // PRODUCTS
  // ========================
  async getProducts(filters?: { category?: string; isActive?: boolean }) {
    const conditions: any[] = [];
    if (filters?.category) conditions.push(eq(products.category, filters.category));
    if (filters?.isActive !== undefined) conditions.push(eq(products.isActive, filters.isActive));
    let query = db.select().from(products);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    return query.orderBy(desc(products.createdAt));
  }

  async getProduct(id: number) {
    const [p] = await db.select().from(products).where(eq(products.id, id));
    return p;
  }

  async createProduct(data: InsertProduct) {
    const result = await db.insert(products).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getProduct(insertId);
  }

  async updateProduct(id: number, updates: any) {
    const clean = cleanUpdates(updates);
    await db.update(products).set({ ...clean, updatedAt: new Date() }).where(eq(products.id, id));
    return this.getProduct(id);
  }

  async deleteProduct(id: number) {
    await db.delete(products).where(eq(products.id, id));
  }

  // ========================
  // ORDERS
  // ========================
  async getOrders(filters?: { phone?: string; status?: string; limit?: number }) {
    const conditions: any[] = [];
    if (filters?.phone) conditions.push(eq(orders.phone, filters.phone));
    if (filters?.status) conditions.push(eq(orders.status, filters.status));
    let query = db.select().from(orders);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    return query.orderBy(desc(orders.createdAt)).limit(filters?.limit || 200);
  }

  async getOrder(id: number) {
    const [o] = await db.select().from(orders).where(eq(orders.id, id));
    return o;
  }

  async getOrderByNumber(orderNumber: string) {
    const [o] = await db.select().from(orders).where(eq(orders.orderNumber, orderNumber));
    return o;
  }

  async createOrder(data: InsertOrder) {
    const result = await db.insert(orders).values(data);
    const insertId = (result as any)[0]?.insertId;
    return this.getOrder(insertId);
  }

  async updateOrder(id: number, updates: any) {
    const clean = cleanUpdates(updates);
    await db.update(orders).set({ ...clean, updatedAt: new Date() }).where(eq(orders.id, id));
    return this.getOrder(id);
  }

  async deleteOrder(id: number) {
    await db.delete(orders).where(eq(orders.id, id));
  }

  async getOrderStats() {
    const [result] = await db.select({
      total: count(),
      pending: sql<number>`SUM(CASE WHEN ${orders.status} IN ('pending', 'awaiting_payment') THEN 1 ELSE 0 END)`,
      approved: sql<number>`SUM(CASE WHEN ${orders.status} = 'approved' THEN 1 ELSE 0 END)`,
      completed: sql<number>`SUM(CASE WHEN ${orders.status} = 'completed' THEN 1 ELSE 0 END)`,
      rejected: sql<number>`SUM(CASE WHEN ${orders.status} = 'rejected' THEN 1 ELSE 0 END)`,
    }).from(orders);
    return {
      total: result?.total || 0,
      pending: Number(result?.pending) || 0,
      approved: Number(result?.approved) || 0,
      completed: Number(result?.completed) || 0,
      rejected: Number(result?.rejected) || 0,
    };
  }
}
