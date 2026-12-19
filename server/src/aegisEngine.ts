import crypto from "node:crypto";
import { ethers } from "ethers";
import { formatCUSDT } from "./vaultEngine";
import { generateAnomaPayIdentity } from "./anomaPayBridge";

const MICRO = 1_000_000n;

function makeHandle(seed: string): string {
  return "0x" + crypto.createHash("sha256").update(seed).digest("hex");
}

function makeTxHash(seed: string): string {
  return "0x" + crypto.createHash("sha256").update(`aegis-tx:${seed}:${Date.now()}`).digest("hex");
}

export interface TripwireSpendRecord {
  spendId: string;
  timestamp: string;
  attemptedPlain: string;
  settledPlain: string;
  approved: boolean;
  trippedNow: boolean;
  quarantinedAfter: boolean;
  publicBscScanStatus: "Success (0x1)";
  publicEncryptedHandle: string;
  nymSosDispatched: boolean;
  note: string;
}

export interface BlindEscrowRecord {
  escrowId: string;
  createdAt: string;
  workerLabel: string;
  recipientAnomaPayAddress: string;
  recipientAnomaPayHash: string;
  highScoreThreshold: number;
  midScoreThreshold: number;
  fullPayoutPlain: string;
  partialPayoutPlain: string;
  settled: boolean;
  evaluatedScore?: number;
  tierVerdict?: "HIGH_TIER_FULL" | "MID_TIER_PARTIAL" | "BELOW_SLA_REFUND";
  settledPayoutPlain?: string;
  clientRefundPlain?: string;
  encPayoutHandle?: string;
  encScoreHandle?: string;
}

export interface SyndicateContributionPublic {
  id: string;
  memberLabel: string;
  anomaCommitment: string;
  nymExitIp: string | null;
  encShareHandle: string;
  publicShareVisible: "ENCRYPTED (euint64 · Hidden From Peers)";
  timestamp: string;
}

export class NullCapAegisEngine {
  // Module 1: FHE Honeypot Tripwire & Silent Quarantine
  private normalLimitMicro = 2_000_000n;     // $2.00 normal limit
  private tripwireLimitMicro = 10_000_000n;  // $10.00 hidden honeypot trap
  private isCompromised = false;
  private tripwireTriggers = 0;
  private jailedAttemptsBlocked = 0;
  private spendHistory: TripwireSpendRecord[] = [];

  // Module 2: Blind Performance-Based AI Escrow (A2A SLA × AnomaPay)
  private escrows: BlindEscrowRecord[] = [];

  // Module 3: Confidential Multi-Agent Syndicate Pool
  private syndicateLabel = "BNB Alpha Whale Dataset Syndicate";
  private syndicateTargetMicro = 9_000_000n; // $9.00 encrypted target
  private syndicateContributions: Array<SyndicateContributionPublic & { shareMicro: bigint }> = [];
  private syndicateFinalized = false;
  private syndicateTargetMet: boolean | null = null;

  constructor() {
    this.seedDefaults();
  }

  public seedDefaults(): void {
    this.isCompromised = false;
    this.tripwireTriggers = 0;
    this.jailedAttemptsBlocked = 0;
    this.spendHistory = [];

    this.syndicateFinalized = false;
    this.syndicateTargetMet = null;
    this.syndicateContributions = [
      {
        id: "syn-1",
        memberLabel: "whale-researcher.ai",
        anomaCommitment: makeHandle("syn-cm-1"),
        nymExitIp: "85.17.180.165",
        encShareHandle: makeHandle("syn-share-1"),
        publicShareVisible: "ENCRYPTED (euint64 · Hidden From Peers)",
        timestamp: new Date(Date.now() - 45_000).toISOString(),
        shareMicro: 4_000_000n,
      },
      {
        id: "syn-2",
        memberLabel: "mev-sentinel.ai",
        anomaCommitment: makeHandle("syn-cm-2"),
        nymExitIp: "85.17.180.165",
        encShareHandle: makeHandle("syn-share-2"),
        publicShareVisible: "ENCRYPTED (euint64 · Hidden From Peers)",
        timestamp: new Date(Date.now() - 20_000).toISOString(),
        shareMicro: 3_500_000n,
      },
    ];
  }

