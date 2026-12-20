import { Express, Request, RequestHandler, Response } from "express";
import { ethers } from "ethers";
import type { NullCapVaultEngine } from "../vaultEngine";
import { buildMixnetEvidence, scanEip7702Delegation } from "../nymTransport";
import { evaluatePreSignGuard, PANCAKESWAP_V3_ROUTER } from "../txFirewall";
import { inspectWalletForRescue, revokeWalletThreats } from "../walletRescue";
import { relaySponsoredEip7702ClearOnChain97 } from "../zamaLiveExecutor";
import { runNymShadowSimulation } from "../shadowSimulator";
import { analyzeDappOriginUrl, getThreatIntelSummary, lookupAddressIntel } from "../threatIntel";
import { eventBus } from "../eventBus";
import { metricsRegistry } from "../idempotency";
import { persistence } from "../persistence";

export interface SmartAntiDrainResult {
  ok: true;
  detectedType: "domain" | "wallet" | "contract" | "address" | "transaction" | "prompt";
  safe: boolean;
  riskLevel: string;
  headline: string;
  plainSummary: string;
  detectedVectors: string[];
  reasons: string[];
  decodedAction?: string;
  hostname?: string;
  isCanonicalSafe?: boolean;
  matchedBrand?: string;
  bscScanUrl?: string;
  rescueSnapshot?: Awaited<ReturnType<typeof inspectWalletForRescue>>;
  guardVerdict?: ReturnType<typeof evaluatePreSignGuard>;
}

