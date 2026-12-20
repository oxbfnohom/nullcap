import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import type { NullCapVaultEngine } from "./vaultEngine";
import type { ConfidentialFinanceStore } from "./confidentialFinance";

interface PersistedSnapshotV1 {
  version: 1;
  encryptedKeysAtRest?: boolean;
  savedAt: string;
  vault: {
    ownerAddress: string;
    merchantAddress: string;
    ownerPublicUsdt: bigint;
    ownerBalance: bigint;
    ownerBalanceHandle: string;
    merchantBalance: bigint;
    merchantBalanceHandle: string;
    cards: NullCapVaultEngine["cards"];
    activeCardId: string;
    usedNonces: string[];
    receipts: NullCapVaultEngine["receipts"];
    observerLogs: NullCapVaultEngine["observerLogs"];
    blocked7702Total: number;
  };
  finance: {
    payrollHistory: ConfidentialFinanceStore["payrollHistory"];
    auctions: ConfidentialFinanceStore["auctions"];
    invoices: ConfidentialFinanceStore["invoices"];
  };
}

export interface SecurityAuditLogRecord {
  id: string;
  timestamp: string;
  category: string;
  severity: "info" | "success" | "warning" | "critical";
  endpoint: string;
  verdict: string;
  vectors: string[];
  targetAddress?: string | null;
  txHash?: string | null;
}

export interface SiweSessionRecord {
  sessionId: string;
  address: string;
  chainId: number;
  issuedAt: number;
  expiresAt: number;
  revoked: boolean;
}

const ENC_PREFIX = "enc:v1:";

function jsonReplacer(_key: string, value: unknown): unknown {
  if (typeof value === "bigint") {
    return { __nullcapBigInt: value.toString() };
  }
  return value;
}

function jsonReviver(_key: string, value: unknown): unknown {
  if (
    value &&
    typeof value === "object" &&
    "__nullcapBigInt" in (value as Record<string, unknown>) &&
    typeof (value as Record<string, unknown>).__nullcapBigInt === "string"
  ) {
    return BigInt((value as Record<string, string>).__nullcapBigInt);
  }
  return value;
}

function encryptSecret(plaintext: string, key: Buffer): string {
  if (!plaintext || plaintext.startsWith(ENC_PREFIX)) return plaintext;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

function decryptSecret(value: string, key: Buffer): string {
  if (!value || !value.startsWith(ENC_PREFIX)) return value;
  const parts = value.slice(ENC_PREFIX.length).split(":");
  if (parts.length !== 3) {
    throw new Error("Corrupted encrypted secret envelope");
  }
  const [ivHex, tagHex, ctHex] = parts;
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ctHex, "hex")),
    decipher.final(),
  ]);
  return decrypted.toString("utf8");
}

function loadNodeSqlite(): { DatabaseSync: any } | null {
  try {
    // Load built-in Node 22.5+ / Node 24 SQLite engine cleanly without native node-gyp
    return require("node:sqlite");
  } catch {
    return null;
  }
}

/**
 * Production ACID SQLite WAL Persistence Engine (node:sqlite) + AES-256-GCM Key Encryption at Rest.
 * Includes normalized indexed tables for:
 *  - kv_snapshots: atomic BigInt-preserving vault & confidential finance state
 *  - security_audit_logs: queryable threat & firewall telemetry log
 *  - siwe_sessions: persisted EIP-4361 Sign-In With Ethereum wallet sessions
 * Gracefully migrates legacy nullcap-state.json and falls back cleanly if node:sqlite is unavailable.
 */
export class NullCapPersistence {
  public readonly dataDir: string;
  public readonly dbPath: string;
  public readonly filePath: string; // legacy JSON fallback path
  public readonly keyFilePath: string;
  public readonly engine: "sqlite-wal" | "atomic-json";

