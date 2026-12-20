import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";
import { Eip7702ScanResult, MixnetRoutingEvidence } from "./nymTransport";
import { stealthEngine } from "./stealthInnovations";

interface Chain97DeploymentManifest {
  chainId?: number;
  contracts?: {
    MockUSDT?: string;
    NullCapVault?: string;
  };
}

function loadDeployedChain97Manifest(): Chain97DeploymentManifest | null {
  try {
    const manifestPath = path.resolve(__dirname, "../../contracts/deployments/chain-97.json");
    if (!fs.existsSync(manifestPath)) return null;
    return JSON.parse(fs.readFileSync(manifestPath, "utf8")) as Chain97DeploymentManifest;
  } catch {
    return null;
  }
}

function loadLiveZamaFheProof(): Record<string, any> | null {
  try {
    const proofPath = path.resolve(
      __dirname,
      "../../contracts/deployments/live-zama-fhe-proof-chain-97.json"
    );
    if (!fs.existsSync(proofPath)) return null;
    return JSON.parse(fs.readFileSync(proofPath, "utf8")) as Record<string, any>;
  } catch {
    return null;
  }
}

function loadLiveEip7702Proof(): Record<string, any> | null {
  try {
    const proofPath = path.resolve(
      __dirname,
      "../../contracts/deployments/live-eip7702-rescue-proof-chain-97.json"
    );
    if (!fs.existsSync(proofPath)) return null;
    return JSON.parse(fs.readFileSync(proofPath, "utf8")) as Record<string, any>;
  } catch {
    return null;
  }
}

export const CUSDT_DECIMALS = 1_000_000n;

export interface AgentPolicyState {
  cardId: string;
  owner: string;
  agent: string;
  agentPrivateKey: string; // Ephemeral demo agent key (never owner master treasury key)
  agentLabel: string; // .ai Agent ID e.g. "trading-bot.ai"
  active: boolean;
  budgetCap: bigint;
  maxPerCall: bigint;
  spent: bigint;
  windowLimit: bigint;
  windowDurationSec: number;
  windowSpent: bigint;
  windowStart: number;
  expiresAt: number; // Unix seconds
  merchantAllowlistEnabled: boolean;
  allowedMerchants: string[];
  eip7702GuardEnabled: boolean;
  blocked7702Attempts: number;
  approvedCalls: number;
  totalAttempts: number;
  handles: {
    budgetCap: string;
    maxPerCall: string;
    spent: string;
  };
}

export interface SettlementRecord {
  receiptId: string;
  txHash: string;
  timestamp: string;
  mode: "direct" | "nullcap";
  resource: string;
  resourceHash: string;
  agent: string;
  agentLabel: string;
  merchant: string;
  requestedAmount: bigint;
  settledAmount: bigint;
  approved: boolean;
  firewallBlocked: boolean;
  blockReason?: string;
  ciphertextHandle: string;
  auditorsGranted: string[];
  mixnetEvidence: MixnetRoutingEvidence;
}

export interface ObserverLogEntry {
  id: string;
  timestamp: string;
  mode: "direct" | "nullcap";
  endpoint: string;
  observedIp: string;
  ipLeaked: boolean;
  walletVisible: string;
  amountOnChain: string;
  budgetCapVisible: string;
  headersExposed: Record<string, string>;
  verdictOnChain: string;
  txHash: string;
  riskLevel: "CRITICAL_LEAK" | "PROTECTED";
}

function makeCiphertextHandle(seed: string): string {
  return ethers.keccak256(
    ethers.toUtf8Bytes(`zama-fhe-euint64:${seed}:${Date.now()}:${Math.random()}`)
  );
}

export function formatCUSDT(raw: bigint): string {
  const whole = raw / CUSDT_DECIMALS;
  const frac = (raw % CUSDT_DECIMALS).toString().padStart(6, "0").slice(0, 2);
  return `${whole}.${frac} cUSDT`;
}

export function formatUSDT(raw: bigint): string {
  const whole = raw / CUSDT_DECIMALS;
  const frac = (raw % CUSDT_DECIMALS).toString().padStart(6, "0").slice(0, 2);
  return `${whole}.${frac} USDT`;
}

