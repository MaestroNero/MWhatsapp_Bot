// Read model for the unified inbox: conversations across every channel, built from `messages`.
import { sql } from "drizzle-orm";
import { db } from "./db";
import { conversationState } from "@shared/schema";
import { conversationKey } from "./workspace-routes";

export interface InboxConversation {
  id: string;
  platform: string;
  name: string;
  lastMessage: string;
  lastDirection: string;
  lastStatus: string;
  lastAt: string;
  total: number;
  inboundToday: number;
  isGroup: boolean;
  state: { status: string; assignedTo: number | null; botPaused: boolean; pinned: boolean; archived: boolean } | null;
}

const CID = sql.raw("COALESCE(NULLIF(conversation_id, ''), sender_phone)");

function rows(result: unknown): any[] {
  return (Array.isArray(result) ? result[0] : (result as any)?.rows ?? []) as any[];
}

export async function listInboxConversations(opts: { platform?: string; search?: string; limit?: number }): Promise<InboxConversation[]> {
  const limit = Math.min(Math.max(opts.limit ?? 100, 1), 300);
  const where = [sql`${CID} IS NOT NULL`];
  if (opts.platform) where.push(sql`sender_platform = ${opts.platform}`);
  if (opts.search) {
    const like = `%${opts.search}%`;
    where.push(sql`(sender_name LIKE ${like} OR sender_phone LIKE ${like} OR content LIKE ${like})`);
  }
  const result = await db.execute(sql`
    SELECT m.id, ${CID} AS cid, m.sender_platform, m.sender_name, m.content, m.ai_response, m.direction,
           m.status, m.created_at, m.is_group, m.group_name, t.total, t.inbound_today, t.display_name
    FROM messages m
    JOIN (
      SELECT ${CID} AS cid, MAX(id) AS max_id, COUNT(*) AS total,
             SUM(direction = 'inbound' AND created_at >= CURDATE()) AS inbound_today,
             SUBSTRING_INDEX(GROUP_CONCAT(CASE WHEN direction = 'inbound' THEN sender_name END ORDER BY id DESC SEPARATOR '\u0001'), '\u0001', 1) AS display_name
      FROM messages
      WHERE ${sql.join(where, sql` AND `)}
      GROUP BY cid
      ORDER BY max_id DESC
      LIMIT ${limit}
    ) t ON m.id = t.max_id
    ORDER BY m.id DESC`);

  const list = rows(result);
  const states = list.length
    ? await db.select().from(conversationState).where(sql`${conversationState.conversationId} IN (${sql.join(list.map((r) => sql`${conversationKey(String(r.cid))}`), sql`, `)})`)
    : [];
  const stateByKey = new Map(states.map((s) => [s.conversationId, s]));

  return list.map((r) => {
    const st = stateByKey.get(conversationKey(String(r.cid)));
    const lastText = r.direction === "inbound" && r.ai_response ? r.ai_response : r.content;
    return {
      id: String(r.cid),
      platform: r.sender_platform,
      name: (r.is_group ? r.group_name : null) || r.display_name || r.sender_name || String(r.cid),
      lastMessage: String(r.direction === "outbound" ? r.content : lastText ?? "").slice(0, 160),
      lastDirection: r.ai_response && r.direction === "inbound" ? "outbound" : r.direction,
      lastStatus: r.status,
      lastAt: new Date(r.created_at).toISOString(),
      total: Number(r.total) || 0,
      inboundToday: Number(r.inbound_today) || 0,
      isGroup: Boolean(r.is_group),
      state: st ? { status: st.status, assignedTo: st.assignedTo, botPaused: st.botPaused, pinned: st.pinned, archived: st.archived } : null,
    };
  });
}

export async function getConversationMessages(conversationId: string, limit = 100) {
  const result = await db.execute(sql`
    SELECT id, message_id, sender_name, sender_phone, sender_platform, content, message_type, status,
           ai_response, response_method, direction, metadata, created_at
    FROM messages
    WHERE ${CID} = ${conversationId}
    ORDER BY id DESC
    LIMIT ${Math.min(Math.max(limit, 1), 500)}`);
  return rows(result).reverse().map((r) => ({
    id: r.id,
    messageId: r.message_id,
    senderName: r.sender_name,
    platform: r.sender_platform,
    content: r.content,
    messageType: r.message_type,
    status: r.status,
    botReply: r.ai_response,
    responseMethod: r.response_method,
    direction: r.direction,
    metadata: typeof r.metadata === "string" ? safeJson(r.metadata) : r.metadata,
    createdAt: new Date(r.created_at).toISOString(),
  }));
}

export async function getConversationPlatform(conversationId: string): Promise<{ platform: string; isGroup: boolean } | null> {
  const result = await db.execute(sql`
    SELECT sender_platform, is_group FROM messages WHERE ${CID} = ${conversationId} ORDER BY id DESC LIMIT 1`);
  const [r] = rows(result);
  return r ? { platform: r.sender_platform, isGroup: Boolean(r.is_group) } : null;
}

/** Message volume per channel: total, today, and the last 7 days (oldest first). */
export async function getChannelVolume() {
  const result = await db.execute(sql`
    SELECT sender_platform AS platform, DATE(created_at) AS day, COUNT(*) AS n,
           COUNT(DISTINCT ${CID}) AS conversations
    FROM messages
    WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL 6 DAY) AND direction = 'inbound'
    GROUP BY sender_platform, DATE(created_at)`);
  const days: string[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    days.push(localDay(d));
  }
  const byPlatform: Record<string, { platform: string; week: number[]; today: number; total: number }> = {};
  for (const r of rows(result)) {
    const p = (byPlatform[r.platform] ??= { platform: r.platform, week: days.map(() => 0), today: 0, total: 0 });
    const idx = days.indexOf(localDay(new Date(r.day)));
    if (idx >= 0) p.week[idx] += Number(r.n) || 0;
    p.total += Number(r.n) || 0;
  }
  for (const p of Object.values(byPlatform)) p.today = p.week[6];
  return { days, channels: Object.values(byPlatform) };
}

function localDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function safeJson(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export interface ChannelAnalyticsRow {
  platform: string;
  inbound: number;
  conversations: number;
  botReplies: number;
  manualReplies: number;
  handoffs: number;
  blocked: number;
  failed: number;
  /** Share of inbound messages answered automatically (0..1). */
  automationRate: number;
}

/** Per-channel performance over the last `days` days plus a daily inbound series. */
export async function getChannelAnalytics(days = 30) {
  const span = Math.min(Math.max(Math.floor(days), 1), 365);
  const totals = rows(await db.execute(sql`
    SELECT sender_platform AS platform,
      SUM(direction = 'inbound') AS inbound,
      COUNT(DISTINCT CASE WHEN direction = 'inbound' THEN ${CID} END) AS conversations,
      SUM(direction = 'inbound' AND ai_response IS NOT NULL AND ai_response <> '') AS bot_replies,
      SUM(direction = 'outbound' AND response_method = 'manual') AS manual_replies,
      SUM(response_method = 'human_handoff') AS handoffs,
      SUM(status = 'blocked') AS blocked,
      SUM(status = 'error') AS failed
    FROM messages
    WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ${span - 1} DAY)
    GROUP BY sender_platform`));
  const methods = rows(await db.execute(sql`
    SELECT COALESCE(response_method, 'none') AS method, COUNT(*) AS n
    FROM messages
    WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ${span - 1} DAY) AND direction = 'inbound'
    GROUP BY method ORDER BY n DESC`));
  const daily = rows(await db.execute(sql`
    SELECT sender_platform AS platform, DATE(created_at) AS day, COUNT(*) AS n
    FROM messages
    WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ${span - 1} DAY) AND direction = 'inbound'
    GROUP BY sender_platform, DATE(created_at)`));

  const dayKeys: string[] = [];
  for (let i = span - 1; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    dayKeys.push(localDay(d));
  }
  const series: Record<string, number[]> = {};
  for (const r of daily) {
    const idx = dayKeys.indexOf(localDay(new Date(r.day)));
    if (idx < 0) continue;
    (series[r.platform] ??= dayKeys.map(() => 0))[idx] += Number(r.n) || 0;
  }
  const channels: ChannelAnalyticsRow[] = totals.map((r) => {
    const inbound = Number(r.inbound) || 0;
    const botReplies = Number(r.bot_replies) || 0;
    return {
      platform: r.platform,
      inbound,
      conversations: Number(r.conversations) || 0,
      botReplies,
      manualReplies: Number(r.manual_replies) || 0,
      handoffs: Number(r.handoffs) || 0,
      blocked: Number(r.blocked) || 0,
      failed: Number(r.failed) || 0,
      automationRate: inbound ? botReplies / inbound : 0,
    };
  }).sort((a, b) => b.inbound - a.inbound);
  return {
    days: dayKeys,
    channels,
    series,
    methods: methods.map((m) => ({ method: String(m.method), count: Number(m.n) || 0 })),
  };
}

/** Contact card for the inbox side panel: who they are, their orders and their history. */
export async function getConversationProfile(conversationId: string) {
  const key = conversationKey(conversationId).replace(/@.*$/, "");
  const [contact] = rows(await db.execute(sql`
    SELECT id, phone, name, platform, category, tags, notes, total_messages, last_message_at, is_blocked, warnings, created_at
    FROM contacts WHERE phone = ${key} LIMIT 1`));
  const orderRows = rows(await db.execute(sql`
    SELECT id, order_number, product_name, quantity, total_price, status, created_at
    FROM orders WHERE phone = ${key} ORDER BY id DESC LIMIT 20`));
  const [stats] = rows(await db.execute(sql`
    SELECT MIN(created_at) AS first_at, COUNT(*) AS total,
           SUM(direction = 'inbound') AS inbound,
           SUM(ai_response IS NOT NULL AND ai_response <> '') AS bot_replies
    FROM messages WHERE ${CID} = ${conversationId}`));
  return {
    contact: contact ? {
      id: contact.id,
      key: contact.phone,
      name: contact.name,
      platform: contact.platform,
      category: contact.category,
      tags: contact.tags ? String(contact.tags).split(",").map((t: string) => t.trim()).filter(Boolean) : [],
      notes: contact.notes,
      totalMessages: Number(contact.total_messages) || 0,
      isBlocked: Boolean(contact.is_blocked),
      warnings: Number(contact.warnings) || 0,
      since: new Date(contact.created_at).toISOString(),
    } : null,
    orders: orderRows.map((o) => ({
      id: o.id,
      number: o.order_number,
      product: o.product_name,
      quantity: Number(o.quantity) || 1,
      total: o.total_price,
      status: o.status,
      createdAt: new Date(o.created_at).toISOString(),
    })),
    stats: {
      firstAt: stats?.first_at ? new Date(stats.first_at).toISOString() : null,
      total: Number(stats?.total) || 0,
      inbound: Number(stats?.inbound) || 0,
      botReplies: Number(stats?.bot_replies) || 0,
    },
  };
}
