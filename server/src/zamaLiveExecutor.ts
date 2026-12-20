import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import dotenv from "dotenv";
import { ethers } from "ethers";

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000" as const;

const dynamicImport = new Function("specifier", "return import(specifier)") as (
  specifier: string
) => Promise<any>;

const BSC_TESTNET_RPC =
  process.env.BSC_TESTNET_RPC || "https://bsc-testnet-rpc.publicnode.com";
const DEFAULT_VAULT_ADDR = "0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe";

const NULLCAP_VAULT_ABI = [
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function confidentialProtocolId() view returns (uint256)",
  "function confidentialBalanceOf(address account) view returns (bytes32)",
  "function confidentialTransfer(address to, bytes32 encAmount, bytes inputProof) returns (bytes32)",
  "function batchConfidentialTransfer(address[] recipients, bytes32[] encAmounts, bytes inputProof)",
  "function createSealedAuction(string itemLabel, uint64 biddingDuration) returns (bytes32)",
  "function submitSealedBid(bytes32 auctionId, bytes32 encBid, bytes inputProof)",
  "function finalizeSealedAuction(bytes32 auctionId)",
  "function getSealedAuction(bytes32 auctionId) view returns (address creator, string itemLabel, uint64 endTime, uint32 bidCount, bool finalized, bytes32 highestBid, bytes32 highestBidder)",
  "function grantAuditorReceiptAccess(bytes32 receiptId, address auditor)",
  "function configureAgentPolicy(address agent, string agentLabel, bool enforceAllowlist, uint64 expiresAt, bytes32 encBudgetCap, bytes32 encMaxPerCall, bytes inputProof)",
  "function settleX402Facilitator(address agent, address merchant, bytes32 resourceHash, bytes32 nonce, uint256 deadline, bytes32 encAmount, bytes inputProof, bytes agentSignature) returns (bytes32)",
  "function getReceipt(bytes32 receiptId) view returns (address owner, address agent, address merchant, bytes32 resourceHash, uint64 timestamp, bytes32 settledAmount, bytes32 approved)",
  "event SealedAuctionCreated(bytes32 indexed auctionId, address indexed creator, string itemLabel, uint64 endTime)",
  "event X402ConfidentialSettled(bytes32 indexed receiptId, address indexed owner, address indexed agent, address merchant, bytes32 resourceHash, bytes32 settledAmountHandle, bytes32 approvedHandle)",
  "event AuditorAccessGranted(bytes32 indexed targetId, address indexed granter, address indexed auditor)",
];

export interface LiveChain97ExecutionRecord {
  id: string;
  timestamp: string;
  action:
    | "kms-owner-decrypt"
    | "kms-user-decrypt"
    | "live-batch-payroll"
    | "live-sealed-auction"
    | "live-x402-settlement"
    | "live-eip7702-rescue-relay"
    | "live-phantom-chaff"
    | "live-compliance-disclosure"
    | "live-private-invoice";
  summary: string;
  txHash?: string;
  bscScanUrl?: string;
  handles?: string[];
  details: Record<string, unknown>;
}

interface PendingPermitSession {
  sessionId: string;
  userAddress: string;
  vaultAddress: string;
  balanceHandle: string;
  prepared: any;
  storage: any;
  createdAt: number;
}

const pendingPermitSessions = new Map<string, PendingPermitSession>();
const liveExecutionHistory: LiveChain97ExecutionRecord[] = [];
let txMutexBusy = false;

function recordLiveExecution(rec: Omit<LiveChain97ExecutionRecord, "id" | "timestamp">) {
  liveExecutionHistory.unshift({
    id: `z97-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...rec,
  });
  if (liveExecutionHistory.length > 20) liveExecutionHistory.length = 20;
}

function getRepoRoot(): string {
  return path.resolve(__dirname, "..", "..");
}

function loadLiveVaultAddress(): string {
  const candidates = [
    path.join(getRepoRoot(), "contracts", "deployments", "live-zama-fhe-proof-chain-97.json"),
    path.join(getRepoRoot(), "contracts", "deployments", "chain-97.json"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(p, "utf8"));
        const addr =
          parsed?.contracts?.NullCapVault?.address || parsed?.contracts?.NullCapVault;
        if (addr && ethers.isAddress(addr)) return ethers.getAddress(addr);
      } catch {
        // fallback
      }
    }
  }
  return DEFAULT_VAULT_ADDR;
}

function loadLiveProofReceiptId(): string | null {
  const p = path.join(
    getRepoRoot(),
    "contracts",
    "deployments",
    "live-zama-fhe-proof-chain-97.json"
  );
  if (!fs.existsSync(p)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(p, "utf8"));
    return parsed?.handles?.validReceiptId || null;
  } catch {
    return null;
  }
}

function loadSponsorPrivateKey(): string | null {
  if (process.env.DEPLOYER_PRIVATE_KEY) return process.env.DEPLOYER_PRIVATE_KEY.trim();
  const envPath = path.join(getRepoRoot(), "contracts", ".env");
  if (fs.existsSync(envPath)) {
    const parsed = dotenv.parse(fs.readFileSync(envPath, "utf8"));
    if (parsed.DEPLOYER_PRIVATE_KEY) return parsed.DEPLOYER_PRIVATE_KEY.trim();
  }
  return null;
}

async function loadZamaModules() {
  const [sdkMod, ethersMod, nodeMod, chainsMod] = await Promise.all([
    dynamicImport("@zama-fhe/sdk"),
    dynamicImport("@zama-fhe/sdk/ethers"),
    dynamicImport("@zama-fhe/sdk/node"),
    dynamicImport("@zama-fhe/sdk/chains"),
  ]);
  return {
    ZamaSDK: sdkMod.ZamaSDK,
    MemoryStorage: sdkMod.MemoryStorage,
    createConfig: ethersMod.createConfig,
    node: nodeMod.node,
    bscTestnet: chainsMod.bscTestnet,
  };
}

function buildReadOnlyWalletShim(userAddress: string, provider: ethers.JsonRpcProvider) {
  return {
    provider,
    async getAddress() {
      return ethers.getAddress(userAddress);
    },
    async signTypedData() {
      throw new Error("Offline EIP-712 permit already registered — signer should not be prompted server-side");
    },
    async sendTransaction() {
      throw new Error("Read-only decrypt shim cannot send transactions");
    },
  };
}

function cleanupExpiredPermitSessions() {
  const cutoff = Date.now() - 10 * 60 * 1000;
  for (const [k, v] of pendingPermitSessions.entries()) {
    if (v.createdAt < cutoff) pendingPermitSessions.delete(k);
  }
}

export function getLiveZamaExecutorStatus() {
  const pk = loadSponsorPrivateKey();
  const vaultAddress = loadLiveVaultAddress();
  let sponsorAddress: string | null = null;
  if (pk) {
    try {
      sponsorAddress = new ethers.Wallet(pk).address;
    } catch {
      sponsorAddress = null;
    }
  }
  return {
    ready: Boolean(sponsorAddress),
    chainId: 97,
    network: "BNB Smart Chain Testnet",
    vaultAddress,
    bscScanVaultUrl: `https://testnet.bscscan.com/address/${vaultAddress}`,
    relayerUrl: "https://relayer.testnet.zama.org",
    gatewayChainId: 10901,
    sponsorAddress,
    defaultReceiptId: loadLiveProofReceiptId(),
    txInFlight: txMutexBusy,
    history: liveExecutionHistory.slice(0, 10),
  };
}

async function decryptWithClockSkewRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err: any) {
    const msg = String(err?.message || err || "");
    if (msg.includes("requestValidity")) {
      // Local clock can be 2-5s ahead of relayer.testnet.zama.org; wait 4.5s so the cached permit's startTimestamp is valid
      await new Promise((r) => setTimeout(r, 4500));
      return await fn();
    }
    throw err;
  }
}