  private db: any = null;
  private timer: NodeJS.Timeout | null = null;
  private vaultRef: NullCapVaultEngine | null = null;
  private financeRef: ConfidentialFinanceStore | null = null;
  private cachedKey: Buffer | null = null;
  private fallbackAuditLogs: SecurityAuditLogRecord[] = [];
  private fallbackSessions = new Map<string, SiweSessionRecord>();
  private restoreFailed = false;

  public lastSavedAt: string | null = null;
  public restoredOnBoot = false;
  public saveCount = 0;

  constructor(dataDir?: string) {
    this.dataDir =
      dataDir ||
      process.env.NULLCAP_DATA_DIR ||
      path.resolve(__dirname, "..", "data");
    this.dbPath = path.join(this.dataDir, "nullcap.db");
    this.filePath = path.join(this.dataDir, "nullcap-state.json");
    this.keyFilePath = path.join(this.dataDir, ".vault-key");

    const sqliteMod = loadNodeSqlite();
    if (sqliteMod?.DatabaseSync) {
      fs.mkdirSync(this.dataDir, { recursive: true });
      this.db = new sqliteMod.DatabaseSync(this.dbPath);
      this.db.exec(`
        PRAGMA journal_mode = WAL;
        PRAGMA synchronous = NORMAL;
        PRAGMA foreign_keys = ON;

        CREATE TABLE IF NOT EXISTS kv_snapshots (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS security_audit_logs (
          id TEXT PRIMARY KEY,
          timestamp TEXT NOT NULL,
          category TEXT NOT NULL,
          severity TEXT NOT NULL,
          endpoint TEXT NOT NULL,
          verdict TEXT NOT NULL,
          vectors TEXT NOT NULL,
          target_address TEXT,
          tx_hash TEXT
        );
        CREATE INDEX IF NOT EXISTS idx_audit_ts ON security_audit_logs(timestamp DESC);
        CREATE INDEX IF NOT EXISTS idx_audit_sev ON security_audit_logs(severity);

        CREATE TABLE IF NOT EXISTS siwe_sessions (
          session_id TEXT PRIMARY KEY,
          address TEXT NOT NULL,
          chain_id INTEGER NOT NULL,
          issued_at INTEGER NOT NULL,
          expires_at INTEGER NOT NULL,
          revoked INTEGER NOT NULL DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_siwe_addr ON siwe_sessions(address);
      `);
      this.engine = "sqlite-wal";
    } else {
      this.engine = "atomic-json";
    }
  }

  public getOrCreateKey(): Buffer {
    if (this.cachedKey) return this.cachedKey;
    const envSecret = (process.env.NULLCAP_STORAGE_KEY || "").trim();
    if (envSecret) {
      this.cachedKey = crypto.createHash("sha256").update(envSecret).digest();
      return this.cachedKey;
    }
    fs.mkdirSync(this.dataDir, { recursive: true });
    if (fs.existsSync(this.keyFilePath)) {
      const hex = fs.readFileSync(this.keyFilePath, "utf8").trim();
      if (/^[0-9a-f]{64}$/i.test(hex)) {
        this.cachedKey = Buffer.from(hex, "hex");
        return this.cachedKey;
      }
    }
    const fresh = crypto.randomBytes(32);
    fs.writeFileSync(this.keyFilePath, fresh.toString("hex"), { encoding: "utf8", mode: 0o600 });
    this.cachedKey = fresh;
    return this.cachedKey;
  }

  public bind(vault: NullCapVaultEngine, finance: ConfidentialFinanceStore): boolean {
    this.vaultRef = vault;
    this.financeRef = finance;
    return this.restore(vault, finance);
  }

  private readRawSnapshotString(): string | null {
    if (this.db) {
      const row = this.db
        .prepare("SELECT value FROM kv_snapshots WHERE key = ?")
        .get("nullcap_state_v1") as { value?: string } | undefined;
      if (row?.value) return row.value;
    }
    // Seamless one-time migration from legacy nullcap-state.json
    if (fs.existsSync(this.filePath)) {
      const raw = fs.readFileSync(this.filePath, "utf8");
      if (raw.trim()) return raw;
    }
    return null;
  }

