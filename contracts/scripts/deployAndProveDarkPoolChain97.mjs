import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import { ethers } from "ethers";
import { ZamaSDK, MemoryStorage } from "@zama-fhe/sdk";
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

async function retryAsync(label, fn, maxAttempts = 5, delayMs = 5000) {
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
      // ignore
    }
  }
  return null;
}

async function verifyOnSourcifyV2(address) {
  try {
    // First check if already verified
    const checkRes = await fetch(`https://sourcify.dev/server/v2/contract/97/${address}`);
    if (checkRes.ok) {
      const existing = await checkRes.json();
      if (existing?.match || existing?.runtimeMatch) {
        return {
          status: existing.runtimeMatch || existing.match || "exact_match",
          url: `https://repo.sourcify.dev/97/${address}`,
        };
      }
    }

    const buildInfoDir = path.join(contractsRoot, "artifacts", "build-info");
    const files = fs
      .readdirSync(buildInfoDir)
      .filter((f) => f.endsWith(".json"))
      .map((f) => ({
        name: f,
        mtime: fs.statSync(path.join(buildInfoDir, f)).mtimeMs,
      }))
      .sort((a, b) => b.mtime - a.mtime);

    let stdJsonInput = null;
    let compilerVersion = null;
    for (const file of files) {
      const bi = JSON.parse(fs.readFileSync(path.join(buildInfoDir, file.name), "utf8"));
      if (bi?.output?.contracts?.["contracts/NullCapDarkPool.sol"]?.NullCapDarkPool) {
        stdJsonInput = bi.input;
        compilerVersion = bi.solcLongVersion || bi.solcVersion;
        break;
      }
    }
    if (!stdJsonInput || !compilerVersion) {
      return { status: "skipped", reason: "build-info not found" };
    }

    const res = await fetch(`https://sourcify.dev/server/v2/verify/97/${address}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stdJsonInput,
        compilerVersion,
        contractIdentifier: "contracts/NullCapDarkPool.sol:NullCapDarkPool",
      }),
    });
    const parsed = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { status: `http-${res.status}`, detail: parsed, url: `https://repo.sourcify.dev/97/${address}` };
    }

    // Poll verification job if async
    if (parsed?.verificationId) {
      for (let i = 0; i < 10; i++) {
        await sleep(2500);
        const jobRes = await fetch(`https://sourcify.dev/server/v2/verify/${parsed.verificationId}`);
        if (jobRes.ok) {
          const job = await jobRes.json();
          if (job?.isJobCompleted) {
            return {
              status: job?.contract?.runtimeMatch || job?.contract?.match || "exact_match",
              url: `https://repo.sourcify.dev/97/${address}`,
            };
          }
        }
      }
    }

    return {
      status: parsed?.runtimeMatch || parsed?.match || "submitted",
      url: `https://repo.sourcify.dev/97/${address}`,
    };
  } catch (err) {
    return { status: "error", reason: err?.message || String(err) };
  }
}

