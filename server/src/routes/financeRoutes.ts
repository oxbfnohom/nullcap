import { Express, Request, RequestHandler, Response } from "express";
import { ethers } from "ethers";
import type { NullCapVaultEngine } from "../vaultEngine";
import { confidentialFinance } from "../confidentialFinance";
import { getNymStatus } from "../nymTransport";
import {
  completeUserDecryptWithSignature,
  decryptLiveVaultOwnerBalance,
  executeLiveBatchPayrollOnChain97,
  executeLiveComplianceDisclosureOnChain97,
  executeLiveConfidentialTransferOnChain97,
  executeLiveSealedAuctionOnChain97,
  executeLiveX402SettlementOnChain97,
  getLiveZamaExecutorStatus,
  prepareUserDecryptPermit,
} from "../zamaLiveExecutor";
import { eventBus } from "../eventBus";
import { inFlightLocks } from "../idempotency";

export function mountFinanceRoutes(
  app: Express,
  deps: {
    vault: NullCapVaultEngine;
    optionalAdminKeyGuard: RequestHandler;
    liveChain97Limiter: RequestHandler;
  }
) {
  const { vault, optionalAdminKeyGuard, liveChain97Limiter } = deps;

  // --- Zama Live Proofs, Handles & On-Chain Verifier ---
  app.get("/api/zama/live-proof", (_req: Request, res: Response) => {
    const fheProof = vault.getLiveFheProof();
    const rescue7702Proof = vault.getLiveEip7702Proof();
    res.json({
      available: Boolean(fheProof),
      proof: fheProof,
      eip7702Proof: rescue7702Proof,
    });
  });

  app.get("/api/zama/user-handle/:address", async (req: Request, res: Response) => {
    try {
      const raw = String(req.params.address || "").trim();
      if (!/^0x[0-9a-fA-F]{40}$/.test(raw)) {
        res.status(400).json({ error: "Invalid EVM wallet address" });
        return;
      }
      const addr = ethers.getAddress(raw.toLowerCase());
      const rpcUrl = process.env.BSC_TESTNET_RPC || "https://bsc-testnet-rpc.publicnode.com";
      const provider = new ethers.JsonRpcProvider(rpcUrl, 97, { staticNetwork: true });
      const liveVaultAddr = vault.getLiveVaultAddress();
      const liveUsdtAddr = vault.getLiveMockUsdtAddress();

      const vaultC = new ethers.Contract(
        liveVaultAddr,
        ["function confidentialBalanceOf(address) view returns (bytes32)"],
        provider
      );
      const [tbnbBal, handle, usdtRaw] = await Promise.all([
        provider.getBalance(addr),
        vaultC.confidentialBalanceOf(addr),
        liveUsdtAddr
          ? new ethers.Contract(
              liveUsdtAddr,
              ["function balanceOf(address) view returns (uint256)"],
              provider
            ).balanceOf(addr)
          : Promise.resolve(0n),
      ]);

      res.json({
        address: addr,
        chainId: 97,
        vaultAddress: liveVaultAddr,
        mockUsdtAddress: liveUsdtAddr,
        tbnbBalance: ethers.formatEther(tbnbBal),
        mockUsdtBalance: (Number(usdtRaw) / 1e6).toFixed(2),
        encryptedBalanceHandle: handle,
        hasEncryptedBalance: handle !== ethers.ZeroHash,
        bscScanUrl: `https://testnet.bscscan.com/address/${addr}`,
      });
    } catch (err: any) {
      res.status(502).json({ error: err?.message || "Failed reading live Chain 97 handle" });
    }
  });

  app.post("/api/zama/live-onchain-check", async (_req: Request, res: Response) => {
    try {
      const rpcUrl = process.env.BSC_TESTNET_RPC || "https://bsc-testnet-rpc.publicnode.com";
      const provider = new ethers.JsonRpcProvider(rpcUrl);
      const liveVaultAddr = vault.getLiveVaultAddress();
      const fheProof = vault.getLiveFheProof();
      const rescue7702 = vault.getLiveEip7702Proof();

      const vaultAbi = [
        "function name() view returns (string)",
        "function symbol() view returns (string)",
        "function confidentialProtocolId() view returns (uint256)",
        "function confidentialBalanceOf(address) view returns (bytes32)",
      ];
      const vaultContract = new ethers.Contract(liveVaultAddr, vaultAbi, provider);
      const ownerToCheck = fheProof?.ownerAddress || "0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b";
      const victimToCheck = rescue7702?.freshVictimAddress || null;

      const [blockNumber, vaultCode, tokenName, tokenSymbol, protocolId, ownerHandle, registryCode] =
        await Promise.all([
          provider.getBlockNumber(),
          provider.getCode(liveVaultAddr),
          vaultContract.name(),
          vaultContract.symbol(),
          vaultContract.confidentialProtocolId(),
          vaultContract.confidentialBalanceOf(ownerToCheck),
          provider.getCode("0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43"),
        ]);

      let victimCode: string | null = null;
      let victimBalanceTbnb: string | null = null;
      if (victimToCheck) {
        const [vc, vb] = await Promise.all([
          provider.getCode(victimToCheck),
          provider.getBalance(victimToCheck),
        ]);
        victimCode = vc;
        victimBalanceTbnb = ethers.formatEther(vb);
      }

      const checksPassed =
        vaultCode !== "0x" &&
        protocolId.toString() === "10001" &&
        ownerHandle !== ethers.ZeroHash &&
        registryCode !== "0x" &&
        (!victimToCheck || victimCode === "0x");

      res.json({
        ok: true,
        checkedAt: new Date().toISOString(),
        rpcUrl,
        chainId: 97,
        blockNumber,
        allOnChainChecksPassed: checksPassed,
        nullCapVault: {
          address: liveVaultAddr,
          name: tokenName,
          symbol: tokenSymbol,
          confidentialProtocolId: protocolId.toString(),
          bytecodeBytes: Math.max(0, (vaultCode.length - 2) / 2),
          liveOwnerCiphertextHandle: ownerHandle,
          bscScanUrl: `https://testnet.bscscan.com/address/${liveVaultAddr}`,
        },
        zamaWrapperRegistryActive: registryCode !== "0x",
        rescued7702Victim: victimToCheck
          ? {
              address: victimToCheck,
              liveBytecode: victimCode,
              liveBalanceTbnb: victimBalanceTbnb,
              cleanEoaVerified: victimCode === "0x",
              bscScanUrl: `https://testnet.bscscan.com/address/${victimToCheck}`,
            }
          : null,
      });
    } catch (err: any) {
      res.status(502).json({ ok: false, error: err?.message || "Live BSC Testnet RPC check failed" });
    }
  });

  // --- Live Zama KMS & On-Chain Chain 97 Executors ---
  app.get("/api/zama/live-executor/status", (_req: Request, res: Response) => {
    res.json(getLiveZamaExecutorStatus());
  });

  app.post("/api/zama/user-decrypt/prepare", async (req: Request, res: Response) => {
    try {
      const userAddress = String(req.body?.userAddress || "").trim();
      res.json(await prepareUserDecryptPermit(userAddress));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed to prepare Zama EIP-712 decrypt permit" });
    }
  });

  app.post("/api/zama/user-decrypt/verify", async (req: Request, res: Response) => {
    try {
      const sessionId = String(req.body?.sessionId || "").trim();
      const signature = String(req.body?.signature || "").trim();
      res.json(await completeUserDecryptWithSignature({ sessionId, signature }));
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Zama KMS user decryption failed" });
    }
  });

  app.post(
    "/api/zama/user-decrypt/demo-owner",
    optionalAdminKeyGuard,
    liveChain97Limiter,
    async (_req: Request, res: Response) => {
      try {
        res.json(await decryptLiveVaultOwnerBalance());
      } catch (err: any) {
        res.status(400).json({ error: err?.message || "Live Vault Owner KMS decryption failed" });
      }
    }
  );

  app.post(
    "/api/zama/live-execute/payroll",
    optionalAdminKeyGuard,
    liveChain97Limiter,
    async (req: Request, res: Response) => {
      try {
        const recipients = Array.isArray(req.body?.recipients) ? req.body.recipients : undefined;
        const out = await executeLiveBatchPayrollOnChain97({ recipients });
        eventBus.emit({
          type: "chain97_live_tx",
          severity: "success",
          title: "LIVE Chain 97 Batch Payroll Confirmed",
          detail: `Confirmed ${out.totalUsdt} batch payout (${out.txHash.slice(0, 12)}…).`,
          data: { txHash: out.txHash, bscScanUrl: out.bscScanUrl },
        });
        res.json(out);
      } catch (err: any) {
        res.status(400).json({ error: err?.message || "Live Chain 97 batch payroll execution failed" });
      }
    }
  );

  app.post(
    "/api/zama/live-execute/disclose",
    optionalAdminKeyGuard,
    liveChain97Limiter,
    async (req: Request, res: Response) => {
      try {
        const out = await executeLiveComplianceDisclosureOnChain97({
          receiptId: req.body?.receiptId ? String(req.body.receiptId) : undefined,
          auditorAddress: req.body?.auditorAddress ? String(req.body.auditorAddress) : undefined,
        });
        eventBus.emit({
          type: "chain97_live_tx",
          severity: "success",
          title: "LIVE Chain 97 Selective Disclosure (FHE.allow)",
          detail: `Granted auditor ${out.auditorAddress.slice(0, 10)}… access (${out.txHash.slice(0, 12)}…).`,
          data: { txHash: out.txHash, bscScanUrl: out.bscScanUrl },
        });
        res.json(out);
      } catch (err: any) {
        res.status(400).json({ error: err?.message || "Live Chain 97 compliance disclosure failed" });
      }
    }
  );

  app.post(
    "/api/zama/live-execute/x402",
    optionalAdminKeyGuard,
    liveChain97Limiter,
    async (req: Request, res: Response) => {
      try {
        const out = await executeLiveX402SettlementOnChain97({
          amountUsdt: req.body?.amountUsdt !== undefined ? Number(req.body.amountUsdt) : undefined,
          maxPerCallUsdt:
            req.body?.maxPerCallUsdt !== undefined ? Number(req.body.maxPerCallUsdt) : undefined,
          budgetCapUsdt:
            req.body?.budgetCapUsdt !== undefined ? Number(req.body.budgetCapUsdt) : undefined,
          resourcePath: req.body?.resourcePath ? String(req.body.resourcePath) : undefined,
          merchantAddress: req.body?.merchantAddress ? String(req.body.merchantAddress) : undefined,
        });
        eventBus.emit({
          type: "chain97_live_tx",
          severity: "success",
          title: "LIVE Chain 97 x402 Settlement Confirmed",
          detail: `Settled ${out.requestedPlain} (${out.expectedFirewallOutcome}) on BSC Testnet (${out.txHash.slice(0, 12)}…).`,
          data: { txHash: out.txHash, bscScanUrl: out.bscScanUrl, receiptId: out.receiptId },
        });
        res.json(out);
      } catch (err: any) {
        res.status(400).json({ error: err?.message || "Live Chain 97 x402 settlement failed" });
      }
    }
  );

  app.post(
    "/api/zama/live-execute/auction",
    optionalAdminKeyGuard,
    liveChain97Limiter,
    async (req: Request, res: Response) => {
      try {
        const out = await executeLiveSealedAuctionOnChain97({
          itemLabel: req.body?.itemLabel ? String(req.body.itemLabel) : undefined,
          bidUsdt: req.body?.bidUsdt !== undefined ? Number(req.body.bidUsdt) : undefined,
          biddingDurationSec:
            req.body?.biddingDurationSec !== undefined ? Number(req.body.biddingDurationSec) : undefined,
          finalizeImmediately: Boolean(req.body?.finalizeImmediately),
        });
        eventBus.emit({
          type: "chain97_live_tx",
          severity: "success",
          title: "LIVE Chain 97 Sealed-Bid Auction Confirmed",
          detail: `Created & submitted encrypted euint64 bid on Chain 97 (${out.bidTxHash.slice(0, 12)}…).`,
          data: { auctionId: out.auctionId, bidTxHash: out.bidTxHash, bidBscScanUrl: out.bidBscScanUrl },
        });
        res.json(out);
      } catch (err: any) {
        res.status(400).json({ error: err?.message || "Live Chain 97 sealed-bid auction failed" });
      }
    }
  );

  // --- Confidential Batch Payroll, Sealed-Bid Auctions & Private QR Payment Links ---
  app.post("/api/payroll/batch-payout", (req: Request, res: Response) => {
    try {
      const recipients = Array.isArray(req.body?.recipients) ? req.body.recipients : [];
      const batch = confidentialFinance.executeBatchPayroll(vault, recipients);
      eventBus.emit({
        type: "payroll_settled",
        severity: "success",
        title: `Confidential Batch Payroll (${batch.totalSettledPlain})`,
        detail: `Settled ${batch.recipientCount} encrypted salaries with per-recipient Zama ACL.`,
      });
      res.json(batch);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Confidential batch payroll failed" });
    }
  });

  app.get("/api/auctions", (_req: Request, res: Response) => {
    res.json({ auctions: confidentialFinance.getPublicAuctions() });
  });

  app.post("/api/auctions/create", (req: Request, res: Response) => {
    try {
      const itemLabel = String(req.body?.itemLabel || "BNB Alpha Exclusive Slot").trim();
      const created = confidentialFinance.createAuction(itemLabel, vault.ownerAddress);
      eventBus.emit({
        type: "auction_updated",
        severity: "info",
        title: `Sealed Auction Created: ${created.itemLabel}`,
        detail: "Accepting encrypted euint64 agent bids.",
      });
      res.json(created);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed creating sealed auction" });
    }
  });

  app.post("/api/auctions/bid", (req: Request, res: Response) => {
    try {
      const out = confidentialFinance.submitSealedBid({
        vault,
        auctionId: req.body?.auctionId ? String(req.body.auctionId) : undefined,
        bidderLabel: String(req.body?.bidderLabel || vault.activePolicy.agentLabel),
        bidderAddress: req.body?.bidderAddress ? String(req.body.bidderAddress) : undefined,
        amountCUSDT: Number(req.body?.amountCUSDT || 5),
      });
      res.json(out);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Sealed bid submission failed" });
    }
  });

  app.post("/api/auctions/finalize", (req: Request, res: Response) => {
    try {
      const finalized = confidentialFinance.finalizeAuction(
        req.body?.auctionId ? String(req.body.auctionId) : undefined
      );
      res.json(finalized);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Auction finalization failed" });
    }
  });

  app.get("/api/invoices", (_req: Request, res: Response) => {
    res.json({ invoices: confidentialFinance.listInvoices() });
  });

  app.get("/api/invoices/:id", (req: Request, res: Response) => {
    const inv = confidentialFinance.getInvoice(String(req.params.id));
    if (!inv) {
      res.status(404).json({ error: "Invoice not found" });
      return;
    }
    res.json(inv);
  });

  app.post("/api/invoices/create", (req: Request, res: Response) => {
    try {
      const inv = confidentialFinance.createInvoice({
        merchantLabel: String(req.body?.merchantLabel || "creator.bnb"),
        recipientAddress: req.body?.recipientAddress ? String(req.body.recipientAddress) : undefined,
        amountCUSDT: Number(req.body?.amountCUSDT || 5),
        memo: req.body?.memo ? String(req.body.memo) : undefined,
      });
      eventBus.emit({
        type: "invoice_created",
        severity: "info",
        title: `Private Payment Link Created (${inv.amountPlain})`,
        detail: `${inv.merchantLabel}: ${inv.memo}`,
      });
      res.json(inv);
    } catch (err: any) {
      res.status(400).json({ error: err?.message || "Failed creating private payment link" });
    }
  });

  app.post("/api/invoices/:id/pay", async (req: Request, res: Response) => {
    const invoiceId = String(req.params.id);
    try {
      const paid = await inFlightLocks.withLock(`invoice:${invoiceId}`, async () => {
        const existing = confidentialFinance.getInvoice(invoiceId);
        if (!existing) {
          const notFound: any = new Error("Invoice not found");
          notFound.status = 404;
          throw notFound;
        }
        const nym = await getNymStatus();
        let liveResult: { txHash: string; bscScanUrl: string; ciphertextHandle: string } | undefined;
        if (Boolean(req.body?.liveOnChain97) && existing.status === "OPEN") {
          let blockedByGuard = false;
          await new Promise<void>((resolve) => {
            optionalAdminKeyGuard(req, res, () => {
              liveChain97Limiter(req, res, () => resolve());
            });
            if (res.headersSent) {
              blockedByGuard = true;
              resolve();
            }
          });
          if (blockedByGuard || res.headersSent) return null;

          const liveTx = await executeLiveConfidentialTransferOnChain97({
            recipientAddress: existing.recipientAddress,
            amountUsdt: existing.amountCUSDT,
            label: existing.merchantLabel,
          });
          liveResult = {
            txHash: liveTx.txHash,
            bscScanUrl: liveTx.bscScanUrl,
            ciphertextHandle: liveTx.ciphertextHandle,
          };
        }
        const wasAlreadyPaid = existing?.status === "PAID";
        const settled = confidentialFinance.payInvoice({
          vault,
          invoiceId,
          payerLabel: req.body?.payerLabel ? String(req.body.payerLabel) : undefined,
          nymExitIp: nym.nymExitIp,
          liveResult,
        });
        if (!wasAlreadyPaid) {
          eventBus.emit({
            type: "invoice_paid",
            severity: "success",
            title: `Private Invoice Paid (${settled.amountPlain})`,
            detail: `${settled.merchantLabel} paid privately${liveResult ? " LIVE on BSC Testnet 97" : ""}.`,
            data: { invoiceId: settled.invoiceId, liveOnChain97: Boolean(liveResult) },
          });
        }
        return settled;
      });
      if (paid && !res.headersSent) {
        res.json(paid);
      }
    } catch (err: any) {
      if (!res.headersSent) {
        const code = typeof err?.status === "number" ? err.status : 400;
        res.status(code).json({ error: err?.message || "Private invoice payment failed" });
      }
    }
  });
}
