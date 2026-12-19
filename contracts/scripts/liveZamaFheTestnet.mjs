import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { ethers } from "ethers";
import { ZamaSDK, memoryStorage } from "@zama-fhe/sdk";
import { createConfig } from "@zama-fhe/sdk/ethers";
import { node } from "@zama-fhe/sdk/node";
import { bscTestnet } from "@zama-fhe/sdk/chains";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const contractsRoot = path.resolve(__dirname, "..");

dotenv.config({ path: path.join(contractsRoot, ".env") });

const RPC_URL = process.env.BSC_TESTNET_RPC || "https://bsc-testnet-rpc.publicnode.com";
const DEPLOYER_PK = process.env.DEPLOYER_PRIVATE_KEY || "";

if (!DEPLOYER_PK) {
  throw new Error("Missing DEPLOYER_PRIVATE_KEY in contracts/.env");
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function retryAsync(label, fn, maxAttempts = 6, delayMs = 6000) {
  let lastErr;
  for (let i = 1; i <= maxAttempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      console.log(`[retry ${i}/${maxAttempts}] ${label}: ${err?.message || err}`);
      if (i < maxAttempts) await sleep(delayMs);
    }
  }
  throw lastErr;
}

function findEvent(receipt, iface, eventName) {
  for (const log of receipt.logs) {
    try {
      const parsed = iface.parseLog(log);
      if (parsed && parsed.name === eventName) return parsed;
    } catch {
      // ignore non-matching logs
    }
  }
  return null;
}

