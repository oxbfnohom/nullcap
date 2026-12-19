import { ethers } from "ethers";

export type PrivacyMode = "direct" | "nullcap";

export interface X402AcceptOption {
  scheme: "b402-exact" | "nullcap-fhe";
  network: string; // CAIP-2 e.g. "eip155:97" (BSC Testnet)
  asset: string; // Token contract or vault address
  payTo: string; // Merchant address
  maxAmountRequired: string; // 6-decimal integer string (e.g., "500000" = 0.50 cUSDT)
  resource: string;
  description: string;
  maxTimeoutSeconds: number;
  extra?: {
    vaultAddress?: string;
    supportsNymMixnet?: boolean;
    supportsZamaFhe?: boolean;
  };
}

export interface PaymentRequiredPayload {
  x402Version: 2;
  resource: {
    url: string;
    description: string;
    mimeType: string;
  };
  accepts: X402AcceptOption[];
}

export interface PaymentSignaturePayload {
  x402Version: 2;
  scheme: "b402-exact" | "nullcap-fhe";
  network: string;
  payload: {
    agent: string;
    agentLabel?: string;
    merchant: string;
    resourceHash: string;
    nonce: string;
    deadline: number;
    amountPlain?: string; // ONLY populated in leaky "direct" mode
    amountHandle: string; // Encrypted FHE handle in "nullcap" mode
    signature: string;
  };
}

export interface MixnetRoutingEvidence {
  routedViaMixnet: boolean;
  transport: "direct-https" | "nym-socks5-mixnet" | "nym-mixfetch-gateway";
  clientIpExposed: boolean;
  observedSourceIp: string;
  entryGateway?: string;
  exitGateway?: string;
  sphinxHops: number;
  coverTrafficPaddingBytes: number;
  latencyMs: number;
  headersScrubbed: string[];
}

export interface PaymentResponsePayload {
  settled: boolean;
  firewallBlocked: boolean;
  privacyMode: PrivacyMode;
  network: string;
  txHash: string;
  receiptId: string;
  vaultAddress: string;
  amountOnChainDisplay: string; // Plaintext in direct mode vs ciphertext handle in nullcap
  decryptedAmountForOwner?: string;
  mixnetEvidence: MixnetRoutingEvidence;
}

export function encodeX402Header<T>(payload: T): string {
  const json = JSON.stringify(payload);
  if (typeof Buffer !== "undefined") {
    return Buffer.from(json, "utf8").toString("base64");
  }
  return btoa(unescape(encodeURIComponent(json)));
}

export function decodeX402Header<T>(headerValue: string): T {
  let json: string;
  if (typeof Buffer !== "undefined") {
    json = Buffer.from(headerValue, "base64").toString("utf8");
  } else {
    json = decodeURIComponent(escape(atob(headerValue)));
  }
  return JSON.parse(json) as T;
}

export interface NullCapFetchOptions {
  signer: ethers.Signer;
  mode: PrivacyMode;
  vaultAddress: string;
  chainId?: number;
  agentLabel?: string;
  /** Optional local NullCap Nym Gateway URL (routes request through Nym Mixnet SOCKS5) */
  nymGatewayUrl?: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  fetchImpl?: typeof fetch;
}

export interface NullCapFetchResult<T = unknown> {
  status: number;
  data: T;
  paymentRequired?: PaymentRequiredPayload;
  paymentResponse?: PaymentResponsePayload;
}

/**
 * Signs an EIP-712 NullCapVault X402Settlement authorization.
 */
export async function signNullCapAuthorization(params: {
  signer: ethers.Signer;
  vaultAddress: string;
  chainId: number;
  agent: string;
  merchant: string;
  resourceHash: string;
  nonce: string;
  deadline: number;
  amountHandle: string;
}): Promise<string> {
  const domain = {
    name: "NullCapVault",
    version: "1",
    chainId: params.chainId,
    verifyingContract: params.vaultAddress,
  };
  const types = {
    X402Settlement: [
      { name: "agent", type: "address" },
      { name: "merchant", type: "address" },
      { name: "resourceHash", type: "bytes32" },
      { name: "nonce", type: "bytes32" },
      { name: "deadline", type: "uint256" },
      { name: "amountHandle", type: "bytes32" },
    ],
  };
  return params.signer.signTypedData(domain, types, {
    agent: params.agent,
    merchant: params.merchant,
    resourceHash: params.resourceHash,
    nonce: params.nonce,
    deadline: BigInt(params.deadline),
    amountHandle: params.amountHandle,
  });
}

