import crypto from "node:crypto";
import { NextFunction, Request, Response } from "express";
import { ethers } from "ethers";
import type { NullCapPersistence, SiweSessionRecord } from "./persistence";

interface PendingNonce {
  nonce: string;
  address: string;
  chainId: number;
  domain: string;
  uri: string;
  issuedAt: string;
  expirationTime: string;
  expiresAtMs: number;
}

export interface AuthenticatedWallet {
  sessionId: string;
  address: string;
  chainId: number;
  issuedAt: number;
  expiresAt: number;
}

/**
 * Full EIP-4361 Sign-In With Ethereum (SIWE) Authentication Manager:
 *  - Single-use cryptographic nonces (5-minute TTL, consumed on verify -> zero replay)
 *  - Canonical EIP-4361 message generation & strict field validation
 *  - Cryptographic `ethers.verifyMessage` signer recovery
 *  - HMAC-SHA256 signed session tokens backed by SQLite `siwe_sessions` revocation table
 */
export class SiweAuthService {
  private pendingNonces = new Map<string, PendingNonce>();
  private readonly store: NullCapPersistence;
  private readonly sessionTtlSec: number;

  constructor(store: NullCapPersistence, sessionTtlSec = 24 * 3600) {
    this.store = store;
    this.sessionTtlSec = sessionTtlSec;
  }

  private getSigningSecret(): Buffer {
    const env = (process.env.NULLCAP_JWT_SECRET || "").trim();
    if (env) return crypto.createHash("sha256").update(env).digest();
    return crypto.createHash("sha256").update(this.store.getOrCreateKey()).update("siwe-v1").digest();
  }

  private pruneExpiredNonces(): void {
    const now = Date.now();
    for (const [k, v] of this.pendingNonces.entries()) {
      if (v.expiresAtMs < now) this.pendingNonces.delete(k);
    }
  }

  public issueChallenge(params: {
    address: string;
    chainId?: number;
    domain?: string;
    uri?: string;
  }): { nonce: string; message: string; expiresAt: string } {
    this.pruneExpiredNonces();
    if (!ethers.isAddress(params.address)) {
      throw new Error("Invalid EVM wallet address for SIWE challenge");
    }
    const address = ethers.getAddress(params.address);
    const chainId = Number(params.chainId || 97);
    const domain = (params.domain || "nullcap.local").trim();
    const uri = (params.uri || "http://localhost:5173").trim();
    const nonce = crypto.randomBytes(16).toString("hex");
    const now = Date.now();
    const issuedAt = new Date(now).toISOString();
    const expirationTime = new Date(now + 5 * 60_000).toISOString();

    const message = [
      `${domain} wants you to sign in with your Ethereum account:`,
      address,
      "",
      "Sign in to NullCap Confidential AI Vault & Anti-Drain Firewall. Zero gas, zero on-chain tx.",
      "",
      `URI: ${uri}`,
      "Version: 1",
      `Chain ID: ${chainId}`,
      `Nonce: ${nonce}`,
      `Issued At: ${issuedAt}`,
      `Expiration Time: ${expirationTime}`,
    ].join("\n");

    this.pendingNonces.set(nonce, {
      nonce,
      address,
      chainId,
      domain,
      uri,
      issuedAt,
      expirationTime,
      expiresAtMs: now + 5 * 60_000,
    });

    return { nonce, message, expiresAt: expirationTime };
  }