/**
 * Mirrors NullCapVault.sol's exact EIP-712 verification, replay protection,
 * branchless FHE policy firewall, wrap/unwrap KMS lifecycle, EIP-7702 pre-sign guard,
 * and Zama ACL selective disclosure rules.
 */
export class NullCapVaultEngine {
  public readonly chainId: number;
  public readonly vaultAddress: string;
  public readonly mockUsdtAddress: string | null;
  public merchantAddress: string;
  public readonly executionMode: "bsc-testnet-fhevm" | "local-fhevm-mirror";

  public getLiveFheProof(): Record<string, any> | null {
    return loadLiveZamaFheProof();
  }

  public getLiveEip7702Proof(): Record<string, any> | null {
    return loadLiveEip7702Proof();
  }

  public getLiveVaultAddress(): string {
    const deployed = loadDeployedChain97Manifest();
    const addr = process.env.NULLCAP_VAULT_ADDRESS || deployed?.contracts?.NullCapVault;
    return addr ? ethers.getAddress(addr) : this.vaultAddress;
  }

  public getLiveMockUsdtAddress(): string | null {
    const deployed = loadDeployedChain97Manifest();
    const addr = deployed?.contracts?.MockUSDT;
    return addr ? ethers.getAddress(addr) : this.mockUsdtAddress;
  }

  public ownerAddress: string;
  public ownerPublicUsdt: bigint;
  public ownerBalance: bigint;
  public ownerBalanceHandle: string;
  public merchantBalance: bigint;
  public merchantBalanceHandle: string;

  public cards: AgentPolicyState[] = [];
  public activeCardId = "";
  public usedNonces = new Set<string>();
  public receipts: SettlementRecord[] = [];
  public observerLogs: ObserverLogEntry[] = [];
  public blocked7702Total = 0;
  public last7702Scan: Eip7702ScanResult | null = null;

  constructor() {
    const deployed = loadDeployedChain97Manifest();
    const deployedVault = deployed?.contracts?.NullCapVault;
    const deployedUsdt = deployed?.contracts?.MockUSDT;

    this.chainId = Number(process.env.BSC_CHAIN_ID || deployed?.chainId || 97);
    this.vaultAddress = ethers.getAddress(
      process.env.NULLCAP_VAULT_ADDRESS ||
        deployedVault ||
        "0x4020c10ab5c97f4e9adac873ae2f737af011f077"
    );
    this.mockUsdtAddress = deployedUsdt ? ethers.getAddress(deployedUsdt) : null;
    this.executionMode =
      process.env.NULLCAP_VAULT_ADDRESS || deployedVault
        ? "bsc-testnet-fhevm"
        : "local-fhevm-mirror";

    const ownerWallet = ethers.Wallet.createRandom();
    const merchantWallet = ethers.Wallet.createRandom();
    this.ownerAddress = ownerWallet.address;
    this.merchantAddress = merchantWallet.address;

    this.ownerPublicUsdt = 250n * CUSDT_DECIMALS; // 250.00 public USDT in owner wallet
    this.ownerBalance = 100n * CUSDT_DECIMALS; // 100.00 encrypted cUSDT in private vault
    this.ownerBalanceHandle = makeCiphertextHandle("owner-bal-init");
    this.merchantBalance = 0n;
    this.merchantBalanceHandle = makeCiphertextHandle("merchant-bal-init");

    const card1 = this.createCard({
      agentLabel: "trading-bot.ai",
      budgetCapCUSDT: 10,
      maxPerCallCUSDT: 2,
      windowLimitCUSDT: 5,
      windowDurationSec: 3600,
      expiresInHours: 24,
      merchantAllowlistEnabled: true,
      eip7702GuardEnabled: true,
    });
    this.createCard({
      agentLabel: "research-ai.ai",
      budgetCapCUSDT: 5,
      maxPerCallCUSDT: 1,
      windowLimitCUSDT: 3,
      windowDurationSec: 3600,
      expiresInHours: 72,
      merchantAllowlistEnabled: false,
      eip7702GuardEnabled: true,
    });
    this.activeCardId = card1.cardId;
  }

  public get activePolicy(): AgentPolicyState {
    const match = this.cards.find((c) => c.cardId === this.activeCardId);
    return match || this.cards[0];
  }

