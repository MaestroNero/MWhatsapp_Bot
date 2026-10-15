// Isolated visual QA server: no database, credentials, or messaging integrations.
import express from "express";
import { createServer as createViteServer } from "vite";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
const app = express(); app.use(express.json());
const date = new Date().toISOString();
const contacts = [{ id: 1, phone: "10000000001", name: "عميل تجريبي", category: "normal", platform: "whatsapp", isBlocked: false, totalMessages: 3, tags: "", notes: "", createdAt: date }];
let states: any[] = [{ conversationId: "10000000001", status: "new", assignedTo: null, botPaused: false, pinned: false, archived: false, notes: "ملاحظة تجريبية" }];
const rows = [{ id: 1, messageId: "preview", webhookId: "preview", senderName: "عميل تجريبي", senderPhone: "10000000001", senderPlatform: "whatsapp", content: "مرحباً، أحتاج تفاصيل الخدمة", status: "success", direction: "inbound", messageType: "text", conversationId: "10000000001", createdAt: date }];
const ago = (min: number) => new Date(Date.now() - min * 60000).toISOString();
const inbox = [
  { id: "ig:17841400000001", platform: "instagram", name: "ريم العتيبي", lastMessage: "هل يتوفر المقاس M باللون الأسود؟", lastDirection: "inbound", lastStatus: "no_response", lastAt: ago(2), total: 6, inboundToday: 3, isGroup: false, state: { status: "new", assignedTo: null, botPaused: false, pinned: false, archived: false } },
  { id: "966500000001@c.us", platform: "whatsapp", name: "خالد الشهري", lastMessage: "تم استلام طلبك رقم 1042، سيصلك خلال يومين.", lastDirection: "outbound", lastStatus: "success", lastAt: ago(14), total: 18, inboundToday: 4, isGroup: false, state: { status: "in_progress", assignedTo: 1, botPaused: true, pinned: false, archived: false } },
  { id: "tg:584930211", platform: "telegram", name: "Omar Haddad", lastMessage: "أريد إلغاء الاشتراك الشهري", lastDirection: "inbound", lastStatus: "no_response", lastAt: ago(37), total: 3, inboundToday: 1, isGroup: false, state: { status: "new", assignedTo: null, botPaused: false, pinned: false, archived: false } },
  { id: "fb:6620019384", platform: "messenger", name: "نورة السبيعي", lastMessage: "شكراً على الرد السريع 🌷", lastDirection: "inbound", lastStatus: "success", lastAt: ago(95), total: 9, inboundToday: 2, isGroup: false, state: { status: "closed", assignedTo: 1, botPaused: false, pinned: false, archived: false } },
  { id: "966500000002@c.us", platform: "whatsapp", name: "مؤسسة الريان", lastMessage: "كم مدة التوصيل إلى جدة؟", lastDirection: "inbound", lastStatus: "no_response", lastAt: ago(240), total: 2, inboundToday: 0, isGroup: false, state: null },
];
const thread = [
  { id: 1, messageId: "a", senderName: "ريم العتيبي", platform: "instagram", content: "السلام عليكم", messageType: "text", status: "success", botReply: "وعليكم السلام ريم 👋 كيف نقدر نخدمك؟", responseMethod: "welcome", direction: "inbound", metadata: null, createdAt: ago(60 * 26) },
  { id: 2, messageId: "b", senderName: "ريم العتيبي", platform: "instagram", content: "أبغى أعرف أسعار العبايات الجديدة", messageType: "text", status: "success", botReply: "تبدأ الأسعار من 289 ريال، وهذا رابط المجموعة كاملة.", responseMethod: "keyword", direction: "inbound", metadata: null, createdAt: ago(60 * 26 - 1) },
  { id: 3, messageId: "c", senderName: "سارة (الدعم)", platform: "instagram", content: "أهلاً ريم، أرسلت لك صور المقاسات المتوفرة في الرسالة السابقة.", messageType: "text", status: "sent", botReply: null, responseMethod: "manual", direction: "outbound", metadata: null, createdAt: ago(30) },
  { id: 4, messageId: "d", senderName: "ريم العتيبي", platform: "instagram", content: "هل يتوفر المقاس M باللون الأسود؟", messageType: "text", status: "no_response", botReply: null, responseMethod: "no_match", direction: "inbound", metadata: null, createdAt: ago(2) },
];
const channelStatuses = [
  { id: "whatsapp", label: "واتساب", connected: true, enabled: true, detail: "+966 50 000 0000" },
  { id: "telegram", label: "تليجرام", connected: true, enabled: true, detail: "البوت يعمل ويستقبل رسائل العملاء" },
  { id: "messenger", label: "ماسنجر", connected: true, enabled: true, detail: "متجر الأناقة" },
  { id: "instagram", label: "إنستقرام", connected: false, enabled: false, detail: "اربط حساب إنستقرام احترافي بالصفحة" },
  { id: "whatsapp_cloud", label: "واتساب الرسمي", connected: true, enabled: true, detail: "متجر الأناقة · +966 11 000 0000" },
];
const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d.toISOString().slice(0, 10); });
const posts = [
  { id: "p1", content: "خصم 20٪ على مجموعة الشتاء حتى نهاية الأسبوع ❄️", mediaUrl: null, targets: [{ target: "facebook", status: "pending" }, { target: "telegram", status: "pending" }], status: "scheduled", scheduledAt: new Date(Date.now() + 86400000).toISOString(), createdBy: 1, createdAt: ago(30), updatedAt: ago(30) },
  { id: "p2", content: "وصلت العبايات الجديدة، تفضلوا بزيارة المتجر.", mediaUrl: null, targets: [{ target: "facebook", status: "published", url: "https://facebook.com/1", publishedAt: ago(300) }, { target: "telegram", status: "failed", error: "Bad Request: chat not found" }], status: "partial", scheduledAt: null, createdBy: 1, createdAt: ago(300), updatedAt: ago(300) },
];
const analytics = { days, channels: [
  { platform: "whatsapp", inbound: 366, conversations: 120, botReplies: 290, manualReplies: 40, handoffs: 12, blocked: 3, failed: 1, automationRate: 0.79 },
  { platform: "instagram", inbound: 190, conversations: 64, botReplies: 120, manualReplies: 30, handoffs: 5, blocked: 0, failed: 0, automationRate: 0.63 },
  { platform: "messenger", inbound: 88, conversations: 31, botReplies: 61, manualReplies: 9, handoffs: 2, blocked: 1, failed: 2, automationRate: 0.69 },
  { platform: "telegram", inbound: 55, conversations: 18, botReplies: 22, manualReplies: 14, handoffs: 4, blocked: 0, failed: 0, automationRate: 0.4 },
], series: { whatsapp: [42, 51, 38, 60, 72, 55, 48], instagram: [20, 26, 31, 22, 29, 35, 27], messenger: [12, 9, 15, 11, 18, 14, 9], telegram: [5, 8, 3, 9, 12, 7, 11] },
  methods: [{ method: "keyword", count: 310 }, { method: "ai", count: 140 }, { method: "no_match", count: 90 }, { method: "workflow", count: 60 }, { method: "welcome", count: 44 }, { method: "human_handoff", count: 23 }] };
