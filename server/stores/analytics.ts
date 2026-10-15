// Storage layer: analytics queries (overview, timeline, heatmap, exports).
import { db } from "../db";
import { messages } from "@shared/schema";
import { eq, desc, asc, and, sql, count, gte, lte } from "drizzle-orm";
import { MessagesStore } from "./messages";

export class AnalyticsStore extends MessagesStore {
  // ========================
  // ANALYTICS
  // ========================
  private getDateCondition(period: string) {
    switch (period) {
      case "today": return sql`${messages.createdAt} >= CURDATE()`;
      case "7d": return sql`${messages.createdAt} >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)`;
      case "30d": return sql`${messages.createdAt} >= DATE_SUB(CURDATE(), INTERVAL 30 DAY)`;
      default: return sql`1=1`;
    }
  }

  async getAnalyticsOverview(period: string = "7d") {
    const dateCondition = this.getDateCondition(period);
    
    // Main stats
    const [stats] = await db.select({
      total: count(),
      inbound: sql<number>`SUM(CASE WHEN ${messages.direction} = 'inbound' THEN 1 ELSE 0 END)`,
      outbound: sql<number>`SUM(CASE WHEN ${messages.direction} = 'outbound' THEN 1 ELSE 0 END)`,
      groupMsgs: sql<number>`SUM(CASE WHEN ${messages.isGroup} = true THEN 1 ELSE 0 END)`,
      privateMsgs: sql<number>`SUM(CASE WHEN ${messages.isGroup} = false THEN 1 ELSE 0 END)`,
      aiResponded: sql<number>`SUM(CASE WHEN ${messages.aiResponse} IS NOT NULL AND ${messages.aiResponse} != '' THEN 1 ELSE 0 END)`,
      success: sql<number>`SUM(CASE WHEN ${messages.status} = 'success' THEN 1 ELSE 0 END)`,
      error: sql<number>`SUM(CASE WHEN ${messages.status} = 'error' THEN 1 ELSE 0 END)`,
      processing: sql<number>`SUM(CASE WHEN ${messages.status} = 'processing' THEN 1 ELSE 0 END)`,
      whatsapp: sql<number>`SUM(CASE WHEN ${messages.senderPlatform} = 'whatsapp' THEN 1 ELSE 0 END)`,
      telegram: sql<number>`SUM(CASE WHEN ${messages.senderPlatform} = 'telegram' THEN 1 ELSE 0 END)`,
    }).from(messages).where(dateCondition);

    return {
      total: stats?.total || 0,
      inbound: Number(stats?.inbound) || 0,
      outbound: Number(stats?.outbound) || 0,
      groupMsgs: Number(stats?.groupMsgs) || 0,
      privateMsgs: Number(stats?.privateMsgs) || 0,
      aiResponded: Number(stats?.aiResponded) || 0,
      success: Number(stats?.success) || 0,
      error: Number(stats?.error) || 0,
      processing: Number(stats?.processing) || 0,
      whatsapp: Number(stats?.whatsapp) || 0,
      telegram: Number(stats?.telegram) || 0,
    };
  }

  async getAnalyticsTimeline(period: string = "7d") {
    const dateCondition = this.getDateCondition(period);
    
    if (period === "today") {
      // Hourly breakdown for today
      const rows = await db.select({
        hour: sql<number>`HOUR(${messages.createdAt})`,
        count: count(),
      }).from(messages).where(dateCondition)
        .groupBy(sql`HOUR(${messages.createdAt})`)
        .orderBy(sql`HOUR(${messages.createdAt})`);
      
      // Fill all 24 hours
      const hourly = Array.from({ length: 24 }, (_, i) => ({
        label: `${i}:00`,
        value: Number(rows.find((r: any) => Number(r.hour) === i)?.count) || 0,
      }));
      return hourly;
    } else {
      // Daily breakdown
      const days = period === "7d" ? 7 : 30;
      const rows = await db.select({
        day: sql<string>`DATE(${messages.createdAt})`,
        count: count(),
      }).from(messages).where(dateCondition)
        .groupBy(sql`DATE(${messages.createdAt})`)
        .orderBy(sql`DATE(${messages.createdAt})`);
      
      // Fill all days
      const daily = [];
      for (let i = days - 1; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = d.toISOString().split("T")[0];
        const found = rows.find((r: any) => String(r.day).startsWith(dateStr));
        daily.push({
          label: `${d.getDate()}/${d.getMonth() + 1}`,
          value: Number(found?.count) || 0,
        });
      }
      return daily;
    }
  }

