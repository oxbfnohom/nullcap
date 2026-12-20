export type TabId = 'card' | 'stealth' | 'scan' | 'setup' | 'docs' | 'judge';
export type ThemeMode = 'light' | 'dark';

export interface VirtualCardSummary {
  cardId: string;
  owner: string;
  agent: string;
  agentLabel: string;
  active: boolean;
  budgetCapPlain: string;
  maxPerCallPlain: string;
  spentPlain: string;
  remainingPlain: string;
  spentPct: number;
  expiresAt: number;
  merchantAllowlistEnabled: boolean;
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

export interface WalletThreatItem {
  id: string;
  kind: 'eip7702' | 'erc20_approve' | 'nft_approval' | 'permit2';
  title: string;
  maliciousContract: string;
  tokenOrTarget: string;
  severity: 'CRITICAL' | 'HIGH';
  revokeActionLabel: string;
  revokeCalldata: string;
  bscScanUrl: string;
  revoked: boolean;
  revokeTxHash?: string;
  revokedAt?: string;
}

export interface WalletRescueSnapshot {
  address: string;
  network: 'bsc-mainnet' | 'bsc-testnet';
  chainId: number;
  simulated: boolean;
  status: 'CLEAN' | 'INFECTED' | 'ERROR';
  scanError?: string;
  bytecode: string;
  bscScanUrl: string;
  summary: string;
  threats: WalletThreatItem[];
  remainingThreats: number;
  revokedCount: number;
  lastUpdated: string;
}

export interface PreSignGuardResult {
  allowed: boolean;
  riskLevel: 'SAFE' | 'BLOCKED';
  decodedAction: string;
  intentMatched: boolean;
  isEip7702Trap: boolean;
  detectedVectors: string[];
  blockedReasons: string[];
  bscScanUrl: string;
  targetAddress: string;
  network: 'bsc-mainnet' | 'bsc-testnet';
}

export interface SmartAntiDrainResult {
  detectedType: 'domain' | 'wallet' | 'contract' | 'address' | 'transaction' | 'prompt';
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
  rescueSnapshot?: WalletRescueSnapshot;
  guardVerdict?: PreSignGuardResult;
}

export interface AppState {
  network: {
    name: string;
    chainId: number;
    vaultAddress: string;
    mockUsdtAddress?: string | null;
    executionMode: string;
    zamaCoprocessor: {
      acl: string;
      coprocessor: string;
      kmsVerifier: string;
      inputVerifier?: string;
      wrapperRegistry?: string;
      confidentialUsdcMock?: string;
    };
  };
  liveFheProof?: {
    zamaSdkVersion: string;
    erc7984Compliant: boolean;
    relayerUrl: string;
    gatewayChainId: number;
    handles?: {
      ownerBalanceAfterPayments?: string;
      validReceiptSettledHandle?: string;
    };
    kmsVerifiedCleartexts: {
      ownerBalanceAfterPayments: string;
      validX402Settled: string;
      validX402Approved: boolean;
      roguePromptInjectionSettled: string;
      roguePromptInjectionApproved: boolean;
      velocityLoopBlockedSettled?: string;
      velocityLoopBlockedApproved?: boolean;
      publicDecryptUnwrapReleased: string;
      batchPayrollDistributed?: string;
      sealedAuctionWinningBid?: string;
      sealedAuctionWinner?: string;
    };
    transactions: {
      wrap50UsdtToCUsdt: { hash: string; bscScanUrl: string };
      configureEncryptedPolicy: { hash: string; bscScanUrl: string };
      configureEncryptedVelocityCap?: { hash: string; bscScanUrl: string };
      settleValid1CUsdt: { hash: string; bscScanUrl: string };
      settleRogue50BlockedBranchless: { hash: string; bscScanUrl: string };
      settleVelocityLoopBlockedBranchless?: { hash: string; bscScanUrl: string };
      requestUnwrap1CUsdt: { hash: string; bscScanUrl: string };
      finalizeUnwrapKmsProof: { hash: string; bscScanUrl: string };
      batchConfidentialPayroll?: { hash: string; bscScanUrl: string };
      sealedAuctionCreate?: { hash: string; bscScanUrl: string };
      sealedAuctionBid5CUsdt?: { hash: string; bscScanUrl: string };
      sealedAuctionFinalizeKms?: { hash: string; bscScanUrl: string };
      complianceFheAllowDisclose?: { hash: string; bscScanUrl: string };
    };
  } | null;
  payrollHistory?: Array<{
    batchId: string;
    txHash: string;
    timestamp: string;
    recipientCount: number;
    totalRequestedPlain: string;
    totalSettledPlain: string;
    settledAtomically: boolean;
    note: string;
    recipients: Array<{
      label: string;
      address: string;
      amountPlain: string;
      ciphertextHandle: string;
      aclVisibility: string;
    }>;
  }>;
  sealedAuctions?: Array<{
    auctionId: string;
    itemLabel: string;
    creator: string;
    createdAt: string;
    finalized: boolean;
    finalizedAt?: string;
    bidCount: number;
    highestBidHandle: string;
    revealedWinnerLabel?: string;
    revealedWinnerAddress?: string;
    revealedWinningBidPlain?: string;
    bids: Array<{
      bidderLabel: string;
      bidderAddress: string;
      ciphertextHandle: string;
      submittedAt: string;
      visibleAmount: string;
    }>;
  }>;
  privateInvoices?: Array<{
    invoiceId: string;
    merchantLabel: string;
    recipientAddress: string;
    amountCUSDT: number;
    amountPlain: string;
    memo: string;
    memoHash: string;
    status: 'OPEN' | 'PAID';
    createdAt: string;
    paidAt?: string;
    payerLabel?: string;
    txHash?: string;
    liveOnChain97?: boolean;
    bscScanUrl?: string;
    ciphertextHandle: string;
    nymExitIp?: string | null;
    privacySummary: string;
  }>;
  liveEip7702Proof?: {
    hardfork: string;
    freshVictimAddress: string;
    victimBscScanUrl: string;
    forwarderContract: { address: string; bscScanUrl: string };
    bytecodeBeforeRescue: string;
    bytecodeAfterRescue: string;
    victimBalanceAfterTrapTbnb: string;
    victimBalanceDuringRescueTbnb: string;
    victimBalanceAfterSafeDepositTbnb: string;
    transactions: {
      deployForwarder: { hash: string; bscScanUrl: string };
      type4Infect7702: { hash: string; bscScanUrl: string };
      trapAutoSweep0001Tbnb: { hash: string; bscScanUrl: string };
      type4SponsoredRescueClear: { hash: string; bscScanUrl: string };
      postRescueSafeDeposit0001Tbnb: { hash: string; bscScanUrl: string };
    };
  } | null;
  nym: {
    tunnelState: 'disconnected' | 'connecting' | 'ready' | 'error';
    daemonOnline: boolean;
    transportEngine: string;
    bscTestnetRpc: string;
    directHostIp: string | null;
    nymExitIp: string | null;
    ipVerifiedDifferent: boolean;
    exitGatewayHint: string;
  };
  owner: {
    address: string;
    publicUsdtPlain?: string;
    balancePlain: string;
    balanceRaw: string;
    balanceHandle: string;
  };
  merchant: {
    address: string;
    balancePlain: string;
    balanceRaw: string;
    balanceHandle: string;
  };
  activeCardId?: string;
  cards?: VirtualCardSummary[];
  agentPolicy: VirtualCardSummary;
  receipts: Array<{
    receiptId: string;
    txHash: string;
    timestamp: string;
    mode: 'direct' | 'nullcap';
    resource: string;
    requestedAmount: string;
    settledAmount: string;
    approved: boolean;
    firewallBlocked: boolean;
    blockReason?: string;
    ciphertextHandle: string;
    auditorsGranted: string[];
    mixnetEvidence: {
      routedViaMixnet: boolean;
      daemonLive: boolean;
      transport: string;
      observedSourceIp: string;
      sphinxHops: number;
      latencyMs: number;
    };
  }>;
  observerLogs: Array<{
    id: string;
    timestamp: string;
    mode: 'direct' | 'nullcap';
    endpoint: string;
    observedIp: string;
    ipLeaked: boolean;
    walletVisible: string;
    amountOnChain: string;
    budgetCapVisible: string;
    verdictOnChain: string;
    txHash: string;
    riskLevel: 'CRITICAL_LEAK' | 'PROTECTED';
  }>;
  networkAuditLog: Array<{
    id: string;
    timestamp: string;
    category: 'bsc-rpc' | 'external-market-api' | 'ip-verify';
    targetHost: string;
    usedNymMixnet: boolean;
    transport: string;
    observedExitIp: string | null;
    directHostIp: string | null;
    latencyMs: number;
    ok: boolean;
  }>;
}

export interface JudgeSuiteResult {
  allPassed: boolean;
  passedCount: number;
  totalCount: number;
  timestamp: string;
  checks: Array<{
    id: string;
    name: string;
    passed: boolean;
    detail: string;
  }>;
}

export interface RpcProbeResult {
  ok: boolean;
  chainId: number;
  blockNumber?: string;
  latencyMs: number;
  transport: string;
  daemonLive: boolean;
  directHostIp: string | null;
  nymExitIp: string | null;
  error?: string;
}

export interface DisclosedReceiptModal {
  receiptId: string;
  resource: string;
  disclosedAmount: string;
  auditorAddress: string;
  ciphertextHandle: string;
  txHash: string;
  approved: boolean;
}

export function shortAddr(addr?: string | null): string {
  if (!addr) return '—';
  if (addr.length <= 14) return addr;
  return `${addr.slice(0, 6)}…${addr.slice(-4)}`;
}

export function shortHandle(h?: string | null): string {
  if (!h) return '0x…';
  if (h.length <= 16) return h;
  return `${h.slice(0, 10)}…${h.slice(-4)}`;
}

export function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatExpiry(expiresAt: number): string {
  const diffSec = expiresAt - Math.floor(Date.now() / 1000);
  if (diffSec <= 0) return 'Expired';
  const hrs = Math.floor(diffSec / 3600);
  if (hrs >= 24) return `${Math.round(hrs / 24)}d left`;
  if (hrs >= 1) return `${hrs}h left`;
  return `${Math.max(1, Math.floor(diffSec / 60))}m left`;
}
