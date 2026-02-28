import { z } from 'zod';
import { messages } from './schema';

export const errorSchemas = {
  validation: z.object({
    message: z.string(),
    field: z.string().optional(),
  }),
  notFound: z.object({
    message: z.string(),
  }),
  internal: z.object({
    message: z.string(),
  }),
};

export const api = {
  messages: {
    list: {
      method: 'GET' as const,
      path: '/api/messages' as const,
      responses: {
        200: z.array(z.custom<typeof messages.$inferSelect>()),
      },
    },
    get: {
      method: 'GET' as const,
      path: '/api/messages/:id' as const,
      responses: {
        200: z.custom<typeof messages.$inferSelect>(),
        404: errorSchemas.notFound,
      },
    },
  },
  webhook: {
    receive: {
      method: 'POST' as const,
      path: '/api/v1/webhooks/messages' as const,
      input: z.object({
        webhook_id: z.string(),
        timestamp: z.string(),
        sender: z.object({
          id: z.string(),
          name: z.string().optional(),
          platform: z.string()
        }),
        message: z.object({
          id: z.string(),
          content: z.string(),
          type: z.string()
        })
      }),
      responses: {
        200: z.object({
          status: z.string(),
          data: z.object({
            message_id: z.string(),
            response: z.object({
              content: z.string()
            })
          }).optional()
        }),
        400: errorSchemas.validation,
      }
    }
  }
};

export function buildUrl(path: string, params?: Record<string, string | number>): string {
  let url = path;
  if (params) {
    Object.entries(params).forEach(([key, value]) => {
      if (url.includes(`:${key}`)) {
        url = url.replace(`:${key}`, String(value));
      }
    });
  }
  return url;
}

export type MessageResponse = z.infer<typeof api.messages.list.responses[200]>;
export type WebhookInput = z.infer<typeof api.webhook.receive.input>;