const volume = { days, channels: [
  { platform: "whatsapp", week: [42, 51, 38, 60, 72, 55, 48], today: 48, total: 366 },
  { platform: "telegram", week: [5, 8, 3, 9, 12, 7, 11], today: 11, total: 55 },
  { platform: "messenger", week: [12, 9, 15, 11, 18, 14, 9], today: 9, total: 88 },
  { platform: "instagram", week: [20, 26, 31, 22, 29, 35, 27], today: 27, total: 190 },
] };
app.use("/api", (req, res) => {
  if (req.path === "/channels") return res.json(channelStatuses);
  if (req.path === "/channels/meta") return res.json({ isActive: true, pageId: "1029", pageName: "متجر الأناقة", instagramAccountId: null, messengerEnabled: true, instagramEnabled: true, hasPageToken: true, hasAppSecret: true, verifyToken: "a3f9c2e17b4d", webhookUrl: "https://example.org/api/channels/meta/webhook", graphVersion: "v21.0" });
  if (req.path === "/inbox/volume") return res.json(volume);
  if (req.path === "/inbox/analytics") return res.json(analytics);
  if (req.path === "/posts") return res.json(posts);
  if (req.path === "/posts/settings") return res.json({ telegramChannel: "@elegance_store" });
  if (req.path === "/channels/whatsapp-cloud") return res.json({ isActive: true, phoneNumberId: "1093847562", displayPhone: "+966 11 000 0000", verifiedName: "متجر الأناقة", hasAccessToken: true, hasAppSecret: false, verifyToken: "9c1e0f7a", webhookUrl: "https://example.org/api/channels/whatsapp-cloud/webhook" });
  if (req.path.endsWith("/profile")) return res.json({ contact: { id: 1, key: "ig:17841400000001", name: "ريم العتيبي", platform: "instagram", category: "vip", tags: ["عبايات", "عميلة دائمة"], notes: "تفضل التوصيل مساءً", totalMessages: 6, isBlocked: false, warnings: 0, since: ago(60 * 24 * 40) },
    orders: [{ id: 1, number: "ORD-1042", product: "عباية كريب سوداء", quantity: 1, total: "289 ر.س", status: "approved", createdAt: ago(60 * 24 * 3) }, { id: 2, number: "ORD-0987", product: "طرحة شيفون", quantity: 2, total: "90 ر.س", status: "completed", createdAt: ago(60 * 24 * 30) }],
    stats: { firstAt: ago(60 * 24 * 40), total: 6, inbound: 4, botReplies: 2 } });
  if (req.path === "/inbox/conversations") { const p = req.query.platform; return res.json(p ? inbox.filter(c => c.platform === p) : inbox); }
  if (req.path.startsWith("/inbox/conversations/") && req.path.endsWith("/messages")) return res.json(thread);
  if (req.path === "/auth/me") return res.json({ id: 1, username: "preview", displayName: "معاينة تجريبية", role: "admin", isActive: true });
  if (req.path === "/workspace/team") return res.json([{ id: 1, displayName: "موظف تجريبي" }]);
  if (req.path === "/workspace/conversations") return res.json(states);
  if (req.method === "PATCH" && req.path.startsWith("/workspace/conversations/")) { const id = decodeURIComponent(req.path.split("/").pop()!); const row = { ...states.find(s => s.conversationId === id), ...req.body, conversationId: id }; states = [...states.filter(s => s.conversationId !== id), row]; return res.json(row); }
  if (req.path === "/messages") return res.json(rows);
  if (req.path === "/analytics/overview" || req.path === "/analytics/previous-period") return res.json({ total: 699, inbound: 560, outbound: 139, groupMsgs: 40, privateMsgs: 659, aiResponded: 493, success: 640, error: 3, processing: 0, whatsapp: 366, telegram: 55 });
  if (req.path.startsWith("/analytics/") && /media|top|heatmap|timeline/.test(req.path)) return res.json([]);
  if (req.path.includes("stats")) return res.json({ total: 12, success: 10, error: 2, today: 6, pending: 0 });
  if (req.path === "/whatsapp/broadcast/active") return res.json(null);
  if (req.path === "/contacts") return res.json(contacts);
  if (req.path === "/whatsapp/status") return res.json({ isReady: false, isConnected: false, qrCode: null });
  if (req.path === "/telegram/status") return res.json({ isRunning: false });
  if (req.path === "/settings/bot") return res.json({ isActive: true, replyDelay: 1000 });
  if (req.path === "/rules/test") return res.json({ keywordMatch: { matched: false }, explanation: "لم تتطابق قاعدة. هذه معاينة تجريبية معزولة.", dryRun: true });
  if (req.method !== "GET") return res.status(400).json({ message: "هذه معاينة فقط؛ لا تُرسل رسائل فعلية" });
  return res.json([]);
});
const server = createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" }); wss.on("connection", ws => ws.send(JSON.stringify({ type: "connected", data: {} })));
const vite = await createViteServer({ server: { middlewareMode: true, hmr: { server } }, appType: "spa" });
app.use(vite.middlewares); server.listen(5174, "127.0.0.1", () => console.log("Isolated visual preview: http://localhost:5174"));
