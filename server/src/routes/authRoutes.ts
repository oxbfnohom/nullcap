import { Express, Request, Response } from "express";
import type { SiweAuthService } from "../siweAuth";

function resolveAllowedSiweOrigins(req: Request): Set<string> {
  const host = req.header("host") || "localhost:4020";
  const proto = req.header("x-forwarded-proto") || req.protocol || "http";
  const set = new Set<string>([
    `${proto}://${host}`.toLowerCase(),
    "https://nullcap-livid.vercel.app",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:4020",
    "http://127.0.0.1:4020",
  ]);
  const publicUrl = (process.env.NULLCAP_PUBLIC_URL || "").trim();
  const webOrigins = (process.env.WEB_ORIGIN || process.env.CORS_ORIGINS || "").split(",");
  for (const raw of [publicUrl, ...webOrigins]) {
    const trimmed = raw.trim().replace(/\/$/, "");
    if (trimmed) {
      try {
        set.add(new URL(trimmed).origin.toLowerCase());
      } catch {
        // ignore invalid env entry
      }
    }
  }
  return set;
}

export function mountAuthRoutes(app: Express, siweAuth: SiweAuthService) {
  app.post("/api/auth/siwe/nonce", (req: Request, res: Response) => {
    try {
      const address = String(req.body?.address || "").trim();
      const chainId = req.body?.chainId !== undefined ? Number(req.body.chainId) : 97;
      const host = req.header("host") || "localhost:4020";
      const proto = req.header("x-forwarded-proto") || req.protocol || "http";
      const defaultUri = `${proto}://${host}`;
      const allowedOrigins = resolveAllowedSiweOrigins(req);
      let uri = defaultUri;
      if (req.body?.uri) {
        try {
          const parsed = new URL(String(req.body.uri));
          if (!allowedOrigins.has(parsed.origin.toLowerCase())) {
            res.status(400).json({ error: `SIWE URI origin not allowed: ${parsed.origin}` });
            return;
          }
          uri = parsed.origin;
        } catch {
          res.status(400).json({ error: "Invalid SIWE URI format" });
          return;
        }
      }
      const allowedHosts = new Set(Array.from(allowedOrigins).map((o) => new URL(o).hostname.toLowerCase()));
      let domain = host.split(":")[0];
      if (req.body?.domain) {
        const candidateDomain = String(req.body.domain).trim().toLowerCase();
        if (!allowedHosts.has(candidateDomain)) {
          res.status(400).json({ error: `SIWE domain not allowed: ${candidateDomain}` });
          return;
        }
        domain = candidateDomain;
      }
      const challenge = siweAuth.issueChallenge({ address, chainId, domain, uri });
      res.json({ ok: true, ...challenge });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to generate SIWE challenge" });
    }
  });

  app.post("/api/auth/siwe/verify", (req: Request, res: Response) => {
    try {
      const message = String(req.body?.message || "");
      const signature = String(req.body?.signature || "");
      const { token, session } = siweAuth.verifyAndCreateSession({ message, signature });
      const isHttps = (req.header("x-forwarded-proto") || req.protocol) === "https";
      res.setHeader(
        "Set-Cookie",
        `nullcap_siwe=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${24 * 3600}${isHttps ? "; Secure" : ""}`
      );
      res.json({ ok: true, token, session });
    } catch (err: any) {
      res.status(401).json({ error: err?.message || "SIWE verification failed" });
    }
  });

  app.get("/api/auth/siwe/me", (req: Request, res: Response) => {
    const token = siweAuth.extractTokenFromRequest(req);
    if (!token) {
      res.status(401).json({ authenticated: false, error: "No active SIWE session" });
      return;
    }
    const session = siweAuth.verifyToken(token);
    if (!session) {
      res.status(401).json({ authenticated: false, error: "Invalid, expired, or revoked SIWE session" });
      return;
    }
    res.json({ authenticated: true, session });
  });

  app.post("/api/auth/siwe/logout", (req: Request, res: Response) => {
    const token = siweAuth.extractTokenFromRequest(req);
    const revoked = token ? siweAuth.revokeToken(token) : false;
    res.setHeader("Set-Cookie", "nullcap_siwe=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0");
    res.json({ ok: true, revoked });
  });
}