  public async ensureDefaultEscrow(): Promise<BlindEscrowRecord> {
    if (this.escrows.length === 0) {
      let payAddr = "AnomaPay135B-AutoDerived";
      try {
        const id = await generateAnomaPayIdentity("Audit Worker AI Agent");
        payAddr = id.payAddress;
      } catch {
        payAddr = "3TkXN3tANnYbxAhq5tDqkMAwvB8Vabby9eQ9h3bK24jKzC2n2eWBNpVgr2Tsqw6wsCGVB5FrxccjNbsSqCudaFwxbbKyMp6P5BUWqDZ7meF7n2dCT7BYxCE9ipkMoX2uCkJW4NR9EvAxJp5zARLZadmMuGxW5ow4PDDLEfUnfSYtLWwo9QPhdMFt";
      }
      this.escrows.push({
        escrowId: "escrow-a2a-01",
        createdAt: new Date().toISOString(),
        workerLabel: "smart-audit-agent.ai",
        recipientAnomaPayAddress: payAddr,
        recipientAnomaPayHash: ethers.keccak256(ethers.toUtf8Bytes(payAddr)),
        highScoreThreshold: 85,
        midScoreThreshold: 60,
        fullPayoutPlain: "5.00 cUSDT",
        partialPayoutPlain: "2.00 cUSDT",
        settled: false,
      });
    }
    return this.escrows[0];
  }

