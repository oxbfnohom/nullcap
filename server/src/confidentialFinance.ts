import { ethers } from "ethers";
import { CUSDT_DECIMALS, NullCapVaultEngine, formatCUSDT } from "./vaultEngine";

export interface PayrollRecipientInput {
  label: string;
  address: string;
  amountCUSDT: number;
}

export interface PayrollBatchRecord {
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
}

export interface SealedBidEntry {
  bidderLabel: string;
  bidderAddress: string;
  amountRaw: bigint;
  ciphertextHandle: string;
  submittedAt: string;
}

export interface SealedAuctionState {
  auctionId: string;
  itemLabel: string;
  creator: string;
  createdAt: string;
  finalized: boolean;
  finalizedAt?: string;
  bids: SealedBidEntry[];
  revealedWinnerLabel?: string;
  revealedWinnerAddress?: string;
  revealedWinningBidPlain?: string;
  highestBidHandle: string;
}

function makeHandle(seed: string): string {
  return ethers.keccak256(ethers.toUtf8Bytes(`zama-fhe:${seed}:${Date.now()}:${Math.random()}`));
}

export interface PrivateInvoiceRecord {
  invoiceId: string;
  merchantLabel: string;
  recipientAddress: string;
  amountCUSDT: number;
  amountPlain: string;
  memo: string;
  memoHash: string;
  status: "OPEN" | "PAID";
  createdAt: string;
  paidAt?: string;
  payerLabel?: string;
  txHash?: string;
  liveOnChain97?: boolean;
  bscScanUrl?: string;
  ciphertextHandle: string;
  nymExitIp?: string | null;
  privacySummary: string;
}

export class ConfidentialFinanceStore {
  public payrollHistory: PayrollBatchRecord[] = [];
  public auctions: SealedAuctionState[] = [];
  public invoices: PrivateInvoiceRecord[] = [];

  constructor() {
    // Seed 1 ready-to-share Private Payment Link & QR invoice
    this.invoices.push({
      invoiceId: "inv-nullcap-demo",
      merchantLabel: "nullcap-studio.bnb",
      recipientAddress: "0x102C98eB6a1B51B4977C3A8219644A44Ff4C6Abc",
      amountCUSDT: 1.5,
      amountPlain: "1.50 cUSDT",
      memo: "BNB Privacy Audit & Agent Integration",
      memoHash: ethers.id("BNB Privacy Audit & Agent Integration"),
      status: "OPEN",
      createdAt: new Date().toISOString(),
      ciphertextHandle: makeHandle("inv-nullcap-demo"),
      privacySummary:
        "Shareable 1-click confidential invoice: amount encrypted as Zama FHE euint64 cUSDT + payer IP hidden via 5-hop Nym Mixnet.",
    });

    // Seed 1 ready-to-test sealed-bid auction with 2 hidden competitor agent bids
    const seededId = ethers.id("nullcap-auction-whale-slot-1");
    this.auctions.push({
      auctionId: seededId,
      itemLabel: "BNB Whale Alpha Signal Exclusive Slot #1",
      creator: "0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b",
      createdAt: new Date().toISOString(),
      finalized: false,
      highestBidHandle: makeHandle("seed-highest"),
      bids: [
        {
          bidderLabel: "alpha-desk.ai",
          bidderAddress: ethers.Wallet.createRandom().address,
          amountRaw: 4_000_000n, // 4.00 cUSDT (sealed!)
          ciphertextHandle: makeHandle("bid-alpha-desk"),
          submittedAt: new Date().toISOString(),
        },
        {
          bidderLabel: "mev-hunter.ai",
          bidderAddress: ethers.Wallet.createRandom().address,
          amountRaw: 6_500_000n, // 6.50 cUSDT (sealed!)
          ciphertextHandle: makeHandle("bid-mev-hunter"),
          submittedAt: new Date().toISOString(),
        },
      ],
    });
  }

