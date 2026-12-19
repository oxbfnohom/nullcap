/**
 * Example: Autonomous BNB Chain AI Agent using @nullcap/sdk
 *
 * Demonstrates how any AI agent (BNB Agent Studio, Binance Agentic Wallet .ai,
 * LangChain, or custom bot) pays x402 APIs confidentially through NullCap
 * while surviving a Rogue Prompt-Injection overcharge attack.
 *
 * Run while `npm run server:dev` is running:
 *   npx tsx examples/autonomous-bnb-agent.ts
 */
const GATEWAY_BASE = process.env.NULLCAP_SERVER_URL || "http://127.0.0.1:4020";

async function main() {
  console.log("=== NullCap Autonomous BNB Chain AI Agent Demo ===\n");

  // 1. Inspect current vault state & active ephemeral agent policy
  const stateRes = await fetch(`${GATEWAY_BASE}/api/state`);
  const state = (await stateRes.json()) as any;
  console.log(`Vault Address (BSC Testnet 97): ${state.network.vaultAddress}`);
  console.log(`Nym Mixnet Status: ${state.nym.exitGatewayHint}\n`);

  // 2. Ask server orchestrator to run a legit x402 Alpha Signal purchase under NullCap
  console.log("[Task 1] Purchasing BNB Alpha Signal (0.50 cUSDT) via NullCap...");
  const t1 = await fetch(`${GATEWAY_BASE}/api/agent/run-call`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resourceId: "alpha-signal", mode: "nullcap" }),
  });
  const r1 = (await t1.json()) as any;
  console.log("  HTTP Flow:", `${r1.httpFlow.step1Status} -> ${r1.httpFlow.step3Status}`);
  console.log("  Payload:", JSON.stringify(r1.result.data));

  // 3. Simulate Prompt-Injection Rogue API charging 50.00 cUSDT (> 2.00 cUSDT encrypted maxPerCall!)
  console.log("\n[Task 2] Agent tricked by Prompt-Injection Rogue API (50.00 cUSDT)...");
  const t2 = await fetch(`${GATEWAY_BASE}/api/agent/run-call`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ resourceId: "rogue-prompt-injection", mode: "nullcap" }),
  });
  const r2 = (await t2.json()) as any;
  console.log("  Blocked by Zama FHE Firewall:", r2.result.blockedByNullCap);
  console.log("  Settled Amount:", r2.result.receipt?.settledAmount);
  console.log("  Reason:", r2.result.reason);

  // 4. Fetch Outbound Nym Network Audit Log to prove real mixnet telemetry
  const finalState = (await (await fetch(`${GATEWAY_BASE}/api/state`)).json()) as any;
  console.log(`\n[Nym Outbound Audit] Recorded ${finalState.networkAuditLog?.length || 0} live outbound request(s).`);
  if (finalState.networkAuditLog?.[0]) {
    const latest = finalState.networkAuditLog[0];
    console.log(
      `  Latest: ${latest.category} -> ${latest.targetHost} | NymMixnet=${latest.usedNymMixnet} | ExitIP=${latest.observedExitIp} | ${latest.latencyMs}ms`
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