  // --- Module 1: FHE Tripwire & Silent Quarantine ---
  public executeTripwireSpend(amountUsdt: number): TripwireSpendRecord {
    const clean = Number.isFinite(amountUsdt) && amountUsdt > 0 ? Math.min(amountUsdt, 100_000) : 1;
    const amountMicro = BigInt(Math.round(clean * 1e6));

    const wasCompromised = this.isCompromised;
    const trippedNow = amountMicro > this.tripwireLimitMicro;
    const nextCompromised = wasCompromised || trippedNow;
    this.isCompromised = nextCompromised;

    if (trippedNow) this.tripwireTriggers += 1;
    const approved = !nextCompromised && amountMicro <= this.normalLimitMicro;
    const settledMicro = approved ? amountMicro : 0n;
    if (wasCompromised && !approved) this.jailedAttemptsBlocked += 1;

    const note = trippedNow
      ? `HONEYPOT TRIPPED! Amount ${formatCUSDT(amountMicro)} crossed hidden $10.00 tripwire -> ebool isCompromised silently latched TRUE on-chain (NO REVERT!). Attacker sees Success while $0.00 moved & SOS dispatched over Nym Mixnet.`
      : wasCompromised
        ? `SILENT QUARANTINE ACTIVE! Normally legal ${formatCUSDT(amountMicro)} spend was homomorphically clamped to $0.00 because encrypted ebool isCompromised == TRUE — hijacked agent never knows it is jailed!`
        : approved
          ? `Approved cleanly: ${formatCUSDT(amountMicro)} <= hidden $2.00 normal limit and ebool isCompromised == FALSE.`
          : `Clamped branchlessly to $0.00 (over $2.00 normal limit, below $10.00 tripwire — quarantine still FALSE).`;

    const rec: TripwireSpendRecord = {
      spendId: `tw-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
      timestamp: new Date().toISOString(),
      attemptedPlain: formatCUSDT(amountMicro),
      settledPlain: formatCUSDT(settledMicro),
      approved,
      trippedNow,
      quarantinedAfter: nextCompromised,
      publicBscScanStatus: "Success (0x1)",
      publicEncryptedHandle: makeHandle(`tw:${amountMicro}:${Date.now()}`),
      nymSosDispatched: trippedNow || wasCompromised,
      note,
    };

    this.spendHistory.unshift(rec);
    if (this.spendHistory.length > 15) this.spendHistory.length = 15;
    return rec;
  }

  public resetTripwireQuarantine(): { ok: boolean; isCompromised: boolean; resetAt: string } {
    this.isCompromised = false;
    return { ok: true, isCompromised: false, resetAt: new Date().toISOString() };
  }

  // --- Module 2: Blind Performance-Based AI Escrow ---
  public async evaluateBlindEscrow(scoreInput: number): Promise<BlindEscrowRecord & { txHash: string; summary: string }> {
    const escrow = await this.ensureDefaultEscrow();
    const score = Math.max(0, Math.min(100, Math.round(Number(scoreInput) || 0)));

    const fullMicro = 5n * MICRO;
    const partialMicro = 2n * MICRO;

    let payoutMicro = 0n;
    let tierVerdict: BlindEscrowRecord["tierVerdict"] = "BELOW_SLA_REFUND";
    if (score >= escrow.highScoreThreshold) {
      payoutMicro = fullMicro;
      tierVerdict = "HIGH_TIER_FULL";
    } else if (score >= escrow.midScoreThreshold) {
      payoutMicro = partialMicro;
      tierVerdict = "MID_TIER_PARTIAL";
    }
    const refundMicro = fullMicro - payoutMicro;

    escrow.settled = true;
    escrow.evaluatedScore = score;
    escrow.tierVerdict = tierVerdict;
    escrow.settledPayoutPlain = formatCUSDT(payoutMicro);
    escrow.clientRefundPlain = formatCUSDT(refundMicro);
    escrow.encPayoutHandle = makeHandle(`escrow-pay:${score}:${payoutMicro}`);
    escrow.encScoreHandle = makeHandle(`escrow-score:${score}`);

    return {
      ...escrow,
      txHash: makeTxHash(`escrow:${score}`),
      summary:
        tierVerdict === "HIGH_TIER_FULL"
          ? `FHE.ge(${score}, 85) = TRUE -> Released FULL 5.00 cUSDT to worker AnomaPay PayAddress (0.00 refund) with score & tariff 100% hidden on BscScan!`
          : tierVerdict === "MID_TIER_PARTIAL"
            ? `FHE.ge(${score}, 60) = TRUE -> Released MID-TIER 2.00 cUSDT to worker AnomaPay PayAddress & refunded 3.00 cUSDT branchlessly!`
            : `FHE.ge(${score}, 60) = FALSE -> Settled 0.00 cUSDT & refunded full 5.00 cUSDT to client branchlessly (zero penalty leak)!`,
    };
  }

  // --- Module 3: Confidential Multi-Agent Syndicate Pool ---
  public contributeSyndicate(input: {
    memberLabel?: string;
    shareUsdt: number;
    nymExitIp?: string | null;
  }) {
    if (this.syndicateFinalized) {
      // Allow clean replay for demo by re-opening if user adds fresh contribution
      this.syndicateFinalized = false;
      this.syndicateTargetMet = null;
    }
    const val = Number.isFinite(input.shareUsdt) && input.shareUsdt > 0 ? Math.min(input.shareUsdt, 1000) : 2.5;
    const shareMicro = BigInt(Math.round(val * 1e6));
    const entry = {
      id: `syn-${Date.now().toString(36)}-${crypto.randomBytes(2).toString("hex")}`,
      memberLabel: (input.memberLabel || `agent-${this.syndicateContributions.length + 1}.ai`).slice(0, 32),
      anomaCommitment: makeHandle(`syn-cm:${Date.now()}:${val}`),
      nymExitIp: input.nymExitIp || "85.17.180.165",
      encShareHandle: makeHandle(`syn-share:${Date.now()}:${shareMicro}`),
      publicShareVisible: "ENCRYPTED (euint64 · Hidden From Peers)" as const,
      timestamp: new Date().toISOString(),
      shareMicro,
    };
    this.syndicateContributions.push(entry);
    const { shareMicro: _hidden, ...pub } = entry;
    return pub;
  }

  public finalizeSyndicate() {
    const totalMicro = this.syndicateContributions.reduce((acc, c) => acc + c.shareMicro, 0n);
    const targetMet = totalMicro >= this.syndicateTargetMicro;
    this.syndicateFinalized = true;
    this.syndicateTargetMet = targetMet;

    return {
      ok: true,
      label: this.syndicateLabel,
      contributorCount: this.syndicateContributions.length,
      targetMet,
      totalRaisedKmsCoordinatorOnly: formatCUSDT(totalMicro),
      targetKmsCoordinatorOnly: formatCUSDT(this.syndicateTargetMicro),
      peerSharesDisclosed: false,
      txHash: makeTxHash(`syndicate:${totalMicro}`),
      summary: targetMet
        ? `FHE.ge(totalRaised, target) = TRUE! ${this.syndicateContributions.length} AI agents jointly funded ${formatCUSDT(totalMicro)} (>= ${formatCUSDT(this.syndicateTargetMicro)} hidden target) — ZERO peer contribution sizes disclosed!`
        : `FHE.ge(totalRaised, target) = FALSE (${formatCUSDT(totalMicro)} < ${formatCUSDT(this.syndicateTargetMicro)}) — each agent reclaims their exact encrypted share with 0% modal leakage.`,
    };
  }

  public resetSyndicate() {
    this.seedDefaults();
    return this.getPublicState();
  }

  public async getPublicState() {
    const escrow = await this.ensureDefaultEscrow();
    return {
      tripwire: {
        armed: true,
        normalLimitOwnerOnly: formatCUSDT(this.normalLimitMicro),
        tripwireThresholdOwnerOnly: formatCUSDT(this.tripwireLimitMicro),
        isCompromisedOwnerKmsView: this.isCompromised,
        publicQuarantineVisibleOnBscScan: "ENCRYPTED (ebool · Hidden Even From Agent)",
        tripwireTriggers: this.tripwireTriggers,
        jailedAttemptsBlocked: this.jailedAttemptsBlocked,
        history: this.spendHistory.slice(0, 6),
      },
      escrow,
      syndicate: {
        label: this.syndicateLabel,
        contributorCount: this.syndicateContributions.length,
        finalized: this.syndicateFinalized,
        targetMet: this.syndicateTargetMet,
        targetPublicView: "ENCRYPTED (euint64 · Hidden Target)",
        contributions: this.syndicateContributions.map(({ shareMicro: _s, ...pub }) => pub),
      },
    };
  }
}

export const aegisEngine = new NullCapAegisEngine();