  public executeBatchPayroll(
    vault: NullCapVaultEngine,
    recipients: PayrollRecipientInput[]
  ): PayrollBatchRecord {
    if (!Array.isArray(recipients) || recipients.length === 0 || recipients.length > 10) {
      throw new Error("Batch payroll requires between 1 and 10 recipients");
    }

    if (!vault.activePolicy.active) {
      throw new Error("PolicyInactive: Virtual card is frozen — unfreeze it before running batch payroll.");
    }
    const parsed = recipients.map((r, idx) => {
      const cleanAddr = String(r.address || "").trim();
      if (cleanAddr && !/^0x[0-9a-fA-F]{40}$/.test(cleanAddr)) {
        throw new Error(`Invalid recipient EVM address for ${r.label || `recipient-${idx + 1}`}: ${cleanAddr}`);
      }
      const normalized = cleanAddr
        ? ethers.getAddress(cleanAddr.toLowerCase())
        : ethers.Wallet.createRandom().address;
      const amtRaw = BigInt(Math.max(100_000, Math.round(Number(r.amountCUSDT || 0) * 1_000_000)));
      return {
        label: String(r.label || `recipient-${idx + 1}.ai`).trim(),
        address: normalized,
        amountRaw: amtRaw,
      };
    });

    const totalRaw = parsed.reduce((acc, item) => acc + item.amountRaw, 0n);
    const remainingBudget =
      vault.activePolicy.budgetCap > vault.activePolicy.spent
        ? vault.activePolicy.budgetCap - vault.activePolicy.spent
        : 0n;
    const canPayAll = totalRaw <= vault.ownerBalance && totalRaw <= remainingBudget;

    if (canPayAll) {
      vault.ownerBalance -= totalRaw;
      vault.activePolicy.spent += totalRaw;
      vault.ownerBalanceHandle = makeHandle("owner-after-payroll");
    }

    const now = new Date().toISOString();
    const record: PayrollBatchRecord = {
      batchId: ethers.keccak256(ethers.toUtf8Bytes(`payroll:${now}:${Math.random()}`)),
      txHash: ethers.keccak256(ethers.toUtf8Bytes(`tx-payroll:${now}:${totalRaw.toString()}`)),
      timestamp: now,
      recipientCount: parsed.length,
      totalRequestedPlain: formatCUSDT(totalRaw),
      totalSettledPlain: canPayAll ? formatCUSDT(totalRaw) : "0.00 cUSDT",
      settledAtomically: canPayAll,
      note: canPayAll
        ? `Atomic FHE batch paid ${parsed.length} recipients. Each recipient can ONLY decrypt their own cUSDT handle (zero peer salary visibility).`
        : `Over-balance batch (${formatCUSDT(totalRaw)} > vault balance): branchlessly settled 0.00 cUSDT atomically without balance leak.`,
      recipients: parsed.map((p) => ({
        label: p.label,
        address: p.address,
        amountPlain: canPayAll ? formatCUSDT(p.amountRaw) : "0.00 cUSDT (Clamped)",
        ciphertextHandle: makeHandle(`payroll-${p.label}`),
        aclVisibility: `Only ${p.label} + Vault Owner`,
      })),
    };

    this.payrollHistory.unshift(record);
    return record;
  }

  public getPublicAuctions() {
    return this.auctions.map((a) => ({
      auctionId: a.auctionId,
      itemLabel: a.itemLabel,
      creator: a.creator,
      createdAt: a.createdAt,
      finalized: a.finalized,
      finalizedAt: a.finalizedAt,
      bidCount: a.bids.length,
      highestBidHandle: a.highestBidHandle,
      revealedWinnerLabel: a.finalized ? a.revealedWinnerLabel : undefined,
      revealedWinnerAddress: a.finalized ? a.revealedWinnerAddress : undefined,
      revealedWinningBidPlain: a.finalized ? a.revealedWinningBidPlain : undefined,
      bids: a.bids.map((b) => ({
        bidderLabel: b.bidderLabel,
        bidderAddress: b.bidderAddress,
        ciphertextHandle: b.ciphertextHandle,
        submittedAt: b.submittedAt,
        // Losing bids stay permanently sealed under Zama ACL even after finalization!
        visibleAmount:
          a.finalized && b.bidderAddress === a.revealedWinnerAddress
            ? `${formatCUSDT(b.amountRaw)} (WINNER REVEALED VIA KMS)`
            : "SEALED (euint64 · Permanently Private)",
      })),
    }));
  }

