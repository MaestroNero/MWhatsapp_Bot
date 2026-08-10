import { z } from 'zod';
import { messages } from './schema';

export const errorSchemas = {
  validation: z.object({ message: z.string(), field: z.string().optional() }),
  notFound: z.object({ message: z.string() }),
  internal: z.object({ message: z.string() }),
  unauthorized: z.object({ message: z.string() }),
};

export const api = {
  // --- AUTH ---
  auth: {
    login: {
      method: 'POST' as const,
      path: '/api/auth/login' as const,
      input: z.object({ username: z.string().min(1), password: z.string().min(1) }),
      responses: { 200: z.object({ user: z.any() }), 401: errorSchemas.unauthorized },
    },
    logout: {
      method: 'POST' as const,
      path: '/api/auth/logout' as const,
      responses: { 200: z.object({ message: z.string() }) },
    },
    me: {
      method: 'GET' as const,
      path: '/api/auth/me' as const,
      responses: { 200: z.any(), 401: errorSchemas.unauthorized },
    },
  },

  // --- USERS ---
  users: {
    list: { method: 'GET' as const, path: '/api/users' as const },
    create: { method: 'POST' as const, path: '/api/users' as const },
    update: { method: 'PATCH' as const, path: '/api/users/:id' as const },
    delete: { method: 'DELETE' as const, path: '/api/users/:id' as const },
  },

  // --- MESSAGES ---
  messages: {
    list: {
      method: 'GET' as const,
      path: '/api/messages' as const,
      responses: { 200: z.array(z.custom<typeof messages.$inferSelect>()) },
    },
    get: {
      method: 'GET' as const,
      path: '/api/messages/:id' as const,
      responses: { 200: z.custom<typeof messages.$inferSelect>(), 404: errorSchemas.notFound },
    },
    delete: { method: 'DELETE' as const, path: '/api/messages/:id' as const },
    stats: { method: 'GET' as const, path: '/api/messages/stats' as const },
    export: { method: 'GET' as const, path: '/api/messages/export' as const },
  },

  // --- WEBHOOK ---
  webhook: {
    receive: {
      method: 'POST' as const,
      path: '/api/v1/webhooks/messages' as const,
      input: z.object({
        webhook_id: z.string(),
        timestamp: z.string(),
        sender: z.object({ id: z.string(), name: z.string().optional(), phone: z.string().optional(), platform: z.string() }),
        message: z.object({ id: z.string(), content: z.string(), type: z.string() }),
        group: z.object({ id: z.string(), name: z.string() }).optional(),
      }),
      responses: {
        200: z.object({ status: z.string(), data: z.object({ message_id: z.string(), response: z.object({ content: z.string() }).optional() }).optional() }),
        400: errorSchemas.validation,
      },
    },
  },

  // --- CONTACTS ---
  contacts: {
    list: { method: 'GET' as const, path: '/api/contacts' as const },
    get: { method: 'GET' as const, path: '/api/contacts/:id' as const },
    create: { method: 'POST' as const, path: '/api/contacts' as const },
    update: { method: 'PATCH' as const, path: '/api/contacts/:id' as const },
    delete: { method: 'DELETE' as const, path: '/api/contacts/:id' as const },
    block: { method: 'POST' as const, path: '/api/contacts/:id/block' as const },
    unblock: { method: 'POST' as const, path: '/api/contacts/:id/unblock' as const },
  },

  // --- GROUPS ---
  groups: {
    list: { method: 'GET' as const, path: '/api/groups' as const },
    get: { method: 'GET' as const, path: '/api/groups/:id' as const },
    create: { method: 'POST' as const, path: '/api/groups' as const },
    update: { method: 'PATCH' as const, path: '/api/groups/:id' as const },
    delete: { method: 'DELETE' as const, path: '/api/groups/:id' as const },
  },

  // --- KEYWORD RULES ---
  rules: {
    list: { method: 'GET' as const, path: '/api/rules' as const },
    get: { method: 'GET' as const, path: '/api/rules/:id' as const },
    create: { method: 'POST' as const, path: '/api/rules' as const },
    update: { method: 'PATCH' as const, path: '/api/rules/:id' as const },
    delete: { method: 'DELETE' as const, path: '/api/rules/:id' as const },
    test: { method: 'POST' as const, path: '/api/rules/test' as const },
  },

  // --- TEMPLATES ---
  templates: {
    list: { method: 'GET' as const, path: '/api/templates' as const },
    get: { method: 'GET' as const, path: '/api/templates/:id' as const },
    create: { method: 'POST' as const, path: '/api/templates' as const },
    update: { method: 'PATCH' as const, path: '/api/templates/:id' as const },
    delete: { method: 'DELETE' as const, path: '/api/templates/:id' as const },
    export: { method: 'GET' as const, path: '/api/templates/export' as const },
  },

  // --- BLOCKED WORDS ---
  blockedWords: {
    list: { method: 'GET' as const, path: '/api/blocked-words' as const },
    create: { method: 'POST' as const, path: '/api/blocked-words' as const },
    update: { method: 'PATCH' as const, path: '/api/blocked-words/:id' as const },
    delete: { method: 'DELETE' as const, path: '/api/blocked-words/:id' as const },
  },

  // --- VIOLATIONS ---
  violations: {
    list: { method: 'GET' as const, path: '/api/violations' as const },
  },

  // --- SETTINGS ---
  settings: {
    aiConfig: { method: 'GET' as const, path: '/api/settings/ai' as const },
    updateAiConfig: { method: 'PATCH' as const, path: '/api/settings/ai' as const },
    antiSpam: { method: 'GET' as const, path: '/api/settings/anti-spam' as const },
    updateAntiSpam: { method: 'PATCH' as const, path: '/api/settings/anti-spam' as const },
    autoReply: { method: 'GET' as const, path: '/api/settings/auto-reply' as const },
    updateAutoReply: { method: 'PATCH' as const, path: '/api/settings/auto-reply' as const },
    telegram: { method: 'GET' as const, path: '/api/settings/telegram' as const },
    updateTelegram: { method: 'PATCH' as const, path: '/api/settings/telegram' as const },
    testTelegram: { method: 'POST' as const, path: '/api/settings/telegram/test' as const },
    telegramLogs: { method: 'GET' as const, path: '/api/settings/telegram/logs' as const },
    whatsapp: { method: 'GET' as const, path: '/api/settings/whatsapp' as const },
    botSettings: { method: 'GET' as const, path: '/api/settings/bot' as const },
    updateBotSettings: { method: 'PATCH' as const, path: '/api/settings/bot' as const },
  },


  // --- QUEUE ---
  queue: {
    stats: { method: 'GET' as const, path: '/api/queue/stats' as const },
    jobs: { method: 'GET' as const, path: '/api/queue/jobs' as const },
    history: { method: 'GET' as const, path: '/api/queue/history' as const },
    scheduleMessage: { method: 'POST' as const, path: '/api/queue/schedule-message' as const },
    scheduleBroadcast: { method: 'POST' as const, path: '/api/queue/schedule-broadcast' as const },
  },

  // --- WORKFLOWS ---
  workflows: {
    list: { method: 'GET' as const, path: '/api/workflows' as const },
    get: { method: 'GET' as const, path: '/api/workflows/:id' as const },
    create: { method: 'POST' as const, path: '/api/workflows' as const },
    update: { method: 'PATCH' as const, path: '/api/workflows/:id' as const },
    delete: { method: 'DELETE' as const, path: '/api/workflows/:id' as const },
  },

  // --- WHATSAPP ---
  whatsapp: {
    status: { method: 'GET' as const, path: '/api/whatsapp/status' as const },
    connect: { method: 'POST' as const, path: '/api/whatsapp/connect' as const },
    disconnect: { method: 'POST' as const, path: '/api/whatsapp/disconnect' as const },
    send: { method: 'POST' as const, path: '/api/whatsapp/send' as const },
  },

  // --- TELEGRAM ---
  telegram: {
    status: { method: 'GET' as const, path: '/api/telegram/status' as const },
    notify: { method: 'POST' as const, path: '/api/telegram/notify' as const },
  },

  // --- ANALYTICS ---
  analytics: {
    overview: { method: 'GET' as const, path: '/api/analytics/overview' as const },
    timeline: { method: 'GET' as const, path: '/api/analytics/timeline' as const },
  },

  // --- PRODUCTS / ORDERS ---
  products: {
    list: { method: 'GET' as const, path: '/api/products' as const },
    create: { method: 'POST' as const, path: '/api/products' as const },
    delete: { method: 'DELETE' as const, path: '/api/products/:id' as const },
  },
  orders: {
    list: { method: 'GET' as const, path: '/api/orders' as const },
    stats: { method: 'GET' as const, path: '/api/orders/stats' as const },
  },

  // --- AUDIT LOG ---
  audit: {
    list: { method: 'GET' as const, path: '/api/audit-logs' as const },
  },

  // --- EXPORT ---
  export: {
    messages: { method: 'GET' as const, path: '/api/export/messages' as const },
    conversations: { method: 'GET' as const, path: '/api/export/conversations' as const },
    training: { method: 'GET' as const, path: '/api/export/training' as const },
  },
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) url = url.replace(`:${key}`, String(value));
    });
  }
  return url;
}

export type MessageResponse = z.infer<typeof api.messages.list.responses[200]>;
export type WebhookInput = z.infer<typeof api.webhook.receive.input>;
