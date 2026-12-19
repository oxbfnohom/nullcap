import { Express, Request, RequestHandler, Response } from "express";
import type { NullCapVaultEngine } from "../vaultEngine";
import { stealthEngine } from "../stealthInnovations";
import { darkPoolEngine } from "../darkPoolIntents";
import { aegisEngine } from "../aegisEngine";
import { executeLivePhantomChaffOnChain97 } from "../zamaLiveExecutor";
import {
  buildPublicVsAnomaShieldedComparison,
  generateAnomaPayIdentity,
  getLiveEcosystemStatus,
  validateAnomaPayAddress,
} from "../anomaPayBridge";
import { getNymStatus } from "../nymTransport";
import { eventBus } from "../eventBus";
import { persistence } from "../persistence";

export function mountStealthRoutes(
  app: Express,
  deps: {
    vault: NullCapVaultEngine;
    optionalAdminKeyGuard?: RequestHandler;
    liveChain97Limiter?: RequestHandler;
  }
) {
  const { vault, optionalAdminKeyGuard, liveChain97Limiter } = deps;

  app.get("/api/stealth/status", (_req: Request, res: Response) => {
    res.json(stealthEngine.getStatus());
  });

  // 1. World-First Phantom Chaff Engine (FHE enc(0) Decoys + Nym Sphinx Cover Traffic)
  app.post("/api/stealth/phantom-chaff", async (req: Request, res: Response) => {
    try {
      const realAmountCUSDT =
        req.body?.realAmountCUSDT !== undefined ? Number(req.body.realAmountCUSDT) : 1;
      const decoyCount = req.body?.decoyCount !== undefined ? Number(req.body.decoyCount) : 4;
      const nym = await getNymStatus();
      const burst = stealthEngine.executePhantomChaffBurst({
        vault,
        realAmountCUSDT,
        decoyCount,
        nymExitIp: nym.nymExitIp,
      });

      persistence.insertAuditLog({
        category: "phantom-chaff",
        severity: "info",
        endpoint: "/api/stealth/phantom-chaff",
        verdict: `CHAFF_BURST_${burst.anonymitySet} (${burst.shannonEntropyBits} bits)`,
        vectors: ["ANTI_TIMING_CORRELATION", "FHE_ZERO_DECOY", "NYM_COVER_TRAFFIC"],
        targetAddress: vault.merchantAddress,
        txHash: burst.slots[0]?.txHash,
      });

      eventBus.emit({
        type: "x402_settled",
        severity: "success",
        title: `Phantom Chaff Burst (${burst.anonymitySet} · ${burst.shannonEntropyBits} bits)`,
        detail: burst.summary,
        data: { burstId: burst.burstId, anonymitySet: burst.anonymitySet },
      });

      res.json(burst);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Phantom Chaff burst failed" });
    }
  });

  // 2a. Silent Duress Honeypot ("Mirage Mode")
  app.post("/api/stealth/duress/toggle", (req: Request, res: Response) => {
    const activate = req.body?.active !== undefined ? Boolean(req.body.active) : !stealthEngine.duress.active;
    const state = activate
      ? stealthEngine.armDuressMirage(req.body?.passphraseHint ? String(req.body.passphraseHint) : undefined)
      : stealthEngine.disarmDuressMirage();

    if (activate) {
      persistence.insertAuditLog({
        category: "duress-mirage-sos",
        severity: "critical",
        endpoint: "/api/stealth/duress/toggle",
        verdict: "SILENT_DURESS_MIRAGE_ARMED — REAL VAULT LOCKED ($0 OUTFLOW)",
        vectors: ["COERCION_DEFENSE", "SILENT_HONEYPOT_MIRAGE"],
        targetAddress: vault.ownerAddress,
      });
      eventBus.emit({
        type: "guard_blocked",
        severity: "critical",
        title: "Silent Duress Mirage Armed (Encrypted SOS via Nym)",
        detail: "Honeypot Mirage Mode active: coerced spends settle $0.00 silently while returning decoy receipts.",
      });
    } else {
      eventBus.emit({
        type: "vault_updated",
        severity: "info",
        title: "Duress Mirage Disarmed",
        detail: "Owner returned vault to normal protected operation.",
      });
    }
    res.json({ ok: true, duress: state });
  });

  // 2b. Encrypted Dead-Man's Switch (SIWE Heartbeat + Timeout Auto-Freeze)
  app.post("/api/stealth/deadman/heartbeat", (req: Request, res: Response) => {
    const state = stealthEngine.sendDeadManHeartbeat({
      vault,
      beneficiaryAddress: req.body?.beneficiaryAddress ? String(req.body.beneficiaryAddress) : undefined,
      ttlSeconds: req.body?.ttlSeconds !== undefined ? Number(req.body.ttlSeconds) : undefined,
    });
    eventBus.emit({
      type: "vault_updated",
      severity: "success",
      title: "Encrypted Dead-Man Heartbeat Received",
      detail: `Liveness timer renewed via Nym Mixnet (beneficiary hidden: ${state.beneficiaryCommitment.slice(0, 14)}…).`,
    });
    res.json({ ok: true, deadMan: state });
  });

  app.post("/api/stealth/deadman/simulate-timeout", (_req: Request, res: Response) => {
    const state = stealthEngine.triggerDeadManTimeout(vault);
    persistence.insertAuditLog({
      category: "deadman-switch",
      severity: "warning",
      endpoint: "/api/stealth/deadman/simulate-timeout",
      verdict: `AUTO_FROZEN_${state.frozenCardsCount}_CARDS · FHE.allow -> BENEFICIARY`,
      vectors: ["DEADMAN_LIVENESS_EXPIRED", "FHE_ACL_INHERITANCE"],
      targetAddress: vault.ownerAddress,
    });
    eventBus.emit({
      type: "guard_blocked",
      severity: "warning",
      title: `Dead-Man Switch Triggered (${state.frozenCardsCount} AI Cards Auto-Frozen)`,
      detail: "All AI agent spending cards frozen automatically; encrypted FHE ACL shifted to hidden beneficiary.",
    });
    res.json({ ok: true, deadMan: state });
  });

  // 3. Blind FHE Solvency & Reputation Attestation (FHE.ge)
  app.post("/api/privacy/attest-solvency", async (req: Request, res: Response) => {
    try {
      const thresholdCUSDT =
        req.body?.thresholdCUSDT !== undefined ? Number(req.body.thresholdCUSDT) : 10;
      const att = await stealthEngine.issueBlindSolvencyAttestation({
        vault,
        thresholdCUSDT,
      });
      eventBus.emit({
        type: "vault_updated",
        severity: "info",
        title: `Blind Solvency Proof Issued (${att.isSolvent ? "SOLVENT" : "BELOW"} >= ${att.thresholdPlain})`,
        detail: `EIP-712 proof signed (${att.reputationTier}) with exact balance 100% hidden.`,
      });
      res.json(att);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed issuing blind solvency attestation" });
    }
  });

  app.post("/api/privacy/verify-attestation", (req: Request, res: Response) => {
    try {
      const att = req.body?.attestation || req.body;
      if (!att || !att.signature || !att.eip712Message) {
        res.status(400).json({ error: "Missing attestation payload or EIP-712 signature" });
        return;
      }
      res.json(stealthEngine.verifyBlindSolvencyAttestation(att));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Attestation verification failed" });
    }
  });

  // 4. Zero-Leakage FHE Dark-Pool & Anoma-Style Blind Intent Matching Engine
  app.get("/api/darkpool/intents", (_req: Request, res: Response) => {
    res.json(darkPoolEngine.getPublicOrderbook());
  });

  app.post("/api/darkpool/submit", async (req: Request, res: Response) => {
    try {
      const nym = await getNymStatus();
      const order = darkPoolEngine.submitIntent({
        side: req.body?.side === "SELL" ? "SELL" : "BUY",
        pair: req.body?.pair ? String(req.body.pair) : undefined,
        traderLabel: req.body?.traderLabel ? String(req.body.traderLabel) : undefined,
        traderAddress: req.body?.traderAddress ? String(req.body.traderAddress) : undefined,
        limitPriceCUSDT: Number(req.body?.limitPriceCUSDT || 1),
        quantityUnits: Number(req.body?.quantityUnits || 2),
        nymExitIp: nym.nymExitIp,
      });
      eventBus.emit({
        type: "vault_updated",
        severity: "info",
        title: `Encrypted ${order.side} Intent Submitted (${order.traderLabel})`,
        detail: `Anoma commitment ${order.resourceCommitment.slice(0, 14)}… hidden under Zama euint64.`,
      });
      res.json({
        ok: true,
        intentId: order.intentId,
        side: order.side,
        pair: order.pair,
        traderLabel: order.traderLabel,
        encPriceHandle: order.encPriceHandle,
        encQtyHandle: order.encQtyHandle,
        resourceCommitment: order.resourceCommitment,
        nullifierHash: order.nullifierHash,
        nymExitIp: order.nymExitIp,
        status: order.status,
      });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed submitting encrypted intent" });
    }
  });

  app.post("/api/darkpool/match", (req: Request, res: Response) => {
    try {
      const result = darkPoolEngine.executeBlindMatch({
        vault,
        sellIntentId: req.body?.sellIntentId ? String(req.body.sellIntentId) : undefined,
        buyIntentId: req.body?.buyIntentId ? String(req.body.buyIntentId) : undefined,
      });
      persistence.insertAuditLog({
        category: "fhe-darkpool",
        severity: result.matched ? "success" : "info",
        endpoint: "/api/darkpool/match",
        verdict: result.matched
          ? `MATCHED_MIDPOINT (${result.counterpartyKmsView.totalNotionalPlain})`
          : "NO_MATCH_BRANCHLESS_ZERO_LEAK",
        vectors: ["ANOMA_NULLIFIER", "ZAMA_FHE_MIDPOINT", "ZERO_SOLVER_SPREAD"],
        txHash: result.txHash,
      });
      eventBus.emit({
        type: "x402_settled",
        severity: result.matched ? "success" : "info",
        title: result.matched ? "Blind FHE Dark-Pool Match Settled!" : "Blind Match: No Overlap ($0 Leak)",
        detail: result.counterpartyKmsView.note,
      });
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Blind dark-pool match failed" });
    }
  });

  app.post("/api/darkpool/reset", (_req: Request, res: Response) => {
    darkPoolEngine.seedInitialIntents();
    res.json({ ok: true, orderbook: darkPoolEngine.getPublicOrderbook() });
  });

  // 5. LIVE BSC Testnet (Chain 97) Phantom Chaff Pair Broadcast (Real enc(0) Decoy vs Real Spend)
  const liveGuards: RequestHandler[] = [];
  if (optionalAdminKeyGuard) liveGuards.push(optionalAdminKeyGuard);
  if (liveChain97Limiter) liveGuards.push(liveChain97Limiter);

  app.post("/api/zama/live-execute/phantom-chaff", ...liveGuards, async (req: Request, res: Response) => {
    try {
      const out = await executeLivePhantomChaffOnChain97({
        realAmountUsdt: req.body?.realAmountUsdt !== undefined ? Number(req.body.realAmountUsdt) : 0.5,
        recipientAddress: req.body?.recipientAddress ? String(req.body.recipientAddress) : undefined,
      });
      eventBus.emit({
        type: "chain97_live_tx",
        severity: "success",
        title: "LIVE Chain 97 Phantom Chaff Pair Confirmed!",
        detail: `Decoy enc(0.00) & Real enc(${out.realTx.amountPlainOwnerOnly}) confirmed identically on BscScan.`,
        data: { decoyTxHash: out.decoyTx.txHash, realTxHash: out.realTx.txHash },
      });
      res.json(out);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Live Chain 97 Phantom Chaff broadcast failed" });
    }
  });

  // 6. Real Official @anomaorg/anoma-app-sdk@2.0.1 + Rust-WASM ARM & Zama Chain 97 Live Ecosystem Routes
  app.get("/api/ecosystem/live", async (req: Request, res: Response) => {
    try {
      const refresh = req.query.refresh === "1" || req.query.refresh === "true";
      const status = await getLiveEcosystemStatus(refresh);
      res.json(status);
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed probing live Zama & AnomaPay ecosystems" });
    }
  });

  app.post("/api/anomapay/payaddress", async (req: Request, res: Response) => {
    try {
      const candidate = req.body?.payAddress ? String(req.body.payAddress).trim() : "";
      if (candidate) {
        const result = await validateAnomaPayAddress(candidate);
        res.json({ ok: result.valid, mode: "validate", ...result });
        return;
      }
      const label = req.body?.label ? String(req.body.label).slice(0, 64) : "NullCap Shielded Agent Vault";
      const identity = await generateAnomaPayIdentity(label);
      res.json({ ok: true, mode: "generate", ...identity });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "AnomaPay PayAddress SDK call failed" });
    }
  });

  app.post("/api/anomapay/compare", async (req: Request, res: Response) => {
    try {
      const result = await buildPublicVsAnomaShieldedComparison({
        amountUsd: req.body?.amountUsd,
        recipientPayAddress: req.body?.recipientPayAddress ? String(req.body.recipientPayAddress) : undefined,
        tokenSymbol: req.body?.tokenSymbol ? String(req.body.tokenSymbol) : "USDT",
        senderEvmAddress: req.body?.senderEvmAddress ? String(req.body.senderEvmAddress) : undefined,
      });
      persistence.insertAuditLog({
        category: "anomapay-arm",
        severity: "success",
        endpoint: "/api/anomapay/compare",
        verdict: `ARM_SHIELDED_PROOF (0/5 exposed vs 5/5 public)`,
        vectors: ["ANOMA_APP_SDK_2_0_1", "ARM_RUST_WASM", "PAYADDRESS_135B_CRC32"],
      });
      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "AnomaPay shielded comparison failed" });
    }
  });

  // 7. World-First NullCapAegis Suite: FHE Honeypot Tripwire, Blind A2A Escrow & Confidential Syndicate Pool
  app.get("/api/aegis/state", async (_req: Request, res: Response) => {
    try {
      res.json(await aegisEngine.getPublicState());
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "Failed loading NullCapAegis state" });
    }
  });

  app.post("/api/aegis/tripwire/spend", (req: Request, res: Response) => {
    try {
      const amountUsdt = Number(req.body?.amountUsdt ?? 1);
      const rec = aegisEngine.executeTripwireSpend(amountUsdt);
      persistence.insertAuditLog({
        category: "fhe-tripwire",
        severity: rec.trippedNow ? "critical" : rec.quarantinedAfter ? "warning" : "success",
        endpoint: "/api/aegis/tripwire/spend",
        verdict: rec.trippedNow
          ? `HONEYPOT_TRIPPED (${rec.attemptedPlain} -> $0 + SILENT QUARANTINE)`
          : rec.quarantinedAfter
            ? `SILENT_JAIL (${rec.attemptedPlain} -> $0.00)`
            : `APPROVED (${rec.settledPlain})`,
        vectors: rec.quarantinedAfter ? ["FHE_HONEYPOT_TRIPWIRE", "SILENT_QUARANTINE", "NYM_SOS"] : ["FHE_TRIPWIRE_CLEAN"],
      });
      eventBus.emit({
        type: rec.quarantinedAfter ? "guard_blocked" : "x402_settled",
        severity: rec.trippedNow ? "critical" : rec.quarantinedAfter ? "warning" : "success",
        title: rec.trippedNow
          ? "FHE Honeypot Tripwire Triggered!"
          : rec.quarantinedAfter
            ? "Silent FHE Quarantine Clamped Spend to $0.00"
            : `Aegis Spend Approved (${rec.settledPlain})`,
        detail: rec.note,
      });
      res.json({ ok: true, receipt: rec });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Tripwire spend failed" });
    }
  });

  app.post("/api/aegis/tripwire/reset", (_req: Request, res: Response) => {
    const out = aegisEngine.resetTripwireQuarantine();
    eventBus.emit({
      type: "vault_updated",
      severity: "info",
      title: "Owner Reset FHE Quarantine",
      detail: "Encrypted ebool isCompromised cleared back to FALSE by owner.",
    });
    res.json(out);
  });

  app.post("/api/aegis/escrow/evaluate", async (req: Request, res: Response) => {
    try {
      const score = Number(req.body?.score ?? 74);
      const out = await aegisEngine.evaluateBlindEscrow(score);
      persistence.insertAuditLog({
        category: "fhe-escrow",
        severity: "success",
        endpoint: "/api/aegis/escrow/evaluate",
        verdict: `${out.tierVerdict} (${out.settledPayoutPlain} / refund ${out.clientRefundPlain})`,
        vectors: ["ZAMA_FHE_SLA", "ANOMAPAY_PAYADDRESS_BOUND"],
        txHash: out.txHash,
      });
      eventBus.emit({
        type: "x402_settled",
        severity: "success",
        title: `Blind A2A Escrow Settled (${out.settledPayoutPlain})`,
        detail: out.summary,
      });
      res.json({ ok: true, ...out });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Blind escrow evaluation failed" });
    }
  });

  app.post("/api/aegis/syndicate/contribute", async (req: Request, res: Response) => {
    try {
      const nym = await getNymStatus();
      const pub = aegisEngine.contributeSyndicate({
        memberLabel: req.body?.memberLabel ? String(req.body.memberLabel) : undefined,
        shareUsdt: Number(req.body?.shareUsdt ?? 2.5),
        nymExitIp: nym.nymExitIp,
      });
      eventBus.emit({
        type: "vault_updated",
        severity: "info",
        title: `Encrypted Syndicate Share Added (${pub.memberLabel})`,
        detail: `Anoma commitment ${pub.anomaCommitment.slice(0, 14)}… routed via Nym Mixnet.`,
      });
      res.json({ ok: true, contribution: pub });
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Syndicate contribution failed" });
    }
  });

  app.post("/api/aegis/syndicate/finalize", (_req: Request, res: Response) => {
    const out = aegisEngine.finalizeSyndicate();
    persistence.insertAuditLog({
      category: "fhe-syndicate",
      severity: out.targetMet ? "success" : "info",
      endpoint: "/api/aegis/syndicate/finalize",
      verdict: out.targetMet
        ? `TARGET_MET (${out.contributorCount} agents, 0% peer share leak)`
        : `TARGET_NOT_MET (${out.contributorCount} agents)`,
      vectors: ["ZAMA_FHE_SUM", "ANOMA_COMMITMENT", "ANTI_FRONTRUN"],
      txHash: out.txHash,
    });
    eventBus.emit({
      type: "x402_settled",
      severity: out.targetMet ? "success" : "info",
      title: out.targetMet ? "Confidential Syndicate Target Met!" : "Syndicate Underfunded (0% Leak)",
      detail: out.summary,
    });
    res.json(out);
  });

  app.post("/api/aegis/syndicate/reset", async (_req: Request, res: Response) => {
    res.json({ ok: true, state: await aegisEngine.resetSyndicate() });
  });
}