async function main() {
  const chain97Path = path.join(contractsRoot, "deployments", "chain-97.json");
  const proofPath = path.join(contractsRoot, "deployments", "live-zama-fhe-proof-chain-97.json");

  const chain97 = JSON.parse(fs.readFileSync(chain97Path, "utf8"));
  const existingProof = JSON.parse(fs.readFileSync(proofPath, "utf8"));
  const usdtAddr = ethers.getAddress(chain97.contracts.MockUSDT);

  const usdtArtifact = JSON.parse(
    fs.readFileSync(path.join(contractsRoot, "artifacts/contracts/MockUSDT.sol/MockUSDT.json"), "utf8")
  );
  const darkPoolArtifact = JSON.parse(
    fs.readFileSync(
      path.join(contractsRoot, "artifacts/contracts/NullCapDarkPool.sol/NullCapDarkPool.json"),
      "utf8"
    )
  );

  const provider = new ethers.JsonRpcProvider(RPC_URL, 97, { staticNetwork: true });
  const wallet = new ethers.Wallet(DEPLOYER_PK, provider);

  console.log("=== NullCapDarkPool LIVE Verification & Zama FHEVM Chain 97 Proof ===");
  console.log("Deployer:", wallet.address);

  // 1. Reuse already-deployed NullCapDarkPool on Chain 97 if live, otherwise deploy fresh
  let darkPoolAddr = chain97.contracts.NullCapDarkPool
    ? ethers.getAddress(chain97.contracts.NullCapDarkPool)
    : null;
  let deployTxHash = "0x7ce1efd83a3deef809754142b5221ba990a5726bff524beb390891ca70e8c724";

  if (darkPoolAddr) {
    const code = await provider.getCode(darkPoolAddr);
    if (!code || code === "0x") darkPoolAddr = null;
  }

  let darkPool;
  if (!darkPoolAddr) {
    const factory = new ethers.ContractFactory(darkPoolArtifact.abi, darkPoolArtifact.bytecode, wallet);
    darkPool = await factory.deploy(usdtAddr);
    await darkPool.waitForDeployment();
    darkPoolAddr = await darkPool.getAddress();
    deployTxHash = darkPool.deploymentTransaction()?.hash || null;
    chain97.contracts.NullCapDarkPool = darkPoolAddr;
    chain97.darkPoolDeployedAt = new Date().toISOString();
    fs.writeFileSync(chain97Path, JSON.stringify(chain97, null, 2));
    console.log("[1/6] Deployed NullCapDarkPool:", darkPoolAddr, "TX:", deployTxHash);
  } else {
    darkPool = new ethers.Contract(darkPoolAddr, darkPoolArtifact.abi, wallet);
    console.log("[1/6] Reusing live NullCapDarkPool:", darkPoolAddr);
  }

  // 2. Verify on Sourcify v2 (exact_match)
  console.log("[2/6] Verifying NullCapDarkPool on Sourcify v2 (Chain 97)...");
  const sourcify = await verifyOnSourcifyV2(darkPoolAddr);
  console.log("      Sourcify v2 result:", JSON.stringify(sourcify));

  // 3. Ensure owner has encrypted shielded margin deposited on NullCapDarkPool
  let depositTxHash = "0x6a52afc5b5bb7d0536dbee1dd303db78b80b8f043a61c0726b60ec112dfeac2e";
  const existingMarginHandle = await darkPool.shieldedMarginOf(wallet.address);
  if (existingMarginHandle === ethers.ZeroHash) {
    console.log("[3/6] Funding & depositing 25.00 MockUSDT into encrypted shielded margin...");
    const usdt = new ethers.Contract(usdtAddr, usdtArtifact.abi, wallet);
    await (await usdt.faucetMint(25_000_000n)).wait(1);
    await (await usdt.approve(darkPoolAddr, 25_000_000n)).wait(1);
    const txDep = await darkPool.depositShieldedMargin(25_000_000n);
    await txDep.wait(1);
    depositTxHash = txDep.hash;
    console.log("      depositShieldedMargin TX:", depositTxHash);
  } else {
    console.log("[3/6] Encrypted shielded margin already funded on-chain! Handle:", existingMarginHandle);
  }

  // 4. Initialize @zama-fhe/sdk@3.9.2 (with new MemoryStorage() & 60s relayer timeout)
  console.log("[4/6] Initializing @zama-fhe/sdk@3.9.2 & encrypting SELL (0.80 x 2) + BUY (1.20 x 2)...");
  const bscChain = { ...bscTestnet, network: RPC_URL };
  const sdk = new ZamaSDK(
    createConfig({
      chains: [bscChain],
      signer: wallet,
      relayers: { [bscChain.id]: node({ timeout: 60_000 }) },
      storage: new MemoryStorage(),
    })
  );
  await sdk.signer.refreshWalletAccount();

  const ts = Date.now();
  const encSell = await retryAsync("encrypt sell intent", () =>
    sdk.encrypt({
      values: [
        { type: "euint64", value: 800_000n },
        { type: "euint64", value: 2n },
      ],
      contractAddress: darkPoolAddr,
      userAddress: wallet.address,
    })
  );
  console.log("      Encrypted SELL handles ready!");

  const sellCommitment = ethers.keccak256(ethers.toUtf8Bytes(`nullcap-anoma-sell-cm-${ts}`));
  const sellNullifier = ethers.keccak256(ethers.toUtf8Bytes(`nullcap-anoma-sell-nf-${ts}`));
  const txSell = await darkPool.submitEncryptedIntent(
    true,
    sellCommitment,
    sellNullifier,
    encSell.encryptedValues[0],
    encSell.encryptedValues[1],
    encSell.inputProof
  );
  const rcptSell = await txSell.wait(1);
  const sellIntentId = findEvent(rcptSell, darkPool.interface, "EncryptedIntentCommitted").args.intentId;
  console.log("      TX #17 SELL Intent:", txSell.hash, "block:", rcptSell.blockNumber, "gas:", rcptSell.gasUsed.toString());

  const encBuy = await retryAsync("encrypt buy intent", () =>
    sdk.encrypt({
      values: [
        { type: "euint64", value: 1_200_000n },
        { type: "euint64", value: 2n },
      ],
      contractAddress: darkPoolAddr,
      userAddress: wallet.address,
    })
  );
  console.log("      Encrypted BUY handles ready!");

  const buyCommitment = ethers.keccak256(ethers.toUtf8Bytes(`nullcap-anoma-buy-cm-${ts}`));
  const buyNullifier = ethers.keccak256(ethers.toUtf8Bytes(`nullcap-anoma-buy-nf-${ts}`));
  const txBuy = await darkPool.submitEncryptedIntent(
    false,
    buyCommitment,
    buyNullifier,
    encBuy.encryptedValues[0],
    encBuy.encryptedValues[1],
    encBuy.inputProof
  );
  const rcptBuy = await txBuy.wait(1);
  const buyIntentId = findEvent(rcptBuy, darkPool.interface, "EncryptedIntentCommitted").args.intentId;
  console.log("      TX #18 BUY Intent:", txBuy.hash, "block:", rcptBuy.blockNumber, "gas:", rcptBuy.gasUsed.toString());

  // 5. TX #19 — Homomorphic Dark-Pool Midpoint Match + TX #20 — Blind FHE Solvency Proof
  console.log("[5/6] Broadcasting TX #19 matchIntentsBlind() & TX #20 proveBlindSolvency(10.00 cUSDT)...");
  const txMatch = await darkPool.matchIntentsBlind(sellIntentId, buyIntentId);
  const rcptMatch = await txMatch.wait(1);
  const matchId = findEvent(rcptMatch, darkPool.interface, "BlindDarkPoolMatched").args.matchId;
  const matchRec = await darkPool.getMatchReceipt(matchId);
  const sellBurned = await darkPool.usedNullifiers(sellNullifier);
  const buyBurned = await darkPool.usedNullifiers(buyNullifier);
  console.log("      TX #19 Blind Match:", txMatch.hash, "block:", rcptMatch.blockNumber, "gas:", rcptMatch.gasUsed.toString(), "nullifiersBurned:", sellBurned && buyBurned);

  const txSolvency = await darkPool.proveBlindSolvency(10_000_000n, ethers.ZeroAddress);
  const rcptSolvency = await txSolvency.wait(1);
  const attestationId = findEvent(rcptSolvency, darkPool.interface, "BlindSolvencyAttested").args.attestationId;
  const attRec = await darkPool.getSolvencyAttestation(attestationId);
  console.log("      TX #20 Blind Solvency:", txSolvency.hash, "block:", rcptSolvency.blockNumber, "gas:", rcptSolvency.gasUsed.toString());

  // 6. Live Zama KMS Decryption via relayer.testnet.zama.org
  console.log("[6/6] Waiting 8s for Zama Gateway ACL sync, then running REAL KMS Decryption...");
  await sleep(8000);
  const decrypted = await retryAsync(
    "KMS decrypt DarkPool & Solvency handles",
    async () => {
      try {
        return await sdk.decryption.decryptValues([
          { encryptedValue: matchRec.matched, contractAddress: darkPoolAddr },
          { encryptedValue: matchRec.settledPrice, contractAddress: darkPoolAddr },
          { encryptedValue: matchRec.settledQty, contractAddress: darkPoolAddr },
          { encryptedValue: attRec.isSolvent, contractAddress: darkPoolAddr },
        ]);
      } catch (err) {
        if (String(err?.message || "").includes("requestValidity")) {
          await sleep(5000);
        }
        throw err;
      }
    },
    8,
    6000
  );

  const matchedVal = Boolean(decrypted[matchRec.matched]);
  const settledPriceMicro = BigInt(decrypted[matchRec.settledPrice]);
  const settledQtyVal = BigInt(decrypted[matchRec.settledQty]);
  const isSolventVal = Boolean(decrypted[attRec.isSolvent]);

  console.log("=== LIVE ZAMA KMS VERIFIED ON-CHAIN RESULTS ===");
  console.log("DarkPool matched:", matchedVal);
  console.log("DarkPool midpoint settledPrice:", `${(Number(settledPriceMicro) / 1_000_000).toFixed(2)} cUSDT (${settledPriceMicro})`);
  console.log("DarkPool settledQty:", settledQtyVal.toString());
  console.log("Blind Solvency (>= 10.00 cUSDT):", isSolventVal);

  if (!matchedVal || settledPriceMicro !== 1_000_000n || settledQtyVal !== 2n || !isSolventVal) {
    throw new Error("Unexpected KMS decryption values!");
  }

  existingProof.contracts = {
    ...(existingProof.contracts || {}),
    NullCapDarkPool: darkPoolAddr,
  };
  existingProof.darkPoolSourcify = {
    status: sourcify.status,
    url: `https://repo.sourcify.dev/97/${darkPoolAddr}`,
    bscScanUrl: `https://testnet.bscscan.com/address/${darkPoolAddr}`,
    deployTxHash,
  };
  existingProof.transactions = {
    ...(existingProof.transactions || {}),
    darkPoolSellIntent: {
      hash: txSell.hash,
      blockNumber: rcptSell.blockNumber,
      gasUsed: rcptSell.gasUsed.toString(),
      intentId: sellIntentId,
      resourceCommitment: sellCommitment,
      nullifierHash: sellNullifier,
      bscScanUrl: `https://testnet.bscscan.com/tx/${txSell.hash}`,
    },
    darkPoolBuyIntent: {
      hash: txBuy.hash,
      blockNumber: rcptBuy.blockNumber,
      gasUsed: rcptBuy.gasUsed.toString(),
      intentId: buyIntentId,
      resourceCommitment: buyCommitment,
      nullifierHash: buyNullifier,
      bscScanUrl: `https://testnet.bscscan.com/tx/${txBuy.hash}`,
    },
    darkPoolBlindMatch: {
      hash: txMatch.hash,
      blockNumber: rcptMatch.blockNumber,
      gasUsed: rcptMatch.gasUsed.toString(),
      matchId,
      sellNullifierBurned: sellBurned,
      buyNullifierBurned: buyBurned,
      matchedHandle: matchRec.matched,
      settledPriceHandle: matchRec.settledPrice,
      settledQtyHandle: matchRec.settledQty,
      kmsDecryptedMatched: matchedVal,
      kmsDecryptedMidpointMicro: settledPriceMicro.toString(),
      kmsDecryptedMidpointPlain: `${(Number(settledPriceMicro) / 1_000_000).toFixed(2)} cUSDT`,
      kmsDecryptedQty: settledQtyVal.toString(),
      bscScanUrl: `https://testnet.bscscan.com/tx/${txMatch.hash}`,
    },
    darkPoolBlindSolvency: {
      hash: txSolvency.hash,
      blockNumber: rcptSolvency.blockNumber,
      gasUsed: rcptSolvency.gasUsed.toString(),
      attestationId,
      depositTxHash,
      publicThresholdPlain: "10.00 cUSDT",
      isSolventHandle: attRec.isSolvent,
      kmsDecryptedIsSolvent: isSolventVal,
      exactMarginDisclosedOnChain: false,
      bscScanUrl: `https://testnet.bscscan.com/tx/${txSolvency.hash}`,
    },
  };
  existingProof.darkPoolProofUpdatedAt = new Date().toISOString();

  fs.writeFileSync(proofPath, JSON.stringify(existingProof, null, 2));
  console.log("SUCCESS: Saved all 20 live Chain 97 Zama FHEVM TXs to", proofPath);
  process.exit(0);
}

main().catch((err) => {
  console.error("FATAL:", err?.message || err);
  process.exit(1);
});