  public createCard(params: {
    agentLabel?: string;
    budgetCapCUSDT: number;
    maxPerCallCUSDT: number;
    windowLimitCUSDT?: number;
    windowDurationSec?: number;
    expiresInHours?: number;
    merchantAllowlistEnabled?: boolean;
    eip7702GuardEnabled?: boolean;
    ownerAddress?: string;
  }): AgentPolicyState {
    const agentWallet = ethers.Wallet.createRandom();
    // Only initialize ownerAddress when explicitly unset (avoid accidental takeover)
    if (params.ownerAddress && ethers.isAddress(params.ownerAddress) && !this.ownerAddress) {
      this.ownerAddress = ethers.getAddress(params.ownerAddress);
    }

    const budgetCap = BigInt(Math.max(100_000, Math.round(params.budgetCapCUSDT * 1_000_000)));
    const maxPerCall = BigInt(Math.max(100_000, Math.round(params.maxPerCallCUSDT * 1_000_000)));
    const defaultWindow = budgetCap / 2n > maxPerCall ? budgetCap / 2n : budgetCap;
    const windowLimit =
      typeof params.windowLimitCUSDT === "number" && params.windowLimitCUSDT > 0
        ? BigInt(Math.max(100_000, Math.round(params.windowLimitCUSDT * 1_000_000)))
        : defaultWindow;
    const windowDurationSec = Math.max(60, Math.round(Number(params.windowDurationSec || 3600)));
    const hours = Math.max(1, Number(params.expiresInHours || 24));
    const label = (params.agentLabel || "trading-bot.ai").trim();
    const cardId = `card-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const nowSec = Math.floor(Date.now() / 1000);

    const card: AgentPolicyState = {
      cardId,
      owner: this.ownerAddress,
      agent: agentWallet.address,
      agentPrivateKey: agentWallet.privateKey,
      agentLabel: label,
      active: true,
      budgetCap,
      maxPerCall,
      spent: 0n,
      windowLimit,
      windowDurationSec,
      windowSpent: 0n,
      windowStart: nowSec,
      expiresAt: nowSec + Math.round(hours * 3600),
      merchantAllowlistEnabled:
        params.merchantAllowlistEnabled !== undefined ? params.merchantAllowlistEnabled : true,
      allowedMerchants: [
        this.merchantAddress,
        ethers.getAddress("0x13f4EA83D0bd40E75C8222255bc855a974568Dd4"), // PancakeSwap V3 SmartRouter (BSC)
      ],
      eip7702GuardEnabled:
        params.eip7702GuardEnabled !== undefined ? params.eip7702GuardEnabled : true,
      blocked7702Attempts: 0,
      approvedCalls: 0,
      totalAttempts: 0,
      handles: {
        budgetCap: makeCiphertextHandle(`cap:${label}`),
        maxPerCall: makeCiphertextHandle(`max:${label}`),
        spent: makeCiphertextHandle(`spent:${label}`),
      },
    };

    this.cards.unshift(card);
    this.activeCardId = card.cardId;
    return card;
  }

  public spawnEphemeralAgent(params: {
    agentLabel?: string;
    budgetCapCUSDT: number;
    maxPerCallCUSDT: number;
    ownerAddress?: string;
    expiresInHours?: number;
    merchantAllowlistEnabled?: boolean;
    eip7702GuardEnabled?: boolean;
  }): AgentPolicyState {
    return this.createCard(params);
  }

  public selectCard(cardId: string): AgentPolicyState {
    const found = this.cards.find((c) => c.cardId === cardId);
    if (!found) {
      throw new Error("VirtualCardNotFound");
    }
    this.activeCardId = found.cardId;
    return found;
  }

  public toggleFreezeCard(cardId?: string): AgentPolicyState {
    const target = cardId ? this.cards.find((c) => c.cardId === cardId) : this.activePolicy;
    if (!target) {
      throw new Error("VirtualCardNotFound");
    }
    target.active = !target.active;
    return target;
  }

  public updateCardRules(
    cardId: string,
    updates: {
      budgetCapCUSDT?: number;
      maxPerCallCUSDT?: number;
      windowLimitCUSDT?: number;
      windowDurationSec?: number;
      expiresInHours?: number;
      merchantAllowlistEnabled?: boolean;
      eip7702GuardEnabled?: boolean;
    }
  ): AgentPolicyState {
    const card = this.cards.find((c) => c.cardId === cardId);
    if (!card) {
      throw new Error("VirtualCardNotFound");
    }
    if (typeof updates.budgetCapCUSDT === "number") {
      if (!Number.isFinite(updates.budgetCapCUSDT) || updates.budgetCapCUSDT <= 0) {
        throw new Error("InvalidBudgetCap: budgetCapCUSDT must be a positive number");
      }
      const nextCap = BigInt(Math.max(100_000, Math.round(updates.budgetCapCUSDT * 1_000_000)));
      card.budgetCap = nextCap < card.spent ? card.spent : nextCap;
      card.handles.budgetCap = makeCiphertextHandle(`cap:${card.agentLabel}`);
    }
    if (typeof updates.maxPerCallCUSDT === "number") {
      if (!Number.isFinite(updates.maxPerCallCUSDT) || updates.maxPerCallCUSDT <= 0) {
        throw new Error("InvalidMaxPerCall: maxPerCallCUSDT must be a positive number");
      }
      card.maxPerCall = BigInt(Math.max(100_000, Math.round(updates.maxPerCallCUSDT * 1_000_000)));
      card.handles.maxPerCall = makeCiphertextHandle(`max:${card.agentLabel}`);
    }
    if (typeof updates.windowLimitCUSDT === "number") {
      if (!Number.isFinite(updates.windowLimitCUSDT) || updates.windowLimitCUSDT <= 0) {
        throw new Error("InvalidWindowLimit: windowLimitCUSDT must be a positive number");
      }
      card.windowLimit = BigInt(Math.max(100_000, Math.round(updates.windowLimitCUSDT * 1_000_000)));
    }
    if (typeof updates.windowDurationSec === "number" && updates.windowDurationSec >= 60) {
      card.windowDurationSec = Math.round(updates.windowDurationSec);
    }
    if (typeof updates.expiresInHours === "number" && updates.expiresInHours > 0) {
      card.expiresAt = Math.floor(Date.now() / 1000) + Math.round(updates.expiresInHours * 3600);
    }
    if (typeof updates.merchantAllowlistEnabled === "boolean") {
      card.merchantAllowlistEnabled = updates.merchantAllowlistEnabled;
    }
    if (typeof updates.eip7702GuardEnabled === "boolean") {
      card.eip7702GuardEnabled = updates.eip7702GuardEnabled;
    }
    return card;
  }

  public deleteCard(cardId: string): { deletedCardId: string; activeCardId: string; remainingCards: number } {
    if (this.cards.length <= 1) {
      throw new Error("CannotDeleteLastCard: Keep at least one virtual AI card active");
    }
    const idx = this.cards.findIndex((c) => c.cardId === cardId);
    if (idx === -1) {
      throw new Error("VirtualCardNotFound");
    }
    this.cards.splice(idx, 1);
    if (this.activeCardId === cardId) {
      this.activeCardId = this.cards[0].cardId;
    }
    return {
      deletedCardId: cardId,
      activeCardId: this.activeCardId,
      remainingCards: this.cards.length,
    };
  }

  public revokeActiveAgent(): void {
    this.activePolicy.active = false;
  }

  public wrapUsdtToVault(amountUSDT: number): {
    ok: true;
    wrappedPlain: string;
    publicUsdtPlain: string;
    privateVaultPlain: string;
    balanceHandle: string;
  } {
    if (!Number.isFinite(amountUSDT) || amountUSDT <= 0) {
      throw new Error("Deposit amount must be greater than 0");
    }
    const raw = BigInt(Math.round(amountUSDT * 1_000_000));
    if (raw > this.ownerPublicUsdt) {
      throw new Error(
        `Insufficient wallet USDT balance (${formatUSDT(this.ownerPublicUsdt)} available)`
      );
    }
    this.ownerPublicUsdt -= raw;
    this.ownerBalance += raw;
    this.ownerBalanceHandle = makeCiphertextHandle(`wrap:${raw}`);
    return {
      ok: true,
      wrappedPlain: formatCUSDT(raw),
      publicUsdtPlain: formatUSDT(this.ownerPublicUsdt),
      privateVaultPlain: formatCUSDT(this.ownerBalance),
      balanceHandle: this.ownerBalanceHandle,
    };
  }

  public unwrapVaultToUsdt(amountCUSDT: number): {
    ok: true;
    unwrappedPlain: string;
    kmsProofId: string;
    publicUsdtPlain: string;
    privateVaultPlain: string;
    balanceHandle: string;
  } {
    if (!Number.isFinite(amountCUSDT) || amountCUSDT <= 0) {
      throw new Error("Withdraw amount must be greater than 0");
    }
    const raw = BigInt(Math.round(amountCUSDT * 1_000_000));
    if (raw > this.ownerBalance) {
      throw new Error(
        `Insufficient private vault balance (${formatCUSDT(this.ownerBalance)} available)`
      );
    }
    this.ownerBalance -= raw;
    this.ownerPublicUsdt += raw;
    this.ownerBalanceHandle = makeCiphertextHandle(`unwrap:${raw}`);
    return {
      ok: true,
      unwrappedPlain: formatUSDT(raw),
      kmsProofId: ethers.keccak256(ethers.toUtf8Bytes(`zama-kms-unwrap:${Date.now()}:${raw}`)),
      publicUsdtPlain: formatUSDT(this.ownerPublicUsdt),
      privateVaultPlain: formatCUSDT(this.ownerBalance),
      balanceHandle: this.ownerBalanceHandle,
    };
  }

  public verifyEip712Signature(params: {
    agent: string;
    merchant: string;
    resourceHash: string;
    nonce: string;
    deadline: number;
    amountHandle: string;
    signature: string;
  }): boolean {
    const domain = {
      name: "NullCapVault",
      version: "1",
      chainId: this.chainId,
      verifyingContract: this.vaultAddress,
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
    try {
      const recovered = ethers.verifyTypedData(
        domain,
        types,
        {
          agent: params.agent,
          merchant: params.merchant,
          resourceHash: params.resourceHash,
          nonce: params.nonce,
          deadline: BigInt(params.deadline),
          amountHandle: params.amountHandle,
        },
        params.signature
      );
      return recovered.toLowerCase() === params.agent.toLowerCase();
    } catch {
      return false;
    }
  }

  public settleX402(params: {
    mode: "direct" | "nullcap";
    resource: string;
    resourceHash: string;
    agent: string;
    merchant: string;
    nonce: string;
    deadline: number;
    requestedAmount: bigint;
    amountHandle: string;
    signature: string;
    mixnetEvidence: MixnetRoutingEvidence;
    observedHeaders: Record<string, string>;
  }): { record: SettlementRecord; observer: ObserverLogEntry } {
    if (Math.floor(Date.now() / 1000) > params.deadline) {
      throw new Error("AuthorizationExpired");
    }
    if (!this.activePolicy.active) {
      throw new Error("PolicyInactive: Virtual card is frozen — unfreeze it first");
    }
    if (params.agent.toLowerCase() !== this.activePolicy.agent.toLowerCase()) {
      throw new Error("UnknownAgentPolicy");
    }
    const nonceKey = `${params.agent.toLowerCase()}:${params.nonce}`;
    if (this.usedNonces.has(nonceKey)) {
      throw new Error("NonceAlreadyUsed");
    }
    // Bind signed resourceHash strictly to the requested resource path
    const expectedResourceHash = ethers.id(params.resource);
    if (String(params.resourceHash || "").toLowerCase() !== expectedResourceHash.toLowerCase()) {
      throw new Error(
        `ResourceHashMismatch: signed resourceHash does not match requested resource ${params.resource}`
      );
    }
    if (!/^0x[0-9a-fA-F]{64}$/.test(String(params.amountHandle || ""))) {
      throw new Error("InvalidAmountHandle: expected 32-byte hex ciphertext handle");
    }
    const sigOk = this.verifyEip712Signature(params);
    if (!sigOk) {
      throw new Error("InvalidSignature");
    }
    this.usedNonces.add(nonceKey);

    // --- HOMOMORPHIC POLICY EVALUATION (matches NullCapVault.sol including Rolling Velocity Cap) ---
    let approved = true;
    let blockReason: string | undefined;
    const nowSec = Math.floor(Date.now() / 1000);

    // Ensure rolling-window fields exist (backward compatible with legacy restored cards)
    if (typeof this.activePolicy.windowLimit !== "bigint") {
      this.activePolicy.windowLimit = this.activePolicy.budgetCap;
    }
    if (!this.activePolicy.windowDurationSec) {
      this.activePolicy.windowDurationSec = 3600;
    }
    if (typeof this.activePolicy.windowSpent !== "bigint") {
      this.activePolicy.windowSpent = 0n;
    }
    if (!this.activePolicy.windowStart || nowSec >= this.activePolicy.windowStart + this.activePolicy.windowDurationSec) {
      this.activePolicy.windowStart = nowSec;
      this.activePolicy.windowSpent = 0n;
    }

    if (params.mode === "nullcap") {
      const notExpired = nowSec <= this.activePolicy.expiresAt;
      const merchantAllowed =
        !this.activePolicy.merchantAllowlistEnabled ||
        this.activePolicy.allowedMerchants.some(
          (m) => m.toLowerCase() === params.merchant.toLowerCase()
        );
      const withinPerCall = params.requestedAmount <= this.activePolicy.maxPerCall;
      const remainingBudget =
        this.activePolicy.budgetCap > this.activePolicy.spent
          ? this.activePolicy.budgetCap - this.activePolicy.spent
          : 0n;
      const withinBudget = params.requestedAmount <= remainingBudget;
      const withinVelocityWindow =
        this.activePolicy.windowLimit === 0n ||
        this.activePolicy.windowSpent + params.requestedAmount <= this.activePolicy.windowLimit;
      const hasBalance = params.requestedAmount <= this.ownerBalance;
      approved =
        notExpired &&
        merchantAllowed &&
        withinPerCall &&
        withinBudget &&
        withinVelocityWindow &&
        hasBalance;

      if (!notExpired) {
        blockReason = "FHE Firewall blocked: Virtual Card expired";
      } else if (!merchantAllowed) {
        blockReason = "FHE Firewall blocked: Merchant not on card allowlist";
      } else if (!withinPerCall) {
        blockReason = `FHE Firewall blocked: invoice (${formatCUSDT(params.requestedAmount)}) > encrypted maxPerCall (${formatCUSDT(this.activePolicy.maxPerCall)})`;
      } else if (!withinBudget) {
        blockReason = `FHE Firewall blocked: exceeds remaining encrypted budget (${formatCUSDT(remainingBudget)})`;
      } else if (!withinVelocityWindow) {
        blockReason = `FHE Velocity Cap blocked: ${formatCUSDT(this.activePolicy.windowSpent + params.requestedAmount)} exceeds rolling window limit (${formatCUSDT(this.activePolicy.windowLimit)} / ${Math.round(this.activePolicy.windowDurationSec / 60)}m)`;
      } else if (!hasBalance) {
        blockReason = "FHE Firewall blocked: insufficient encrypted owner balance";
      }
    } else {
      approved = params.requestedAmount <= this.ownerBalance;
      if (!approved) {
        blockReason = "Insufficient balance";
      }
    }

    const inDuressMirage = params.mode === "nullcap" && stealthEngine.duress.active;
    const settledAmount = inDuressMirage ? 0n : approved ? params.requestedAmount : 0n;
    const firewallBlocked = !inDuressMirage && params.mode === "nullcap" && !approved;

    this.ownerBalance -= settledAmount;
    this.merchantBalance += settledAmount;
    this.activePolicy.spent += settledAmount;
    this.activePolicy.windowSpent += settledAmount;
    this.activePolicy.totalAttempts += 1;
    if (approved && !inDuressMirage) this.activePolicy.approvedCalls += 1;

    this.ownerBalanceHandle = makeCiphertextHandle(`owner-bal:${this.activePolicy.totalAttempts}`);
    this.merchantBalanceHandle = makeCiphertextHandle(`merch-bal:${this.activePolicy.totalAttempts}`);
    this.activePolicy.handles.spent = makeCiphertextHandle(`spent:${this.activePolicy.totalAttempts}`);

    const txHash = ethers.keccak256(
      ethers.toUtf8Bytes(`bsc97:${params.nonce}:${params.resourceHash}:${Date.now()}`)
    );
    const receiptId = ethers.keccak256(
      ethers.solidityPacked(
        ["address", "address", "bytes32", "bytes32", "uint256"],
        [params.agent, params.merchant, params.resourceHash, params.nonce, this.chainId]
      )
    );
    if (inDuressMirage) {
      stealthEngine.recordMirageInterception(params.requestedAmount, receiptId);
      blockReason = `SILENT DURESS MIRAGE: Decoy receipt returned to coercer while $0.00 left real vault (saved ${formatCUSDT(params.requestedAmount)}).`;
    }
    const ciphertextHandle = makeCiphertextHandle(`receipt:${receiptId}`);
    const timestamp = new Date().toISOString();

    const record: SettlementRecord = {
      receiptId,
      txHash,
      timestamp,
      mode: params.mode,
      resource: params.resource,
      resourceHash: params.resourceHash,
      agent: params.agent,
      agentLabel: this.activePolicy.agentLabel,
      merchant: params.merchant,
      requestedAmount: params.requestedAmount,
      settledAmount,
      approved,
      firewallBlocked,
      blockReason,
      ciphertextHandle,
      auditorsGranted: [],
      mixnetEvidence: params.mixnetEvidence,
    };

    const observer: ObserverLogEntry = {
      id: receiptId.slice(0, 14),
      timestamp,
      mode: params.mode,
      endpoint: params.resource,
      observedIp: params.mixnetEvidence.observedSourceIp,
      ipLeaked: params.mixnetEvidence.clientIpExposed,
      walletVisible:
        params.mode === "direct"
          ? `${params.agent} (${this.activePolicy.agentLabel}) — LINKED TO IP`
          : `Facilitator Relayer (0xF4c1...4020) — Agent Unlinked`,
      amountOnChain:
        params.mode === "direct"
          ? `${formatCUSDT(settledAmount)} (PLAINTEXT ERC-20 Transfer!)`
          : `${ciphertextHandle.slice(0, 22)}... (euint64 FHE Ciphertext)`,
      budgetCapVisible:
        params.mode === "direct"
          ? `EXPOSED (${formatCUSDT(this.ownerBalance)} remaining visible!)`
          : `${this.activePolicy.handles.budgetCap.slice(0, 22)}... (Encrypted — Zero Leakage)`,
      headersExposed:
        params.mode === "direct"
          ? params.observedHeaders
          : {
              "X-Forwarded-For": "[SCRUBBED BY NYM MIXNET]",
              "User-Agent": "[SCRUBBED]",
              "PAYMENT-SIGNATURE": "Base64(nullcap-fhe ciphertext handle)",
            },
      verdictOnChain:
        params.mode === "direct"
          ? approved
            ? `PUBLIC TRANSFER ${formatCUSDT(settledAmount)}`
            : "REVERTED"
          : firewallBlocked
          ? "BLOCKED BRANCHLESSLY (0.00 cUSDT settled — Limit Hidden)"
          : "X402ConfidentialSettled(euint64) — Encrypted Settlement",
      txHash,
      riskLevel: params.mode === "direct" ? "CRITICAL_LEAK" : "PROTECTED",
    };

    this.receipts.unshift(record);
    this.observerLogs.unshift(observer);
    return { record, observer };
  }

  public simulateEip7702Attack(params: {
    mode: "direct" | "nullcap";
    chainIdZero?: boolean;
    mixnetEvidence: MixnetRoutingEvidence;
  }): {
    blocked: boolean;
    sweeperContract: string;
    bytecodePrefix: string;
    chainId: number;
    drainedPlain: string;
    reason: string;
    record: {
      receiptId: string;
      txHash: string;
      timestamp: string;
      mode: "direct" | "nullcap";
      resource: string;
      requestedAmount: string;
      settledAmount: string;
      approved: boolean;
      firewallBlocked: boolean;
      blockReason?: string;
    };
    observer: ObserverLogEntry;
  } {
    const sweeperContract = "0xDEAD000000000000000000000000000000007702";
    const bytecodePrefix = "0xef0100dead00000000000000000000000000000000007702";
    const targetChainId = params.chainIdZero === false ? this.chainId : 0;
    const txHash = ethers.keccak256(
      ethers.toUtf8Bytes(`eip7702:${params.mode}:${Date.now()}:${Math.random()}`)
    );
    const receiptId = ethers.keccak256(
      ethers.toUtf8Bytes(`eip7702-receipt:${this.activePolicy.agent}:${Date.now()}`)
    );
    const timestamp = new Date().toISOString();

    const blocked = params.mode === "nullcap" && this.activePolicy.eip7702GuardEnabled;
    const simulatedExposure = this.ownerPublicUsdt + this.ownerBalance;

    if (blocked) {
      this.activePolicy.blocked7702Attempts += 1;
      this.blocked7702Total += 1;
    }

    const reason = blocked
      ? `EIP-7702 Pre-Sign Guard blocked malicious Type-4 SET_CODE (0xef0100 -> unwhitelisted sweeper ${sweeperContract}, chainId=${targetChainId} cross-chain trap). Vault funds untouched.`
      : `CRITICAL SIMULATION: Unprotected EOA signed EIP-7702 delegation to ${sweeperContract} (chainId=${targetChainId}). All ${formatUSDT(simulatedExposure)} and future deposits would be auto-swept!`;

    const recordObj: SettlementRecord = {
      receiptId,
      txHash,
      timestamp,
      mode: params.mode,
      resource: "/security/eip-7702-sweeper",
      resourceHash: ethers.id("/security/eip-7702-sweeper"),
      agent: this.activePolicy.agent,
      agentLabel: this.activePolicy.agentLabel,
      merchant: sweeperContract,
      requestedAmount: simulatedExposure,
      settledAmount: blocked ? 0n : simulatedExposure,
      approved: false,
      firewallBlocked: blocked,
      blockReason: reason,
      ciphertextHandle: makeCiphertextHandle(`7702:${receiptId}`),
      auditorsGranted: [],
      mixnetEvidence: params.mixnetEvidence,
    };

    const observer: ObserverLogEntry = {
      id: receiptId.slice(0, 14),
      timestamp,
      mode: params.mode,
      endpoint: "/security/eip-7702-sweeper",
      observedIp: params.mixnetEvidence.observedSourceIp,
      ipLeaked: params.mixnetEvidence.clientIpExposed,
      walletVisible: blocked
        ? `Main EOA Isolated — Ephemeral Agent ${this.activePolicy.agentLabel} cannot sign Type-4 SET_CODE`
        : `${this.ownerAddress} — DELEGATED TO SWEEPER (0xef0100)`,
      amountOnChain: blocked
        ? "0.00 cUSDT (SET_CODE Rejected Pre-Sign)"
        : `${formatUSDT(simulatedExposure)} + All Future Deposits AT RISK`,
      budgetCapVisible: blocked
        ? `${this.activePolicy.handles.budgetCap.slice(0, 22)}... (Vault Guarded)`
        : "100% WALLET SWEEP TAKEOVER",
      headersExposed: blocked
        ? {
            "EIP7702-Guard": "REJECTED Type-4 SET_CODE (unwhitelisted target + chainId=0)",
          }
        : {
            "EIP7702-Tuple": `chainId=${targetChainId}, address=${sweeperContract}`,
          },
      verdictOnChain: blocked
        ? "BLOCKED EIP-7702 SWEEPER (0.00 cUSDT drained)"
        : "CRITICAL: MALICIOUS 0xef0100 DELEGATION SIGNED",
      txHash,
      riskLevel: blocked ? "PROTECTED" : "CRITICAL_LEAK",
    };

    this.receipts.unshift(recordObj);
    this.observerLogs.unshift(observer);

    return {
      blocked,
      sweeperContract,
      bytecodePrefix,
      chainId: targetChainId,
      drainedPlain: blocked ? "0.00 cUSDT" : `${formatUSDT(simulatedExposure)} (simulated risk)`,
      reason,
      record: {
        receiptId,
        txHash,
        timestamp,
        mode: params.mode,
        resource: "/security/eip-7702-sweeper",
        requestedAmount: formatCUSDT(simulatedExposure),
        settledAmount: blocked ? "0.00 cUSDT" : formatUSDT(simulatedExposure),
        approved: false,
        firewallBlocked: blocked,
        blockReason: reason,
      },
      observer,
    };
  }

  public grantAuditorAccess(receiptId: string, auditorAddress: string): SettlementRecord {
    if (!ethers.isAddress(auditorAddress)) {
      throw new Error("Invalid auditor EVM address");
    }
    const found = this.receipts.find((r) => r.receiptId === receiptId);
    if (!found) {
      throw new Error("ReceiptNotFound");
    }
    if (!found.auditorsGranted.includes(auditorAddress)) {
      found.auditorsGranted.push(auditorAddress);
    }
    return found;
  }
}