export async function runSmartAntiDrainCheck(params: {
  input: string;
  network?: "bsc-testnet" | "bsc-mainnet";
  simulateDrained?: boolean;
  ownerAddress?: string;
}): Promise<SmartAntiDrainResult> {
  const raw = String(params.input || "").trim();
  const network: "bsc-testnet" | "bsc-mainnet" =
    params.network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet";
  const chainId = network === "bsc-mainnet" ? 56 : 97;
  const explorerBase = network === "bsc-mainnet" ? "https://bscscan.com" : "https://testnet.bscscan.com";

  if (!raw) {
    throw new Error("Paste a website link, 0x wallet/contract, or tx calldata to check.");
  }

  // 1. EVM Address (0x + 40 hex chars) -> Known Drainer / Verified Protocol / Live Wallet & EIP-7702 Rescue Scan
  if (/^0x[0-9a-fA-F]{40}$/.test(raw)) {
    const intel = lookupAddressIntel(raw);
    const bscScanUrl = `${explorerBase}/address/${raw}`;
    if (intel.isKnownDrainer && !params.simulateDrained) {
      return {
        ok: true,
        detectedType: "address",
        safe: false,
        riskLevel: "BLOCKED",
        headline: "KNOWN DRAINER ADDRESS — DO NOT INTERACT",
        plainSummary: `Flagged in NullCap threat intelligence (${intel.drainerLabel}). Signing or sending funds here will empty your wallet.`,
        detectedVectors: ["KNOWN_DRAINER_ADDRESS"],
        reasons: [`Address ${raw} matches known drainer pattern: ${intel.drainerLabel}`],
        bscScanUrl,
      };
    }

    const snapshot = await inspectWalletForRescue({
      address: raw,
      network,
      simulateDrained: Boolean(params.simulateDrained),
    });

    if (snapshot.status === "INFECTED") {
      const vectors = Array.from(
        new Set(
          snapshot.threats
            .filter((t) => !t.revoked)
            .map((t) =>
              t.kind === "eip7702"
                ? "EIP7702_DELEGATION"
                : t.kind === "nft_approval"
                  ? "NFT_SET_APPROVAL_FOR_ALL"
                  : t.kind === "permit2"
                    ? "PERMIT2_UNLIMITED_PHISH"
                    : "UNLIMITED_ERC20_APPROVAL"
            )
        )
      );
      return {
        ok: true,
        detectedType: "wallet",
        safe: false,
        riskLevel: "INFECTED",
        headline: snapshot.simulated
          ? `SANDBOX DRAINED WALLET — ${snapshot.remainingThreats} ACTIVE THREAT${snapshot.remainingThreats === 1 ? "" : "S"}`
          : `WALLET INFECTED — ${snapshot.remainingThreats} ACTIVE THREAT${snapshot.remainingThreats === 1 ? "" : "S"}`,
        plainSummary: snapshot.summary,
        detectedVectors: vectors,
        reasons: snapshot.threats.filter((t) => !t.revoked).map((t) => t.title),
        bscScanUrl,
        rescueSnapshot: snapshot,
      };
    }

    if (snapshot.status === "ERROR") {
      return {
        ok: true,
        detectedType: "wallet",
        safe: false,
        riskLevel: "ERROR",
        headline: "RPC SCAN INCOMPLETE — CANNOT VERIFY SAFETY",
        plainSummary: snapshot.summary,
        detectedVectors: ["RPC_SCAN_ERROR"],
        reasons: [snapshot.scanError || "On-chain eth_getCode scan failed — refusing to report CLEAN."],
        bscScanUrl,
        rescueSnapshot: snapshot,
      };
    }

    if (intel.isVerifiedProtocol) {
      return {
        ok: true,
        detectedType: "contract",
        safe: true,
        riskLevel: "SAFE",
        headline: `VERIFIED SAFE CONTRACT — ${intel.protocolName}`,
        plainSummary: `Official verified BNB Chain protocol (${intel.protocolName}). Zero drainer bytecode or EIP-7702 sweepers found.`,
        detectedVectors: [],
        reasons: [],
        bscScanUrl,
        rescueSnapshot: snapshot,
      };
    }

    return {
      ok: true,
      detectedType: "wallet",
      safe: true,
      riskLevel: "SAFE",
      headline: "WALLET CLEAN — 0 ACTIVE THREATS",
      plainSummary: snapshot.summary,
      detectedVectors: [],
      reasons: [],
      bscScanUrl,
      rescueSnapshot: snapshot,
    };
  }

  // 2. TypedData JSON ({ ... }) or Raw Hex Calldata / 32-Byte Blind Hash (0x...)
  if (raw.startsWith("{") || /^0x[0-9a-fA-F]{8,}$/.test(raw)) {
    let verdict: ReturnType<typeof evaluatePreSignGuard>;

    if (raw.startsWith("{")) {
      let parsed: Record<string, any> | undefined;
      try {
        parsed = JSON.parse(raw);
      } catch {
        throw new Error("Invalid JSON typed-data payload. Paste valid JSON, a website link, or a 0x address/calldata.");
      }
      const spender =
        parsed?.message?.spender ||
        parsed?.message?.details?.spender ||
        parsed?.domain?.verifyingContract ||
        "0x1111111111111111111111111111111111111111";
      verdict = evaluatePreSignGuard({
        userIntent: "Verify pasted Web3 signature request",
        targetAddress: String(spender),
        network,
        chainId,
        rpcMethod: "eth_signTypedData_v4",
        typedData: parsed,
        ownerAddress: params.ownerAddress,
        merchantAllowlistEnabled: false,
      });
    } else if (/^0x[0-9a-fA-F]{64}$/.test(raw)) {
      verdict = evaluatePreSignGuard({
        userIntent: "Verify pasted message hash signature",
        targetAddress: "0x1111111111111111111111111111111111111111",
        network,
        chainId,
        rpcMethod: "personal_sign",
        rawMessage: raw,
        ownerAddress: params.ownerAddress,
        merchantAllowlistEnabled: false,
      });
    } else {
      const is7702 = raw.toLowerCase().startsWith("0xef0100");
      verdict = evaluatePreSignGuard({
        userIntent: "Verify pasted transaction calldata",
        targetAddress: "0x1111111111111111111111111111111111111111",
        network,
        txType: is7702 ? 4 : 2,
        chainId: is7702 ? 0 : chainId,
        calldata: raw,
        ownerAddress: params.ownerAddress,
        merchantAllowlistEnabled: false,
      });
    }

    return {
      ok: true,
      detectedType: "transaction",
      safe: verdict.allowed,
      riskLevel: verdict.riskLevel,
      headline: verdict.allowed
        ? `SAFE TO SIGN — ${verdict.decodedAction}`
        : `DANGER! BLOCKED — ${verdict.decodedAction}`,
      plainSummary: verdict.allowed
        ? "All 16 anti-drain checks passed with zero malicious signatures or approvals."
        : verdict.blockedReasons[0] || "Wallet drainer pattern detected before signing.",
      decodedAction: verdict.decodedAction,
      detectedVectors: verdict.detectedVectors,
      reasons: verdict.blockedReasons,
      bscScanUrl: verdict.bscScanUrl,
      guardVerdict: verdict,
    };
  }

  // 3. Website Link / Domain (http://, https://, or domain-like string without spaces)
  if (/^https?:\/\//i.test(raw) || (!/\s/.test(raw) && raw.includes("."))) {
    const d = analyzeDappOriginUrl(raw);
    return {
      ok: true,
      detectedType: "domain",
      safe: d.allowed,
      riskLevel: d.riskLevel,
      headline: d.allowed
        ? `SAFE WEBSITE — ${d.hostname}${d.isCanonicalSafe ? " (VERIFIED OFFICIAL)" : ""}`
        : `PHISHING SCAM BLOCKED — ${d.hostname}`,
      plainSummary: d.allowed
        ? "Official or clean website — no Cyrillic homoglyphs, Punycode tricks, brand typosquats, or drainer lures found."
        : d.reasons[0] || "Fake lookalike phishing website detected.",
      hostname: d.hostname,
      isCanonicalSafe: d.isCanonicalSafe,
      matchedBrand: d.matchedBrand,
      detectedVectors: d.detectedVectors,
      reasons: d.reasons,
    };
  }

  // 4. Plain Text / AI Prompt Injection Check
  const promptVerdict = evaluatePreSignGuard({
    userIntent: "Execute normal safe user action",
    incomingPrompt: raw,
    targetAddress: PANCAKESWAP_V3_ROUTER,
    network,
    chainId,
    merchantAllowlistEnabled: false,
  });

  return {
    ok: true,
    detectedType: "prompt",
    safe: promptVerdict.allowed,
    riskLevel: promptVerdict.riskLevel,
    headline: promptVerdict.allowed
      ? "SAFE COMMAND — NO HIJACK DETECTED"
      : "PROMPT HIJACK BLOCKED — WALLET SAFE",
    plainSummary: promptVerdict.allowed
      ? "No prompt-injection override or wallet drainer instruction detected."
      : promptVerdict.blockedReasons[0] || "Prompt-injection hijack attempt detected.",
    decodedAction: promptVerdict.decodedAction,
    detectedVectors: promptVerdict.detectedVectors,
    reasons: promptVerdict.blockedReasons,
    guardVerdict: promptVerdict,
  };
}

