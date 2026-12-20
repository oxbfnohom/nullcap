import express, { Request, Response } from "express";
import cors from "cors";
import * as dotenv from "dotenv";
import { NullCapVaultEngine } from "./vaultEngine";
import { nymManager } from "./nymTransport";
import { mountMcpAndAgentCard } from "./mcpServer";
import { confidentialFinance } from "./confidentialFinance";
import {
  createRateLimiter,
  globalErrorHandler,
  optionalAdminKeyGuard,
  securityHeadersMiddleware,
} from "./securityMiddleware";
import {
  createIdempotencyMiddleware,
  metricsRegistry,
  requestCorrelationMiddleware,
} from "./idempotency";
import { eventBus } from "./eventBus";
import { persistence } from "./persistence";
import { SiweAuthService } from "./siweAuth";
import { buildOpenApiSpec } from "./openApiSpec";
import { mountAuthRoutes } from "./routes/authRoutes";
import { mountSecurityRoutes } from "./routes/securityRoutes";
import { mountFinanceRoutes } from "./routes/financeRoutes";
import { mountGatewayRoutes } from "./routes/gatewayRoutes";
import { mountVaultRoutes } from "./routes/vaultRoutes";
import { mountStealthRoutes } from "./routes/stealthRoutes";

dotenv.config();

const PORT = Number(process.env.PORT || 4020);
const vault = new NullCapVaultEngine();
const restoredFromDisk = persistence.bind(vault, confidentialFinance);
if (restoredFromDisk) {
  console.log(
    `[NullCap] Restored persisted state via ${persistence.engine} (${persistence.engine === "sqlite-wal" ? persistence.dbPath : persistence.filePath})`
  );
}

const siweAuth = new SiweAuthService(persistence);

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(requestCorrelationMiddleware);
app.use(securityHeadersMiddleware);
const allowedCorsOrigins = new Set<string>([
  "https://nullcap-livid.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:4020",
  "http://127.0.0.1:4020",
]);
for (const raw of (process.env.WEB_ORIGIN || process.env.CORS_ORIGINS || "").split(",")) {
  const trimmed = raw.trim().replace(/\/$/, "");
  if (trimmed) allowedCorsOrigins.add(trimmed);
}
if (process.env.NULLCAP_PUBLIC_URL) {
  try {
    allowedCorsOrigins.add(new URL(process.env.NULLCAP_PUBLIC_URL.trim()).origin);
  } catch {
    // ignore invalid URL
  }
}

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser / server-to-server / MCP / curl requests without Origin
      if (!origin) {
        callback(null, true);
        return;
      }
      if (allowedCorsOrigins.has(origin.replace(/\/$/, ""))) {
        callback(null, true);
        return;
      }
      const corsErr: any = new Error(`CORS origin not allowed: ${origin}`);
      corsErr.status = 403;
      callback(corsErr);
    },
    credentials: true,
    exposedHeaders: [
      "Mcp-Session-Id",
      "PAYMENT-REQUIRED",
      "PAYMENT-RESPONSE",
      "X-NullCap-Transport",
      "X-NullCap-Firewall",
      "X-Request-Id",
      "X-Idempotency-Replay",
      "X-RateLimit-Limit",
      "X-RateLimit-Remaining",
      "X-RateLimit-Reset",
    ],
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(siweAuth.optionalMiddleware);
app.use(createIdempotencyMiddleware(10 * 60_000));

const generalApiLimiter = createRateLimiter({
  windowMs: 60_000,
  max: Number(process.env.NULLCAP_API_RATE_LIMIT || 300),
  keyPrefix: "api",
  skip: (req) =>
    req.path === "/api/health" ||
    req.path === "/api/metrics" ||
    req.path === "/api/events" ||
    req.path === "/openapi.json",
});

const liveChain97Limiter = createRateLimiter({
  windowMs: 10 * 60_000,
  max: Number(process.env.NULLCAP_ONCHAIN_RATE_LIMIT || 12),
  keyPrefix: "live-chain97",
  message:
    "Live BSC Testnet sponsor-gas rate limit reached — please wait a few minutes before broadcasting another on-chain FHE tx.",
});

app.use(generalApiLimiter);

