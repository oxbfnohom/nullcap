import { Express, Request, Response } from "express";
import { ethers } from "ethers";
import type { NullCapVaultEngine } from "../vaultEngine";
import { getNymStatus, nymManager, probeBscTestnetRpc } from "../nymTransport";
import { PANCAKESWAP_V3_ROUTER } from "../txFirewall";
import { inspectJsonRpcPayload } from "../rpcFirewall";
import { eventBus } from "../eventBus";
import { metricsRegistry } from "../idempotency";
import { persistence } from "../persistence";

export function mountGatewayRoutes(
  app: Express,
  deps: { vault: NullCapVaultEngine; port: number }
) {
  const { vault, port } = deps;

  app.get("/gateway/nym-status", async (_req: Request, res: Response) => {
    res.json(await getNymStatus());
  });

  app.post("/gateway/nym-reconnect", async (_req: Request, res: Response) => {
    void nymManager.forceReconnect();
    res.json(await getNymStatus());
  });

  app.post("/gateway/rpc-probe", async (req: Request, res: Response) => {
    const useMixnet = Boolean(req.body?.useMixnet);
    res.json(await probeBscTestnetRpc(useMixnet));
  });

  async function handleProtectedNymJsonRpc(
    req: Request,
    res: Response,
    network: "bsc-testnet" | "bsc-mainnet"
  ) {
    try {
      const strictAllowlist = req.header("x-nullcap-strict-allowlist") === "1";
      const p = vault.activePolicy;
      const fwDecision = inspectJsonRpcPayload(req.body, {
        network,
        knownContacts: [vault.merchantAddress, vault.vaultAddress, PANCAKESWAP_V3_ROUTER],
        allowedMerchants: p.allowedMerchants,
        strictAllowlist,
        ownerAddress: vault.ownerAddress,
      });

      if (!fwDecision.allowed && fwDecision.jsonRpcError) {
        const verdict = fwDecision.verdict!;
        metricsRegistry.rpcFirewallBlocked += 1;
        metricsRegistry.recordBlockedVectors(verdict.detectedVectors);
        if (verdict.isEip7702Trap) {
          vault.blocked7702Total += 1;
          p.blocked7702Attempts += 1;
        }
        const rpcBlockHash = ethers.keccak256(
          ethers.toUtf8Bytes(`rpcfw:${Date.now()}:${verdict.targetAddress}`)
        );
        vault.observerLogs.unshift({
          id: `rpcfw-${Date.now().toString(36)}`,
          timestamp: new Date().toISOString(),
          mode: "nullcap",
          endpoint: `/rpc/${network}`,
          observedIp: "RPC Firewall (Blocked Pre-Broadcast)",
          ipLeaked: false,
          walletVisible: "Wallet Protected at Custom RPC Layer",
          amountOnChain: "0.00 BNB / cUSDT (Never Broadcast)",
          budgetCapVisible: `${p.handles.budgetCap.slice(0, 22)}... (Protected)`,
          headersExposed: {
            "RPC-Method": fwDecision.method || "unknown",
            "Blocked-Vectors": verdict.detectedVectors.join(", "),
            "BscScan-Target": verdict.bscScanUrl,
          },
          verdictOnChain: `RPC FIREWALL BLOCKED: ${verdict.decodedAction}`,
          txHash: rpcBlockHash,
          riskLevel: "PROTECTED",
        });
        if (vault.observerLogs.length > 100) vault.observerLogs.length = 100;

        persistence.insertAuditLog({
          category: "rpc-firewall",
          severity: "critical",
          endpoint: `/rpc/${network}`,
          verdict: `BLOCKED ${fwDecision.method || "TX"}: ${verdict.decodedAction}`,
          vectors: verdict.detectedVectors,
          targetAddress: verdict.targetAddress,
          txHash: rpcBlockHash,
        });

        eventBus.emit({
          type: "rpc_drainer_blocked",
          severity: "critical",
          title: `RPC Firewall Blocked ${fwDecision.method || "TX"}`,
          detail: `${verdict.decodedAction} (${verdict.detectedVectors.join(", ")}) stopped before Nym/BSC broadcast.`,
          data: {
            network,
            method: fwDecision.method,
            vectors: verdict.detectedVectors,
            targetAddress: verdict.targetAddress,
          },
        });

        res.setHeader("X-NullCap-Firewall", "BLOCKED");
        res.setHeader("X-NullCap-Transport", "blocked-pre-broadcast");
        res.status(200).json(fwDecision.jsonRpcError);
        return;
      }

      const useMixnet = req.header("x-nullcap-direct") !== "1";
      const proxied = await nymManager.proxyBscJsonRpc({
        payload: req.body,
        network,
        useMixnet,
      });
      if (fwDecision.inspected) metricsRegistry.rpcFirewallPassed += 1;
      res.setHeader("X-NullCap-Firewall", fwDecision.inspected ? "PASSED" : "READ_ONLY");
      res.setHeader("X-NullCap-Transport", proxied.transport);
      res.json(proxied.response);
    } catch (err: any) {
      res.status(502).json({
        jsonrpc: "2.0",
        id: req.body?.id ?? null,
        error: { code: -32603, message: err?.message || `Nym ${network} RPC proxy error` },
      });
    }
  }

  app.post("/rpc/bsc-testnet", async (req: Request, res: Response) => {
    await handleProtectedNymJsonRpc(req, res, "bsc-testnet");
  });

  app.post("/rpc/bsc-mainnet", async (req: Request, res: Response) => {
    await handleProtectedNymJsonRpc(req, res, "bsc-mainnet");
  });

  app.get("/gateway/nym-packets", (req: Request, res: Response) => {
    const proto = req.header("x-forwarded-proto") || req.protocol || "http";
    const host = req.header("host") || `localhost:${port}`;
    res.json(nymManager.getPacketInspector(`${proto}://${host}`));
  });

  const buildEvidenceReport = async () => {
    const nymStatus = await getNymStatus();
    const totalCalls = vault.observerLogs.length;
    const mixnetCalls = vault.observerLogs.filter((l) => !l.ipLeaked).length;
    const blockedAttacks = vault.receipts.filter((r) => r.firewallBlocked).length;

    return {
      project: "NullCap — Confidential x402 Firewall & Nym Mixnet Gateway",
      generatedAt: new Date().toISOString(),
      bnbChainTarget: {
        network: "BNB Smart Chain Testnet",
        chainId: vault.chainId,
        vaultAddress: vault.vaultAddress,
        zamaBscTestnetCoprocessor: {
          ACLAddress: "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36",
          CoprocessorAddress: "0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08",
          KMSVerifierAddress: "0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB",
        },
      },
      nymMixnetStatus: nymStatus,
      metrics: {
        totalX402Calls: totalCalls,
        mixnetProtectedCalls: mixnetCalls,
        mixnetCoveragePercent: totalCalls === 0 ? 100 : Math.round((mixnetCalls / totalCalls) * 100),
        promptInjectionAttacksBlocked: blockedAttacks,
      },
      recentRoutingEvidence: vault.receipts.slice(0, 10).map((r) => ({
        receiptId: r.receiptId,
        txHash: r.txHash,
        mode: r.mode,
        firewallBlocked: r.firewallBlocked,
        mixnetEvidence: r.mixnetEvidence,
      })),
      outboundNetworkAudit: nymManager.auditLog.slice(0, 20),
    };
  };

  app.get("/gateway/evidence-report", async (_req: Request, res: Response) => {
    res.json(await buildEvidenceReport());
  });

  return { buildEvidenceReport };
}