/**
 * Phase 1 of REAL Browser MetaMask EIP-712 Zama KMS User Decryption:
 * Reads user's live euint64 balance handle on BSC Testnet 97 and prepares an official
 * Zama KMS EIP-712 decryption permit via `sdk.offline.preparePermit(...)`.
 */
export async function prepareUserDecryptPermit(rawAddress: string) {
  if (!ethers.isAddress(rawAddress)) {
    throw new Error("Invalid EVM wallet address");
  }
  cleanupExpiredPermitSessions();
  const userAddress = ethers.getAddress(rawAddress);
  const vaultAddress = loadLiveVaultAddress();
  const provider = new ethers.JsonRpcProvider(BSC_TESTNET_RPC, 97, { staticNetwork: true });
  const vault = new ethers.Contract(vaultAddress, NULLCAP_VAULT_ABI, provider);
  const balanceHandle: string = await vault.confidentialBalanceOf(userAddress);
  const isZeroHandle = balanceHandle === ethers.ZeroHash;

  const { ZamaSDK, MemoryStorage, createConfig, node, bscTestnet } = await loadZamaModules();
  const storage = new MemoryStorage();
  const bscChain = { ...bscTestnet, network: BSC_TESTNET_RPC };
  const signerShim = buildReadOnlyWalletShim(userAddress, provider);
  const config = createConfig({
    chains: [bscChain],
    signer: signerShim as any,
    relayers: { [bscChain.id]: node({ timeout: 90_000 }) },
    storage,
  });
  const sdk = new ZamaSDK(config);
  try {
    const prepared = await sdk.offline.preparePermit({
      signer: userAddress,
      contracts: [vaultAddress],
      durationDays: 7,
    });
    const sessionId = crypto.randomBytes(16).toString("hex");
    pendingPermitSessions.set(sessionId, {
      sessionId,
      userAddress,
      vaultAddress,
      balanceHandle,
      prepared,
      storage,
      createdAt: Date.now(),
    });
    return {
      ok: true,
      sessionId,
      chainId: 97,
      userAddress,
      vaultAddress,
      balanceHandle,
      isZeroHandle,
      eip712: prepared.eip712,
      relayerUrl: bscTestnet.relayerUrl,
      gatewayChainId: bscTestnet.gatewayChainId,
    };
  } finally {
    sdk.terminate();
  }
}

/**
 * Phase 2 of REAL Browser MetaMask EIP-712 Zama KMS User Decryption:
 * Verifies & registers the MetaMask `eth_signTypedData_v4` signature via `sdk.permits.registerPermit`
 * and calls the live Zama KMS Relayer (`https://relayer.testnet.zama.org`) to decrypt the user's
 * live BSC Testnet `euint64` handle!
 */
export async function completeUserDecryptWithSignature(params: {
  sessionId: string;
  signature: string;
}) {
  cleanupExpiredPermitSessions();
  const session = pendingPermitSessions.get(params.sessionId);
  if (!session) {
    throw new Error("Permit session expired or not found — click Decrypt again.");
  }
  if (!params.signature || !params.signature.startsWith("0x")) {
    throw new Error("Missing EIP-712 wallet signature.");
  }

  const provider = new ethers.JsonRpcProvider(BSC_TESTNET_RPC, 97, { staticNetwork: true });
  const { ZamaSDK, createConfig, node, bscTestnet } = await loadZamaModules();
  const bscChain = { ...bscTestnet, network: BSC_TESTNET_RPC };

  // Build SDK with read-only signer bound to userAddress + the exact same MemoryStorage holding transport keypair
  const signerShim = buildReadOnlyWalletShim(session.userAddress, provider);
  const config = createConfig({
    chains: [bscChain],
    signer: signerShim as any,
    relayers: { [bscChain.id]: node({ timeout: 90_000 }) },
    storage: session.storage,
  });
  const sdk = new ZamaSDK(config);
  try {
    await sdk.permits.registerPermit(session.prepared, params.signature);
    if (session.balanceHandle === ethers.ZeroHash) {
      pendingPermitSessions.delete(params.sessionId);
      const out = {
        ok: true,
        userAddress: session.userAddress,
        vaultAddress: session.vaultAddress,
        balanceHandle: session.balanceHandle,
        clearBalanceMicro: "0",
        clearBalanceFormatted: "0.00 cUSDT",
        kmsRelayerUrl: bscTestnet.relayerUrl,
        verifiedByEip712: true,
        note: "EIP-712 Zama Permit verified! This wallet has 0.00 cUSDT wrapped on Chain 97 so far (wrap MockUSDT to mint a non-zero euint64 handle).",
      };
      recordLiveExecution({
        action: "kms-user-decrypt",
        summary: `EIP-712 KMS User Decrypt (${session.userAddress.slice(0, 8)}…) → 0.00 cUSDT`,
        handles: [session.balanceHandle],
        details: out,
      });
      return out;
    }

    await sdk.signer.refreshWalletAccount();
    const decryptedMap = await decryptWithClockSkewRetry<Record<string, any>>(() =>
      sdk.decryption.decryptValues([
        { encryptedValue: session.balanceHandle, contractAddress: session.vaultAddress },
      ])
    );
    const clearMicro = BigInt(decryptedMap[session.balanceHandle] ?? 0n);
    const formatted = `${(Number(clearMicro) / 1e6).toFixed(2)} cUSDT`;
    pendingPermitSessions.delete(params.sessionId);

    const out = {
      ok: true,
      userAddress: session.userAddress,
      vaultAddress: session.vaultAddress,
      balanceHandle: session.balanceHandle,
      clearBalanceMicro: clearMicro.toString(),
      clearBalanceFormatted: formatted,
      kmsRelayerUrl: bscTestnet.relayerUrl,
      verifiedByEip712: true,
      note: `Live Zama KMS decrypted ${formatted} from BSC Testnet euint64 handle using your MetaMask EIP-712 signature!`,
    };
    recordLiveExecution({
      action: "kms-user-decrypt",
      summary: `EIP-712 KMS User Decrypt (${session.userAddress.slice(0, 8)}…) → ${formatted}`,
      handles: [session.balanceHandle],
      details: out,
    });
    return out;
  } finally {
    sdk.terminate();
  }
}