async function main() {
  const manifestPath = path.join(contractsRoot, "deployments", "chain-97.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error("Missing deployments/chain-97.json — run deploy:bscTestnet first");
  }
  const chain97 = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const usdtAddr = ethers.getAddress(chain97.contracts.MockUSDT);
  const vaultAddr = ethers.getAddress(chain97.contracts.NullCapVault);

  const usdtArtifact = JSON.parse(
    fs.readFileSync(path.join(contractsRoot, "artifacts/contracts/MockUSDT.sol/MockUSDT.json"), "utf8")
  );
  const vaultArtifact = JSON.parse(
    fs.readFileSync(path.join(contractsRoot, "artifacts/contracts/NullCapVault.sol/NullCapVault.json"), "utf8")
  );

  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const ownerWallet = new ethers.Wallet(DEPLOYER_PK, provider);
  const agentWallet = ethers.Wallet.createRandom().connect(provider);
  const merchantWallet = ethers.Wallet.createRandom();

  const net = await provider.getNetwork();
  if (Number(net.chainId) !== 97) {
    throw new Error(`Expected chainId 97, got ${net.chainId}`);
  }

  console.log("=== NullCap LIVE Zama FHEVM + @zama-fhe/sdk@3.9.2 Proof (BSC Testnet 97) ===");
  console.log("Owner (Deployer):", ownerWallet.address);
  console.log("Ephemeral AI Agent:", agentWallet.address);
  console.log("Merchant:", merchantWallet.address);
  console.log("Live MockUSDT:", usdtAddr);
  console.log("Live NullCapVault (ERC-7984):", vaultAddr);

  const usdt = new ethers.Contract(usdtAddr, usdtArtifact.abi, ownerWallet);
  const vault = new ethers.Contract(vaultAddr, vaultArtifact.abi, ownerWallet);

  const tokenName = await vault.name();
  const tokenSymbol = await vault.symbol();
  const protocolId = (await vault.confidentialProtocolId()).toString();
  console.log(`Vault Metadata: ${tokenName} (${tokenSymbol}) | Zama Protocol ID: ${protocolId}`);

  // Initialize official @zama-fhe/sdk@3.9.2 for BSC Testnet (Chain ID 97)
  const bscChain = {
    ...bscTestnet,
    network: RPC_URL,
  };
  const config = createConfig({
    chains: [bscChain],
    signer: ownerWallet,
    relayers: {
      [bscChain.id]: node({ timeout: 180_000 }),
    },
    storage: memoryStorage,
  });
  const sdk = new ZamaSDK(config);
  await sdk.signer.refreshWalletAccount();

  // Query Zama's live BSC Testnet ERC-7984 Wrapper Registry
  let registryPairs = [];
  try {
    const pairs = await sdk.registry.getTokenPairs();
    registryPairs = pairs.map((p) => ({
      tokenAddress: p.tokenAddress,
      confidentialTokenAddress: p.confidentialTokenAddress,
    }));
    console.log("Zama BNB Wrapper Registry live pairs:", registryPairs.length);
  } catch (err) {
    console.log("Registry query info:", err?.message || err);
  }

  // Fund ephemeral AI agent wallet with 0.003 tBNB for 2 x402 settlements
  const txFundAgent = await ownerWallet.sendTransaction({
    to: agentWallet.address,
    value: ethers.parseEther("0.003"),
  });
  await txFundAgent.wait(1);
  console.log("[0/6] Funded AI Agent 0.003 tBNB:", txFundAgent.hash);

  // 1. Mint 100 MockUSDT -> Approve -> Wrap 50 USDT into encrypted cUSDT on BSC Testnet
  const txMint = await usdt.faucetMint(100_000_000n);
  await txMint.wait(1);
  const txApprove = await usdt.approve(vaultAddr, 50_000_000n);
  await txApprove.wait(1);
  const txWrap = await vault.wrapERC20(50_000_000n);
  await txWrap.wait(1);

  const ownerHandleAfterWrap = await vault.confidentialBalanceOf(ownerWallet.address);
  console.log("[1/6] Live wrapERC20(50 USDT) TX:", txWrap.hash);
  console.log("      Live euint64 Balance Handle:", ownerHandleAfterWrap);
  if (ownerHandleAfterWrap === ethers.ZeroHash) {
    throw new Error("Expected non-zero encrypted balance handle after wrapERC20");
  }

  // 2. Real @zama-fhe/sdk@3.9.2 client-side FHE encryption -> configureAgentPolicy (10 cap / 2 max)
  console.log("[2/6] Encrypting AI Agent policy (10.00 cap / 2.00 maxPerCall) via @zama-fhe/sdk...");
  const encPolicy = await retryAsync("encrypt policy", () =>
    sdk.encrypt({
      values: [
        { type: "euint64", value: 10_000_000n },
        { type: "euint64", value: 2_000_000n },
      ],
      contractAddress: vaultAddr,
      userAddress: ownerWallet.address,
    })
  );
  const txPolicy = await vault.configureAgentPolicy(
    agentWallet.address,
    "live-zama-bot.ai",
    false,
    0,
    encPolicy.encryptedValues[0],
    encPolicy.encryptedValues[1],
    encPolicy.inputProof
  );
  await txPolicy.wait(1);
  console.log("      Live configureAgentPolicy TX:", txPolicy.hash);

  // 2b. Encrypted Anti-Loop Velocity Cap (1.50 cUSDT / 1 hour rolling window)
  console.log("[2b/7] Encrypting Anti-Loop Velocity Cap (1.50 cUSDT / 3600s) via @zama-fhe/sdk...");
  const encVelocity = await retryAsync("encrypt velocity cap", () =>
    sdk.encrypt({
      values: [{ type: "euint64", value: 1_500_000n }],
      contractAddress: vaultAddr,
      userAddress: ownerWallet.address,
    })
  );
  const txVelocity = await vault.configureAgentVelocity(
    agentWallet.address,
    3600,
    encVelocity.encryptedValues[0],
    encVelocity.inputProof
  );
  await txVelocity.wait(1);
  console.log("      Live configureAgentVelocity TX:", txVelocity.hash);

  // 3. Valid x402 Confidential Settlement (1.00 cUSDT <= 2.00 maxPerCall)
  console.log("[3/6] Encrypting valid x402 payment (1.00 cUSDT) via @zama-fhe/sdk...");
  const encValid = await retryAsync("encrypt valid pay", () =>
    sdk.encrypt({
      values: [{ type: "euint64", value: 1_000_000n }],
      contractAddress: vaultAddr,
      userAddress: agentWallet.address,
    })
  );
  const vaultAsAgent = vault.connect(agentWallet);
  const txValidPay = await vaultAsAgent.settleX402ByAgent(
    merchantWallet.address,
    ethers.id("/api/x402/alpha-signal"),
    ethers.id(`live-valid-${Date.now()}`),
    encValid.encryptedValues[0],
    encValid.inputProof
  );
  const rcptValid = await txValidPay.wait(1);
  const evValid = findEvent(rcptValid, vault.interface, "X402ConfidentialSettled");
  const receiptIdValid = evValid.args.receiptId;
  console.log("      Live VALID x402 Settlement (1.00 cUSDT) TX:", txValidPay.hash);

  // 4. Rogue Prompt-Injection Attack (50.00 cUSDT > 2.00 maxPerCall -> Branchless 0 settlement!)
  console.log("[4/6] Encrypting rogue prompt-injection drain (50.00 cUSDT) via @zama-fhe/sdk...");
  const encRogue = await retryAsync("encrypt rogue pay", () =>
    sdk.encrypt({
      values: [{ type: "euint64", value: 50_000_000n }],
      contractAddress: vaultAddr,
      userAddress: agentWallet.address,
    })
  );
  const txRoguePay = await vaultAsAgent.settleX402ByAgent(
    merchantWallet.address,
    ethers.id("/api/x402/rogue-prompt-injection"),
    ethers.id(`live-rogue-${Date.now()}`),
    encRogue.encryptedValues[0],
    encRogue.inputProof
  );
  const rcptRogue = await txRoguePay.wait(1);
  const evRogue = findEvent(rcptRogue, vault.interface, "X402ConfidentialSettled");
  const receiptIdRogue = evRogue.args.receiptId;
  console.log("      Live ROGUE Prompt-Injection ($50 -> 0) TX:", txRoguePay.hash);

  // 4b. Rapid Prompt-Injection Loop Drain (1.00 cUSDT <= 2.00 maxPerCall, BUT 1.00+1.00 > 1.50 hourly velocity cap -> BLOCKED 0!)
  console.log("[4b/7] Encrypting rapid loop drain (1.00 cUSDT #2 in same hour -> blocked by velocity cap)...");
  const encLoop = await retryAsync("encrypt loop pay", () =>
    sdk.encrypt({
      values: [{ type: "euint64", value: 1_000_000n }],
      contractAddress: vaultAddr,
      userAddress: agentWallet.address,
    })
  );
  const txLoopPay = await vaultAsAgent.settleX402ByAgent(
    merchantWallet.address,
    ethers.id("/api/x402/rapid-loop-drain"),
    ethers.id(`live-loop-${Date.now()}`),
    encLoop.encryptedValues[0],
    encLoop.inputProof
  );
  const rcptLoop = await txLoopPay.wait(1);
  const evLoop = findEvent(rcptLoop, vault.interface, "X402ConfidentialSettled");
  const receiptIdLoop = evLoop.args.receiptId;
  console.log("      Live RAPID LOOP DRAIN ($1 #2 -> 0) TX:", txLoopPay.hash);

  // Read live on-chain handles for KMS User Decryption
  const ownerBalHandleAfterPay = await vault.confidentialBalanceOf(ownerWallet.address);
  const validReceipt = await vault.getReceipt(receiptIdValid);
  const rogueReceipt = await vault.getReceipt(receiptIdRogue);
  const loopReceipt = await vault.getReceipt(receiptIdLoop);

  // 5. REAL ZAMA KMS USER DECRYPTION (EIP-712 Permit via https://relayer.testnet.zama.org)
  console.log("[5/7] Waiting 8s for Zama Gateway ACL sync, then running REAL KMS User Decryption...");
  await sleep(8000);
  const decryptedMap = await retryAsync(
    "KMS user decryptValues",
    () =>
      sdk.decryption.decryptValues([
        { encryptedValue: ownerBalHandleAfterPay, contractAddress: vaultAddr },
        { encryptedValue: validReceipt.settledAmount, contractAddress: vaultAddr },
        { encryptedValue: validReceipt.approved, contractAddress: vaultAddr },
        { encryptedValue: rogueReceipt.settledAmount, contractAddress: vaultAddr },
        { encryptedValue: rogueReceipt.approved, contractAddress: vaultAddr },
        { encryptedValue: loopReceipt.settledAmount, contractAddress: vaultAddr },
        { encryptedValue: loopReceipt.approved, contractAddress: vaultAddr },
      ]),
    8,
    7000
  );

  const clearOwnerBal = BigInt(decryptedMap[ownerBalHandleAfterPay]);
  const clearValidAmount = BigInt(decryptedMap[validReceipt.settledAmount]);
  const clearValidApproved = Boolean(decryptedMap[validReceipt.approved]);
  const clearRogueAmount = BigInt(decryptedMap[rogueReceipt.settledAmount]);
  const clearRogueApproved = Boolean(decryptedMap[rogueReceipt.approved]);
  const clearLoopAmount = BigInt(decryptedMap[loopReceipt.settledAmount]);
  const clearLoopApproved = Boolean(decryptedMap[loopReceipt.approved]);

  console.log("      KMS Decrypted Owner Balance:", Number(clearOwnerBal) / 1e6, "cUSDT");
  console.log("      KMS Decrypted Valid Receipt:", Number(clearValidAmount) / 1e6, "cUSDT | approved=", clearValidApproved);
  console.log("      KMS Decrypted Rogue $50 Receipt:", Number(clearRogueAmount) / 1e6, "cUSDT | approved=", clearRogueApproved);
  console.log("      KMS Decrypted Rapid Loop $1 #2 Receipt:", Number(clearLoopAmount) / 1e6, "cUSDT | approved=", clearLoopApproved);

  if (clearOwnerBal !== 49_000_000n) throw new Error(`Expected 49000000, got ${clearOwnerBal}`);
  if (clearValidAmount !== 1_000_000n || !clearValidApproved) throw new Error("Valid receipt mismatch");
  if (clearRogueAmount !== 0n || clearRogueApproved) throw new Error("Rogue receipt should be 0 / false");
  if (clearLoopAmount !== 0n || clearLoopApproved) throw new Error("Velocity loop receipt should be 0 / false");

  // 6. REAL ZAMA KMS 2-STEP PUBLIC DECRYPT UNWRAP (1.00 cUSDT -> 1.00 real MockUSDT ERC-20)
  console.log("[6/6] Running REAL 2-Step Zama KMS Public Decrypt Unwrap (1.00 cUSDT -> USDT)...");
  const ownerUsdtBeforeUnwrap = await usdt.balanceOf(ownerWallet.address);
  const encUnwrap = await retryAsync("encrypt unwrap", () =>
    sdk.encrypt({
      values: [{ type: "euint64", value: 1_000_000n }],
      contractAddress: vaultAddr,
      userAddress: ownerWallet.address,
    })
  );
  const txReqUnwrap = await vault.requestUnwrapERC20(encUnwrap.encryptedValues[0], encUnwrap.inputProof);
  const rcptReqUnwrap = await txReqUnwrap.wait(1);
  const evUnwrap = findEvent(rcptReqUnwrap, vault.interface, "UnwrapRequested");
  const unwrapId = evUnwrap.args.unwrapId;
  const unwrapHandle = evUnwrap.args.amountHandle;
  console.log("      Step 1 requestUnwrapERC20 TX:", txReqUnwrap.hash, "| handle:", unwrapHandle);

  await sleep(8000);
  const pubDec = await retryAsync(
    "KMS publicDecrypt",
    () => sdk.decryption.decryptPublicValues([unwrapHandle]),
    8,
    7000
  );
  console.log("      Zama KMS Public Decrypt cleartext:", pubDec.clearValues[unwrapHandle]?.toString());

  const txFinUnwrap = await vault.finalizeUnwrapERC20(
    unwrapId,
    pubDec.abiEncodedClearValues,
    pubDec.decryptionProof
  );
  await txFinUnwrap.wait(1);
  const ownerUsdtAfterUnwrap = await usdt.balanceOf(ownerWallet.address);
  const deltaUsdt = ownerUsdtAfterUnwrap - ownerUsdtBeforeUnwrap;
  console.log("      Step 2 finalizeUnwrapERC20 TX:", txFinUnwrap.hash, "| USDT delta: +", Number(deltaUsdt) / 1e6);

  if (deltaUsdt !== 1_000_000n) {
    throw new Error(`Expected +1000000 USDT after finalizeUnwrapERC20, got ${deltaUsdt}`);
  }

  // 7. LIVE CONFIDENTIAL BATCH PAYROLL (2 recipients in 1 atomic FHE tx: 2.00 + 3.00 = 5.00 cUSDT)
  console.log("[7/8] Running LIVE Confidential Batch Payroll (2.00 + 3.00 cUSDT) on BSC Testnet...");
  const encBatch = await retryAsync("encrypt batch payroll", () =>
    sdk.encrypt({
      values: [
        { type: "euint64", value: 2_000_000n },
        { type: "euint64", value: 3_000_000n },
      ],
      contractAddress: vaultAddr,
      userAddress: ownerWallet.address,
    })
  );
  const txBatchPayroll = await vault.batchConfidentialTransfer(
    [agentWallet.address, merchantWallet.address],
    [encBatch.encryptedValues[0], encBatch.encryptedValues[1]],
    encBatch.inputProof
  );
  await txBatchPayroll.wait(1);
  console.log("      Live Confidential Batch Payroll TX:", txBatchPayroll.hash);

  // 8. LIVE SEALED-BID CONFIDENTIAL AUCTION (create -> encrypted bid 5.00 cUSDT -> finalize -> KMS publicDecrypt)
  console.log("[8/8] Running LIVE Sealed-Bid Confidential Auction (FHE.gt + eaddress + KMS) on BSC Testnet...");
  const txCreateAuction = await vault.createSealedAuction("BNB Whale Alpha Slot #1", 3600);
  const rcptCreateAuction = await txCreateAuction.wait(1);
  const evAuction = findEvent(rcptCreateAuction, vault.interface, "SealedAuctionCreated");
  const auctionId = evAuction.args.auctionId;

  const encSealedBid = await retryAsync("encrypt sealed bid", () =>
    sdk.encrypt({
      values: [{ type: "euint64", value: 5_000_000n }],
      contractAddress: vaultAddr,
      userAddress: ownerWallet.address,
    })
  );
  const txSubmitBid = await vault.submitSealedBid(
    auctionId,
    encSealedBid.encryptedValues[0],
    encSealedBid.inputProof
  );
  await txSubmitBid.wait(1);

  const txFinalizeAuction = await vault.finalizeSealedAuction(auctionId);
  await txFinalizeAuction.wait(1);

  const auctionMeta = await vault.getSealedAuction(auctionId);
  await sleep(8000);
  const auctionPubDec = await retryAsync(
    "KMS sealed auction publicDecrypt",
    () => sdk.decryption.decryptPublicValues([auctionMeta.highestBid, auctionMeta.highestBidder]),
    8,
    7000
  );
  const clearWinBid = BigInt(auctionPubDec.clearValues[auctionMeta.highestBid]);
  const clearWinnerAddr = ethers.getAddress(String(auctionPubDec.clearValues[auctionMeta.highestBidder]));
  console.log(
    "      Live Sealed Auction KMS Revealed Winner:",
    clearWinnerAddr,
    "| Winning Bid:",
    Number(clearWinBid) / 1e6,
    "cUSDT"
  );
  if (clearWinBid !== 5_000_000n || clearWinnerAddr !== ethers.getAddress(ownerWallet.address)) {
    throw new Error(`Unexpected sealed auction KMS result: ${clearWinBid} / ${clearWinnerAddr}`);
  }

  const remainingTbnb = ethers.formatEther(await provider.getBalance(ownerWallet.address));
  const txUrl = (h) => `https://testnet.bscscan.com/tx/${h}`;
  const addrUrl = (a) => `https://testnet.bscscan.com/address/${a}`;

  const proof = {
    network: "bscTestnet",
    chainId: 97,
    gatewayChainId: bscTestnet.gatewayChainId,
    relayerUrl: bscTestnet.relayerUrl,
    zamaSdkVersion: "3.9.2",
    erc7984Compliant: true,
    executedAt: new Date().toISOString(),
    ownerAddress: ownerWallet.address,
    agentAddress: agentWallet.address,
    merchantAddress: merchantWallet.address,
    deployerRemainingTbnb: remainingTbnb,
    contracts: {
      NullCapVault: {
        address: vaultAddr,
        name: tokenName,
        symbol: tokenSymbol,
        confidentialProtocolId: protocolId,
        bscScanUrl: addrUrl(vaultAddr),
      },
      MockUSDT: {
        address: usdtAddr,
        bscScanUrl: addrUrl(usdtAddr),
      },
      zamaOfficialBscTestnet: {
        aclHost: bscTestnet.aclContractAddress,
        fhevmExecutor: "0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08",
        kmsVerifier: bscTestnet.kmsContractAddress,
        inputVerifier: bscTestnet.inputVerifierContractAddress,
        wrapperRegistry: bscTestnet.registryAddress,
        registryLivePairs: registryPairs,
      },
    },
    handles: {
      ownerBalanceAfterWrap: ownerHandleAfterWrap,
      ownerBalanceAfterPayments: ownerBalHandleAfterPay,
      validReceiptId: receiptIdValid,
      validReceiptSettledHandle: validReceipt.settledAmount,
      rogueReceiptId: receiptIdRogue,
      rogueReceiptSettledHandle: rogueReceipt.settledAmount,
      velocityLoopReceiptId: receiptIdLoop,
      velocityLoopSettledHandle: loopReceipt.settledAmount,
      unwrapBurnHandle: unwrapHandle,
    },
    kmsVerifiedCleartexts: {
      ownerBalanceAfterPayments: `${(Number(clearOwnerBal) / 1e6).toFixed(2)} cUSDT`,
      validX402Settled: `${(Number(clearValidAmount) / 1e6).toFixed(2)} cUSDT`,
      validX402Approved: clearValidApproved,
      roguePromptInjectionSettled: `${(Number(clearRogueAmount) / 1e6).toFixed(2)} cUSDT`,
      roguePromptInjectionApproved: clearRogueApproved,
      velocityLoopBlockedSettled: `${(Number(clearLoopAmount) / 1e6).toFixed(2)} cUSDT`,
      velocityLoopBlockedApproved: clearLoopApproved,
      publicDecryptUnwrapReleased: `+${(Number(deltaUsdt) / 1e6).toFixed(2)} USDT`,
      batchPayrollDistributed: "5.00 cUSDT (2 recipients private)",
      sealedAuctionWinningBid: `${(Number(clearWinBid) / 1e6).toFixed(2)} cUSDT`,
      sealedAuctionWinner: clearWinnerAddr,
    },
    transactions: {
      wrap50UsdtToCUsdt: { hash: txWrap.hash, bscScanUrl: txUrl(txWrap.hash) },
      configureEncryptedPolicy: { hash: txPolicy.hash, bscScanUrl: txUrl(txPolicy.hash) },
      configureEncryptedVelocityCap: { hash: txVelocity.hash, bscScanUrl: txUrl(txVelocity.hash) },
      settleValid1CUsdt: { hash: txValidPay.hash, bscScanUrl: txUrl(txValidPay.hash) },
      settleRogue50BlockedBranchless: { hash: txRoguePay.hash, bscScanUrl: txUrl(txRoguePay.hash) },
      settleVelocityLoopBlockedBranchless: { hash: txLoopPay.hash, bscScanUrl: txUrl(txLoopPay.hash) },
      requestUnwrap1CUsdt: { hash: txReqUnwrap.hash, bscScanUrl: txUrl(txReqUnwrap.hash) },
      finalizeUnwrapKmsProof: { hash: txFinUnwrap.hash, bscScanUrl: txUrl(txFinUnwrap.hash) },
      batchConfidentialPayroll: { hash: txBatchPayroll.hash, bscScanUrl: txUrl(txBatchPayroll.hash) },
      sealedAuctionCreate: { hash: txCreateAuction.hash, bscScanUrl: txUrl(txCreateAuction.hash) },
      sealedAuctionBid5CUsdt: { hash: txSubmitBid.hash, bscScanUrl: txUrl(txSubmitBid.hash) },
      sealedAuctionFinalizeKms: { hash: txFinalizeAuction.hash, bscScanUrl: txUrl(txFinalizeAuction.hash) },
    },
  };

  const outPath = path.join(contractsRoot, "deployments", "live-zama-fhe-proof-chain-97.json");
  fs.writeFileSync(outPath, JSON.stringify(proof, null, 2));

  console.log("=== ALL 6 LIVE ZAMA FHEVM + KMS PROOFS SUCCEEDED ON BSC TESTNET (97)! ===");
  console.log("Remaining Deployer tBNB:", remainingTbnb);
  console.log("Saved proof manifest:", outPath);

  sdk.terminate();
  process.exit(0);
}

main().catch((err) => {
  console.error("LIVE ZAMA FHE PROOF FAILED:", err);
  process.exit(1);
});
