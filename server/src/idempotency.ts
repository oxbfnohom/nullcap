import crypto from "node:crypto";
import { NextFunction, Request, Response } from "express";
import { getClientIp } from "./securityMiddleware";

interface CachedIdempotentResponse {
  status: number;
  body: unknown;
  createdAt: number;
}

/**
 * In-flight lock preventing TOCTOU double-spend races on async financial endpoints
 * (e.g., two concurrent POST /api/invoices/:id/pay requests before Chain 97 tx confirms).
 */
export class InFlightLockManager {
  private locks = new Set<string>();

  public tryAcquire(key: string): boolean {
    if (this.locks.has(key)) return false;
    this.locks.add(key);
    return true;
  }

  public release(key: string): void {
    this.locks.delete(key);
  }

  public isLocked(key: string): boolean {
    return this.locks.has(key);
  }

  public async withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    if (!this.tryAcquire(key)) {
      const err: any = new Error(`Concurrent operation already in progress for ${key}`);
      err.status = 409;
      throw err;
    }
    try {
      return await fn();
    } finally {
      this.release(key);
    }
  }
}

export const inFlightLocks = new InFlightLockManager();

/**
 * Standard HTTP `Idempotency-Key` middleware for financial & on-chain mutations.
 * Replays exact original JSON response on duplicate retries within TTL (10 minutes)
 * and returns 409 Conflict if the same key is currently executing in-flight.
 */
export function createIdempotencyMiddleware(ttlMs = 10 * 60_000) {
  const completed = new Map<string, CachedIdempotentResponse>();
  const inFlight = new Set<string>();

  const prune = () => {
    const cutoff = Date.now() - ttlMs;
    for (const [k, v] of completed.entries()) {
      if (v.createdAt < cutoff) completed.delete(k);
    }
  };

  const middleware = (req: Request, res: Response, next: NextFunction) => {
    const rawKey = (req.header("idempotency-key") || "").trim();
    if (!rawKey) {
      next();
      return;
    }
    if (rawKey.length > 128) {
      res.status(400).json({ error: "Idempotency-Key exceeds 128 character limit" });
      return;
    }

    prune();
    const callerScope =
      (req as any).siweUser?.sessionId ||
      (req as any).siweUser?.address ||
      (req as any).siweSession?.sessionId ||
      (req as any).siweSession?.address ||
      getClientIp(req);
    const scopedKey = `${callerScope}:${req.method}:${req.path}:${rawKey}`;

    if (inFlight.has(scopedKey)) {
      res.status(409).json({
        error: "Duplicate request with this Idempotency-Key is currently in progress.",
        idempotencyInFlight: true,
      });
      return;
    }

    const cached = completed.get(scopedKey);
    if (cached) {
      res.setHeader("X-Idempotency-Replay", "true");
      res.status(cached.status).json(cached.body);
      return;
    }

    inFlight.add(scopedKey);
    const origJson = res.json.bind(res);
    res.json = ((payload: any) => {
      inFlight.delete(scopedKey);
      const code = typeof res.statusCode === "number" ? res.statusCode : 200;
      if (code >= 200 && code < 400) {
        completed.set(scopedKey, {
          status: code,
          body: payload,
          createdAt: Date.now(),
        });
      }
      return origJson(payload);
    }) as any;

    res.on("close", () => {
      inFlight.delete(scopedKey);
    });

    next();
  };

  return Object.assign(middleware, {
    clear: () => {
      completed.clear();
      inFlight.clear();
    },
  });
}

/**
 * Operational Metrics & Request Correlation ID (`X-Request-Id`) Registry.
 */
class NullCapMetricsRegistry {
  public readonly startedAt = Date.now();
  public totalRequests = 0;
  public totalErrors4xx = 0;
  public totalErrors5xx = 0;
  public rpcFirewallBlocked = 0;
  public rpcFirewallPassed = 0;
  public guardBlockedByVector: Record<string, number> = {};
  private latenciesMs: number[] = [];

  public recordRequest(statusCode: number, durationMs: number): void {
    this.totalRequests += 1;
    if (statusCode >= 400 && statusCode < 500) this.totalErrors4xx += 1;
    if (statusCode >= 500) this.totalErrors5xx += 1;
    this.latenciesMs.push(Math.max(0, Math.round(durationMs)));
    if (this.latenciesMs.length > 500) this.latenciesMs.shift();
  }

  public recordBlockedVectors(vectors: string[]): void {
    for (const v of vectors) {
      this.guardBlockedByVector[v] = (this.guardBlockedByVector[v] || 0) + 1;
    }
  }

  public snapshot() {
    const sorted = [...this.latenciesMs].sort((a, b) => a - b);
    const pct = (p: number) =>
      sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))];
    const mem = process.memoryUsage();
    return {
      uptimeSeconds: Math.floor((Date.now() - this.startedAt) / 1000),
      totalRequests: this.totalRequests,
      errors4xx: this.totalErrors4xx,
      errors5xx: this.totalErrors5xx,
      latencyMs: {
        samples: sorted.length,
        p50: pct(0.5),
        p95: pct(0.95),
      },
      rpcFirewall: {
        blocked: this.rpcFirewallBlocked,
        passed: this.rpcFirewallPassed,
      },
      blockedVectors: { ...this.guardBlockedByVector },
      memoryMb: {
        rss: Math.round((mem.rss / 1024 / 1024) * 10) / 10,
        heapUsed: Math.round((mem.heapUsed / 1024 / 1024) * 10) / 10,
      },
    };
  }
}

export const metricsRegistry = new NullCapMetricsRegistry();

/**
 * Attaches unique X-Request-Id header and records structured latency/status metrics.
 */
export function requestCorrelationMiddleware(req: Request, res: Response, next: NextFunction) {
  const existing = (req.header("x-request-id") || "").trim();
  const requestId =
    existing && existing.length <= 64
      ? existing
      : `nc-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`;
  (req as any).requestId = requestId;
  res.setHeader("X-Request-Id", requestId);

  const start = performance.now();
  res.on("finish", () => {
    // Skip infinite SSE stream duration from latency histogram
    if (req.path === "/api/events") return;
    metricsRegistry.recordRequest(res.statusCode, performance.now() - start);
  });
  next();
}
