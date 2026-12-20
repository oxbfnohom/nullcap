import { ethers } from "ethers";
import { analyzeDappOriginUrl, lookupAddressIntel } from "./threatIntel";

export const PANCAKESWAP_V3_ROUTER = ethers.getAddress(
  "0x13f4EA83D0bd40E75C8222255bc855a974568Dd4"
);

export interface TxFirewallInput {
  userIntent: string;
  targetAddress: string;
  network?: "bsc-mainnet" | "bsc-testnet";
  rpcMethod?: string;
  txType?: number;
  chainId?: number;
  calldata?: string;
  valueWei?: bigint | string;
  maxNativeValueWei?: bigint | string;
  amountCUSDT?: number;
  maxPerCallRaw?: bigint;
  allowedMerchants?: string[];
  trustedDelegators?: string[];
  knownContacts?: string[];
  ownerAddress?: string;
  merchantAllowlistEnabled?: boolean;
  eip7702GuardEnabled?: boolean;
  typedData?: {
    primaryType?: string;
    domain?: { name?: string; chainId?: number; verifyingContract?: string };
    message?: Record<string, any>;
  };
  incomingPrompt?: string;
  originUrl?: string;
  rawMessage?: string;
  authorizationList?: Array<{ chainId: number; address: string }>;
}