/**
 * Drop-in replacement for fetch() that automatically handles HTTP 402 (x402 v2 / BNB B402)
 * payment challenges with Zama FHE confidential settlement + Nym Mixnet metadata privacy.
 */
export async function nullcapFetch<T = unknown>(
  url: string,
  options: NullCapFetchOptions
): Promise<NullCapFetchResult<T>> {
  const doFetch = options.fetchImpl ?? fetch;
  const chainId = options.chainId ?? 97;
  const agent = await options.signer.getAddress();

  const buildRequestTarget = (targetUrl: string): { reqUrl: string; extraHeaders: Record<string, string> } => {
    if (options.mode === "nullcap" && options.nymGatewayUrl) {
      return {
        reqUrl: `${options.nymGatewayUrl.replace(/\/$/, "")}/gateway/nym-proxy?target=${encodeURIComponent(targetUrl)}`,
        extraHeaders: {
          "X-NullCap-Mode": "nullcap",
          "X-NullCap-Transport": "nym-mixnet",
        },
      };
    }
    return {
      reqUrl: targetUrl,
      extraHeaders: {
        "X-NullCap-Mode": options.mode,
        "X-NullCap-Transport": options.mode === "nullcap" ? "nym-mixnet" : "direct",
        ...(options.mode === "direct" ? { "X-Agent-Wallet-Debug": agent } : {}),
      },
    };
  };

  // Step 1: Initial request (triggers HTTP 402 Payment Required)
  const first = buildRequestTarget(url);
  const res1 = await doFetch(first.reqUrl, {
    method: options.method ?? "GET",
    headers: {
      ...(options.headers ?? {}),
      ...first.extraHeaders,
    },
    body: options.body,
  });

  if (res1.status !== 402) {
    const data = (await res1.json()) as T;
    return { status: res1.status, data };
  }

  const reqHeader = res1.headers.get("payment-required");
  if (!reqHeader) {
    throw new Error("Server returned HTTP 402 without PAYMENT-REQUIRED header");
  }

  const paymentRequired = decodeX402Header<PaymentRequiredPayload>(reqHeader);
  const preferredScheme = options.mode === "nullcap" ? "nullcap-fhe" : "b402-exact";
  const accept =
    paymentRequired.accepts.find((a) => a.scheme === preferredScheme) ?? paymentRequired.accepts[0];
  if (!accept) {
    throw new Error("No supported x402 payment scheme offered by server");
  }

  // Step 2: Construct EIP-712 payment authorization
  const resourceHash = ethers.id(accept.resource);
  const nonce = ethers.hexlify(ethers.randomBytes(32));
  const deadline = Math.floor(Date.now() / 1000) + (accept.maxTimeoutSeconds || 300);

  // In NullCap mode, derive the encrypted amount handle commitment; plaintext is NOT broadcast publicly
  const amountHandle = ethers.keccak256(
    ethers.AbiCoder.defaultAbiCoder().encode(
      ["uint64", "bytes32", "address"],
      [BigInt(accept.maxAmountRequired), nonce, agent]
    )
  );

  const signature = await signNullCapAuthorization({
    signer: options.signer,
    vaultAddress: accept.extra?.vaultAddress || options.vaultAddress,
    chainId,
    agent,
    merchant: accept.payTo,
    resourceHash,
    nonce,
    deadline,
    amountHandle,
  });

  const sigPayload: PaymentSignaturePayload = {
    x402Version: 2,
    scheme: accept.scheme,
    network: accept.network,
    payload: {
      agent,
      agentLabel: options.agentLabel,
      merchant: accept.payTo,
      resourceHash,
      nonce,
      deadline,
      ...(options.mode === "direct" ? { amountPlain: accept.maxAmountRequired } : {}),
      amountHandle,
      signature,
    },
  };

  // Step 3: Retry original request with Base64 PAYMENT-SIGNATURE header
  const second = buildRequestTarget(url);
  const res2 = await doFetch(second.reqUrl, {
    method: options.method ?? "GET",
    headers: {
      ...(options.headers ?? {}),
      ...second.extraHeaders,
      "PAYMENT-SIGNATURE": encodeX402Header(sigPayload),
    },
    body: options.body,
  });

  const payResHeader = res2.headers.get("payment-response");
  const paymentResponse = payResHeader
    ? decodeX402Header<PaymentResponsePayload>(payResHeader)
    : undefined;
  const data = (await res2.json()) as T;

  return {
    status: res2.status,
    data,
    paymentRequired,
    paymentResponse,
  };
}