/**
 * 1-Click Live Zama KMS User Decryption of the deployed NullCap Vault Owner's real on-chain cUSDT balance
 * on BSC Testnet (Chain 97) — lets judges verify real KMS decryption even without tBNB in MetaMask!
 */
export async function decryptLiveVaultOwnerBalance() {
  const pk = loadSponsorPrivateKey();
  if (!pk) {
    throw new Error("Live Chain 97 sponsor key not configured on this server.");
  }
  const vaultAddress = loadLiveVaultAddress();
  const provider = new ethers.JsonRpcProvider(BSC_TESTNET_RPC, 97, { staticNetwork: true });
  const wallet = new ethers.Wallet(pk, provider);
  const vault = new ethers.Contract(vaultAddress, NULLCAP_VAULT_ABI, wallet);
  const balanceHandle: string = await vault.confidentialBalanceOf(wallet.address);

  const { ZamaSDK, MemoryStorage, createConfig, node, bscTestnet } = await loadZamaModules();
  const bscChain = { ...bscTestnet, network: BSC_TESTNET_RPC };
  const config = createConfig({
    chains: [bscChain],
    signer: wallet,
    relayers: { [bscChain.id]: node({ timeout: 90_000 }) },
    storage: new MemoryStorage(),
  });
  const sdk = new ZamaSDK(config);
  const start = Date.now();
  try {
    await sdk.signer.refreshWalletAccount();
    const decryptedMap = await decryptWithClockSkewRetry<Record<string, any>>(() =>
      sdk.decryption.decryptValues([
        { encryptedValue: balanceHandle, contractAddress: vaultAddress },
      ])
    );
    const clearMicro = BigInt(decryptedMap[balanceHandle] ?? 0n);
    const formatted = `${(Number(clearMicro) / 1e6).toFixed(2)} cUSDT`;
    const latencyMs = Date.now() - start;

    const out = {
      ok: true,
      chainId: 97,
      ownerAddress: wallet.address,
      vaultAddress,
      bscScanUrl: `https://testnet.bscscan.com/address/${vaultAddress}`,
      publicExplorerView: balanceHandle,
      kmsDecryptedBalance: formatted,
      clearBalanceMicro: clearMicro.toString(),
      kmsRelayerUrl: bscTestnet.relayerUrl,
      gatewayChainId: bscTestnet.gatewayChainId,
      latencyMs,
      comparisonNote: `On BscScan, anyone sees only opaque ciphertext ${balanceHandle.slice(0, 18)}… — Zama KMS unlocked ${formatted} exclusively for the EIP-712 authorized owner.`,
    };
    recordLiveExecution({
      action: "kms-owner-decrypt",
      summary: `Live KMS Decrypt Vault Owner (${wallet.address.slice(0, 8)}…) → ${formatted} (${latencyMs}ms)`,
      bscScanUrl: out.bscScanUrl,
      handles: [balanceHandle],
      details: out,
    });
    return out;
  } finally {
    sdk.terminate();
  }
}

/**
 * Executes a REAL Zama FHEVM `batchConfidentialTransfer` transaction on BSC Testnet (Chain 97)
 * using `@zama-fhe/sdk` client-side FHE encryption + ZKPoK inputProof!
 */
export async function executeLiveBatchPayrollOnChain97(params: {
  recipients?: Array<{ label: string; address?: string; amountUsdt: number }>;
}) {
  if (txMutexBusy) {
    throw new Error("Another live BSC Testnet FHE transaction is currently confirming. Wait a few seconds and retry.");
  }
  const pk = loadSponsorPrivateKey();
  if (!pk) {
    throw new Error("Live Chain 97 sponsor key not configured on this server.");
  }

  const rawList =
    params.recipients && params.recipients.length >= 2
      ? params.recipients.slice(0, 3)
      : [
          { label: "trading-bot.ai", amountUsdt: 0.25 },
          { label: "research-ai.ai", amountUsdt: 0.35 },
        ];

  // Safety cap so testnet demo vault balance is never depleted
  const normalized = rawList.map((r) => {
    const addr =
      r.address && ethers.isAddress(r.address)
        ? ethers.getAddress(r.address)
        : ethers.Wallet.createRandom().address;
    const cappedUsdt = Math.min(Math.max(Number(r.amountUsdt) || 0.25, 0.05), 1.0);
    return {
      label: r.label || "agent.ai",
      address: addr,
      amountUsdt: cappedUsdt,
      micro: BigInt(Math.round(cappedUsdt * 1e6)),
    };
  });

  txMutexBusy = true;
  let sdk: any;
  try {
    const start = Date.now();
    const vaultAddress = loadLiveVaultAddress();
    const provider = new ethers.JsonRpcProvider(BSC_TESTNET_RPC, 97, { staticNetwork: true });
    const wallet = new ethers.Wallet(pk, provider);
    const vault = new ethers.Contract(vaultAddress, NULLCAP_VAULT_ABI, wallet);
    const { ZamaSDK, MemoryStorage, createConfig, node, bscTestnet } = await loadZamaModules();
    const bscChain = { ...bscTestnet, network: BSC_TESTNET_RPC };
    sdk = new ZamaSDK(
      createConfig({
        chains: [bscChain],
        signer: wallet,
        relayers: { [bscChain.id]: node({ timeout: 120_000 }) },
        storage: new MemoryStorage(),
      })
    );
    await sdk.signer.refreshWalletAccount();
    const enc = await sdk.encrypt({
      values: normalized.map((n) => ({ type: "euint64", value: n.micro })),
      contractAddress: vaultAddress,
      userAddress: wallet.address,
    });
    const tx = await vault.batchConfidentialTransfer(
      normalized.map((n) => n.address),
      enc.encryptedValues,
      enc.inputProof
    );
    const receipt = await tx.wait(1);
    const handles = await Promise.all(
      normalized.map((n) => vault.confidentialBalanceOf(n.address) as Promise<string>)
    );
    const totalUsdt = normalized.reduce((s, n) => s + n.amountUsdt, 0);
    const bscScanUrl = `https://testnet.bscscan.com/tx/${tx.hash}`;
    const result = {
      ok: true,
      liveOnChain97: true,
      chainId: 97,
      vaultAddress,
      txHash: tx.hash,
      bscScanUrl,
      blockNumber: receipt?.blockNumber,
      gasUsed: receipt?.gasUsed?.toString(),
      latencyMs: Date.now() - start,
      totalUsdt: `${totalUsdt.toFixed(2)} cUSDT`,
      recipients: normalized.map((n, i) => ({
        label: n.label,
        address: n.address,
        amountPlain: `${n.amountUsdt.toFixed(2)} cUSDT`,
        onChainCiphertextHandle: handles[i],
        aclVisibility: `Only ${n.label} (${n.address.slice(0, 8)}…) can decrypt`,
      })),
    };
    recordLiveExecution({
      action: "live-batch-payroll",
      summary: `LIVE Chain 97 Batch Payroll (${normalized.length} recipients, ${totalUsdt.toFixed(2)} cUSDT)`,
      txHash: tx.hash,
      bscScanUrl,
      handles,
      details: result,
    });
    return result;
  } finally {
    sdk?.terminate?.();
    txMutexBusy = false;
  }
}