  public restore(vault: NullCapVaultEngine, finance: ConfidentialFinanceStore): boolean {
    try {
      const raw = this.readRawSnapshotString();
      if (!raw) return false;
      const parsed = JSON.parse(raw, jsonReviver) as PersistedSnapshotV1;
      if (!parsed || parsed.version !== 1 || !parsed.vault || !parsed.finance) {
        this.restoreFailed = true;
        console.error(
          `[NullCap Persistence] ERROR: Invalid snapshot schema or version in ${this.dataDir}. Refusing to overwrite until manually resolved.`
        );
        return false;
      }

      const key = this.getOrCreateKey();

      if (parsed.vault.ownerAddress) vault.ownerAddress = parsed.vault.ownerAddress;
      if (parsed.vault.merchantAddress) vault.merchantAddress = parsed.vault.merchantAddress;
      if (typeof parsed.vault.ownerPublicUsdt === "bigint") {
        vault.ownerPublicUsdt = parsed.vault.ownerPublicUsdt;
      }
      if (typeof parsed.vault.ownerBalance === "bigint") {
        vault.ownerBalance = parsed.vault.ownerBalance;
      }
      if (parsed.vault.ownerBalanceHandle) {
        vault.ownerBalanceHandle = parsed.vault.ownerBalanceHandle;
      }
      if (typeof parsed.vault.merchantBalance === "bigint") {
        vault.merchantBalance = parsed.vault.merchantBalance;
      }
      if (parsed.vault.merchantBalanceHandle) {
        vault.merchantBalanceHandle = parsed.vault.merchantBalanceHandle;
      }
      if (Array.isArray(parsed.vault.cards) && parsed.vault.cards.length > 0) {
        vault.cards = parsed.vault.cards.map((c) => ({
          ...c,
          agentPrivateKey: decryptSecret(c.agentPrivateKey, key),
          windowLimit: typeof c.windowLimit === "bigint" ? c.windowLimit : c.budgetCap,
          windowDurationSec: c.windowDurationSec || 3600,
          windowSpent: typeof c.windowSpent === "bigint" ? c.windowSpent : 0n,
          windowStart: c.windowStart || Math.floor(Date.now() / 1000),
        }));
        vault.activeCardId = parsed.vault.activeCardId || vault.cards[0].cardId;
      }
      if (Array.isArray(parsed.vault.usedNonces)) {
        vault.usedNonces = new Set(parsed.vault.usedNonces);
      }
      if (Array.isArray(parsed.vault.receipts)) {
        vault.receipts = parsed.vault.receipts.slice(0, 100);
      }
      if (Array.isArray(parsed.vault.observerLogs)) {
        vault.observerLogs = parsed.vault.observerLogs.slice(0, 100);
      }
      if (typeof parsed.vault.blocked7702Total === "number") {
        vault.blocked7702Total = parsed.vault.blocked7702Total;
      }

      if (Array.isArray(parsed.finance.payrollHistory)) {
        finance.payrollHistory = parsed.finance.payrollHistory.slice(0, 50);
      }
      if (Array.isArray(parsed.finance.auctions) && parsed.finance.auctions.length > 0) {
        finance.auctions = parsed.finance.auctions.slice(0, 30);
      }
      if (Array.isArray(parsed.finance.invoices) && parsed.finance.invoices.length > 0) {
        finance.invoices = parsed.finance.invoices.slice(0, 100);
      }

      this.lastSavedAt = parsed.savedAt || null;
      this.restoredOnBoot = true;
      this.restoreFailed = false;
      return true;
    } catch (err: any) {
      this.restoreFailed = true;
      console.error(
        `[NullCap Persistence] ERROR: Failed to restore persisted state (${err?.message || err}). Creating backup check & refusing to overwrite existing snapshot.`
      );
      try {
        if (fs.existsSync(this.filePath)) {
          const backupPath = `${this.filePath}.corrupt-${Date.now()}`;
          fs.copyFileSync(this.filePath, backupPath);
        }
      } catch {
        // ignore backup error
      }
      return false;
    }
  }