  public verifyAndCreateSession(params: {
    message: string;
    signature: string;
  }): { token: string; session: AuthenticatedWallet } {
    this.pruneExpiredNonces();
    const message = String(params.message || "");
    const signature = String(params.signature || "").trim();
    if (!message || !signature) {
      throw new Error("Both SIWE message and signature are required");
    }

    const nonceMatch = message.match(/^Nonce:\s*([a-f0-9]{16,64})$/im);
    if (!nonceMatch) {
      throw new Error("SIWE message missing valid Nonce field");
    }
    const nonce = nonceMatch[1];
    const pending = this.pendingNonces.get(nonce);
    if (!pending) {
      throw new Error("SIWE nonce is unknown, expired, or already consumed");
    }

    // Consume nonce immediately (strict single-use anti-replay)
    this.pendingNonces.delete(nonce);

    if (Date.now() > pending.expiresAtMs) {
      throw new Error("SIWE challenge expired — request a fresh nonce");
    }

    // Strict EIP-4361 field parsing & exact matching against server-issued challenge
    const lines = message.replace(/\r\n/g, "\n").split("\n");
    const headerSuffix = " wants you to sign in with your Ethereum account:";
    const msgDomain = lines[0]?.endsWith(headerSuffix)
      ? lines[0].slice(0, -headerSuffix.length).trim()
      : "";
    const msgAddress = (lines[1] || "").trim();
    const field = (label: string): string => {
      const prefix = `${label}:`;
      const found = lines.find((l) => l.startsWith(prefix));
      return found ? found.slice(prefix.length).trim() : "";
    };
    const msgUri = field("URI");
    const msgVersion = field("Version");
    const msgChainId = Number(field("Chain ID"));
    const msgIssuedAt = field("Issued At");
    const msgExpiration = field("Expiration Time");

    if (msgDomain !== pending.domain) {
      throw new Error(`SIWE domain mismatch: got "${msgDomain}", expected "${pending.domain}"`);
    }
    if (msgAddress.toLowerCase() !== pending.address.toLowerCase()) {
      throw new Error("SIWE message address does not match issued challenge");
    }
    if (msgUri !== pending.uri) {
      throw new Error(`SIWE URI mismatch: got "${msgUri}", expected "${pending.uri}"`);
    }
    if (msgVersion !== "1") {
      throw new Error(`SIWE unsupported version: expected "1", got "${msgVersion}"`);
    }
    if (msgChainId !== pending.chainId) {
      throw new Error(`SIWE chainId mismatch: got ${msgChainId}, expected ${pending.chainId}`);
    }
    if (msgIssuedAt !== pending.issuedAt || msgExpiration !== pending.expirationTime) {
      throw new Error("SIWE timestamp fields do not match issued challenge");
    }

    let recovered: string;
    try {
      recovered = ethers.getAddress(ethers.verifyMessage(message, signature));
    } catch {
      throw new Error("Invalid SIWE cryptographic signature");
    }

    if (recovered.toLowerCase() !== pending.address.toLowerCase()) {
      throw new Error(`SIWE signer mismatch: recovered ${recovered}, expected ${pending.address}`);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const session: SiweSessionRecord = {
      sessionId: `siwe-${crypto.randomBytes(12).toString("hex")}`,
      address: recovered,
      chainId: pending.chainId,
      issuedAt: nowSec,
      expiresAt: nowSec + this.sessionTtlSec,
      revoked: false,
    };

    this.store.saveSiweSession(session);
    const token = this.signToken(session);

    return {
      token,
      session: {
        sessionId: session.sessionId,
        address: session.address,
        chainId: session.chainId,
        issuedAt: session.issuedAt,
        expiresAt: session.expiresAt,
      },
    };
  }

  private signToken(session: SiweSessionRecord): string {
    const payload = Buffer.from(
      JSON.stringify({
        sid: session.sessionId,
        sub: session.address,
        cid: session.chainId,
        iat: session.issuedAt,
        exp: session.expiresAt,
      }),
      "utf8"
    ).toString("base64url");
    const sig = crypto
      .createHmac("sha256", this.getSigningSecret())
      .update(payload)
      .digest("base64url");
    return `nc_siwe.${payload}.${sig}`;
  }

  public verifyToken(token: string): AuthenticatedWallet | null {
    try {
      const trimmed = String(token || "").trim();
      if (!trimmed.startsWith("nc_siwe.")) return null;
      const parts = trimmed.split(".");
      if (parts.length !== 3) return null;
      const [, payloadB64, providedSig] = parts;

      const expectedSig = crypto
        .createHmac("sha256", this.getSigningSecret())
        .update(payloadB64)
        .digest("base64url");

      const a = Buffer.from(providedSig, "utf8");
      const b = Buffer.from(expectedSig, "utf8");
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

      const parsed = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
        sid: string;
        sub: string;
        cid: number;
        iat: number;
        exp: number;
      };
      const nowSec = Math.floor(Date.now() / 1000);
      if (!parsed.sid || parsed.exp <= nowSec) return null;

      const dbSession = this.store.getSiweSession(parsed.sid);
      if (!dbSession || dbSession.revoked || dbSession.expiresAt <= nowSec) return null;

      return {
        sessionId: dbSession.sessionId,
        address: dbSession.address,
        chainId: dbSession.chainId,
        issuedAt: dbSession.issuedAt,
        expiresAt: dbSession.expiresAt,
      };
    } catch {
      return null;
    }
  }

  public revokeToken(token: string): boolean {
    const verified = this.verifyToken(token);
    if (!verified) return false;
    return this.store.revokeSiweSession(verified.sessionId);
  }

  public extractTokenFromRequest(req: Request): string | null {
    const auth = (req.header("authorization") || "").trim();
    if (/^Bearer\s+nc_siwe\./i.test(auth)) {
      return auth.replace(/^Bearer\s+/i, "").trim();
    }
    const cookieHeader = req.header("cookie") || "";
    const match = cookieHeader.match(/(?:^|;\s*)nullcap_siwe=([^;]+)/);
    if (match) return decodeURIComponent(match[1]);
    return null;
  }

  public optionalMiddleware = (req: Request, _res: Response, next: NextFunction) => {
    const token = this.extractTokenFromRequest(req);
    if (token) {
      const user = this.verifyToken(token);
      if (user) (req as any).siweUser = user;
    }
    next();
  };
}