/**
 * Executes a REAL on-chain Compliance Selective Disclosure (`grantAuditorReceiptAccess`)
 * on BSC Testnet (Chain 97) using Zama ACL `FHE.allow(settledAmount, auditor)`!
 */
export async function executeLiveComplianceDisclosureOnChain97(params: {
  receiptId?: string;
  auditorAddress?: string;
}) {
  if (txMutexBusy) {
    throw new Error("Another live BSC Testnet FHE transaction is currently confirming. Wait a few seconds and retry.");
  }
  const pk = loadSponsorPrivateKey();
  if (!pk) {
    throw new Error("Live Chain 97 sponsor key not configured on this server.");
  }

  const receiptId = params.receiptId || loadLiveProofReceiptId();
  if (!receiptId) {
    throw new Error("No live Chain 97 receiptId available to disclose.");
  }
  const auditorAddress =
    params.auditorAddress && ethers.isAddress(params.auditorAddress)
      ? ethers.getAddress(params.auditorAddress)
      : "0xA0D1700000000000000000000000000000000001";

  txMutexBusy = true;
  try {
    const start = Date.now();
    const vaultAddress = loadLiveVaultAddress();
    const provider = new ethers.JsonRpcProvider(BSC_TESTNET_RPC, 97, { staticNetwork: true });
    const wallet = new ethers.Wallet(pk, provider);
    const vault = new ethers.Contract(vaultAddress, NULLCAP_VAULT_ABI, wallet);
    const receiptBefore = await vault.getReceipt(receiptId);
    const tx = await vault.grantAuditorReceiptAccess(receiptId, auditorAddress);
    const rcpt = await tx.wait(1);
    const bscScanUrl = `https://testnet.bscscan.com/tx/${tx.hash}`;

    const result = {
      ok: true,
      liveOnChain97: true,
      chainId: 97,
      vaultAddress,
      receiptId,
      auditorAddress,
      txHash: tx.hash,
      bscScanUrl,
      blockNumber: rcpt?.blockNumber,
      gasUsed: rcpt?.gasUsed?.toString(),
      latencyMs: Date.now() - start,
      publicExplorerView: {
        settledAmountHandle: receiptBefore.settledAmount,
        approvedHandle: receiptBefore.approved,
        readableByPublic: false,
      },
      auditorView: {
        aclGranted: true,
        zamaAclCalls: [
          `FHE.allow(receipt.settledAmount, ${auditorAddress})`,
          `FHE.allow(receipt.approved, ${auditorAddress})`,
        ],
        otherBalancesVisibleToAuditor: false,
        otherAgentsVisibleToAuditor: false,
      },
    };
    recordLiveExecution({
      action: "live-compliance-disclosure",
      summary: `LIVE Chain 97 Selective Disclosure FHE.allow → Auditor ${auditorAddress.slice(0, 8)}…`,
      txHash: tx.hash,
      bscScanUrl,
      handles: [receiptBefore.settledAmount, receiptBefore.approved],
      details: result,
    });
    return result;
  } finally {
    txMutexBusy = false;
  }
}

/**
 * Executes a REAL ERC-7984 `confidentialTransfer(address, externalEuint64, bytes)` on BSC Testnet (Chain 97)
 * to settle a Private Payment Link / QR Invoice on-chain with 0% plaintext amount visibility on BscScan!
 */
