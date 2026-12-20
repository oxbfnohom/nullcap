import crypto from "node:crypto";
import { NextFunction, Request, Response } from "express";

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  keyPrefix: string;
  message?: string;
  skip?: (req: Request) => boolean;
}

interface BucketEntry {
  timestamps: number[];
}

/**
 * Uses Express req.ip (respecting app.set("trust proxy", 1)) rather than
 * blindly reading the spoofable first entry of X-Forwarded-For.
 */
export function getClientIp(req: Request): string {
  return req.ip || req.socket?.remoteAddress || "127.0.0.1";
}

/**
 * Production HTTP security headers middleware (zero external dependency equivalent of Helmet core).
 */
export function securityHeadersMiddleware(req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-DNS-Prefetch-Control", "off");
  res.setHeader("Permissions-Policy", "geolocation=(), microphone=(), camera=()");
  res.setHeader("X-Powered-By", "NullCap-Privacy-Gateway");

  const proto = req.header("x-forwarded-proto") || req.protocol;
  if (proto === "https") {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
}

/**
 * Sliding-window per-IP rate limiter with automatic stale bucket pruning
 * and standard X-RateLimit-* + Retry-After headers.
 */
export function createRateLimiter(opts: RateLimiterOptions) {
  const buckets = new Map<string, BucketEntry>();
  let lastPrune = Date.now();

  const middleware = (req: Request, res: Response, next: NextFunction) => {
    if (opts.skip?.(req)) {
      next();
      return;
    }

    const now = Date.now();
    const cutoff = now - opts.windowMs;
    const ip = getClientIp(req);
    const key = `${opts.keyPrefix}:${ip}`;

    // Periodic pruning so memory stays bounded even under high IP cardinality
    if (now - lastPrune > Math.max(opts.windowMs, 60_000)) {
      for (const [k, entry] of buckets.entries()) {
        const active = entry.timestamps.filter((t) => t > cutoff);
        if (active.length === 0) buckets.delete(k);
        else entry.timestamps = active;
      }
      lastPrune = now;
    }

    const bucket = buckets.get(key) || { timestamps: [] };
    bucket.timestamps = bucket.timestamps.filter((t) => t > cutoff);

    const remaining = Math.max(0, opts.max - bucket.timestamps.length);
    const resetMs =
      bucket.timestamps.length > 0 ? bucket.timestamps[0] + opts.windowMs : now + opts.windowMs;

    res.setHeader("X-RateLimit-Limit", String(opts.max));
    res.setHeader("X-RateLimit-Remaining", String(Math.max(0, remaining - 1)));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(resetMs / 1000)));

    if (bucket.timestamps.length >= opts.max) {
      const retryAfterSec = Math.max(1, Math.ceil((resetMs - now) / 1000));
      res.setHeader("Retry-After", String(retryAfterSec));
      res.status(429).json({
        error: opts.message || "Too many requests — please retry shortly.",
        rateLimited: true,
        retryAfterSeconds: retryAfterSec,
      });
      return;
    }

    bucket.timestamps.push(now);
    buckets.set(key, bucket);
    next();
  };

  return Object.assign(middleware, {
    resetAll: () => buckets.clear(),
  });
}

function timingSafeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * API-key guard for sensitive live sponsor-gas and owner-decrypt endpoints.
 * - Whenever `NULLCAP_ADMIN_API_KEY` is configured: strictly enforces constant-time
 *   `Authorization: Bearer <key>` or `X-NullCap-Api-Key: <key>`.
 * - In `production` (`NODE_ENV === "production"`): fails CLOSED (401) if unset.
 * - In non-production dev/test mode: open when unset for frictionless local testing.
 */
export function optionalAdminKeyGuard(req: Request, res: Response, next: NextFunction) {
  const configuredKey = (process.env.NULLCAP_ADMIN_API_KEY || "").trim();
  if (!configuredKey) {
    if (process.env.NODE_ENV === "production") {
      res.status(401).json({
        error:
          "Unauthorized — NULLCAP_ADMIN_API_KEY must be configured in production for live sponsor-gas or owner-decrypt endpoints.",
      });
      return;
    }
    next();
    return;
  }
  const bearer = (req.header("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  const headerKey = (req.header("x-nullcap-api-key") || "").trim();
  if (
    (bearer && timingSafeEqualString(bearer, configuredKey)) ||
    (headerKey && timingSafeEqualString(headerKey, configuredKey))
  ) {
    next();
    return;
  }
  res.status(401).json({
    error: "Unauthorized — valid NULLCAP_ADMIN_API_KEY required for live sponsor-gas execution.",
  });
}

/**
 * Global Express error handler — catches malformed JSON bodies (400) and unexpected exceptions (500)
 * without leaking internal stack traces in production.
 */
export function globalErrorHandler(err: any, _req: Request, res: Response, _next: NextFunction) {
  if (err?.type === "entity.parse.failed" || (err instanceof SyntaxError && "body" in err)) {
    res.status(400).json({ error: "Malformed JSON request body" });
    return;
  }
  const status = typeof err?.status === "number" && err.status >= 400 ? err.status : 500;
  const message =
    status < 500
      ? err?.message || "Bad request"
      : process.env.NODE_ENV === "production"
        ? "Internal NullCap gateway error"
        : err?.message || "Internal NullCap gateway error";
  res.status(status).json({ error: message });
}
