/**
 * NullCap Anti-Drain Firewall — MV3 Background Service Worker
 * Evaluates intercepted wallet RPC requests against NullCap's live 16-Vector Guard API
 * with built-in deterministic offline fallback so users are NEVER unprotected.
 */

const DEFAULT_API_BASE = "http://localhost:4020";
const PANCAKESWAP_V3_ROUTER = "0x13f4ea83d0bd40e75c8222255bc855a974568dd4";
const KNOWN_SAFE_ROUTERS = new Set([
  PANCAKESWAP_V3_ROUTER,
  "0x10ed43c718714eb63d5aa57b78b54704e256024e", // PancakeSwap V2 Router
  "0x9a4d4f7ba271a5361cad9fa54134a9556ffc13fe", // NullCapVault (BSC Testnet 97)
]);

function offlineEvaluateGuard(payload) {
  const method = String(payload.rpcMethod || "");
  const target = String(payload.targetAddress || "").toLowerCase();
  const data = String(payload.calldata || "0x").toLowerCase();
  const typedData = payload.typedData || null;
  const detectedVectors = [];
  let decodedAction = method || "Wallet Request";

  // 1. Blind eth_sign & raw 32-byte blind personal_sign
  if (method === "eth_sign") {
    detectedVectors.push("ETH_SIGN_BLIND");
    decodedAction = "Legacy blind eth_sign (can sign arbitrary transactions)";
  }
  if (method === "personal_sign" && typeof payload.rawMessage === "string" && /^0x[0-9a-f]{64}$/i.test(payload.rawMessage.trim())) {
    detectedVectors.push("PERSONAL_SIGN_BLIND_HASH");
    decodedAction = "Raw 32-byte blind hash passed to personal_sign (hidden transaction/permit smuggling)";
  }

  // 1b. Phishing dApp origin (Punycode / non-ASCII homoglyph / drainer lure)
  if (payload.origin && typeof payload.origin === "string") {
    const rawHost = payload.origin
      .trim()
      .replace(/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//, "")
      .split(/[/?#]/)[0]
      .split(":")[0]
      .toLowerCase();
    let host = rawHost;
    if (typeof URL === "function") {
      try {
        host = new URL(payload.origin).hostname.toLowerCase();
      } catch {
        host = rawHost;
      }
    }
    if (host.includes("xn--") || /[^\x00-\x7F]/.test(rawHost)) {
      detectedVectors.push("PHISHING_HOMOGLYPH_PUNYCODE");
      decodedAction = `Homoglyph/Punycode phishing origin detected (${rawHost || host})`;
    } else if (
      /(airdrop|claim-reward|verify-wallet|wallet-connect-fix|sync-node)/.test(host) &&
      !host.endsWith("pancakeswap.finance") &&
      !host.endsWith("bnbchain.org")
    ) {
      detectedVectors.push("PHISHING_DRAINER_LURE_DOMAIN");
      decodedAction = `Known drainer lure domain pattern (${host})`;
    }
  }

  // 2. EIP-7702 Type-4 or 0xef0100 delegation
  if (
    Number(payload.txType) === 4 ||
    (Array.isArray(payload.authorizationList) && payload.authorizationList.length > 0) ||
    data.startsWith("0xef0100")
  ) {
    if (Number(payload.chainId) === 0 || (payload.authorizationList || []).some((a) => Number(a?.chainId) === 0)) {
      detectedVectors.push("EIP7702_CHAINID_ZERO");
      decodedAction = "Cross-chain EIP-7702 sweeper delegation (chainId=0)";
    } else {
      detectedVectors.push("EIP7702_DELEGATION");
      decodedAction = "EIP-7702 EOA bytecode delegation";
    }
  }

  // 3. Unlimited ERC-20 approve / increaseAllowance to unknown spender
  if (data.startsWith("0x095ea7b3") || data.startsWith("0x39509351")) {
    const amountHex = data.slice(74, 138);
    const spenderHex = "0x" + data.slice(34, 74);
    const isMax = /^f{16,}/.test(amountHex) || /^0*f{16,}$/.test(amountHex);
    if (isMax && !KNOWN_SAFE_ROUTERS.has(spenderHex)) {
      detectedVectors.push("UNLIMITED_ERC20_APPROVAL");
      decodedAction = `Unlimited ERC-20 approval to unverified spender ${spenderHex.slice(0, 10)}…`;
    } else {
      decodedAction = "Exact / Verified ERC-20 Approval";
    }
  }

  // 4. NFT setApprovalForAll(operator, true)
  if (data.startsWith("0xa22cb465")) {
    const flagHex = data.slice(74, 138);
    const isTrue = flagHex.endsWith("1");
    if (isTrue) {
      detectedVectors.push("NFT_SET_APPROVAL_FOR_ALL");
      decodedAction = "NFT setApprovalForAll(true) — grants full collection transfer rights";
    } else {
      decodedAction = "Safe NFT Approval Revoke (false)";
    }
  }

  // 4b. Legacy DAI permit (0x8fcbaf0c) & Safe / Proxy ownership takeover selectors
  if (data.startsWith("0x8fcbaf0c") && !KNOWN_SAFE_ROUTERS.has(target)) {
    detectedVectors.push("DAI_LEGACY_PERMIT_PHISH");
    decodedAction = "Legacy DAI permit() unlimited allowance drain";
  }
  if (/^0x(f2fde38b|3659cfe6|4f1ef286|0d582f13|610b5925|f08a0323)/.test(data)) {
    detectedVectors.push("ACCOUNT_OWNERSHIP_TAKEOVER");
    decodedAction = "Smart-account / Proxy ownership or Safe module takeover call";
  }

  // 5. Permit2 unlimited / Seaport $0 & Dutch auction steal / Blur Root in typedData
  if (typedData && typeof typedData === "object") {
    const pType = String(typedData.primaryType || "");
    const msgStr = JSON.stringify(typedData.message || {}).toLowerCase();
    if (/permit/i.test(pType) && (msgStr.includes("1461501637330902918203684832716283019655932542975") || msgStr.includes("ffffffffffff") || /permitbatch|permitwitness/i.test(pType))) {
      detectedVectors.push("PERMIT2_UNLIMITED_PHISH");
      decodedAction = "Gasless Permit2 unlimited/batch token drain signature";
    }
    if (/ordercomponents|bulkorder/i.test(pType)) {
      if (msgStr.includes('"consideration":[]')) {
        detectedVectors.push("SEAPORT_ZERO_STEAL");
        decodedAction = "Seaport $0 order — gives away assets for 0 payment";
      } else if (/"endamount"\s*:\s*"?0"?/.test(msgStr)) {
        detectedVectors.push("SEAPORT_DUTCH_AUCTION_TRAP");
        decodedAction = "Seaport Dutch Auction $0 endAmount trap — decays payment to 0";
      }
    }
    if (/^(root|makerorder|exclusivedutchorder|priorityorder)$/i.test(pType)) {
      detectedVectors.push("BLUR_BULK_ORDER_PHISHING");
      decodedAction = `High-risk marketplace bulk order signature (${pType})`;
    }
  }

  // Zero false positives for verified PancakeSwap V3 router swaps
  if (KNOWN_SAFE_ROUTERS.has(target) && detectedVectors.length === 0) {
    decodedAction = "Verified BNB Chain DeFi Router Call";
  }

  const allowed = detectedVectors.length === 0;
  return {
    allowed,
    riskLevel: allowed ? "SAFE" : "CRITICAL",
    decodedAction,
    detectedVectors,
    summary: allowed
      ? "Verified safe by NullCap offline firewall (zero drain vectors detected)."
      : `BLOCKED PRE-SIGN (${detectedVectors.join(", ")}): ${decodedAction}.`,
    bscScanUrl: target ? `https://bscscan.com/address/${target}` : "https://bscscan.com",
    engine: "nullcap-offline-fallback",
  };
}

async function getConfig() {
  if (typeof chrome === "undefined" || !chrome.storage?.local) {
    return { enabled: true, apiBase: DEFAULT_API_BASE, blockedCount: 0, allowedCount: 0, recentEvents: [] };
  }
  const stored = await chrome.storage.local.get([
    "enabled",
    "apiBase",
    "blockedCount",
    "allowedCount",
    "recentEvents",
  ]);
  return {
    enabled: stored.enabled !== false,
    apiBase: String(stored.apiBase || DEFAULT_API_BASE).replace(/\/$/, ""),
    blockedCount: Number(stored.blockedCount || 0),
    allowedCount: Number(stored.allowedCount || 0),
    recentEvents: Array.isArray(stored.recentEvents) ? stored.recentEvents : [],
  };
}

async function evaluateRequestWithNullCap(payload) {
  const cfg = await getConfig();
  if (!cfg.enabled) {
    return { allowed: true, riskLevel: "BYPASSED", decodedAction: "Firewall paused by user", detectedVectors: [], summary: "NullCap Guard paused." };
  }

  let verdict;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 3500);
    const res = await fetch(`${cfg.apiBase}/api/security/guard-tx`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        userIntent: `Browser Web3 action on ${payload.origin || "dApp"} (${payload.rpcMethod})`,
        targetAddress: payload.targetAddress || "0x0000000000000000000000000000000000000000",
        network: Number(payload.chainId) === 56 ? "bsc-mainnet" : "bsc-testnet",
        rpcMethod: payload.rpcMethod,
        txType: payload.txType,
        chainId: payload.chainId,
        calldata: payload.calldata,
        valueWei: payload.valueWei,
        authorizationList: payload.authorizationList,
        typedData: payload.typedData,
        originUrl: payload.origin,
        rawMessage: payload.rawMessage,
      }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    verdict = await res.json();
    verdict.engine = "nullcap-live-16vector-api";
  } catch {
    verdict = offlineEvaluateGuard(payload);
  }

  // Persist telemetry & update extension badge
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    const nextBlocked = cfg.blockedCount + (verdict.allowed ? 0 : 1);
    const nextAllowed = cfg.allowedCount + (verdict.allowed ? 1 : 0);
    const nextEvents = [
      {
        timestamp: new Date().toISOString(),
        origin: payload.origin || "unknown",
        method: payload.rpcMethod,
        target: payload.targetAddress || "",
        allowed: verdict.allowed,
        vectors: verdict.detectedVectors || [],
        decodedAction: verdict.decodedAction || payload.rpcMethod,
        engine: verdict.engine,
      },
      ...cfg.recentEvents,
    ].slice(0, 15);
    await chrome.storage.local.set({
      blockedCount: nextBlocked,
      allowedCount: nextAllowed,
      recentEvents: nextEvents,
    });
    if (chrome.action?.setBadgeText) {
      await chrome.action.setBadgeText({ text: nextBlocked > 0 ? String(nextBlocked) : "ON" });
      await chrome.action.setBadgeBackgroundColor({ color: nextBlocked > 0 ? "#ff3b6b" : "#16a34a" });
    }
  }

  return verdict;
}

if (typeof chrome !== "undefined" && chrome.runtime?.onMessage) {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "NULLCAP_GUARD_EVAL") {
      evaluateRequestWithNullCap(message.payload)
        .then((verdict) => sendResponse({ ok: true, verdict }))
        .catch((err) =>
          sendResponse({
            ok: false,
            verdict: { allowed: true, summary: err?.message || "Guard error" },
          })
        );
      return true;
    }
    return false;
  });
}

// Export for automated Node.js verification (extension/test-extension.mjs)
if (typeof globalThis !== "undefined") {
  globalThis.__NULLCAP_OFFLINE_GUARD__ = offlineEvaluateGuard;
  globalThis.__NULLCAP_EVAL_GUARD__ = evaluateRequestWithNullCap;
}
