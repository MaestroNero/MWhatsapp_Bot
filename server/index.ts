import "dotenv/config";
import express, { type Request, Response, NextFunction } from "express";
import helmet from "helmet";
import cors from "cors";
import { registerRoutes } from "./routes";
import { serveStatic } from "./static";
import { createServer } from "http";
import { whatsappService } from "./integrations/whatsapp";
import { wsManager } from "./websocket";
import { pool } from "./db";

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 16) {
  console.error("❌ SESSION_SECRET is missing or too short. Set a strong secret in .env");
  process.exit(1);
}
if (!process.env.WEBHOOK_SECRET || process.env.WEBHOOK_SECRET.length < 8) {
  console.error("❌ WEBHOOK_SECRET is missing or too short. Set a strong secret in .env");
  process.exit(1);
}

const app = express();
const httpServer = createServer(app);

// Behind reverse proxies (for correct rate-limit IPs)
app.set("trust proxy", 1);

app.use(
  helmet({
    contentSecurityPolicy: process.env.NODE_ENV === "production" ? undefined : false,
    crossOriginEmbedderPolicy: false,
  }),
);

const corsOrigins = (process.env.CORS_ORIGINS || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
app.use(
  cors({
    origin: corsOrigins.length
      ? corsOrigins
      : process.env.NODE_ENV === "production"
        ? false
        : true,
    credentials: true,
  }),
);

// Initialize WebSocket server
wsManager.initialize(httpServer);

declare module "http" {
  interface IncomingMessage {
    rawBody: unknown;
  }
}

app.use(
  express.json({
    limit: "8mb",
    verify: (req, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

app.use(express.urlencoded({ extended: false, limit: "8mb" }));

export function log(message: string, source = "express") {
  const formattedTime = new Date().toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  console.log(`${formattedTime} [${source}] ${message}`);
}

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      // Avoid logging response bodies (tokens, API keys, message content)
      log(`${req.method} ${path} ${res.statusCode} in ${duration}ms`);
    }
  });

  next();
});

(async () => {
  await registerRoutes(httpServer, app);

  // Health check endpoint
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", uptime: process.uptime(), timestamp: new Date().toISOString() });
  });

  app.use((err: any, _req: Request, res: Response, next: NextFunction) => {
    const status = err.status || err.statusCode || 500;
    const message = err.message || "Internal Server Error";

    console.error("Internal Server Error:", err);

    if (res.headersSent) {
      return next(err);
    }

    return res.status(status).json({ message });
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (process.env.NODE_ENV === "production") {
    serveStatic(app);
  } else {
    const { setupVite } = await import("./vite");
    await setupVite(httpServer, app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || "5000", 10);
  httpServer.listen(
    {
      port,
      host: "0.0.0.0",
      reusePort: true,
    },
    () => {
      log(`serving on port ${port}`);
      
      // Pre-warm WhatsApp browser for faster QR code loading
      setTimeout(() => {
        // Clean expired auth sessions on startup
        whatsappService.cleanExpiredSessions().catch(() => {});
        
        whatsappService.prewarm().catch((err) => {
          console.error("[Server] WhatsApp prewarm failed:", err.message);
        });
      }, 2000);
    },
  );

  // Graceful shutdown
  const shutdown = async (signal: string) => {
    log(`${signal} received, shutting down gracefully...`);
    wsManager.shutdown();
    httpServer.close();
    try { await pool.end(); } catch {}
    process.exit(0);
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  // WhatsApp/Puppeteer can throw after LOGOUT (detached Frame). Keep API alive.
  process.on("unhandledRejection", (reason: any) => {
    const msg = String(reason?.message || reason || "");
    if (msg.includes("detached Frame") || msg.includes("Target closed") || msg.includes("Session closed")) {
      console.error("[Server] Suppressed WhatsApp/Puppeteer rejection:", msg);
      return;
    }
    console.error("[Server] Unhandled rejection:", reason);
  });
  process.on("uncaughtException", (err: Error) => {
    const msg = err?.message || String(err);
    if (msg.includes("detached Frame") || msg.includes("Target closed") || msg.includes("Session closed")) {
      console.error("[Server] Suppressed WhatsApp/Puppeteer exception:", msg);
      return;
    }
    console.error("[Server] Uncaught exception:", err);
    shutdown("uncaughtException");
  });
})();