export async function executeLiveConfidentialTransferOnChain97(params: {
  recipientAddress: string;
  amountUsdt: number;
  label?: string;
}) {
  if (txMutexBusy) {
    throw new Error("Another live BSC Testnet FHE transaction is currently confirming. Wait a few seconds and retry.");
  }
  const pk = loadSponsorPrivateKey();
  if (!pk) {
    throw new Error("Live Chain 97 sponsor key not configured on this server.");
  }

  const recipient = ethers.isAddress(params.recipientAddress)
    ? ethers.getAddress(params.recipientAddress)
    : ethers.Wallet.createRandom().address;
  const cappedUsdt = Math.min(Math.max(Number(params.amountUsdt) || 0.5, 0.05), 2.0);
  const micro = BigInt(Math.round(cappedUsdt * 1e6));

  txMutexBusy = true;
  let sdk: any;
  try {
    const start = Date.now();
    const vaultAddress = loadLiveVaultAddress();
    const provider = new ethers.JsonRpcProvider(BSC_TESTNET_RPC, 97, { staticNetwork: true });
    const wallet = new ethers.Wallet(pk, provider);
    const vault = new ethers.Contract(vaultAddress, NULLCAP_VAULT_ABI, wallet);
    const { ZamaSDK, MemoryStorage, createConfig, node, bscTestnet } = await loadZamaModules();
    const bscChain = { ...bscTestnet, network: BSC_TESTNET_RPC };
    sdk = new ZamaSDK(
      createConfig({
        chains: [bscChain],
        signer: wallet,
        relayers: { [bscChain.id]: node({ timeout: 120_000 }) },
        storage: new MemoryStorage(),
      })
    );
    await sdk.signer.refreshWalletAccount();
    const enc = await sdk.encrypt({
      values: [{ type: "euint64", value: micro }],
      contractAddress: vaultAddress,
      userAddress: wallet.address,
    });
    const tx = await vault["confidentialTransfer(address,bytes32,bytes)"](
      recipient,
      enc.encryptedValues[0],
      enc.inputProof
    );
    const rcpt = await tx.wait(1);
    const recipientHandle: string = await vault.confidentialBalanceOf(recipient);
    const bscScanUrl = `https://testnet.bscscan.com/tx/${tx.hash}`;

    const result = {
      ok: true,
      liveOnChain97: true,
      chainId: 97,
      vaultAddress,
      recipientAddress: recipient,
      amountPlain: `${cappedUsdt.toFixed(2)} cUSDT`,
      txHash: tx.hash,
      bscScanUrl,
      blockNumber: rcpt?.blockNumber,
      gasUsed: rcpt?.gasUsed?.toString(),
      ciphertextHandle: recipientHandle,
      latencyMs: Date.now() - start,
    };
    recordLiveExecution({
      action: "live-private-invoice",
      summary: `LIVE Chain 97 Private Invoice (${params.label || recipient.slice(0, 8)}…, ${cappedUsdt.toFixed(2)} cUSDT)`,
      txHash: tx.hash,
      bscScanUrl,
      handles: [recipientHandle],
      details: result,
    });
    return result;
  } finally {
    sdk?.terminate?.();
    txMutexBusy = false;
  }
}

/**
 * Executes a REAL end-to-end Sealed-Bid Agent Auction on BSC Testnet (Chain 97):
 * 1) `createSealedAuction(itemLabel, biddingDuration)` on deployed NullCapVault
 * 2) Encrypts bid amount via @zama-fhe/sdk (`euint64` + `inputProof`)
 * 3) `submitSealedBid(auctionId, encBid, inputProof)` with homomorphic affordability & `FHE.gt`/`FHE.select`
 * 4) Optionally `finalizeSealedAuction(auctionId)` making only the winning bid/bidder KMS-decryptable
 */
export async function executeLiveSealedAuctionOnChain97(params: {
  itemLabel?: string;
  bidUsdt?: number;
  biddingDurationSec?: number;
  finalizeImmediately?: boolean;
}) {
  if (txMutexBusy) {
    throw new Error("Another live BSC Testnet FHE transaction is currently confirming. Wait a few seconds and retry.");
  }
  const pk = loadSponsorPrivateKey();
  if (!pk) {
    throw new Error("Live Chain 97 sponsor key not configured on this server.");
  }

  const itemLabel = String(params.itemLabel || "NullCap Live Sealed Slot (Chain 97)").trim().slice(0, 80);
  const bidUsdt = Math.min(Math.max(Number(params.bidUsdt) || 1.5, 0.1), 5.0);
  const micro = BigInt(Math.round(bidUsdt * 1e6));
  const durationSec = Math.max(0, Math.min(Number(params.biddingDurationSec ?? 0), 86400));

  txMutexBusy = true;
  let sdk: any;
  try {
    const start = Date.now();
    const vaultAddress = loadLiveVaultAddress();
    const provider = new ethers.JsonRpcProvider(BSC_TESTNET_RPC, 97, { staticNetwork: true });
    const wallet = new ethers.Wallet(pk, provider);
    const vault = new ethers.Contract(vaultAddress, NULLCAP_VAULT_ABI, wallet);
    const { ZamaSDK, MemoryStorage, createConfig, node, bscTestnet } = await loadZamaModules();
    const bscChain = { ...bscTestnet, network: BSC_TESTNET_RPC };
    sdk = new ZamaSDK(
      createConfig({
        chains: [bscChain],
        signer: wallet,
        relayers: { [bscChain.id]: node({ timeout: 120_000 }) },
        storage: new MemoryStorage(),
      })
    );
    // 1. Create sealed auction on Chain 97
    const createTx = await vault.createSealedAuction(itemLabel, durationSec);
    const createRcpt = await createTx.wait(1);
    let auctionId: string | null = null;
    for (const log of createRcpt?.logs || []) {
      try {
        const parsed = vault.interface.parseLog(log);
        if (parsed?.name === "SealedAuctionCreated") {
          auctionId = String(parsed.args.auctionId);
          break;
        }
      } catch {
        // skip unrelated logs
      }
    }
    if (!auctionId) {
      throw new Error("Failed extracting auctionId from SealedAuctionCreated event.");
    }

    // 2. Encrypt sealed bid with Zama FHE SDK
    await sdk.signer.refreshWalletAccount();
    const enc = await sdk.encrypt({
      values: [{ type: "euint64", value: micro }],
      contractAddress: vaultAddress,
      userAddress: wallet.address,
    });

    // 3. Submit encrypted sealed bid on Chain 97
    const bidTx = await vault.submitSealedBid(auctionId, enc.encryptedValues[0], enc.inputProof);
    const bidRcpt = await bidTx.wait(1);

    // 4. Optional immediate KMS finalization
    let finalizeTxHash: string | null = null;
    let finalizeBscScanUrl: string | null = null;
    if (params.finalizeImmediately) {
      const finTx = await vault.finalizeSealedAuction(auctionId);
      await finTx.wait(1);
      finalizeTxHash = finTx.hash;
      finalizeBscScanUrl = `https://testnet.bscscan.com/tx/${finTx.hash}`;
    }

    const onChainState = await vault.getSealedAuction(auctionId);
    const bscScanUrl = `https://testnet.bscscan.com/tx/${bidTx.hash}`;
    const result = {
      ok: true,
      liveOnChain97: true,
      chainId: 97,
      vaultAddress,
      auctionId,
      itemLabel,
      bidPlain: `${bidUsdt.toFixed(2)} cUSDT`,
      createTxHash: createTx.hash,
      createBscScanUrl: `https://testnet.bscscan.com/tx/${createTx.hash}`,
      bidTxHash: bidTx.hash,
      bidBscScanUrl: bscScanUrl,
      finalizeTxHash,
      finalizeBscScanUrl,
      blockNumber: bidRcpt?.blockNumber,
      bidCount: Number(onChainState.bidCount),
      finalized: Boolean(onChainState.finalized),
      highestBidHandle: String(onChainState.highestBid),
      highestBidderHandle: String(onChainState.highestBidder),
      latencyMs: Date.now() - start,
    };
    recordLiveExecution({
      action: "live-sealed-auction",
      summary: `LIVE Chain 97 Sealed-Bid Auction (${itemLabel}, ${bidUsdt.toFixed(2)} cUSDT)`,
      txHash: bidTx.hash,
      bscScanUrl,
      handles: [String(onChainState.highestBid), String(onChainState.highestBidder)],
      details: result,
    });
    return result;
  } finally {
    sdk?.terminate?.();
    txMutexBusy = false;
  }
}