  async getAnalyticsHourlyHeatmap(period: string = "7d") {
    const dateCondition = this.getDateCondition(period);
    const rows = await db.select({
      hour: sql<number>`HOUR(${messages.createdAt})`,
      count: count(),
    }).from(messages).where(dateCondition)
      .groupBy(sql`HOUR(${messages.createdAt})`)
      .orderBy(sql`HOUR(${messages.createdAt})`);
    
    return Array.from({ length: 24 }, (_, i) => ({
      hour: i,
      count: Number(rows.find((r: any) => Number(r.hour) === i)?.count) || 0,
    }));
  }

  // Previous period date condition for comparisons
  private getPreviousDateCondition(period: string) {
    switch (period) {
      case "today": return {
        from: sql`${messages.createdAt} >= DATE_SUB(CURDATE(), INTERVAL 1 DAY) AND ${messages.createdAt} < CURDATE()`,
      };
      case "7d": return {
        from: sql`${messages.createdAt} >= DATE_SUB(CURDATE(), INTERVAL 14 DAY) AND ${messages.createdAt} < DATE_SUB(CURDATE(), INTERVAL 7 DAY)`,
      };
      case "30d": return {
        from: sql`${messages.createdAt} >= DATE_SUB(CURDATE(), INTERVAL 60 DAY) AND ${messages.createdAt} < DATE_SUB(CURDATE(), INTERVAL 30 DAY)`,
      };
      default: return { from: sql`1=0` };
    }
  }

  async getAnalyticsPreviousPeriod(period: string = "7d") {
    const { from: dateCondition } = this.getPreviousDateCondition(period);

    const [stats] = await db.select({
      total: count(),
      inbound: sql<number>`SUM(CASE WHEN ${messages.direction} = 'inbound' THEN 1 ELSE 0 END)`,
      outbound: sql<number>`SUM(CASE WHEN ${messages.direction} = 'outbound' THEN 1 ELSE 0 END)`,
      aiResponded: sql<number>`SUM(CASE WHEN ${messages.aiResponse} IS NOT NULL AND ${messages.aiResponse} != '' THEN 1 ELSE 0 END)`,
    }).from(messages).where(dateCondition);

    return {
      total: stats?.total || 0,
      inbound: Number(stats?.inbound) || 0,
      outbound: Number(stats?.outbound) || 0,
      aiResponded: Number(stats?.aiResponded) || 0,
    };
  }

  async getAnalyticsMediaStats(period: string = "7d") {
    const dateCondition = this.getDateCondition(period);

    const rows = await db.select({
      type: messages.messageType,
      count: count(),
    }).from(messages)
      .where(dateCondition)
      .groupBy(messages.messageType)
      .orderBy(desc(count()));

    return rows.map((r: any) => ({
      type: r.type || "text",
      count: Number(r.count),
    }));
  }

  async getAnalyticsTopContacts(period: string = "7d", limit: number = 10) {
    const dateCondition = this.getDateCondition(period);
    const rows = await db.select({
      phone: messages.senderPhone,
      name: messages.senderName,
      count: count(),
    }).from(messages)
      .where(and(dateCondition, sql`${messages.isGroup} = false`, sql`${messages.direction} = 'inbound'`))
      .groupBy(messages.senderPhone, messages.senderName)
      .orderBy(desc(count()))
      .limit(limit);
    
    return rows.map((r: any) => ({
      phone: r.phone || "غير معروف",
      name: r.name || r.phone || "غير معروف",
      count: Number(r.count),
    }));
  }

  async getAnalyticsExport(period: string = "7d") {
    const dateCondition = this.getDateCondition(period);
    return db.select({
      id: messages.id,
      senderName: messages.senderName,
      senderPhone: messages.senderPhone,
      platform: messages.senderPlatform,
      content: messages.content,
      direction: messages.direction,
      isGroup: messages.isGroup,
      groupName: messages.groupName,
      status: messages.status,
      aiResponse: messages.aiResponse,
      createdAt: messages.createdAt,
    }).from(messages).where(dateCondition).orderBy(desc(messages.createdAt));
  }

  async exportMessages(filters?: { startDate?: string; endDate?: string; platform?: string }) {
    const conditions: any[] = [];
    if (filters?.platform) conditions.push(eq(messages.senderPlatform, filters.platform));
    if (filters?.startDate) conditions.push(gte(messages.createdAt, new Date(filters.startDate)));
    if (filters?.endDate) conditions.push(lte(messages.createdAt, new Date(filters.endDate)));
    let query = db.select().from(messages);
    if (conditions.length > 0) query = query.where(and(...conditions)) as any;
    return query.orderBy(asc(messages.createdAt));
  }
}