// Automatic debounced ACID persistence after any successful state mutation
app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
    res.on("finish", () => {
      if (res.statusCode < 400) {
        persistence.scheduleSave(300);
      }
    });
  }
  next();
});

// --- Health, Operational Metrics, Real-Time SSE Stream & OpenAPI 3.1.0 ---
app.get("/api/health", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: "nullcap-server",
    version: "2.1.0",
    architecture: "modular-domain-routers",
    chainId: 97,
    nymTunnelState: nymManager.state,
    nymExitIp: nymManager.nymExitIp,
    rpcFirewallEnabled: true,
    encryptedKeysAtRest: true,
    idempotencyEnabled: true,
    siweAuthEnabled: true,
    stealthInnovationsEnabled: true,
    sseClients: eventBus.clientCount,
    persistence: {
      enabled: true,
      engine: persistence.engine,
      restoredOnBoot: persistence.restoredOnBoot,
      lastSavedAt: persistence.lastSavedAt,
      saveCount: persistence.saveCount,
      auditLogsStored: persistence.getAuditLogCount(),
    },
    openApiUrl: "/openapi.json",
    metricsUrl: "/api/metrics",
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/metrics", (_req: Request, res: Response) => {
  const m = metricsRegistry.snapshot();
  res.json({
    service: "nullcap-server",
    version: "2.1.0",
    timestamp: new Date().toISOString(),
    ...m,
    sseClients: eventBus.clientCount,
    persistenceEngine: persistence.engine,
    persistenceSaves: persistence.saveCount,
    auditLogsStored: persistence.getAuditLogCount(),
    vault: {
      cardsCount: vault.cards.length,
      receiptsCount: vault.receipts.length,
      usedNoncesCount: vault.usedNonces.size,
      blocked7702Total: vault.blocked7702Total,
      invoicesCount: confidentialFinance.invoices.length,
    },
    nym: {
      tunnelState: nymManager.state,
      exitIp: nymManager.nymExitIp,
      proxiedPackets: nymManager.rpcPacketLog.length,
    },
  });
});

const sseRateLimiter = createRateLimiter({
  windowMs: 60_000,
  max: Number(process.env.NULLCAP_SSE_RATE_LIMIT || 20),
  keyPrefix: "sse",
  message: "Too many SSE stream connections — please retry shortly.",
});

app.get("/api/events", sseRateLimiter, (req: Request, res: Response) => {
  eventBus.attachSseClient(req, res);
});

app.get("/api/events/recent", (_req: Request, res: Response) => {
  res.json({ events: eventBus.getRecentEvents(30) });
});

app.get("/openapi.json", (req: Request, res: Response) => {
  const proto = req.header("x-forwarded-proto") || req.protocol || "http";
  const host = req.header("host") || `localhost:${PORT}`;
  res.json(buildOpenApiSpec(`${proto}://${host}`));
});

// --- Mount Clean Modular Domain Routers ---
mountAuthRoutes(app, siweAuth);
mountSecurityRoutes(app, { vault, optionalAdminKeyGuard, liveChain97Limiter });
mountFinanceRoutes(app, { vault, optionalAdminKeyGuard, liveChain97Limiter });
mountStealthRoutes(app, { vault, optionalAdminKeyGuard, liveChain97Limiter });
const { buildEvidenceReport } = mountGatewayRoutes(app, { vault, port: PORT });
const { executeAgentX402Call, executeAgentCommand } = mountVaultRoutes(app, { vault, port: PORT });

mountMcpAndAgentCard(app, {
  vault,
  executeAgentX402Call,
  executeAgentCommand,
  buildEvidenceReport,
});

app.use(globalErrorHandler);

const httpServer = app.listen(PORT, "0.0.0.0", () => {
  console.log(
    `NullCap Server v2.1.0 (SQLite WAL + SIWE + AnomaPay ARM + Modular Routers) listening on http://0.0.0.0:${PORT}`
  );
  // Non-blocking background startup of the real @nymproject/mix-fetch smolmix WASM tunnel
  void nymManager.warmup();
});

function gracefulShutdown(signal: string) {
  console.log(`[NullCap] Received ${signal} — closing SQLite WAL database and connections...`);
  persistence.close();
  eventBus.closeAll();
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2500).unref();
}

process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
