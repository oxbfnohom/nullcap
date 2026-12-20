import crypto from "node:crypto";
import { Request, Response } from "express";

export type NullCapEventType =
  | "connected"
  | "x402_settled"
  | "x402_blocked"
  | "eip7702_blocked"
  | "rpc_drainer_blocked"
  | "rpc_proxied"
  | "guard_blocked"
  | "guard_allowed"
  | "payroll_settled"
  | "auction_updated"
  | "invoice_created"
  | "invoice_paid"
  | "chain97_live_tx"
  | "nym_status"
  | "mcp_tool_called"
  | "vault_updated";

export interface NullCapEvent {
  id: string;
  seq: number;
  type: NullCapEventType;
  severity: "info" | "success" | "warning" | "critical";
  title: string;
  detail: string;
  timestamp: string;
  data?: Record<string, unknown>;
}

interface SseClient {
  id: string;
  res: Response;
  heartbeat: NodeJS.Timeout;
}

export class NullCapEventBus {
  private clients = new Map<string, SseClient>();
  private recent: NullCapEvent[] = [];
  private seq = 0;

  public get clientCount(): number {
    return this.clients.size;
  }

  public getRecentEvents(limit = 30): NullCapEvent[] {
    return this.recent.slice(0, Math.max(1, Math.min(limit, 50)));
  }

  public emit(params: Omit<NullCapEvent, "id" | "seq" | "timestamp">): NullCapEvent {
    this.seq += 1;
    const evt: NullCapEvent = {
      id: `evt-${Date.now().toString(36)}-${this.seq}`,
      seq: this.seq,
      timestamp: new Date().toISOString(),
      ...params,
    };

    this.recent.unshift(evt);
    if (this.recent.length > 50) this.recent.length = 50;

    const frame = this.formatSseFrame(evt);
    for (const [id, client] of this.clients.entries()) {
      try {
        client.res.write(frame);
      } catch {
        this.removeClient(id);
      }
    }

    // Optional signed webhook dispatch for security-critical alerts (non-blocking)
    if (evt.severity === "critical" || evt.severity === "warning") {
      void this.dispatchSecurityWebhook(evt);
    }

    return evt;
  }

  public formatSseFrame(evt: NullCapEvent): string {
    return `id: ${evt.seq}\nevent: nullcap\ndata: ${JSON.stringify(evt)}\n\n`;
  }

  private static readonly MAX_SSE_CLIENTS = 100;

  public attachSseClient(req: Request, res: Response): void {
    if (this.clients.size >= NullCapEventBus.MAX_SSE_CLIENTS) {
      res.status(503).json({ error: "SSE live stream at capacity — please retry shortly." });
      return;
    }
    const clientId = `sse-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    res.setHeader("Content-Type", "text/event-stream; charset=utf-8");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    if (typeof (res as any).flushHeaders === "function") {
      (res as any).flushHeaders();
    }

    const hello: NullCapEvent = {
      id: `evt-hello-${clientId}`,
      seq: this.seq,
      type: "connected",
      severity: "info",
      title: "NullCap Live Stream Connected",
      detail: `Subscribed to real-time SSE telemetry (${this.recent.length} recent events buffered).`,
      timestamp: new Date().toISOString(),
      data: {
        recentCount: this.recent.length,
        recent: this.recent.slice(0, 10),
      },
    };
    res.write(this.formatSseFrame(hello));

    const heartbeat = setInterval(() => {
      try {
        res.write(`: heartbeat ${Date.now()}\n\n`);
      } catch {
        this.removeClient(clientId);
      }
    }, 25_000);
    if (typeof heartbeat.unref === "function") heartbeat.unref();

    this.clients.set(clientId, { id: clientId, res, heartbeat });
    req.on("close", () => this.removeClient(clientId));
  }

  public closeAll(): void {
    for (const id of Array.from(this.clients.keys())) {
      this.removeClient(id);
    }
  }

  private removeClient(clientId: string): void {
    const client = this.clients.get(clientId);
    if (!client) return;
    clearInterval(client.heartbeat);
    this.clients.delete(clientId);
    try {
      client.res.end();
    } catch {
      // ignore
    }
  }

  private async dispatchSecurityWebhook(evt: NullCapEvent): Promise<void> {
    const url = (process.env.NULLCAP_ALERT_WEBHOOK_URL || "").trim();
    if (!url || !/^https?:\/\//i.test(url)) return;

    const payload = JSON.stringify({
      source: "nullcap-privacy-firewall",
      event: evt,
    });
    const secret = (process.env.NULLCAP_WEBHOOK_SECRET || "nullcap-webhook").trim();
    const signature = crypto.createHmac("sha256", secret).update(payload).digest("hex");

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    try {
      await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-NullCap-Signature": `sha256=${signature}`,
          "X-NullCap-Event": evt.type,
        },
        body: payload,
        signal: controller.signal,
      });
    } catch {
      // Non-blocking best-effort alert dispatch — never break core request flow
    } finally {
      clearTimeout(timer);
    }
  }
}

export const eventBus = new NullCapEventBus();