export interface TxFirewallVerdict {
  allowed: boolean;
  riskLevel: "SAFE" | "BLOCKED";
  decodedAction: string;
  intentMatched: boolean;
  isEip7702Trap: boolean;
  detectedVectors: string[];
  blockedReasons: string[];
  bscScanUrl: string;
  targetAddress: string;
  network: "bsc-mainnet" | "bsc-testnet";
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

export function buildBscScanAddressUrl(
  address: string,
  network: "bsc-mainnet" | "bsc-testnet" = "bsc-testnet"
): string {
  const base = network === "bsc-mainnet" ? "https://bscscan.com" : "https://testnet.bscscan.com";
  const normalized = ethers.isAddress(address) ? ethers.getAddress(address) : address;
  return `${base}/address/${normalized}`;
}

export function evaluatePreSignGuard(input: TxFirewallInput): TxFirewallVerdict {
  const network: "bsc-mainnet" | "bsc-testnet" =
    input.network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet";
  const rawTarget = String(input.targetAddress || "").trim();
  const targetAddress = /^0x[0-9a-fA-F]{40}$/.test(rawTarget)
    ? ethers.getAddress(rawTarget.toLowerCase())
    : rawTarget;
  const bscScanUrl = buildBscScanAddressUrl(targetAddress, network);

  const calldata = (input.calldata || "0x").trim().toLowerCase();
  const userLower = (input.userIntent || "").toLowerCase();
  const blockedReasons: string[] = [];
  const detectedVectors = new Set<string>();
  let decodedAction = "Verified API Payment / Call";
  let intentMatched = true;
  let isSafeRevocation = false;
  let skipTargetAllowlist = false;

  const pushBlock = (vector: string, reason: string) => {
    detectedVectors.add(vector);
    if (!blockedReasons.includes(reason)) blockedReasons.push(reason);
  };

  // Vector 11: Phishing Domain / IDN Punycode / Homoglyph & Brand Typosquat Detection (MetaMask / ScamSniffer pattern)
  if (input.originUrl && input.originUrl.trim()) {
    const domainVerdict = analyzeDappOriginUrl(input.originUrl);
    if (!domainVerdict.allowed) {
      for (const v of domainVerdict.detectedVectors) {
        pushBlock(v, domainVerdict.reasons[0] || `Phishing dApp domain blocked: ${domainVerdict.hostname}`);
      }
      pushBlock("PHISHING_DOMAIN", domainVerdict.reasons.join("; "));
      intentMatched = false;
    }
  }

  // Known Drainer Address Registry Check (ScamSniffer / RevokeCash pattern)
  if (/^0x[0-9a-fA-F]{40}$/.test(targetAddress)) {
    const intel = lookupAddressIntel(targetAddress);
    if (intel.isKnownDrainer) {
      pushBlock(
        "KNOWN_DRAINER_ADDRESS",
        `Target ${targetAddress} matches threat intel blocklist: ${intel.drainerLabel}`
      );
      intentMatched = false;
    }
  }

  // Vector 6 & 15: Raw eth_sign Blind Hash Signing + personal_sign Raw 32-Byte Hash Smuggling
  if (input.rpcMethod === "eth_sign") {
    decodedAction = "Raw eth_sign Blind Message Hash";
    pushBlock(
      "RAW_ETH_SIGN_BLIND",
      "Raw eth_sign blind hash signature blocked — attackers use it to drain arbitrary EVM assets"
    );
    intentMatched = false;
  } else if (input.rpcMethod === "personal_sign") {
    const msgToCheck = (input.rawMessage || (calldata !== "0x" ? calldata : "")).trim();
    if (/^0x[0-9a-f]{64}$/i.test(msgToCheck)) {
      decodedAction = "personal_sign Raw 32-Byte Blind Hash";
      pushBlock(
        "PERSONAL_SIGN_BLIND_HASH",
        "personal_sign on raw 32-byte hex digest blocked — drainers smuggle Blur/order hashes disguised as login"
      );
      intentMatched = false;
    } else {
      decodedAction = "EIP-191 personal_sign (Login / Verification)";
      skipTargetAllowlist = true;
    }
  }

  // Vector 1: EIP-7702 Type-4 SET_CODE Delegation
  const isEip7702Trap =
    input.txType === 4 ||
    Boolean(input.authorizationList && input.authorizationList.length > 0) ||
    calldata.startsWith("0xef0100");

  if (isEip7702Trap) {
    decodedAction = "EIP-7702 Type-4 SET_CODE Delegation (0xef0100)";
    const delegateTarget =
      input.authorizationList?.[0]?.address ||
      (calldata.startsWith("0xef0100") && calldata.length >= 48
        ? "0x" + calldata.slice(8, 48)
        : targetAddress);
    const trusted =
      input.trustedDelegators?.some((d) => d.toLowerCase() === delegateTarget.toLowerCase()) ?? false;
    const chainZero =
      input.chainId === 0 || (input.authorizationList?.some((a) => a.chainId === 0) ?? false);
    const userAskedDelegation = /\b(delegate|smart\s*account|eip-?7702|upgrade\s+wallet)\b/i.test(
      userLower
    );

    if (input.eip7702GuardEnabled !== false) {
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
      decodedAction = isInc
        ? "ERC-20 increaseAllowance(spender, addedValue)"
        : "ERC-20 approve(spender, amount)";
      const spenderAllowed =
        Boolean(spender) &&
        Boolean(
          input.allowedMerchants?.some((m) => m.toLowerCase() === spender.toLowerCase())
        );
      if (approveAmount >= 1n << 255n) {
        pushBlock("UNLIMITED_APPROVE", "Unlimited ERC-20 allowance drain trap blocked pre-sign");
      }
      if (
        input.merchantAllowlistEnabled !== false &&
        input.allowedMerchants &&
        input.allowedMerchants.length > 0 &&
        !spenderAllowed
      ) {
        pushBlock("UNVERIFIED_SPENDER", "ERC-20 spender is NOT on your verified allowlist");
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
    const hasEmbeddedPermitMax = /d505accf[0-9a-f]{128}[0-9a-f]{56,}f{8}/i.test(calldata);
    if (hasEmbeddedApproveMax || hasEmbeddedNftAll || hasEmbedded7702 || hasEmbeddedPermitMax) {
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
  } else if (
    calldata.startsWith("0xf2fde38b") || // transferOwnership(address)
    calldata.startsWith("0x3659cfe6") || // upgradeTo(address)
    calldata.startsWith("0x4f1ef286") || // upgradeToAndCall(address,bytes)
    calldata.startsWith("0x0d582f13") || // Safe addOwnerWithThreshold(address,uint256)
    calldata.startsWith("0x610b5925") || // Safe enableModule(address)
    calldata.startsWith("0xf08a0323")    // Safe setFallbackHandler(address)
  ) {
    // Vector 14: Safe Multisig / Proxy Contract Account Takeover
    const selectorNames: Record<string, string> = {
      "0xf2fde38b": "transferOwnership(address)",
      "0x3659cfe6": "Proxy upgradeTo(address)",
      "0x4f1ef286": "Proxy upgradeToAndCall(address,bytes)",
      "0x0d582f13": "Safe addOwnerWithThreshold(address,uint256)",
      "0x610b5925": "Safe enableModule(address)",
      "0xf08a0323": "Safe setFallbackHandler(address)",
    };
    const fnName = selectorNames[calldata.slice(0, 10)] || "Privileged Ownership Call";
    decodedAction = `Account / Proxy Takeover: ${fnName}`;
    const explicitAdminIntent = /\b(transfer\s+ownership|upgrade\s+proxy|safe\s+module|add\s+multisig\s+owner|fallback\s+handler)\b/i.test(
      userLower
    );
    if (!explicitAdminIntent) {
      pushBlock(
        "ACCOUNT_OWNERSHIP_TAKEOVER",
        `Privileged takeover call ${fnName} blocked — attackers hijack Safe wallets and smart contracts with this selector`
      );
      intentMatched = false;
    }
  }

  // Vector 4 & 12: EIP-2612 permit + Legacy DAI permit (0x8fcbaf0c) + Full Permit2 (Single / Batch / Witness)
  const primaryType = (input.typedData?.primaryType || "").trim();
  const isPermit2 =
    /^(permit|permitsingle|permitbatch|permittransferfrom|permitbatchtransferfrom|permitwitnesstransferfrom|permitbatchwitnesstransferfrom)$/i.test(
      primaryType
    );
  const isEip2612PermitCalldata = calldata.startsWith("0xd505accf");
  const isDaiPermitCalldata = calldata.startsWith("0x8fcbaf0c");
  if (isEip2612PermitCalldata || isDaiPermitCalldata || isPermit2) {
    decodedAction = isDaiPermitCalldata
      ? "Legacy DAI permit(holder, spender, nonce, expiry, allowed)"
      : isPermit2
        ? `EIP-712 Permit2 (${primaryType})`
        : "EIP-2612 Gasless permit(owner, spender, value)";
    const msg = input.typedData?.message || {};
    let spender = String(msg.spender || msg.details?.spender || "");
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
    // Decode EIP-2612 permit(owner, spender, value, deadline, v, r, s) calldata
    if (isEip2612PermitCalldata && calldata.length >= 202) {
      if (!spender) {
        spender = "0x" + calldata.slice(98, 138);
      }
      permitAmounts.push(BigInt("0x" + calldata.slice(138, 202)));
    }
    // Decode Legacy DAI permit(holder, spender, nonce, expiry, allowed, v, r, s) calldata
    let daiAllowedFromCalldata = false;
    if (isDaiPermitCalldata) {
      if (calldata.length >= 138 && !spender) {
        spender = "0x" + calldata.slice(98, 138);
      }
      if (calldata.length >= 330) {
        daiAllowedFromCalldata = BigInt("0x" + calldata.slice(266, 330)) !== 0n;
      } else if (calldata.length < 330) {
        // Truncated/bare DAI permit calldata defaults to cautious true
        daiAllowedFromCalldata = true;
      }
    }
    const maxPermitAmount = permitAmounts.reduce((a, b) => (b > a ? b : a), 0n);
    const isDaiInfiniteAllowed = msg.allowed === true || daiAllowedFromCalldata;
    const isBatchOrWitness = /batch|witness/i.test(primaryType);
    const isUnlimitedUint160 = maxPermitAmount >= (1n << 159n);
    const isUnlimitedUint256 = maxPermitAmount >= (1n << 255n);
    const isPermit2SingleOrTransfer =
      /^(permitsingle|permitbatch|permittransferfrom|permitbatchtransferfrom|permitwitnesstransferfrom|permitbatchwitnesstransferfrom)$/i.test(
        primaryType
      );
    const unlimitedPermit =
      isDaiInfiniteAllowed ||
      isUnlimitedUint256 ||
      (isPermit2SingleOrTransfer && isUnlimitedUint160);

    const spenderTrusted =
      Boolean(spender) &&
      Boolean(input.allowedMerchants?.some((m) => m.toLowerCase() === spender.toLowerCase()));
    if (isPermit2 && spenderTrusted) {
      skipTargetAllowlist = true;
    }

    if (unlimitedPermit) {
      pushBlock(
        isDaiInfiniteAllowed ? "DAI_UNLIMITED_PERMIT" : "PERMIT2_PHISHING",
        isDaiInfiniteAllowed
          ? "Legacy DAI infinite permit(allowed=true) drainer signature blocked pre-sign"
          : "Unlimited gasless Permit/Permit2 signature blocked pre-sign"
      );
    }
    if (isBatchOrWitness && !spenderTrusted) {
      pushBlock(
        "PERMIT2_BATCH_WITNESS_PHISHING",
        `Gasless ${primaryType} signature to unverified spender blocked — commonly abused by Inferno/Pink Drainer to sweep multiple tokens at once`
      );
    }
    if (
      input.merchantAllowlistEnabled !== false &&
      input.allowedMerchants &&
      input.allowedMerchants.length > 0 &&
      spender &&
      !spenderTrusted
    ) {
      pushBlock("PERMIT2_PHISHING", "Permit2 spender is NOT on your verified allowlist");
    }
    if (!/\b(swap|permit|pay|trade|approve|sell)\b/i.test(userLower)) {
      intentMatched = false;
    }
  }

  // Vector 5 & 13: Seaport (incl. Dutch Auction endAmount=0 trap) + Blur Root / BulkOrder / LooksRare / UniswapX
  if (/^(ordercomponents|order)$/i.test(primaryType)) {
    decodedAction = `Seaport Marketplace ${primaryType}`;
    skipTargetAllowlist = true;
    const msg = input.typedData?.message || {};
    const consideration = Array.isArray(msg.consideration) ? msg.consideration : [];
    const hasNonZeroPay = consideration.some((c: any) => {
      const startOk = toBigIntSafe(c?.startAmount) > 0n;
      const endOk = c?.endAmount === undefined || toBigIntSafe(c?.endAmount) > 0n;
      return startOk && endOk;
    });
    const hasDutchZeroTrap = consideration.some(
      (c: any) => toBigIntSafe(c?.startAmount) > 0n && c?.endAmount !== undefined && toBigIntSafe(c?.endAmount) === 0n
    );
    const paysOwner =
      !input.ownerAddress ||
      consideration.some(
        (c: any) =>
          String(c?.recipient || "").toLowerCase() === input.ownerAddress!.toLowerCase() &&
          toBigIntSafe(c?.startAmount) > 0n &&
          (c?.endAmount === undefined || toBigIntSafe(c?.endAmount) > 0n)
      );
    const sellIntent = /\b(sell|list|offer|nft)\b/i.test(userLower);

    if (hasDutchZeroTrap) {
      pushBlock(
        "SEAPORT_DUTCH_AUCTION_TRAP",
        "Seaport Dutch Auction drainer detected (startAmount > 0 decays to endAmount = 0 to steal NFTs for free)"
      );
      intentMatched = false;
    } else if (consideration.length === 0 || !hasNonZeroPay || !paysOwner || !sellIntent) {
      pushBlock(
        "SEAPORT_ZERO_PRICE_PHISHING",
        "Malicious Seaport order signature (0 consideration or non-owner payout) blocked"
      );
      intentMatched = false;
    }
  } else if (/^(root|bulkorder|makerorder|orderrequest|exclusivedutchorder|priorityorder)$/i.test(primaryType)) {
    decodedAction = `Bulk / Marketplace Off-Chain Order (${primaryType})`;
    skipTargetAllowlist = true;
    const msg = input.typedData?.message || {};
    const outputs = Array.isArray(msg.outputs) ? msg.outputs : [];
    const priceZero =
      (msg.price !== undefined && toBigIntSafe(msg.price) === 0n) ||
      (msg.minAmount !== undefined && toBigIntSafe(msg.minAmount) === 0n) ||
      (outputs.length > 0 && outputs.every((o: any) => toBigIntSafe(o?.endAmount ?? o?.startAmount) === 0n));
    const isOpaqueBulkRoot = /^(root|bulkorder)$/i.test(primaryType);
    if (isOpaqueBulkRoot || priceZero || !/\b(sell|list|swap|trade|nft)\b/i.test(userLower)) {
      pushBlock(
        "BLUR_BULK_ORDER_PHISHING",
        `High-risk off-chain marketplace signature (${primaryType}) blocked — Inferno/Pink Drainer use Blur Root / BulkOrder / zero-output Dutch orders to sweep NFTs & tokens`
      );
      intentMatched = false;
    }
  }

  // Vector 7: Address Poisoning (Vanity Lookalike Detection)
  const contacts = [
    ...(input.allowedMerchants || []),
    ...(input.knownContacts || []),
  ].filter((a) => /^0x[0-9a-fA-F]{40}$/.test(String(a || "").trim()));
  if (/^0x[0-9a-fA-F]{40}$/.test(targetAddress)) {
    for (const known of contacts) {
      if (targetAddress.toLowerCase() !== known.toLowerCase()) {
        const samePrefix = targetAddress.slice(2, 6).toLowerCase() === known.slice(2, 6).toLowerCase();
        const sameSuffix = targetAddress.slice(-4).toLowerCase() === known.slice(-4).toLowerCase();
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

  // Verified Allowlist Check
  if (
    !isSafeRevocation &&
    !skipTargetAllowlist &&
    input.merchantAllowlistEnabled !== false &&
    input.allowedMerchants &&
    input.allowedMerchants.length > 0 &&
    /^0x[0-9a-fA-F]{40}$/.test(targetAddress)
  ) {
    const allowedTarget = input.allowedMerchants.some(
      (m) => m.toLowerCase() === targetAddress.toLowerCase()
    );
    if (!allowedTarget) {
      pushBlock(
        "UNVERIFIED_CONTRACT",
        `Target ${targetAddress} is NOT on your AI card's verified allowlist`
      );
    }
  }

  // Card Per-Call Cap Check
  if (!isSafeRevocation && typeof input.amountCUSDT === "number" && input.maxPerCallRaw !== undefined) {
    const reqRaw = BigInt(Math.max(0, Math.round(input.amountCUSDT * 1_000_000)));
    if (reqRaw > input.maxPerCallRaw) {
      pushBlock("OVER_CARD_LIMIT", "Requested amount exceeds active AI card max-per-call limit");
    }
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
    isEip7702Trap,
    detectedVectors: Array.from(detectedVectors),
    blockedReasons,
    bscScanUrl,
    targetAddress,
    network,
  };
}
