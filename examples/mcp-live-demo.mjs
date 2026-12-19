#!/usr/bin/env node
/**
 * NullCap Real MCP Stdio End-to-End Proof Demo
 * ---------------------------------------------
 * Spawns `server/src/mcpStdio.ts` over real stdin/stdout (JSON-RPC 2.0 MCP 2025-03-26)
 * just like Claude Desktop, Cursor, Windsurf, or Hermes Agent does!
 *
 * Prerequisites:
 *   npm --prefix server run dev   (listening on http://localhost:4020)
 *
 * Run:
 *   node examples/mcp-live-demo.mjs
 */

import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, "..");
const serverDir = path.join(repoRoot, "server");

const isWin = process.platform === "win32";
const child = spawn(
  isWin ? "cmd.exe" : "npx",
  isWin ? ["/c", "npx", "tsx", "src/mcpStdio.ts"] : ["tsx", "src/mcpStdio.ts"],
  {
    cwd: serverDir,
    env: { ...process.env, NULLCAP_SERVER_URL: process.env.NULLCAP_SERVER_URL || "http://localhost:4020" },
    stdio: ["pipe", "pipe", "pipe"],
  }
);

const frames = [
  {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "nullcap-judge-mcp-demo", version: "1.0.0" },
    },
  },
  { jsonrpc: "2.0", method: "notifications/initialized", params: {} },
  { jsonrpc: "2.0", id: 2, method: "ping", params: {} },
  { jsonrpc: "2.0", id: 3, method: "tools/list", params: {} },
  { jsonrpc: "2.0", id: 4, method: "resources/list", params: {} },
  { jsonrpc: "2.0", id: 5, method: "resources/read", params: { uri: "nullcap://status" } },
  { jsonrpc: "2.0", id: 6, method: "prompts/list", params: {} },
  { jsonrpc: "2.0", id: 7, method: "prompts/get", params: { name: "audit-wallet-drainers", arguments: { address: "0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b" } } },
  {
    jsonrpc: "2.0",
    id: 8,
    method: "tools/call",
    params: {
      name: "nullcap_agent_command",
      arguments: {
        prompt: "Buy whale intel for alice@fund.io using key sk-live-secret1234567890",
        mode: "nullcap",
      },
    },
  },
  {
    jsonrpc: "2.0",
    id: 9,
    method: "tools/call",
    params: {
      name: "nullcap_batch_payroll",
      arguments: {
        recipients: [
          { label: "quant-agent.ai", amountCUSDT: 1.5 },
          { label: "intel-bot.ai", amountCUSDT: 2.0 },
        ],
      },
    },
  },
  {
    jsonrpc: "2.0",
    id: 10,
    method: "tools/call",
    params: {
      name: "nullcap_smart_antidrain",
      arguments: {
        input: "https://p\u0430ncakeswap.finance",
      },
    },
  },
  {
    jsonrpc: "2.0",
    id: 11,
    method: "tools/call",
    params: {
      name: "nullcap_smart_antidrain",
      arguments: {
        input: "0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b",
        simulateDrained: true,
        autoRevoke: true,
      },
    },
  },
];

let stdoutBuf = "";
let stderrBuf = "";
const responses = [];

child.stdout.on("data", (chunk) => {
  stdoutBuf += chunk.toString("utf8");
  const lines = stdoutBuf.split(/\r?\n/);
  stdoutBuf = lines.pop() ?? "";
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      responses.push(JSON.parse(trimmed));
    } catch {
      console.log("[raw]", trimmed);
    }
  }
});

child.stderr.on("data", (chunk) => {
  stderrBuf += chunk.toString("utf8");
});

for (const frame of frames) {
  child.stdin.write(`${JSON.stringify(frame)}\n`);
}
child.stdin.end();

child.on("close", (code) => {
  console.log("=== NullCap Real MCP Stdio Verification (Spec 2025-03-26) ===");
  for (const r of responses) {
    if (r.id === 1) {
      console.log(`[1] initialize      -> OK (server=${r.result?.serverInfo?.name} v${r.result?.serverInfo?.version}, proto=${r.result?.protocolVersion})`);
    } else if (r.id === 2) {
      console.log(`[2] ping            -> OK`);
    } else if (r.id === 3) {
      console.log(`[3] tools/list      -> OK (${r.result?.tools?.length || 0} live MCP tools exposed)`);
    } else if (r.id === 4) {
      console.log(`[4] resources/list  -> OK (${r.result?.resources?.length || 0} live MCP resources)`);
    } else if (r.id === 5) {
      console.log(`[5] resources/read  -> OK (uri=${r.result?.contents?.[0]?.uri})`);
    } else if (r.id === 6) {
      console.log(`[6] prompts/list    -> OK (${r.result?.prompts?.length || 0} slash prompts)`);
    } else if (r.id === 7) {
      console.log(`[7] prompts/get     -> OK (${r.result?.description})`);
    } else if (r.id === 8) {
      const payload = JSON.parse(r.result?.content?.[0]?.text || "{}");
      console.log(`[8] agent_command   -> OK (stages=${payload.pipelineStages?.length || 0}, intent=${payload.parsedIntent})`);
    } else if (r.id === 9) {
      const payload = JSON.parse(r.result?.content?.[0]?.text || "{}");
      console.log(`[9] batch_payroll   -> OK (recipients=${payload.recipientCount}, settled=${payload.totalSettledPlain}, atomic=${payload.settledAtomically})`);
    } else if (r.id === 10) {
      const payload = JSON.parse(r.result?.content?.[0]?.text || "{}");
      console.log(`[10] smart_scan_url -> OK (safe=${payload.safe}, vectors=${(payload.detectedVectors || []).join(",")})`);
    } else if (r.id === 11) {
      const payload = JSON.parse(r.result?.content?.[0]?.text || "{}");
      console.log(`[11] smart_revoke   -> OK (safe=${payload.safe}, revokedCount=${payload.revocation?.revokedCount || 0}, remaining=${payload.revocation?.remainingThreats})`);
    }
  }
  if (stderrBuf.trim()) {
    console.error("[stderr]", stderrBuf.trim());
  }
  const r10 = responses.find((r) => r.id === 10);
  const r11 = responses.find((r) => r.id === 11);
  const p10 = r10 ? JSON.parse(r10.result?.content?.[0]?.text || "{}") : {};
  const p11 = r11 ? JSON.parse(r11.result?.content?.[0]?.text || "{}") : {};
  const ok =
    code === 0 &&
    responses.length === 11 &&
    responses.every((r) => !r.error) &&
    p10.safe === false &&
    p11.safe === true &&
    p11.revocation?.executed === true &&
    p11.revocation?.remainingThreats === 0;
  console.log(`=== RESULT: ${ok ? "ALL 11 LIVE MCP STDIO CHECKS PASSED" : "FAILED"} (exit=${code}) ===`);
  process.exit(ok ? 0 : 1);
});