  public scheduleSave(delayMs = 300): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flushNow();
    }, delayMs);
    if (typeof this.timer.unref === "function") this.timer.unref();
  }

  public flushNow(): boolean {
    if (!this.vaultRef || !this.financeRef) return false;
    if (this.restoreFailed) {
      console.error(
        "[NullCap Persistence] SKIPPED save: previous restore failed — refusing to overwrite potentially recoverable snapshot."
      );
      return false;
    }
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    try {
      fs.mkdirSync(this.dataDir, { recursive: true });
      const key = this.getOrCreateKey();
      const now = new Date().toISOString();

      // AES-256-GCM encryption-at-rest for every ephemeral agent key
      const encryptedCards = this.vaultRef.cards.map((c) => ({
        ...c,
        agentPrivateKey: encryptSecret(c.agentPrivateKey, key),
      }));

      const snapshot: PersistedSnapshotV1 = {
        version: 1,
        encryptedKeysAtRest: true,
        savedAt: now,
        vault: {
          ownerAddress: this.vaultRef.ownerAddress,
          merchantAddress: this.vaultRef.merchantAddress,
          ownerPublicUsdt: this.vaultRef.ownerPublicUsdt,
          ownerBalance: this.vaultRef.ownerBalance,
          ownerBalanceHandle: this.vaultRef.ownerBalanceHandle,
          merchantBalance: this.vaultRef.merchantBalance,
          merchantBalanceHandle: this.vaultRef.merchantBalanceHandle,
          cards: encryptedCards,
          activeCardId: this.vaultRef.activeCardId,
          usedNonces: Array.from(this.vaultRef.usedNonces).slice(-500),
          receipts: this.vaultRef.receipts.slice(0, 100),
          observerLogs: this.vaultRef.observerLogs.slice(0, 100),
          blocked7702Total: this.vaultRef.blocked7702Total,
        },
        finance: {
          payrollHistory: this.financeRef.payrollHistory.slice(0, 50),
          auctions: this.financeRef.auctions.slice(0, 30),
          invoices: this.financeRef.invoices.slice(0, 100),
        },
      };

      const serialized = JSON.stringify(snapshot, jsonReplacer);

      if (this.db) {
        this.db
          .prepare(
            `INSERT INTO kv_snapshots (key, value, updated_at) VALUES (?, ?, ?)
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
          )
          .run("nullcap_state_v1", serialized, now);
      } else {
        const tmpPath = `${this.filePath}.tmp.${process.pid}.${Date.now()}`;
        fs.writeFileSync(tmpPath, serialized, { encoding: "utf8", mode: 0o600 });
        fs.renameSync(tmpPath, this.filePath);
      }

      this.lastSavedAt = now;
      this.saveCount += 1;
      return true;
    } catch {
      return false;
    }
  }

  // --- SQL-Indexed Security Audit Log API ---
  public insertAuditLog(rec: Omit<SecurityAuditLogRecord, "id" | "timestamp">): SecurityAuditLogRecord {
    const entry: SecurityAuditLogRecord = {
      id: `aud-${Date.now().toString(36)}-${crypto.randomBytes(3).toString("hex")}`,
      timestamp: new Date().toISOString(),
      ...rec,
    };
    if (this.db) {
      try {
        this.db
          .prepare(
            `INSERT INTO security_audit_logs (id, timestamp, category, severity, endpoint, verdict, vectors, target_address, tx_hash)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
          )
          .run(
            entry.id,
            entry.timestamp,
            entry.category,
            entry.severity,
            entry.endpoint,
            entry.verdict,
            JSON.stringify(entry.vectors || []),
            entry.targetAddress ?? null,
            entry.txHash ?? null
          );
      } catch {
        // non-fatal
      }
    } else {
      this.fallbackAuditLogs.unshift(entry);
      if (this.fallbackAuditLogs.length > 200) this.fallbackAuditLogs.length = 200;
    }
    return entry;
  }

  public queryAuditLogs(filter?: {
    severity?: string;
    category?: string;
    limit?: number;
  }): SecurityAuditLogRecord[] {
    const limit = Math.max(1, Math.min(Number(filter?.limit || 50), 200));
    if (this.db) {
      const clauses: string[] = [];
      const args: unknown[] = [];
      if (filter?.severity) {
        clauses.push("severity = ?");
        args.push(filter.severity);
      }
      if (filter?.category) {
        clauses.push("category = ?");
        args.push(filter.category);
      }
      const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
      args.push(limit);
      const rows = this.db
        .prepare(
          `SELECT id, timestamp, category, severity, endpoint, verdict, vectors, target_address, tx_hash
           FROM security_audit_logs ${where} ORDER BY timestamp DESC LIMIT ?`
        )
        .all(...args) as any[];
      return rows.map((r) => ({
        id: String(r.id),
        timestamp: String(r.timestamp),
        category: String(r.category),
        severity: r.severity,
        endpoint: String(r.endpoint),
        verdict: String(r.verdict),
        vectors: (() => {
          try {
            return JSON.parse(String(r.vectors || "[]"));
          } catch {
            return [];
          }
        })(),
        targetAddress: r.target_address ?? null,
        txHash: r.tx_hash ?? null,
      }));
    }
    return this.fallbackAuditLogs
      .filter((r) => (!filter?.severity || r.severity === filter.severity) && (!filter?.category || r.category === filter.category))
      .slice(0, limit);
  }

  public getAuditLogCount(): number {
    if (this.db) {
      const row = this.db.prepare("SELECT COUNT(*) as c FROM security_audit_logs").get() as { c?: number };
      return Number(row?.c || 0);
    }
    return this.fallbackAuditLogs.length;
  }

  // --- SQL-Persisted SIWE Sessions ---
  public saveSiweSession(session: SiweSessionRecord): void {
    if (this.db) {
      this.db
        .prepare(
          `INSERT INTO siwe_sessions (session_id, address, chain_id, issued_at, expires_at, revoked)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(session_id) DO UPDATE SET revoked = excluded.revoked, expires_at = excluded.expires_at`
        )
        .run(
          session.sessionId,
          session.address,
          session.chainId,
          session.issuedAt,
          session.expiresAt,
          session.revoked ? 1 : 0
        );
    } else {
      this.fallbackSessions.set(session.sessionId, session);
    }
  }

  public getSiweSession(sessionId: string): SiweSessionRecord | null {
    if (this.db) {
      const row = this.db
        .prepare(
          "SELECT session_id, address, chain_id, issued_at, expires_at, revoked FROM siwe_sessions WHERE session_id = ?"
        )
        .get(sessionId) as any;
      if (!row) return null;
      return {
        sessionId: String(row.session_id),
        address: String(row.address),
        chainId: Number(row.chain_id),
        issuedAt: Number(row.issued_at),
        expiresAt: Number(row.expires_at),
        revoked: Boolean(row.revoked),
      };
    }
    return this.fallbackSessions.get(sessionId) || null;
  }

  public revokeSiweSession(sessionId: string): boolean {
    if (this.db) {
      const res = this.db
        .prepare("UPDATE siwe_sessions SET revoked = 1 WHERE session_id = ?")
        .run(sessionId);
      return Number(res?.changes || 0) > 0;
    }
    const existing = this.fallbackSessions.get(sessionId);
    if (!existing) return false;
    existing.revoked = true;
    return true;
  }

  public close(): void {
    this.flushNow();
    if (this.db) {
      try {
        this.db.close();
      } catch {
        // ignore
      }
      this.db = null;
    }
  }
}

export const persistence = new NullCapPersistence();