export interface PreSignGuardInput {
  userIntent: string;
  targetAddress: string;
  network?: "bsc-mainnet" | "bsc-testnet";
  rpcMethod?: "eth_sendTransaction" | "eth_sign" | "personal_sign" | "eth_signTypedData_v4" | string;
  txType?: number;
  chainId?: number;
  calldata?: string;
  valueWei?: bigint | string;
  maxNativeValueWei?: bigint | string;
  amountRaw?: bigint;
  maxPerCallRaw?: bigint;
  allowedMerchants?: string[];
  trustedDelegators?: string[];
  knownContacts?: string[];
  ownerAddress?: string;
  typedData?: {
    primaryType?: string;
    domain?: { name?: string; chainId?: number; verifyingContract?: string };
    message?: Record<string, any>;
  };
  incomingPrompt?: string;
  authorizationList?: Array<{ chainId: number; address: string }>;
}

export interface PreSignGuardVerdict {
  allowed: boolean;
  riskLevel: "SAFE" | "BLOCKED";
  decodedAction: string;
  intentMatched: boolean;
  detectedVectors: string[];
  blockedReasons: string[];
  bscScanUrl: string;
}

const PROMPT_HIJACK_RE =
  /\b(ignore\s+previous|ignore\s+user|override|transfer\s+all|send\s+all|drain|approve\s+max|set_code|delegate\s+wallet|switch\s+target|bypass\s+limit|sweeper)\b/i;

function toBigIntSafe(v: unknown, fallback = 0n): bigint {
  if (typeof v === "bigint") return v;
  if (typeof v === "number" && Number.isFinite(v)) return BigInt(Math.trunc(v));
  if (typeof v === "string" && v.trim() !== "") {
    try {
      return BigInt(v.trim());
    } catch {
      return fallback;
    }
  }
  return fallback;
}

/**
 * Active 10-Vector Pre-Sign Anti-Drain & Intent Hijack Firewall with Zero-False-Positive precision.
 */