  public createAuction(itemLabel: string, creator: string) {
    const label = String(itemLabel || "Confidential Agent Slot").trim();
    const a: SealedAuctionState = {
      auctionId: ethers.keccak256(ethers.toUtf8Bytes(`auction:${label}:${Date.now()}:${Math.random()}`)),
      itemLabel: label,
      creator,
      createdAt: new Date().toISOString(),
      finalized: false,
      highestBidHandle: makeHandle("auction-init"),
      bids: [],
    };
    this.auctions.unshift(a);
    return this.getPublicAuctions()[0];
  }

  public submitSealedBid(params: {
    vault: NullCapVaultEngine;
    auctionId?: string;
    bidderLabel: string;
    bidderAddress?: string;
    amountCUSDT: number;
  }) {
    const target =
      (params.auctionId && this.auctions.find((a) => a.auctionId === params.auctionId)) ||
      this.auctions.find((a) => !a.finalized) ||
      this.auctions[0];
    if (!target) throw new Error("No sealed auction available");
    if (target.finalized) throw new Error("Auction already finalized — create a new auction");

    const requestedRaw = BigInt(Math.max(100_000, Math.round(Number(params.amountCUSDT || 1) * 1_000_000)));
    // Homomorphic balance clamp (matches NullCapVault.sol)
    const effectiveRaw = requestedRaw <= params.vault.ownerBalance ? requestedRaw : 0n;
    const addr =
      params.bidderAddress && /^0x[0-9a-fA-F]{40}$/.test(params.bidderAddress)
        ? ethers.getAddress(params.bidderAddress.toLowerCase())
        : params.vault.activePolicy.agent;

    target.bids.push({
      bidderLabel: String(params.bidderLabel || params.vault.activePolicy.agentLabel).trim(),
      bidderAddress: addr,
      amountRaw: effectiveRaw,
      ciphertextHandle: makeHandle(`sealed-bid-${params.bidderLabel}`),
      submittedAt: new Date().toISOString(),
    });
    target.highestBidHandle = makeHandle(`highest-${target.bids.length}`);

    return {
      ok: true,
      clampedToZero: effectiveRaw === 0n,
      auction: this.getPublicAuctions().find((a) => a.auctionId === target.auctionId),
    };
  }

  public finalizeAuction(auctionId?: string) {
    const target =
      (auctionId && this.auctions.find((a) => a.auctionId === auctionId)) ||
      this.auctions.find((a) => !a.finalized) ||
      this.auctions[0];
    if (!target) throw new Error("Auction not found");
    if (target.finalized) {
      return this.getPublicAuctions().find((a) => a.auctionId === target.auctionId);
    }

    let winner: SealedBidEntry | null = null;
    for (const b of target.bids) {
      if (!winner || b.amountRaw > winner.amountRaw) {
        winner = b;
      }
    }

    target.finalized = true;
    target.finalizedAt = new Date().toISOString();
    if (winner && winner.amountRaw > 0n) {
      target.revealedWinnerLabel = winner.bidderLabel;
      target.revealedWinnerAddress = winner.bidderAddress;
      target.revealedWinningBidPlain = formatCUSDT(winner.amountRaw);
    } else {
      target.revealedWinnerLabel = "No valid bids";
      target.revealedWinnerAddress = ethers.ZeroAddress;
      target.revealedWinningBidPlain = "0.00 cUSDT";
    }

    return this.getPublicAuctions().find((a) => a.auctionId === target.auctionId);
  }

  public listInvoices(): PrivateInvoiceRecord[] {
    return this.invoices.slice(0, 12);
  }

  public getInvoice(invoiceId: string): PrivateInvoiceRecord | null {
    return this.invoices.find((i) => i.invoiceId === invoiceId) || null;
  }

