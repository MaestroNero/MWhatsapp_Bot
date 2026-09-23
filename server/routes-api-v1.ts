/**
 * Customer REST API v1 — authenticated via X-API-Key
 */
import type { Express, Request, Response } from "express";
import { z } from "zod";
import { apiKeyMiddleware } from "./middleware/api-key-auth";
import { whatsappTenantRegistry } from "./integrations/whatsapp-tenant";
import { saasService } from "./saas/service";
import { requireUsage } from "./middleware/usage-guard";

const sendSchema = z.object({
  to: z.string().min(5),
  message: z.string().min(1),
  mediaUrl: z.string().url().optional(),
  caption: z.string().optional(),
}).strict();

export function registerApiV1Routes(app: Express) {
  app.get("/api/v1/health", apiKeyMiddleware, (_req, res) => {
    res.json({ ok: true, version: "1" });
  });

  app.get("/api/v1/usage", apiKeyMiddleware, async (req, res) => {
    try {
      const tenantId = (req as any).tenantId;
      res.json(await saasService.getUsageOverview(tenantId));
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  app.get("/api/v1/whatsapp/status", apiKeyMiddleware, async (req, res) => {
    try {
      const tenantId = (req as any).tenantId;
      const svc = await whatsappTenantRegistry.getForTenant(tenantId);
      res.json({ tenantId, status: svc.getStatus(), provider: svc.providerType });
    } catch (e: any) {
      res.status(500).json({ message: e.message });
    }
  });

  app.post(
    "/api/v1/whatsapp/send",
    apiKeyMiddleware,
    requireUsage("messages", "messagesPerMonth"),
    async (req, res) => {
      try {
        const body = sendSchema.parse(req.body);
        const tenantId = (req as any).tenantId;
        const svc = await whatsappTenantRegistry.getForTenant(tenantId);
        if (!svc.getStatus().isReady) {
          await svc.initialize();
        }
        const ok = await svc.sendMessage({
          to: body.to,
          message: body.message,
          mediaUrl: body.mediaUrl,
          caption: body.caption,
        });
        if (ok) await saasService.incrementUsage(tenantId, "messages", 1);
        res.json({ success: ok });
      } catch (e: any) {
        if (e instanceof z.ZodError) return res.status(400).json({ message: e.errors[0].message });
        res.status(500).json({ message: e.message });
      }
    },
  );
}

/** Meta Cloud API webhook — public, verified per tenant via query token */
export function registerWhatsAppCloudWebhook(app: Express) {
  app.get("/api/webhooks/whatsapp/:tenantId", async (req: Request, res: Response) => {
    const tenantId = Number(req.params.tenantId);
    const mode = req.query["hub.mode"] as string;
    const token = req.query["hub.verify_token"] as string;
    const challenge = req.query["hub.challenge"] as string;
    try {
      const svc = await whatsappTenantRegistry.getForTenant(tenantId);
      if (svc.providerType !== "cloud" || !svc.verifyWebhook) {
        return res.status(404).send("Not cloud provider");
      }
      const result = svc.verifyWebhook(mode, token, challenge);
      if (result) return res.status(200).send(result);
      res.status(403).send("Forbidden");
    } catch {
      res.status(404).send("Not found");
    }
  });

  app.post("/api/webhooks/whatsapp/:tenantId", async (req: Request, res: Response) => {
    const tenantId = Number(req.params.tenantId);
    try {
      const svc = await whatsappTenantRegistry.getForTenant(tenantId);
      if (svc.providerType === "cloud" && svc.handleWebhook) {
        await svc.handleWebhook(req.body);
      }
      res.sendStatus(200);
    } catch (e) {
      console.error("[Webhook] WhatsApp cloud error:", e);
      res.sendStatus(200); // Meta expects 200
    }
  });
}