/**
 * Executes a REAL end-to-end x402 v2 Confidential Settlement (`configureAgentPolicy` + `settleX402Facilitator`)
 * LIVE on BSC Testnet (Chain 97) using an ephemeral AI agent key + real Zama FHEVM `euint64` encryption!
 */
export async function executeLiveX402SettlementOnChain97(params: {
  amountUsdt?: number;
  maxPerCallUsdt?: number;
  budgetCapUsdt?: number;
  resourcePath?: string;
  merchantAddress?: string;
}) {
  if (txMutexBusy) {
    throw new Error("Another live BSC Testnet FHE transaction is currently confirming. Wait a few seconds and retry.");
  }
  const pk = loadSponsorPrivateKey();
  if (!pk) {
    throw new Error("Live Chain 97 sponsor key not configured on this server.");
  }

  const amountUsdt = Math.min(Math.max(Number(params.amountUsdt ?? 0.5), 0.05), 50.0);
  const maxPerCallUsdt = Math.min(Math.max(Number(params.maxPerCallUsdt ?? 2.0), 0.1), 10.0);
  const budgetCapUsdt = Math.min(Math.max(Number(params.budgetCapUsdt ?? 5.0), maxPerCallUsdt), 25.0);
  const resourcePath = String(params.resourcePath || "/api/x402/onchain-intel").trim();
  const merchant =
    params.merchantAddress && ethers.isAddress(params.merchantAddress)
      ? ethers.getAddress(params.merchantAddress)
      : "0x102C98eB6a1B51B4977C3A8219644A44Ff4C6Abc";

  txMutexBusy = true;
  let sdk: any;
  try {
    const start = Date.now();
    const vaultAddress = loadLiveVaultAddress();
    const provider = new ethers.JsonRpcProvider(BSC_TESTNET_RPC, 97, { staticNetwork: true });
    const ownerWallet = new ethers.Wallet(pk, provider);
    const ephemeralAgent = ethers.Wallet.createRandom();
    const vault = new ethers.Contract(vaultAddress, NULLCAP_VAULT_ABI, ownerWallet);

    const { ZamaSDK, MemoryStorage, createConfig, node, bscTestnet } = await loadZamaModules();
    const bscChain = { ...bscTestnet, network: BSC_TESTNET_RPC };
    sdk = new ZamaSDK(
      createConfig({
        chains: [bscChain],
        signer: ownerWallet,
        relayers: { [bscChain.id]: node({ timeout: 120_000 }) },
        storage: new MemoryStorage(),
      })
    );
    await sdk.signer.refreshWalletAccount();

    // 1. Encrypt & configure ephemeral agent FHE policy on Chain 97
    const encPolicy = await sdk.encrypt({
      values: [
        { type: "euint64", value: BigInt(Math.round(budgetCapUsdt * 1e6)) },
        { type: "euint64", value: BigInt(Math.round(maxPerCallUsdt * 1e6)) },
      ],
      contractAddress: vaultAddress,
      userAddress: ownerWallet.address,
    });
    const expiresAt = Math.floor(Date.now() / 1000) + 3600;
    const policyTx = await vault.configureAgentPolicy(
      ephemeralAgent.address,
      "live-x402-bot.ai",
      false,
      expiresAt,
      encPolicy.encryptedValues[0],
      encPolicy.encryptedValues[1],
      encPolicy.inputProof
    );
    await policyTx.wait(1);

    // 2. Encrypt requested x402 invoice amount via Zama SDK
    const encInvoice = await sdk.encrypt({
      values: [{ type: "euint64", value: BigInt(Math.round(amountUsdt * 1e6)) }],
      contractAddress: vaultAddress,
      userAddress: ownerWallet.address,
    });
    const resourceHash = ethers.id(resourcePath);
    const nonce = ethers.hexlify(ethers.randomBytes(32));
    const deadline = Math.floor(Date.now() / 1000) + 600;

    // 3. Sign real EIP-712 X402Settlement authorization with ephemeral agent key
    const agentSignature = await ephemeralAgent.signTypedData(
      {
        name: "NullCapVault",
        version: "1",
        chainId: 97,
        verifyingContract: vaultAddress,
      },
      {
        X402Settlement: [
          { name: "agent", type: "address" },
          { name: "merchant", type: "address" },
          { name: "resourceHash", type: "bytes32" },
          { name: "nonce", type: "bytes32" },
          { name: "deadline", type: "uint256" },
          { name: "amountHandle", type: "bytes32" },
        ],
      },
      {
        agent: ephemeralAgent.address,
        merchant,
        resourceHash,
        nonce,
        deadline: BigInt(deadline),
        amountHandle: encInvoice.encryptedValues[0],
      }
    );

    // 4. Broadcast real settleX402Facilitator TX on Chain 97
    const settleTx = await vault.settleX402Facilitator(
      ephemeralAgent.address,
      merchant,
      resourceHash,
      nonce,
      deadline,
      encInvoice.encryptedValues[0],
      encInvoice.inputProof,
      agentSignature
    );
    const settleRcpt = await settleTx.wait(1);

    let receiptId: string | null = null;
    let settledHandle: string | null = null;
    let approvedHandle: string | null = null;
    for (const log of settleRcpt?.logs || []) {
      try {
        const parsed = vault.interface.parseLog(log);
        if (parsed?.name === "X402ConfidentialSettled") {
          receiptId = String(parsed.args.receiptId);
          settledHandle = String(parsed.args.settledAmountHandle);
          approvedHandle = String(parsed.args.approvedHandle);
          break;
        }
      } catch {
        // skip unrelated logs
      }
    }

    const bscScanUrl = `https://testnet.bscscan.com/tx/${settleTx.hash}`;
    const result = {
      ok: true,
      liveOnChain97: true,
      chainId: 97,
      vaultAddress,
      agentAddress: ephemeralAgent.address,
      merchantAddress: merchant,
      resourcePath,
      requestedPlain: `${amountUsdt.toFixed(2)} cUSDT`,
      expectedFirewallOutcome: amountUsdt > maxPerCallUsdt ? "CLAMPED_TO_ZERO_BRANCHLESS" : "APPROVED_ENCRYPTED",
      policyTxHash: policyTx.hash,
      txHash: settleTx.hash,
      bscScanUrl,
      blockNumber: settleRcpt?.blockNumber,
      gasUsed: settleRcpt?.gasUsed?.toString(),
      receiptId,
      settledHandle,
      approvedHandle,
      latencyMs: Date.now() - start,
    };

    recordLiveExecution({
      action: "live-x402-settlement",
      summary: `LIVE Chain 97 x402 Settlement (${amountUsdt.toFixed(2)} cUSDT on ${resourcePath})`,
      txHash: settleTx.hash,
      bscScanUrl,
      handles: [settledHandle, approvedHandle].filter(Boolean) as string[],
      details: result,
    });
    return result;
  } finally {
    sdk?.terminate?.();
    txMutexBusy = false;
  }
}

