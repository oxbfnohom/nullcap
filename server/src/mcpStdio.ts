import * as readline from "node:readline";

/**
 * NullCap Real MCP Stdio Transport (Spec 2025-03-26)
 *
 * Compatible with Claude Desktop, Cursor, Windsurf, Hermes, and any standard MCP client.
 * Speaks strict newline-delimited JSON-RPC 2.0 on stdin/stdout (diagnostics on stderr only)
 * and forwards requests to the live NullCap HTTP MCP endpoint (NULLCAP_MCP_URL).
 */
const TARGET_MCP_URL =
  process.env.NULLCAP_MCP_URL ||
  (process.env.NULLCAP_SERVER_URL
    ? `${process.env.NULLCAP_SERVER_URL.replace(/\/$/, "")}/mcp`
    : "http://127.0.0.1:4020/mcp");
let sessionId: string | null = null;

function writeJson(obj: unknown): void {
  process.stdout.write(`${JSON.stringify(obj)}\n`);
}

async function handleLine(rawLine: string): Promise<void> {
  const line = rawLine.trim();
  if (!line) return;

  let msg: any;
  try {
    msg = JSON.parse(line);
  } catch {
    writeJson({
      jsonrpc: "2.0",
      id: null,
      error: { code: -32700, message: "Parse error: invalid JSON" },
    });
    return;
  }

  const isNotification = msg.id === undefined || msg.id === null;

  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    };
    if (sessionId) {
      headers["Mcp-Session-Id"] = sessionId;
    }

    const res = await fetch(TARGET_MCP_URL, {
      method: "POST",
      headers,
      body: JSON.stringify(msg),
    });

    const returnedSession = res.headers.get("mcp-session-id");
    if (returnedSession) {
      sessionId = returnedSession;
    }

    if (res.status === 204 || isNotification) {
      return;
    }

    const data = await res.json();
    writeJson(data);
  } catch (err: any) {
    if (isNotification) return;
    writeJson({
      jsonrpc: "2.0",
      id: msg.id,
      error: {
        code: -32000,
        message: `NullCap MCP server unreachable at ${TARGET_MCP_URL}: ${err?.message || err}. Start it with 'npm run server:dev'.`,
      },
    });
  }
}

const rl = readline.createInterface({
  input: process.stdin,
  crlfDelay: Infinity,
});

const queue: Promise<void>[] = [];
rl.on("line", (line) => {
  const prev = queue[queue.length - 1] || Promise.resolve();
  const next = prev.then(() => handleLine(line));
  queue.push(next);
});

rl.on("close", () => {
  const last = queue[queue.length - 1] || Promise.resolve();
  last.finally(() => process.exit(0));
});