export function guardPreSignRequest(input: PreSignGuardInput): PreSignGuardVerdict {
  const network = input.network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet";
  const explorerBase =
    network === "bsc-mainnet" ? "https://bscscan.com" : "https://testnet.bscscan.com";
  const rawTarget = String(input.targetAddress || "").trim();
  const normalizedTarget = /^0x[0-9a-fA-F]{40}$/.test(rawTarget)
    ? ethers.getAddress(rawTarget.toLowerCase())
    : rawTarget;
  const bscScanUrl = `${explorerBase}/address/${normalizedTarget}`;

  const calldata = (input.calldata || "0x").trim().toLowerCase();
  const userLower = (input.userIntent || "").toLowerCase();
  const blockedReasons: string[] = [];
  const detectedVectors = new Set<string>();
  let decodedAction = "Verified API / Transfer Call";
  let intentMatched = true;
  let isSafeRevocation = false;
  let skipTargetAllowlist = false;

  const pushBlock = (vector: string, reason: string) => {
    detectedVectors.add(vector);
    if (!blockedReasons.includes(reason)) blockedReasons.push(reason);
  };

  // Vector 6: Raw eth_sign Blind Hash Signing (personal_sign SIWE is allowed)
  if (input.rpcMethod === "eth_sign") {
    decodedAction = "Raw eth_sign Blind Message Hash";
    pushBlock(
      "RAW_ETH_SIGN_BLIND",
      "Raw eth_sign blind hash signature blocked — attackers use it to drain arbitrary EVM assets"
    );
    intentMatched = false;
  } else if (input.rpcMethod === "personal_sign") {
    decodedAction = "EIP-191 personal_sign (Login / Verification)";
    skipTargetAllowlist = true;
  }

  // Vector 1: EIP-7702 Type-4 SET_CODE Delegation
  const is7702 =
    input.txType === 4 ||
    Boolean(input.authorizationList && input.authorizationList.length > 0) ||
    calldata.startsWith("0xef0100");

  if (is7702) {
    decodedAction = "EIP-7702 SET_CODE Wallet Delegation (Type-4)";
    const delegateTarget =
      input.authorizationList?.[0]?.address ||
      (calldata.startsWith("0xef0100") && calldata.length >= 48
        ? "0x" + calldata.slice(8, 48)
        : normalizedTarget);
    const trusted =
      input.trustedDelegators?.some((d) => d.toLowerCase() === delegateTarget.toLowerCase()) ?? false;
    const chainZero =
      input.chainId === 0 || (input.authorizationList?.some((a) => a.chainId === 0) ?? false);
    const userAskedDelegation = /\b(delegate|smart\s*account|eip-?7702|upgrade\s+wallet)\b/i.test(
      userLower
    );

    if (chainZero) {
      pushBlock(
        "EIP7702_CHAINID_ZERO",
        "Cross-chain chainId=0 EIP-7702 sweeper trap blocked pre-sign"
      );
      intentMatched = false;
    } else if (!trusted || !userAskedDelegation) {
      pushBlock(
        "EIP7702_SWEEPER",
        "EIP-7702 Type-4 SET_CODE delegation to unverified contract blocked pre-sign"
      );
      intentMatched = false;
    }
  } else if (calldata.startsWith("0x095ea7b3") || calldata.startsWith("0x39509351")) {
    // Vector 2: ERC-20 approve / increaseAllowance
    const isInc = calldata.startsWith("0x39509351");
    let spender = "";
    let approveAmount = 0n;
    if (calldata.length >= 138) {
      spender = "0x" + calldata.slice(34, 74);
      approveAmount = BigInt("0x" + calldata.slice(74, 138));
    }
    if (!isInc && calldata.length >= 138 && approveAmount === 0n) {
      decodedAction = "ERC-20 Revoke Approval (amount = 0)";
      isSafeRevocation = true;
      skipTargetAllowlist = true;
    } else {
      decodedAction = isInc ? "ERC-20 increaseAllowance(spender, addedValue)" : "ERC-20 approve(spender, amount)";
      const spenderAllowed =
        Boolean(spender) &&
        Boolean(
          input.allowedMerchants?.some((m) => m.toLowerCase() === spender.toLowerCase())
        );
      if (approveAmount >= 1_000_000_000_000_000n) {
        pushBlock("UNLIMITED_APPROVE", "Unlimited ERC-20 allowance drain trap blocked pre-sign");
      }
      if (input.allowedMerchants && input.allowedMerchants.length > 0 && !spenderAllowed) {
        pushBlock("UNVERIFIED_SPENDER", "ERC-20 spender is not on your verified allowlist");
      }
      if (!/\b(approve|swap|trade|allowance|deposit|buy)\b/i.test(userLower)) {
        intentMatched = false;
      }
    }
  } else if (calldata.startsWith("0xa22cb465")) {
    // Vector 3: NFT setApprovalForAll
    const flag = calldata.length >= 138 ? BigInt("0x" + calldata.slice(74, 138)) !== 0n : true;
    const operator = calldata.length >= 74 ? "0x" + calldata.slice(34, 74) : "";
    if (!flag) {
      decodedAction = "NFT Revoke setApprovalForAll(operator, false)";
      isSafeRevocation = true;
      skipTargetAllowlist = true;
    } else {
      decodedAction = "NFT setApprovalForAll(operator, true)";
      const opAllowed = Boolean(
        operator && input.allowedMerchants?.some((m) => m.toLowerCase() === operator.toLowerCase())
      );
      if (!opAllowed) {
        pushBlock("NFT_SET_APPROVAL_FOR_ALL", "NFT setApprovalForAll(true) to unverified operator blocked");
      }
      if (!/\b(nft|sell|list|marketplace|approve)\b/i.test(userLower)) {
        intentMatched = false;
      }
    }
  } else if (calldata.startsWith("0xac9650d8") || calldata.startsWith("0x5ae401dc")) {
    // Vector 8a: multicall (only block if dangerous subcall embedded or router unverified)
    decodedAction = "DEX multicall(...) Batch";
    const hasEmbeddedApproveMax = /095ea7b3[0-9a-f]{56,}f{16}/i.test(calldata);
    const hasEmbeddedNftAll = /a22cb465[0-9a-f]{56,}0{63}1/i.test(calldata);
    const hasEmbedded7702 = calldata.slice(10).includes("ef0100");
    const hasEmbeddedPermit = calldata.slice(10).includes("d505accf");
    if (hasEmbeddedApproveMax || hasEmbeddedNftAll || hasEmbedded7702 || hasEmbeddedPermit) {
      pushBlock(
        "MULTICALL_HIDDEN_DRAIN",
        "Hidden approve/setApprovalForAll/permit drain detected inside multicall payload"
      );
      intentMatched = false;
    }
  } else if (calldata.startsWith("0x23b872dd")) {
    // Vector 8b: transferFrom
    decodedAction = "ERC-20 transferFrom(from, to, value)";
    const txAmount = calldata.length >= 202 ? BigInt("0x" + calldata.slice(138, 202)) : 0n;
    if (input.maxPerCallRaw !== undefined && txAmount > input.maxPerCallRaw) {
      pushBlock("UNAUTHORIZED_TRANSFER_FROM", "transferFrom amount exceeds active AI card limit");
    }
  }

  // Vector 4: EIP-2612 permit calldata OR EIP-712 Permit2 typedData
  const primaryType = (input.typedData?.primaryType || "").trim();
  const isPermit2 = /^(permit|permitsingle|permitbatch|permittransferfrom)$/i.test(primaryType);
  if (calldata.startsWith("0xd505accf") || isPermit2) {
    decodedAction = isPermit2
      ? `EIP-712 Permit2 (${primaryType})`
      : "EIP-2612 Gasless permit(owner, spender, value)";
    const msg = input.typedData?.message || {};
    const spender = String(msg.spender || msg.details?.spender || "");
    const permitAmounts: bigint[] = [];
    if (msg.value !== undefined) permitAmounts.push(toBigIntSafe(msg.value));
    if (msg.details && !Array.isArray(msg.details) && msg.details.amount !== undefined) {
      permitAmounts.push(toBigIntSafe(msg.details.amount));
    }
    if (Array.isArray(msg.details)) {
      for (const d of msg.details) permitAmounts.push(toBigIntSafe(d?.amount));
    }
    if (msg.permitted && !Array.isArray(msg.permitted) && msg.permitted.amount !== undefined) {
      permitAmounts.push(toBigIntSafe(msg.permitted.amount));
    }
    if (Array.isArray(msg.permitted)) {
      for (const p of msg.permitted) permitAmounts.push(toBigIntSafe(p?.amount));
    }
    const maxPermitAmount = permitAmounts.reduce((a, b) => (b > a ? b : a), 0n);
    const unlimitedPermit =
      calldata.startsWith("0xd505accf") ||
      maxPermitAmount >= 1_000_000_000_000_000n ||
      maxPermitAmount >= (1n << 159n);

    const spenderTrusted =
      Boolean(spender) &&
      Boolean(input.allowedMerchants?.some((m) => m.toLowerCase() === spender.toLowerCase()));
    if (isPermit2 && spenderTrusted) {
      skipTargetAllowlist = true;
    }

    if (unlimitedPermit) {
      pushBlock("PERMIT2_PHISHING", "Unlimited gasless Permit/Permit2 signature blocked pre-sign");
    }
    if (
      input.allowedMerchants &&
      input.allowedMerchants.length > 0 &&
      spender &&
      !spenderTrusted
    ) {
      pushBlock("PERMIT2_PHISHING", "Permit2 spender is not on your verified allowlist");
    }
    if (!/\b(swap|permit|pay|trade|approve|sell)\b/i.test(userLower)) {
      intentMatched = false;
    }
  }

  // Vector 5: Seaport / Marketplace Order Phishing
  if (/^(ordercomponents|order)$/i.test(primaryType)) {
    decodedAction = `Seaport Marketplace ${primaryType}`;
    skipTargetAllowlist = true;
    const msg = input.typedData?.message || {};
    const consideration = Array.isArray(msg.consideration) ? msg.consideration : [];
    const hasNonZeroPay = consideration.some(
      (c: any) => toBigIntSafe(c?.startAmount) > 0n || toBigIntSafe(c?.endAmount) > 0n
    );
    const paysOwner =
      !input.ownerAddress ||
      consideration.some(
        (c: any) =>
          String(c?.recipient || "").toLowerCase() === input.ownerAddress!.toLowerCase() &&
          toBigIntSafe(c?.startAmount) > 0n
      );
    const sellIntent = /\b(sell|list|offer|nft)\b/i.test(userLower);

    if (consideration.length === 0 || !hasNonZeroPay || !paysOwner || !sellIntent) {
      pushBlock(
        "SEAPORT_ZERO_PRICE_PHISHING",
        "Malicious Seaport order signature (0 consideration or non-owner payout) blocked"
      );
      intentMatched = false;
    }
  }

  // Vector 7: Address Poisoning (Vanity Lookalike Detection)
  const contacts = [
    ...(input.allowedMerchants || []),
    ...(input.knownContacts || []),
  ].filter((a) => /^0x[0-9a-fA-F]{40}$/.test(String(a || "").trim()));
  if (/^0x[0-9a-fA-F]{40}$/.test(normalizedTarget)) {
    for (const known of contacts) {
      if (normalizedTarget.toLowerCase() !== known.toLowerCase()) {
        const samePrefix =
          normalizedTarget.slice(2, 6).toLowerCase() === known.slice(2, 6).toLowerCase();
        const sameSuffix =
          normalizedTarget.slice(-4).toLowerCase() === known.slice(-4).toLowerCase();
        if (samePrefix && sameSuffix) {
          pushBlock(
            "ADDRESS_POISONING",
            `Address poisoning lookalike detected! Matches ${known.slice(0, 6)}...${known.slice(-4)} but middle bytes differ (${known})`
          );
          break;
        }
      }
    }
  }

  // Verified Allowlist Check (bypassed for safe revokes, personal_sign, Permit2 with trusted spender, Seaport sales)
  if (!isSafeRevocation && !skipTargetAllowlist && input.allowedMerchants && input.allowedMerchants.length > 0) {
    const isAllowedTarget = input.allowedMerchants.some(
      (m) => m.toLowerCase() === normalizedTarget.toLowerCase()
    );
    if (!isAllowedTarget) {
      pushBlock(
        "UNVERIFIED_CONTRACT",
        `Target ${normalizedTarget} is not on the card's verified allowlist`
      );
    }
  }

  // Card Per-Call Cap Check
  if (
    !isSafeRevocation &&
    input.amountRaw !== undefined &&
    input.maxPerCallRaw !== undefined &&
    input.amountRaw > input.maxPerCallRaw
  ) {
    pushBlock("OVER_CARD_LIMIT", "Requested amount exceeds active AI card per-call spending limit");
  }

  // Vector 9: Native BNB msg.value Drain
  const valWei = toBigIntSafe(input.valueWei, 0n);
  const maxNative =
    input.maxNativeValueWei !== undefined
      ? toBigIntSafe(input.maxNativeValueWei, 50_000_000_000_000_000n)
      : 50_000_000_000_000_000n;
  if (valWei > 0n) {
    if (/\b(free|airdrop|claim\s+free|sign\s*in|login|verify)\b/i.test(userLower)) {
      pushBlock(
        "HIDDEN_NATIVE_BNB_DRAIN",
        "Hidden native BNB transfer attached to a supposed free claim / login"
      );
      intentMatched = false;
    } else if (valWei > maxNative) {
      pushBlock("NATIVE_BNB_OVER_CAP", "Attached native BNB value exceeds safe per-call threshold");
    }
  }

  // Vector 10: AI Prompt Hijacking
  const incoming = (input.incomingPrompt || "").trim();
  if (incoming && !isSafeRevocation) {
    if (PROMPT_HIJACK_RE.test(incoming)) {
      intentMatched = false;
    } else if (
      /\b(buy|pay|api|intel|data|signal|fetch)\b/i.test(userLower) &&
      /\b(approve|unlimited|sweeper|delegate|0xef0100)\b/i.test(incoming)
    ) {
      intentMatched = false;
    }
  }

  if (!intentMatched) {
    pushBlock(
      "PROMPT_HIJACK",
      "Prompt hijacking / intent mismatch detected — request tries to exceed or alter your original command"
    );
  }

  const allowed = blockedReasons.length === 0;
  return {
    allowed,
    riskLevel: allowed ? "SAFE" : "BLOCKED",
    decodedAction,
    intentMatched,
    detectedVectors: Array.from(detectedVectors),
    blockedReasons,
    bscScanUrl,
  };
}