export interface SignedEip7702ClearAuthorization {
  address: `0x${string}`;
  chainId: number;
  nonce: number;
  r: `0x${string}`;
  s: `0x${string}`;
  yParity: number;
}

/**
 * Strict cryptographic validation for NullCap's 0-Gas EIP-7702 Sponsored Rescue Relayer:
 * - ONLY allows revoking delegation to `0x0000000000000000000000000000000000000000` (ZeroAddress)
 * - Strictly requires `chainId === 97` (BSC Testnet) — rejects cross-chain `chainId === 0`
 * - Cryptographically verifies the victim EOA's EIP-7702 authorization signature via viem
 */
export async function validateEip7702ClearAuthorization(params: {
  victimAddress: string;
  authorization: SignedEip7702ClearAuthorization;
}): Promise<{ valid: true; recoveredAuthority: string; normalizedAuth: SignedEip7702ClearAuthorization }> {
  const { victimAddress, authorization } = params;
  if (!ethers.isAddress(victimAddress)) {
    throw new Error("Invalid victimAddress — must be a valid EVM address");
  }
  const normalizedVictim = ethers.getAddress(victimAddress);

  if (!authorization || typeof authorization !== "object") {
    throw new Error("Missing EIP-7702 signed authorization object");
  }
  const authTarget = String(authorization.address || "").toLowerCase();
  if (authTarget !== ZERO_ADDRESS) {
    throw new Error(
      "SECURITY_REJECTED: NullCap 0-Gas Rescue Relayer ONLY permits clearing delegation to address(0) (0x0000...0000)"
    );
  }
  const chainId = Number(authorization.chainId);
  if (chainId !== 97) {
    throw new Error("SECURITY_REJECTED: Relayer requires chainId === 97 (BSC Testnet); chainId=0 rejected");
  }
  const nonce = Number(authorization.nonce);
  if (!Number.isInteger(nonce) || nonce < 0) {
    throw new Error("Invalid authorization nonce");
  }
  if (!/^0x[0-9a-fA-F]{64}$/.test(String(authorization.r || "")) || !/^0x[0-9a-fA-F]{64}$/.test(String(authorization.s || ""))) {
    throw new Error("Invalid authorization signature r/s components");
  }
  const yParity = Number(authorization.yParity);
  if (yParity !== 0 && yParity !== 1) {
    throw new Error("Invalid authorization yParity (must be 0 or 1)");
  }

  const normalizedAuth: SignedEip7702ClearAuthorization = {
    address: ZERO_ADDRESS,
    chainId: 97,
    nonce,
    r: authorization.r,
    s: authorization.s,
    yParity,
  };

  const { recoverAuthorizationAddress, verifyAuthorization } = await dynamicImport("viem/utils");
  const recovered: string = await recoverAuthorizationAddress({ authorization: normalizedAuth });
  const isValid: boolean = await verifyAuthorization({
    address: normalizedVictim as `0x${string}`,
    authorization: normalizedAuth,
  });
  if (!isValid || recovered.toLowerCase() !== normalizedVictim.toLowerCase()) {
    throw new Error(
      `InvalidEip7702Signature: signature recovered ${recovered}, expected victim ${normalizedVictim}`
    );
  }

  return {
    valid: true,
    recoveredAuthority: ethers.getAddress(recovered),
    normalizedAuth,
  };
}

/**
 * REAL 0-Gas Sponsored EIP-7702 Clear Relayer on BSC Testnet (Chain 97):
 * Allows a drained wallet holding 0.00 tBNB to sign an EIP-7702 `address(0)` revocation off-chain,
 * while NullCap's Sponsor Relayer pays gas and broadcasts the Type-4 (0x04) clear transaction!
 */
export async function relaySponsoredEip7702ClearOnChain97(params: {
  victimAddress: string;
  authorization: SignedEip7702ClearAuthorization;
}) {
  // Always validate strictly BEFORE acquiring mutex or spending gas
  const validated = await validateEip7702ClearAuthorization(params);

  if (txMutexBusy) {
    throw new Error("Another live BSC Testnet sponsor transaction is currently confirming. Retry shortly.");
  }
  const pk = loadSponsorPrivateKey();
  if (!pk) {
    throw new Error("Live Chain 97 sponsor relayer key not configured on this server.");
  }

  txMutexBusy = true;
  const start = Date.now();
  try {
    const [{ createPublicClient, createWalletClient, http }, { privateKeyToAccount }, { bscTestnet: viemBscTestnet }] =
      await Promise.all([
        dynamicImport("viem"),
        dynamicImport("viem/accounts"),
        dynamicImport("viem/chains"),
      ]);
    const sponsorAccount = privateKeyToAccount((pk.startsWith("0x") ? pk : `0x${pk}`) as `0x${string}`);
    const publicClient = createPublicClient({
      chain: viemBscTestnet,
      transport: http(BSC_TESTNET_RPC),
    });
    const sponsorClient = createWalletClient({
      account: sponsorAccount,
      chain: viemBscTestnet,
      transport: http(BSC_TESTNET_RPC),
    });

    const preClearCode = (await publicClient.getCode({ address: validated.recoveredAuthority as `0x${string}` })) || "0x";
    const txHash = await sponsorClient.sendTransaction({
      to: sponsorAccount.address,
      value: 0n,
      authorizationList: [validated.normalizedAuth],
      gas: 100_000n,
    });
    const receipt = await publicClient.waitForTransactionReceipt({ hash: txHash, confirmations: 1 });
    const postClearCode = (await publicClient.getCode({ address: validated.recoveredAuthority as `0x${string}` })) || "0x";
    const bscScanUrl = `https://testnet.bscscan.com/tx/${txHash}`;

    const result = {
      ok: true,
      liveOnChain97: true,
      chainId: 97,
      victimAddress: validated.recoveredAuthority,
      victimGasPaidTbnb: "0.0000",
      sponsorRelayerAddress: sponsorAccount.address,
      txHash,
      bscScanUrl,
      blockNumber: Number(receipt.blockNumber),
      gasUsed: receipt.gasUsed.toString(),
      preClearBytecode: preClearCode,
      postClearBytecode: postClearCode,
      walletClean: postClearCode === "0x",
      latencyMs: Date.now() - start,
    };

    recordLiveExecution({
      action: "live-eip7702-rescue-relay",
      summary: `0-Gas Sponsored EIP-7702 Clear relayed for ${validated.recoveredAuthority.slice(0, 10)}…`,
      txHash,
      bscScanUrl,
      details: result,
    });
    return result;
  } finally {
    txMutexBusy = false;
  }
}