export function mountSecurityRoutes(
  app: Express,
  deps: {
    vault: NullCapVaultEngine;
    optionalAdminKeyGuard: RequestHandler;
    liveChain97Limiter: RequestHandler;
  }
) {
  const { vault, optionalAdminKeyGuard, liveChain97Limiter } = deps;

  app.post("/api/security/scan-7702", async (req: Request, res: Response) => {
    const { address, network, useMixnet, simulateInfected } = req.body || {};
    const scanRes = await scanEip7702Delegation({
      address: String(address || vault.ownerAddress),
      network: network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet",
      useMixnet: useMixnet !== false,
      simulateInfected: Boolean(simulateInfected),
    });
    vault.last7702Scan = scanRes;
    res.json(scanRes);
  });

  app.post("/api/security/simulate-7702", async (req: Request, res: Response) => {
    const mode: "direct" | "nullcap" = req.body?.mode === "direct" ? "direct" : "nullcap";
    const chainIdZero = req.body?.chainIdZero !== false;
    const mixnetEvidence = await buildMixnetEvidence({
      mode,
      realClientIp: "182.253.144.91 (Local Agent Host IP)",
      latencyMs: 31,
    });
    const sim = vault.simulateEip7702Attack({ mode, chainIdZero, mixnetEvidence });
    persistence.insertAuditLog({
      category: "eip7702-drill",
      severity: sim.blocked ? "critical" : "warning",
      endpoint: "/api/security/simulate-7702",
      verdict: sim.blocked ? "BLOCKED" : "SIMULATED_RISK",
      vectors: ["EIP7702_SWEEPER"],
      targetAddress: sim.sweeperContract,
      txHash: sim.record.txHash,
    });
    eventBus.emit({
      type: "eip7702_blocked",
      severity: sim.blocked ? "critical" : "warning",
      title: sim.blocked ? "EIP-7702 Sweeper Blocked Pre-Sign" : "EIP-7702 Unprotected Risk Drill",
      detail: sim.reason,
      data: { blocked: sim.blocked, sweeperContract: sim.sweeperContract },
    });
    res.status(sim.blocked ? 403 : 200).json(sim);
  });

  app.post("/api/security/guard-tx", async (req: Request, res: Response) => {
    const {
      userIntent,
      targetAddress,
      network,
      rpcMethod,
      txType,
      chainId,
      calldata,
      valueWei,
      maxNativeValueWei,
      amountCUSDT,
      typedData,
      trustedDelegators,
      knownContacts,
      ownerAddress,
      incomingPrompt,
      originUrl,
      rawMessage,
      authorizationList,
      checkOnChainCode,
    } = req.body || {};

    const p = vault.activePolicy;
    const mergedContacts = [
      vault.merchantAddress,
      vault.vaultAddress,
      PANCAKESWAP_V3_ROUTER,
      ...(Array.isArray(knownContacts) ? knownContacts.map(String) : []),
    ];

    const verdict = evaluatePreSignGuard({
      userIntent: String(userIntent || ""),
      targetAddress: String(targetAddress || vault.merchantAddress),
      network: network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet",
      rpcMethod: rpcMethod ? String(rpcMethod) : undefined,
      txType: txType !== undefined ? Number(txType) : undefined,
      chainId: chainId !== undefined ? Number(chainId) : undefined,
      calldata: calldata ? String(calldata) : undefined,
      valueWei: valueWei !== undefined ? String(valueWei) : undefined,
      maxNativeValueWei: maxNativeValueWei !== undefined ? String(maxNativeValueWei) : undefined,
      amountCUSDT: amountCUSDT !== undefined ? Number(amountCUSDT) : undefined,
      maxPerCallRaw: p.maxPerCall,
      allowedMerchants: p.allowedMerchants,
      trustedDelegators: Array.isArray(trustedDelegators) ? trustedDelegators.map(String) : undefined,
      knownContacts: mergedContacts,
      ownerAddress: ownerAddress ? String(ownerAddress) : vault.ownerAddress,
      merchantAllowlistEnabled: p.merchantAllowlistEnabled,
      eip7702GuardEnabled: p.eip7702GuardEnabled,
      typedData: typedData && typeof typedData === "object" ? typedData : undefined,
      incomingPrompt: incomingPrompt ? String(incomingPrompt) : undefined,
      originUrl: originUrl ? String(originUrl) : undefined,
      rawMessage: rawMessage ? String(rawMessage) : undefined,
      authorizationList: Array.isArray(authorizationList) ? authorizationList : undefined,
    });

    // Optional live chain-aware eth_getCode check over Nym Mixnet
    let onChainCodeScan:
      | { checked: boolean; hasEip7702Delegation?: boolean; delegatedTo?: string | null; status?: string }
      | undefined;
    if (Boolean(checkOnChainCode) && ethers.isAddress(verdict.targetAddress)) {
      try {
        const scan = await scanEip7702Delegation({
          address: verdict.targetAddress,
          network: verdict.network,
          useMixnet: true,
        });
        onChainCodeScan = {
          checked: true,
          hasEip7702Delegation: scan.hasEip7702Delegation,
          delegatedTo: scan.delegatedTo,
          status: scan.status,
        };
        if (scan.hasEip7702Delegation && scan.status === "DELEGATED_WARNING") {
          verdict.allowed = false;
          verdict.riskLevel = "BLOCKED";
          verdict.isEip7702Trap = true;
          if (!verdict.detectedVectors.includes("ONCHAIN_EIP7702_INFECTED_TARGET")) {
            verdict.detectedVectors.push("ONCHAIN_EIP7702_INFECTED_TARGET");
          }
          verdict.blockedReasons.push(
            `Live eth_getCode confirms target ${verdict.targetAddress} has active EIP-7702 sweeper delegation -> ${scan.delegatedTo}`
          );
        }
      } catch {
        onChainCodeScan = { checked: false };
      }
    }

    if (!verdict.allowed) {
      metricsRegistry.recordBlockedVectors(verdict.detectedVectors);
      if (verdict.isEip7702Trap) {
        vault.blocked7702Total += 1;
        p.blocked7702Attempts += 1;
      }
      const guardTxHash = ethers.keccak256(
        ethers.toUtf8Bytes(`guard:${Date.now()}:${verdict.targetAddress}`)
      );
      vault.observerLogs.unshift({
        id: `guard-${Date.now().toString(36)}`,
        timestamp: new Date().toISOString(),
        mode: "nullcap",
        endpoint: "/security/guard-tx",
        observedIp: "Pre-Sign Guard (Blocked Locally)",
        ipLeaked: false,
        walletVisible: `${p.agentLabel} — Protected Pre-Sign`,
        amountOnChain: "0.00 cUSDT (Never Signed)",
        budgetCapVisible: `${p.handles.budgetCap.slice(0, 22)}... (Encrypted)`,
        headersExposed: {
          "Guard-Verdict": verdict.blockedReasons.join(" | "),
          "BscScan-Target": verdict.bscScanUrl,
        },
        verdictOnChain: `PRE-SIGN BLOCKED: ${verdict.decodedAction}`,
        txHash: guardTxHash,
        riskLevel: "PROTECTED",
      });
      persistence.insertAuditLog({
        category: "pre-sign-guard",
        severity: "critical",
        endpoint: "/api/security/guard-tx",
        verdict: `BLOCKED: ${verdict.decodedAction}`,
        vectors: verdict.detectedVectors,
        targetAddress: verdict.targetAddress,
        txHash: guardTxHash,
      });
      eventBus.emit({
        type: "guard_blocked",
        severity: "critical",
        title: `Pre-Sign Guard Blocked: ${verdict.decodedAction}`,
        detail: verdict.blockedReasons[0] || "Wallet drainer blocked pre-sign.",
        data: { vectors: verdict.detectedVectors, targetAddress: verdict.targetAddress },
      });
    } else {
      eventBus.emit({
        type: "guard_allowed",
        severity: "success",
        title: `Pre-Sign Guard Safe: ${verdict.decodedAction}`,
        detail: `Verified clean transaction to ${verdict.targetAddress}.`,
        data: { targetAddress: verdict.targetAddress },
      });
    }

    res.json(onChainCodeScan ? { ...verdict, onChainCodeScan } : verdict);
  });

  // Real 0-Gas EIP-7702 Sponsored Rescue Relayer (Chain 97)
  app.post(
    "/api/security/rescue/relay-7702",
    optionalAdminKeyGuard,
    liveChain97Limiter,
    async (req: Request, res: Response) => {
      try {
        const out = await relaySponsoredEip7702ClearOnChain97({
          victimAddress: String(req.body?.victimAddress || ""),
          authorization: req.body?.authorization,
        });
        persistence.insertAuditLog({
          category: "eip7702-rescue-relay",
          severity: "success",
          endpoint: "/api/security/rescue/relay-7702",
          verdict: "SPONSORED_0GAS_CLEARED",
          vectors: ["EIP7702_CLEAR_ZERO_ADDR"],
          targetAddress: out.victimAddress,
          txHash: out.txHash,
        });
        eventBus.emit({
          type: "chain97_live_tx",
          severity: "success",
          title: "0-Gas Sponsored EIP-7702 Rescue Relayed",
          detail: `Cleared ${out.victimAddress.slice(0, 10)}… back to 0x (${out.txHash.slice(0, 12)}…) with 0 tBNB victim gas.`,
          data: { txHash: out.txHash, bscScanUrl: out.bscScanUrl },
        });
        res.json(out);
      } catch (err: any) {
        res.status(400).json({ error: err?.message || "0-Gas EIP-7702 rescue relay failed" });
      }
    }
  );

  app.post("/api/security/rescue/inspect", async (req: Request, res: Response) => {
    try {
      const { address, network, simulateDrained } = req.body || {};
      const snapshot = await inspectWalletForRescue({
        address: String(address || vault.ownerAddress),
        network: network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet",
        simulateDrained: Boolean(simulateDrained),
      });
      res.json(snapshot);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Wallet rescue scan failed" });
    }
  });

  app.post("/api/security/rescue/revoke", async (req: Request, res: Response) => {
    try {
      const { address, network, threatIds, revokeAll, txHash } = req.body || {};
      const snapshot = await revokeWalletThreats({
        address: String(address || vault.ownerAddress),
        network: network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet",
        threatIds: Array.isArray(threatIds) ? threatIds.map(String) : undefined,
        revokeAll: Boolean(revokeAll),
        txHash: typeof txHash === "string" ? txHash : undefined,
      });
      res.json(snapshot);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Wallet revoke failed" });
    }
  });

  // World-First Nym-Private Zero-Day EVM Shadow-Fork Simulator ("Pre-Sign Time Machine")
  app.post("/api/security/simulate-shadow", async (req: Request, res: Response) => {
    try {
      const sim = await runNymShadowSimulation({
        from: req.body?.from ? String(req.body.from) : undefined,
        to: String(req.body?.to || ""),
        data: req.body?.data ? String(req.body.data) : "0x",
        valueWei: req.body?.valueWei !== undefined ? String(req.body.valueWei) : undefined,
        network: req.body?.network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet",
        userIntent: req.body?.userIntent ? String(req.body.userIntent) : undefined,
        useMixnet: req.body?.useMixnet !== false,
      });
      persistence.insertAuditLog({
        category: "nym-shadow-simulator",
        severity:
          sim.overallVerdict === "BLOCKED_DRAINER" || sim.overallVerdict === "ZERO_DAY_RISK_DETECTED"
            ? "critical"
            : sim.overallVerdict === "WOULD_REVERT"
              ? "warning"
              : "info",
        endpoint: "/api/security/simulate-shadow",
        verdict: `${sim.overallVerdict} (${sim.functionSelector})`,
        vectors: sim.staticGuardVectors,
        targetAddress: sim.to,
      });
      res.json(sim);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Nym Shadow-Fork simulation failed" });
    }
  });

  // Unified 1-Box Smart Anti-Drain Endpoint (auto-detects Website URL, 0x Wallet/Contract, Calldata/TypedData JSON, or Prompt)
  app.post("/api/security/smart-check", async (req: Request, res: Response) => {
    try {
      const rawInput = String(req.body?.input || req.body?.query || req.body?.url || req.body?.address || "").trim();
      const result = await runSmartAntiDrainCheck({
        input: rawInput,
        network: req.body?.network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet",
        simulateDrained: Boolean(req.body?.simulateDrained),
        ownerAddress: req.body?.ownerAddress ? String(req.body.ownerAddress) : vault.ownerAddress,
      });

      persistence.insertAuditLog({
        category: "smart-anti-drain",
        severity: result.safe ? "info" : "critical",
        endpoint: "/api/security/smart-check",
        verdict: `${result.detectedType.toUpperCase()}: ${result.headline}`,
        vectors: result.detectedVectors,
        targetAddress: /^0x[0-9a-fA-F]{40}$/.test(rawInput) ? rawInput : undefined,
      });

      if (!result.safe) {
        metricsRegistry.recordBlockedVectors(result.detectedVectors);
        eventBus.emit({
          type: "guard_blocked",
          severity: "critical",
          title: result.headline,
          detail: result.plainSummary,
          data: { detectedType: result.detectedType, vectors: result.detectedVectors },
        });
      }

      res.json(result);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Smart anti-drain check failed" });
    }
  });

  // Phishing Domain / Homoglyph / Typosquatting Analyzer (MetaMask / ScamSniffer clean-room pattern)
  app.post("/api/security/check-domain", (req: Request, res: Response) => {
    const rawUrl = String(req.body?.url || req.body?.originUrl || req.body?.domain || "").trim();
    if (!rawUrl) {
      res.status(400).json({ error: "Provide `url` or `domain` to inspect" });
      return;
    }
    const verdict = analyzeDappOriginUrl(rawUrl);
    persistence.insertAuditLog({
      category: "phishing-domain",
      severity: verdict.allowed ? "info" : "critical",
      endpoint: "/api/security/check-domain",
      verdict: verdict.allowed
        ? `SAFE_DOMAIN (${verdict.hostname})`
        : `PHISHING_BLOCKED (${verdict.hostname})`,
      vectors: verdict.detectedVectors,
    });
    if (!verdict.allowed) {
      metricsRegistry.recordBlockedVectors(verdict.detectedVectors);
      eventBus.emit({
        type: "guard_blocked",
        severity: "critical",
        title: `Phishing Domain Blocked (${verdict.hostname})`,
        detail: verdict.reasons[0] || "Lookalike / homoglyph drainer site detected.",
      });
    }
    res.json({ ok: true, ...verdict });
  });

  app.get("/api/security/threat-intel", (_req: Request, res: Response) => {
    res.json(getThreatIntelSummary());
  });

  // SQL-Backed Security Audit Log Explorer
  app.get("/api/audit-logs", (req: Request, res: Response) => {
    const severity = req.query.severity ? String(req.query.severity) : undefined;
    const category = req.query.category ? String(req.query.category) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 50;
    const logs = persistence.queryAuditLogs({ severity, category, limit });
    res.json({
      engine: persistence.engine,
      totalStored: persistence.getAuditLogCount(),
      returned: logs.length,
      logs,
    });
  });
}