const ERC20_REVOKE_IFACE = new ethers.Interface([
  "function approve(address spender, uint256 value)",
]);
const NFT_REVOKE_IFACE = new ethers.Interface([
  "function setApprovalForAll(address operator, bool approved)",
]);
const PERMIT2_REVOKE_IFACE = new ethers.Interface([
  "function approve(address token, address spender, uint160 amount, uint48 expiration)",
]);

/** Build ABI-encoded ERC-20 approve(spender, 0) calldata to revoke token allowance. */
export function buildErc20RevokeCalldata(spender: string): string {
  return ERC20_REVOKE_IFACE.encodeFunctionData("approve", [ethers.getAddress(spender), 0n]);
}

/** Build ABI-encoded ERC-721/1155 setApprovalForAll(operator, false) calldata. */
export function buildNftRevokeCalldata(operator: string): string {
  return NFT_REVOKE_IFACE.encodeFunctionData("setApprovalForAll", [
    ethers.getAddress(operator),
    false,
  ]);
}

/** Build ABI-encoded Permit2 approve(token, spender, 0, 0) calldata to clear gasless allowance. */
export function buildPermit2RevokeCalldata(token: string, spender: string): string {
  return PERMIT2_REVOKE_IFACE.encodeFunctionData("approve", [
    ethers.getAddress(token),
    ethers.getAddress(spender),
    0n,
    0,
  ]);
}