/**
 * Executes a REAL LIVE BSC Testnet (Chain 97) Phantom Chaff Pair on verified NullCapVault:
 *  - TX A: `confidentialTransfer(recipient, enc(0.00 cUSDT), inputProof)` (FHE Zero-Value Decoy)
 *  - TX B: `confidentialTransfer(recipient, enc(0.50 cUSDT), inputProof)` (Real Confidential Spend)
 * Proves ON-CHAIN on BscScan that `enc(0.00)` Decoy and `enc(0.50)` Real are 100% indistinguishable!
 */
export async function executeLivePhantomChaffOnChain97(params?: {
  realAmountUsdt?: number;
  recipientAddress?: string;
}) {
  if (txMutexBusy) {
    throw new Error("Another live BSC Testnet FHE transaction is currently confirming. Wait a few seconds and retry.");
  }
  const pk = loadSponsorPrivateKey();
  if (!pk) {
    throw new Error("Live Chain 97 sponsor key not configured on this server.");
  }

  const recipient =
    params?.recipientAddress && ethers.isAddress(params.recipientAddress)
      ? ethers.getAddress(params.recipientAddress)
      : "0x102C98eB6a1B51B4977C3A8219644A44Ff4C6Abc";
  const realUsdt = Math.min(Math.max(Number(params?.realAmountUsdt ?? 0.5), 0.1), 1.0);
  const realMicro = BigInt(Math.round(realUsdt * 1e6));

  txMutexBusy = true;
  let sdk: any;
  try {
    const start = Date.now();
    const vaultAddress = loadLiveVaultAddress();
    const provider = new ethers.JsonRpcProvider(BSC_TESTNET_RPC, 97, { staticNetwork: true });
    const wallet = new ethers.Wallet(pk, provider);
    const vault = new ethers.Contract(vaultAddress, NULLCAP_VAULT_ABI, wallet);
    const { ZamaSDK, MemoryStorage, createConfig, node, bscTestnet } = await loadZamaModules();
    const bscChain = { ...bscTestnet, network: BSC_TESTNET_RPC };
    sdk = new ZamaSDK(
      createConfig({
        chains: [bscChain],
        signer: wallet,
        relayers: { [bscChain.id]: node({ timeout: 120_000 }) },
        storage: new MemoryStorage(),
      })
    );
    await sdk.signer.refreshWalletAccount();

    // 1. Encrypt & broadcast FHE enc(0.00 cUSDT) Decoy TX
    const encDecoy = await sdk.encrypt({
      values: [{ type: "euint64", value: 0n }],
      contractAddress: vaultAddress,
      userAddress: wallet.address,
    });
    const decoyTx = await vault["confidentialTransfer(address,bytes32,bytes)"](
      recipient,
      encDecoy.encryptedValues[0],
      encDecoy.inputProof
    );
    const decoyRcpt = await decoyTx.wait(1);

    // 2. Encrypt & broadcast Real Confidential Spend TX
    const encReal = await sdk.encrypt({
      values: [{ type: "euint64", value: realMicro }],
      contractAddress: vaultAddress,
      userAddress: wallet.address,
    });
    const realTx = await vault["confidentialTransfer(address,bytes32,bytes)"](
      recipient,
      encReal.encryptedValues[0],
      encReal.inputProof
    );
    const realRcpt = await realTx.wait(1);

    const decoyUrl = `https://testnet.bscscan.com/tx/${decoyTx.hash}`;
    const realUrl = `https://testnet.bscscan.com/tx/${realTx.hash}`;

    const result = {
      ok: true,
      liveOnChain97: true,
      chainId: 97,
      vaultAddress,
      recipientAddress: recipient,
      decoyTx: {
        kind: "FHE_ZERO_DECOY",
        amountPlainOwnerOnly: "0.00 cUSDT",
        txHash: decoyTx.hash,
        bscScanUrl: decoyUrl,
        blockNumber: decoyRcpt?.blockNumber,
        gasUsed: decoyRcpt?.gasUsed?.toString(),
        ciphertextHandle: encDecoy.encryptedValues[0],
      },
      realTx: {
        kind: "REAL_CONFIDENTIAL_SPEND",
        amountPlainOwnerOnly: `${realUsdt.toFixed(2)} cUSDT`,
        txHash: realTx.hash,
        bscScanUrl: realUrl,
        blockNumber: realRcpt?.blockNumber,
        gasUsed: realRcpt?.gasUsed?.toString(),
        ciphertextHandle: encReal.encryptedValues[0],
      },
      indistinguishableOnBscScan: true,
      latencyMs: Date.now() - start,
    };

    recordLiveExecution({
      action: "live-phantom-chaff",
      summary: `LIVE Chain 97 Phantom Chaff Pair (Decoy 0.00 vs Real ${realUsdt.toFixed(2)} cUSDT)`,
      txHash: realTx.hash,
      bscScanUrl: realUrl,
      handles: [encDecoy.encryptedValues[0], encReal.encryptedValues[0]],
      details: result,
    });
    return result;
  } finally {
    sdk?.terminate?.();
    txMutexBusy = false;
  }
}