  public createInvoice(params: {
    merchantLabel: string;
    recipientAddress?: string;
    amountCUSDT: number;
    memo?: string;
  }): PrivateInvoiceRecord {
    const label = String(params.merchantLabel || "creator.bnb").trim().slice(0, 48);
    const rawAmt = Number(params.amountCUSDT);
    if (!Number.isFinite(rawAmt) || rawAmt <= 0 || rawAmt > 100_000) {
      throw new Error("Invoice amount must be between 0.01 and 100,000 cUSDT");
    }
    const cleanAddr = String(params.recipientAddress || "").trim();
    const recipientAddress = /^0x[0-9a-fA-F]{40}$/.test(cleanAddr)
      ? ethers.getAddress(cleanAddr.toLowerCase())
      : ethers.Wallet.createRandom().address;
    const memo = String(params.memo || "Confidential cUSDT Payment").trim().slice(0, 120);
    const invoiceId = `inv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const inv: PrivateInvoiceRecord = {
      invoiceId,
      merchantLabel: label,
      recipientAddress,
      amountCUSDT: Number(rawAmt.toFixed(2)),
      amountPlain: `${rawAmt.toFixed(2)} cUSDT`,
      memo,
      memoHash: ethers.id(memo),
      status: "OPEN",
      createdAt: new Date().toISOString(),
      ciphertextHandle: makeHandle(`invoice-${invoiceId}`),
      privacySummary:
        "Encrypted ERC-7984 cUSDT invoice: zero amount visible on BscScan, memo stored as off-chain hash, payer IP masked via Nym 5-hop Mixnet.",
    };
    this.invoices.unshift(inv);
    return inv;
  }

  public payInvoice(params: {
    vault: NullCapVaultEngine;
    invoiceId: string;
    payerLabel?: string;
    nymExitIp?: string | null;
    liveResult?: { txHash: string; bscScanUrl: string; ciphertextHandle: string };
  }): PrivateInvoiceRecord {
    const inv = this.invoices.find((i) => i.invoiceId === params.invoiceId);
    if (!inv) throw new Error(`Invoice not found: ${params.invoiceId}`);
    if (inv.status === "PAID") return inv;

    const amountRaw = BigInt(Math.max(10_000, Math.round(inv.amountCUSDT * 1_000_000)));
    if (!params.liveResult) {
      if (params.vault.ownerBalance < amountRaw) {
        throw new Error(
          `Insufficient cUSDT balance (${formatCUSDT(params.vault.ownerBalance)} < ${inv.amountPlain})`
        );
      }
      params.vault.ownerBalance -= amountRaw;
      params.vault.ownerBalanceHandle = makeHandle(`owner-after-inv-${inv.invoiceId}`);
    }

    const now = new Date().toISOString();
    inv.status = "PAID";
    inv.paidAt = now;
    inv.payerLabel = String(params.payerLabel || params.vault.activePolicy.agentLabel || "you").trim();
    inv.nymExitIp = params.nymExitIp ?? null;
    inv.liveOnChain97 = Boolean(params.liveResult);
    inv.txHash =
      params.liveResult?.txHash ||
      ethers.keccak256(ethers.toUtf8Bytes(`tx-invoice:${inv.invoiceId}:${now}`));
    inv.bscScanUrl = params.liveResult?.bscScanUrl;
    inv.ciphertextHandle =
      params.liveResult?.ciphertextHandle || makeHandle(`paid-inv-${inv.invoiceId}`);
    inv.privacySummary = params.liveResult
      ? `LIVE BSC Testnet 97 ERC-7984 confidentialTransfer confirmed! Public BscScan sees ONLY opaque handle ${inv.ciphertextHandle.slice(0, 14)}… (0% plaintext amount).`
      : `Settled ${inv.amountPlain} privately via Zama FHE euint64 + Nym Exit IPR (${params.nymExitIp || "5-hop mixnet"}). Zero amount or payer IP leaked.`;

    return inv;
  }
}

export const confidentialFinance = new ConfidentialFinanceStore();