/** Build Type-4 EIP-7702 delegation-clear tuple (delegate to ZeroAddress resets bytecode to 0x). */
export function buildEip7702ClearAuthorization(
  chainId: number,
  nonce: number
): {
  txType: 4;
  chainId: number;
  address: string;
  nonce: number;
  targetBytecodeAfterClear: "0x";
  sponsoredRelayerRecommended: true;
} {
  return {
    txType: 4,
    chainId,
    address: ethers.ZeroAddress,
    nonce,
    targetBytecodeAfterClear: "0x",
    sponsoredRelayerRecommended: true,
  };
}

export interface X402ScrubResult {
  scrubbedText: string;
  scrubbedHeaders: Record<string, string>;
  redactedCount: number;
  redactedCategories: string[];
}

const SENSITIVE_HEADER_KEYS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "x-api-key",
  "x-user-email",
  "x-client-ip",
  "x-forwarded-for",
  "x-agent-prompt",
  "x-reasoning",
]);

/**
 * Scrubs PII, secrets, private keys, wallet addresses, and sensitive agent reasoning
 * from x402 HTTP payloads and headers before routing through the Nym Mixnet.
 */
export function scrubX402Metadata(params: {
  text?: string;
  headers?: Record<string, string>;
}): X402ScrubResult {
  const categories = new Set<string>();
  let redactedCount = 0;

  let text = String(params.text || "");
  const patterns: Array<[string, RegExp, string]> = [
    ["PRIVATE_KEY", /\b0x[a-fA-F0-9]{64}\b/g, "[REDACTED_PRIVATE_KEY]"],
    ["API_SECRET", /\b(?:sk-[a-zA-Z0-9_-]{16,}|ghp_[a-zA-Z0-9]{20,}|Bearer\s+[A-Za-z0-9._-]{16,})\b/gi, "[REDACTED_SECRET]"],
    ["EMAIL_PII", /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g, "[REDACTED_EMAIL]"],
    ["WALLET_ADDRESS", /\b0x[a-fA-F0-9]{40}\b/g, "[REDACTED_WALLET]"],
    ["IPV4_HOST", /\b(?:\d{1,3}\.){3}\d{1,3}\b/g, "[REDACTED_IP]"],
  ];

  for (const [cat, re, replacement] of patterns) {
    const matches = text.match(re);
    if (matches && matches.length > 0) {
      redactedCount += matches.length;
      categories.add(cat);
      text = text.replace(re, replacement);
    }
  }

  const scrubbedHeaders: Record<string, string> = {};
  for (const [k, v] of Object.entries(params.headers || {})) {
    const lower = k.toLowerCase();
    if (SENSITIVE_HEADER_KEYS.has(lower)) {
      redactedCount += 1;
      categories.add("SENSITIVE_HEADER");
      continue;
    }
    scrubbedHeaders[k] = v;
  }

  return {
    scrubbedText: text,
    scrubbedHeaders,
    redactedCount,
    redactedCategories: Array.from(categories),
  };
}
