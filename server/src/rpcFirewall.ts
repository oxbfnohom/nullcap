import { ethers } from "ethers";
import {
  PANCAKESWAP_V3_ROUTER,
  TxFirewallVerdict,
  evaluatePreSignGuard,
} from "./txFirewall";

export interface RpcFirewallContext {
  network: "bsc-mainnet" | "bsc-testnet";
  knownContacts: string[];
  allowedMerchants?: string[];
  strictAllowlist?: boolean;
  ownerAddress?: string;
}

export interface RpcFirewallDecision {
  allowed: boolean;
  inspected: boolean;
  method?: string;
  rpcId?: string | number | null;
  verdict?: TxFirewallVerdict;
  jsonRpcError?: {
    jsonrpc: "2.0";
    id: string | number | null;
    error: {
      code: number;
      message: string;
      data: {
        firewall: "nullcap-rpc-anti-drain";
        method: string;
        decodedAction: string;
        detectedVectors: string[];
        blockedReasons: string[];
        targetAddress: string;
        bscScanUrl: string;
      };
    };
  };
}

function safeParseTypedData(raw: unknown): Record<string, any> | undefined {
  if (!raw) return undefined;
  if (typeof raw === "object") return raw as Record<string, any>;
  if (typeof raw === "string") {
    try {
      const parsed = JSON.parse(raw);
      return typeof parsed === "object" && parsed !== null ? parsed : undefined;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

function parseHexBigIntSafe(v: unknown): string | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  try {
    return BigInt(String(v)).toString();
  } catch {
    return undefined;
  }
}

/**
 * Inspects a single JSON-RPC 2.0 request at the RPC Proxy layer BEFORE forwarding through Nym Mixnet -> BSC.
 * Decodes real RLP-signed `eth_sendRawTransaction` (including Type-4 EIP-7702), `eth_sendTransaction`,
 * `eth_sign`, and `eth_signTypedData_v4` through NullCap's 10-Vector Zero-False-Positive Firewall.
 */
function inspectSingleRpcCall(
  rpcReq: any,
  ctx: RpcFirewallContext
): RpcFirewallDecision {
  if (!rpcReq || typeof rpcReq !== "object") {
    return { allowed: true, inspected: false };
  }

  const method = String(rpcReq.method || "").trim();
  const id = rpcReq.id ?? null;
  const params = Array.isArray(rpcReq.params) ? rpcReq.params : [];

  const mergedContacts = Array.from(
    new Set([PANCAKESWAP_V3_ROUTER, ...ctx.knownContacts.filter((a) => ethers.isAddress(a))])
  );

  // Generic wallet RPC baseline intent: allows legit exact approve, swap, transfer, revoke, and NFT sells,
  // while STILL blocking all 10 drainer vectors (EIP-7702 Type-4, unlimited approve, unverified NFT setApprovalForAll,
  // Permit2 unlimited, Seaport $0, blind eth_sign, multicall hidden drain, address poisoning).
  const rpcBaseIntent = "swap trade approve pay transfer sell nft revoke";
  const highNativeCap = (1_000n * 10n ** 18n).toString();

  // 1. eth_sendRawTransaction — Real RLP Decode via ethers.Transaction.from(rawHex)
  if (method === "eth_sendRawTransaction") {
    const rawHex = typeof params[0] === "string" ? params[0].trim() : "";
    if (!rawHex || !rawHex.startsWith("0x")) {
      return { allowed: true, inspected: false, method, rpcId: id };
    }

    let targetAddress = ethers.ZeroAddress;
    let calldata = "0x";
    let txType = 2;
    let chainId: number = ctx.network === "bsc-mainnet" ? 56 : 97;
    let valueWei: string | undefined;
    let authorizationList: Array<{ chainId: number; address: string }> | undefined;

    try {
      const tx = ethers.Transaction.from(rawHex);
      if (tx.to) targetAddress = tx.to;
      if (tx.data) calldata = tx.data;
      if (typeof tx.type === "number") txType = tx.type;
      if (tx.chainId !== undefined && tx.chainId !== null) chainId = Number(tx.chainId);
      if (tx.value !== undefined && tx.value !== null) valueWei = tx.value.toString();
      if (Array.isArray(tx.authorizationList) && tx.authorizationList.length > 0) {
        authorizationList = tx.authorizationList.map((a: any) => ({
          chainId: Number(a?.chainId ?? 0),
          address: String(a?.address || ethers.ZeroAddress),
        }));
      }
    } catch {
      // Defense-in-depth: if raw envelope starts with 0x04 (EIP-7702 Type-4) even if malformed/unparseable
      if (rawHex.toLowerCase().startsWith("0x04")) {
        txType = 4;
        calldata = "0xef0100";
      } else {
        return { allowed: true, inspected: false, method, rpcId: id };
      }
    }

    const verdict = evaluatePreSignGuard({
      userIntent: rpcBaseIntent,
      targetAddress,
      network: ctx.network,
      rpcMethod: method,
      txType,
      chainId,
      calldata,
      valueWei,
      maxNativeValueWei: highNativeCap,
      knownContacts: mergedContacts,
      allowedMerchants: ctx.strictAllowlist ? ctx.allowedMerchants : undefined,
      merchantAllowlistEnabled: Boolean(ctx.strictAllowlist),
      eip7702GuardEnabled: true,
      ownerAddress: ctx.ownerAddress,
      authorizationList,
    });

    if (!verdict.allowed) {
      return {
        allowed: false,
        inspected: true,
        method,
        rpcId: id,
        verdict,
        jsonRpcError: buildBlockedJsonRpcError(id, method, verdict),
      };
    }
    return { allowed: true, inspected: true, method, rpcId: id, verdict };
  }

  // 2. eth_sendTransaction
  if (method === "eth_sendTransaction") {
    const txObj = params[0] && typeof params[0] === "object" ? params[0] : {};
    const targetAddress = String(txObj.to || ethers.ZeroAddress);
    const calldata = String(txObj.data || txObj.input || "0x");
    const txType = txObj.type !== undefined ? Number(txObj.type) : 2;
    const chainId =
      txObj.chainId !== undefined
        ? Number(txObj.chainId)
        : ctx.network === "bsc-mainnet"
          ? 56
          : 97;
    const valueWei = parseHexBigIntSafe(txObj.value);
    const authorizationList = Array.isArray(txObj.authorizationList)
      ? txObj.authorizationList.map((a: any) => ({
          chainId: Number(a?.chainId ?? 0),
          address: String(a?.address || ethers.ZeroAddress),
        }))
      : undefined;

    const verdict = evaluatePreSignGuard({
      userIntent: rpcBaseIntent,
      targetAddress,
      network: ctx.network,
      rpcMethod: method,
      txType,
      chainId,
      calldata,
      valueWei,
      maxNativeValueWei: highNativeCap,
      knownContacts: mergedContacts,
      allowedMerchants: ctx.strictAllowlist ? ctx.allowedMerchants : undefined,
      merchantAllowlistEnabled: Boolean(ctx.strictAllowlist),
      eip7702GuardEnabled: true,
      ownerAddress: ctx.ownerAddress,
      authorizationList,
    });

    if (!verdict.allowed) {
      return {
        allowed: false,
        inspected: true,
        method,
        rpcId: id,
        verdict,
        jsonRpcError: buildBlockedJsonRpcError(id, method, verdict),
      };
    }
    return { allowed: true, inspected: true, method, rpcId: id, verdict };
  }

  // 3. eth_sign (blind hash signing)
  if (method === "eth_sign") {
    const verdict = evaluatePreSignGuard({
      userIntent: rpcBaseIntent,
      targetAddress: ethers.ZeroAddress,
      network: ctx.network,
      rpcMethod: "eth_sign",
      knownContacts: mergedContacts,
      merchantAllowlistEnabled: false,
    });
    return {
      allowed: false,
      inspected: true,
      method,
      rpcId: id,
      verdict,
      jsonRpcError: buildBlockedJsonRpcError(id, method, verdict),
    };
  }

  // 3b. personal_sign (allow readable EIP-4361 SIWE login, block raw 32-byte blind hash smuggling!)
  if (method === "personal_sign") {
    const rawMsg = typeof params[0] === "string" ? params[0] : "";
    const verdict = evaluatePreSignGuard({
      userIntent: rpcBaseIntent,
      targetAddress: ethers.ZeroAddress,
      network: ctx.network,
      rpcMethod: "personal_sign",
      rawMessage: rawMsg,
      knownContacts: mergedContacts,
      merchantAllowlistEnabled: false,
    });
    if (!verdict.allowed) {
      return {
        allowed: false,
        inspected: true,
        method,
        rpcId: id,
        verdict,
        jsonRpcError: buildBlockedJsonRpcError(id, method, verdict),
      };
    }
    return { allowed: true, inspected: true, method, rpcId: id, verdict };
  }

  // 4. eth_signTypedData_v4 (Permit2 / Seaport phishing check)
  if (method === "eth_signTypedData_v4" || method === "eth_signTypedData") {
    const typedData = safeParseTypedData(params[1] ?? params[0]);
    if (!typedData) {
      return { allowed: true, inspected: false, method, rpcId: id };
    }
    const targetAddress = String(
      typedData?.domain?.verifyingContract ||
        typedData?.message?.spender ||
        typedData?.message?.details?.spender ||
        ethers.ZeroAddress
    );

    const verdict = evaluatePreSignGuard({
      userIntent: rpcBaseIntent,
      targetAddress,
      network: ctx.network,
      rpcMethod: "eth_signTypedData_v4",
      typedData,
      knownContacts: mergedContacts,
      allowedMerchants: ctx.strictAllowlist ? ctx.allowedMerchants : undefined,
      merchantAllowlistEnabled: Boolean(ctx.strictAllowlist),
      ownerAddress: ctx.ownerAddress,
    });

    if (!verdict.allowed) {
      return {
        allowed: false,
        inspected: true,
        method,
        rpcId: id,
        verdict,
        jsonRpcError: buildBlockedJsonRpcError(id, method, verdict),
      };
    }
    return { allowed: true, inspected: true, method, rpcId: id, verdict };
  }

  // Read-only RPC calls (eth_call, eth_blockNumber, eth_getBalance, eth_chainId, etc.) pass straight to Nym Mixnet
  return { allowed: true, inspected: false, method, rpcId: id };
}

function buildBlockedJsonRpcError(
  id: string | number | null,
  method: string,
  verdict: TxFirewallVerdict
) {
  return {
    jsonrpc: "2.0" as const,
    id,
    error: {
      code: -32003,
      message: `NullCap RPC Anti-Drain Firewall BLOCKED (${verdict.detectedVectors.join(", ") || "THREAT"}): ${verdict.blockedReasons[0] || verdict.decodedAction}`,
      data: {
        firewall: "nullcap-rpc-anti-drain" as const,
        method,
        decodedAction: verdict.decodedAction,
        detectedVectors: verdict.detectedVectors,
        blockedReasons: verdict.blockedReasons,
        targetAddress: verdict.targetAddress,
        bscScanUrl: verdict.bscScanUrl,
      },
    },
  };
}

/**
 * Inspects either a single JSON-RPC object OR a JSON-RPC batch array.
 * If ANY item in a batch is a malicious drainer, rejects the blocked item cleanly before broadcast.
 */
export function inspectJsonRpcPayload(
  payload: unknown,
  ctx: RpcFirewallContext
): RpcFirewallDecision {
  if (Array.isArray(payload)) {
    let anyInspected = false;
    for (const item of payload) {
      const decision = inspectSingleRpcCall(item, ctx);
      if (decision.inspected) anyInspected = true;
      if (!decision.allowed) return decision;
    }
    return { allowed: true, inspected: anyInspected };
  }
  return inspectSingleRpcCall(payload, ctx);
}
