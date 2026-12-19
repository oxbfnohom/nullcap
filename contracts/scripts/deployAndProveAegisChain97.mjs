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
      .map((f) => ({ name: f, mtime: fs.statSync(path.join(buildInfoDir, f)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);

    let stdJsonInput = null;
    let compilerVersion = null;
    for (const file of files) {
      const bi = JSON.parse(fs.readFileSync(path.join(buildInfoDir, file.name), "utf8"));
      if (bi?.output?.contracts?.["contracts/NullCapAegis.sol"]?.NullCapAegis) {
        stdJsonInput = bi.input;
        compilerVersion = bi.solcLongVersion || bi.solcVersion;
        break;
      }
    }
    if (!stdJsonInput || !compilerVersion) return { status: "skipped" };

    const res = await fetch(`https://sourcify.dev/server/v2/verify/97/${address}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        stdJsonInput,
        compilerVersion,
        contractIdentifier: "contracts/NullCapAegis.sol:NullCapAegis",
      }),
    });
    const parsed = await res.json().catch(() => ({}));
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
  const aegisArtifact = JSON.parse(
    fs.readFileSync(
      path.join(contractsRoot, "artifacts/contracts/NullCapAegis.sol/NullCapAegis.json"),
      "utf8"
    )
  );

  const provider = new ethers.JsonRpcProvider(RPC_URL, 97, { staticNetwork: true });
  const wallet = new ethers.Wallet(DEPLOYER_PK, provider);
  const workerWallet = ethers.Wallet.createRandom();

  console.log("=== NullCapAegis LIVE Deployment & 3-Module Zama FHEVM Chain 97 Proof ===");
  console.log("Deployer / Owner:", wallet.address);

  let aegisAddr = chain97.contracts.NullCapAegis
    ? ethers.getAddress(chain97.contracts.NullCapAegis)
    : null;
  let deployTxHash = null;

  if (aegisAddr) {
    const code = await provider.getCode(aegisAddr);
    if (!code || code === "0x") aegisAddr = null;
  }

  let aegis;
  if (!aegisAddr) {
    const factory = new ethers.ContractFactory(aegisArtifact.abi, aegisArtifact.bytecode, wallet);
    aegis = await factory.deploy();
    await aegis.waitForDeployment();
    aegisAddr = await aegis.getAddress();
    deployTxHash = aegis.deploymentTransaction()?.hash || null;
    chain97.contracts.NullCapAegis = aegisAddr;
    chain97.aegisDeployedAt = new Date().toISOString();
    fs.writeFileSync(chain97Path, JSON.stringify(chain97, null, 2));
    console.log("[1/6] Deployed NullCapAegis:", aegisAddr, "TX:", deployTxHash);
  } else {
    aegis = new ethers.Contract(aegisAddr, aegisArtifact.abi, wallet);
    console.log("[1/6] Reusing live NullCapAegis:", aegisAddr);
  }

  console.log("[2/6] Verifying NullCapAegis on Sourcify v2 (Chain 97)...");
  const sourcify = await verifyOnSourcifyV2(aegisAddr);
  console.log("      Sourcify v2:", JSON.stringify(sourcify));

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

  // =========================================================================
  // MODULE 1: ENCRYPTED FHE HONEYPOT TRIPWIRE & SILENT QUARANTINE
  // =========================================================================
  console.log("[3/6] Module 1 — FHE Honeypot Tripwire ($2 normal, $10 trap -> $1 OK -> $50 TRIPS -> $0.50 JAILED)...");
  const agentAddr = wallet.address; // Owner executes guarded agent spend for self-contained live proof
  const encArm = await retryAsync("encrypt tripwire arm", () =>
    sdk.encrypt({
      values: [
        { type: "euint64", value: 2_000_000n },  // normalLimit = 2.00 cUSDT
        { type: "euint64", value: 10_000_000n }, // tripwireThreshold = 10.00 cUSDT
      ],
      contractAddress: aegisAddr,
      userAddress: wallet.address,
    })
  );
  const txArm = await aegis.armTripwirePolicy(
    agentAddr,
    encArm.encryptedValues[0],
    encArm.encryptedValues[1],
    encArm.inputProof
  );
  await txArm.wait(1);

  const encSpend1 = await retryAsync("encrypt spend $1", () =>
    sdk.encrypt({
      values: [{ type: "euint64", value: 1_000_000n }],
      contractAddress: aegisAddr,
      userAddress: wallet.address,
    })
  );
  const txSpend1 = await aegis.executeGuardedSpend(agentAddr, encSpend1.encryptedValues[0], encSpend1.inputProof);
  const rcpt1 = await txSpend1.wait(1);
  const spendId1 = findEvent(rcpt1, aegis.interface, "GuardedSpendProcessed").args.spendId;
  console.log("      TX #21 Normal Spend ($1.00):", txSpend1.hash, "gas:", rcpt1.gasUsed.toString());

  const encSpend2 = await retryAsync("encrypt spend $50 hijack", () =>
    sdk.encrypt({
      values: [{ type: "euint64", value: 50_000_000n }],
      contractAddress: aegisAddr,
      userAddress: wallet.address,
    })
  );
  const txSpend2 = await aegis.executeGuardedSpend(agentAddr, encSpend2.encryptedValues[0], encSpend2.inputProof);
  const rcpt2 = await txSpend2.wait(1);
  const spendId2 = findEvent(rcpt2, aegis.interface, "GuardedSpendProcessed").args.spendId;
  console.log("      TX #22 Trap Hit ($50.00 -> Silent Quarantine):", txSpend2.hash, "gas:", rcpt2.gasUsed.toString());

  const encSpend3 = await retryAsync("encrypt spend $0.50 post-jail", () =>
    sdk.encrypt({
      values: [{ type: "euint64", value: 500_000n }],
      contractAddress: aegisAddr,
      userAddress: wallet.address,
    })
  );
  const txSpend3 = await aegis.executeGuardedSpend(agentAddr, encSpend3.encryptedValues[0], encSpend3.inputProof);
  const rcpt3 = await txSpend3.wait(1);
  const spendId3 = findEvent(rcpt3, aegis.interface, "GuardedSpendProcessed").args.spendId;
  console.log("      TX #23 Post-Trap Spend ($0.50 -> Silently Jailed $0):", txSpend3.hash, "gas:", rcpt3.gasUsed.toString());

  const s1 = await aegis.getSpendReceipt(spendId1);
  const s2 = await aegis.getSpendReceipt(spendId2);
  const s3 = await aegis.getSpendReceipt(spendId3);

  // =========================================================================
  // MODULE 2: BLIND PERFORMANCE-BASED AI ESCROW (A2A SLA x ANOMAPAY)
  // =========================================================================
  console.log("[4/6] Module 2 — Blind Performance AI Escrow (High>=85:$5, Mid>=60:$2 -> Score 74 => $2/$3 refund)...");
  const anomaPayHash = ethers.keccak256(ethers.toUtf8Bytes(`nullcap-anoma-payaddress-${Date.now()}`));
  const encEscrowCreate = await retryAsync("encrypt blind escrow", () =>
    sdk.encrypt({
      values: [
        { type: "euint64", value: 85n },
        { type: "euint64", value: 60n },
        { type: "euint64", value: 5_000_000n },
        { type: "euint64", value: 2_000_000n },
      ],
      contractAddress: aegisAddr,
      userAddress: wallet.address,
    })
  );
  const txEscrowCreate = await aegis.createBlindEscrow(
    workerWallet.address,
    anomaPayHash,
    encEscrowCreate.encryptedValues[0],
    encEscrowCreate.encryptedValues[1],
    encEscrowCreate.encryptedValues[2],
    encEscrowCreate.encryptedValues[3],
    encEscrowCreate.inputProof
  );
  const rcptEscrowC = await txEscrowCreate.wait(1);
  const escrowId = findEvent(rcptEscrowC, aegis.interface, "BlindEscrowCreated").args.escrowId;

  const encScore = await retryAsync("encrypt score 74", () =>
    sdk.encrypt({
      values: [{ type: "euint64", value: 74n }],
      contractAddress: aegisAddr,
      userAddress: wallet.address,
    })
  );
  const txEscrowSettle = await aegis.evaluateAndSettleEscrow(escrowId, encScore.encryptedValues[0], encScore.inputProof);
  const rcptEscrowS = await txEscrowSettle.wait(1);
  const escrowRec = await aegis.getBlindEscrow(escrowId);
  console.log("      TX #24 Blind A2A Escrow Settled (Score 74):", txEscrowSettle.hash, "gas:", rcptEscrowS.gasUsed.toString());

  // =========================================================================
  // MODULE 3: CONFIDENTIAL MULTI-AGENT SYNDICATE POOL
  // =========================================================================
  console.log("[5/6] Module 3 — Confidential Multi-Agent Syndicate Pool (Target $9 -> $4 + $6 = $10 -> MET)...");
  const encTarget = await retryAsync("encrypt syndicate target $9", () =>
    sdk.encrypt({
      values: [{ type: "euint64", value: 9_000_000n }],
      contractAddress: aegisAddr,
      userAddress: wallet.address,
    })
  );
  const txPoolC = await aegis.createSyndicatePool(
    "BNB Alpha Whale Syndicate",
    encTarget.encryptedValues[0],
    encTarget.inputProof
  );
  const rcptPoolC = await txPoolC.wait(1);
  const poolId = findEvent(rcptPoolC, aegis.interface, "SyndicatePoolCreated").args.poolId;

  const encShare1 = await retryAsync("encrypt share $4", () =>
    sdk.encrypt({
      values: [{ type: "euint64", value: 4_000_000n }],
      contractAddress: aegisAddr,
      userAddress: wallet.address,
    })
  );
  await (
    await aegis.contributeSyndicateBlind(
      poolId,
      ethers.id(`anoma-syn-1-${Date.now()}`),
      encShare1.encryptedValues[0],
      encShare1.inputProof
    )
  ).wait(1);

  const encShare2 = await retryAsync("encrypt share $6", () =>
    sdk.encrypt({
      values: [{ type: "euint64", value: 6_000_000n }],
      contractAddress: aegisAddr,
      userAddress: wallet.address,
    })
  );
  await (
    await aegis.contributeSyndicateBlind(
      poolId,
      ethers.id(`anoma-syn-2-${Date.now()}`),
      encShare2.encryptedValues[0],
      encShare2.inputProof
    )
  ).wait(1);

  const txPoolFin = await aegis.finalizeSyndicateBlind(poolId);
  const rcptPoolFin = await txPoolFin.wait(1);
  const poolRec = await aegis.getSyndicatePool(poolId);
  console.log("      TX #25 Syndicate Finalized:", txPoolFin.hash, "gas:", rcptPoolFin.gasUsed.toString());

  // =========================================================================
  // LIVE ZAMA KMS DECRYPTION FOR ALL 3 MODULES
  // =========================================================================
  console.log("[6/6] Waiting 8s for Zama Gateway ACL sync, then running REAL KMS Decryption...");
  await sleep(8000);
  const decrypted = await retryAsync(
    "KMS decrypt NullCapAegis handles",
    async () => {
      try {
        return await sdk.decryption.decryptValues([
          { encryptedValue: s1.settledAmount, contractAddress: aegisAddr },
          { encryptedValue: s2.settledAmount, contractAddress: aegisAddr },
          { encryptedValue: s2.quarantinedAfter, contractAddress: aegisAddr },
          { encryptedValue: s3.settledAmount, contractAddress: aegisAddr },
          { encryptedValue: s3.quarantinedAfter, contractAddress: aegisAddr },
          { encryptedValue: escrowRec.settledPayout, contractAddress: aegisAddr },
          { encryptedValue: escrowRec.clientRefund, contractAddress: aegisAddr },
          { encryptedValue: poolRec.totalRaised, contractAddress: aegisAddr },
          { encryptedValue: poolRec.targetMet, contractAddress: aegisAddr },
        ]);
      } catch (err) {
        if (String(err?.message || "").includes("requestValidity")) await sleep(5000);
        throw err;
      }
    },
    8,
    6000
  );

  const v1 = BigInt(decrypted[s1.settledAmount]);
  const v2 = BigInt(decrypted[s2.settledAmount]);
  const q2 = Boolean(decrypted[s2.quarantinedAfter]);
  const v3 = BigInt(decrypted[s3.settledAmount]);
  const q3 = Boolean(decrypted[s3.quarantinedAfter]);
  const escPay = BigInt(decrypted[escrowRec.settledPayout]);
  const escRef = BigInt(decrypted[escrowRec.clientRefund]);
  const synTot = BigInt(decrypted[poolRec.totalRaised]);
  const synMet = Boolean(decrypted[poolRec.targetMet]);

  console.log("=== LIVE ZAMA KMS VERIFIED NULLCAPAEGIS RESULTS ===");
  console.log(`Tripwire Spend #1 ($1.00 normal): ${Number(v1) / 1e6} cUSDT`);
  console.log(`Tripwire Spend #2 ($50.00 trap):  ${Number(v2) / 1e6} cUSDT | quarantined=${q2}`);
  console.log(`Tripwire Spend #3 ($0.50 jailed): ${Number(v3) / 1e6} cUSDT | quarantined=${q3}`);
  console.log(`Blind A2A Escrow (score 74):      payout=${Number(escPay) / 1e6} cUSDT | refund=${Number(escRef) / 1e6} cUSDT`);
  console.log(`Confidential Syndicate ($4+$6):   totalRaised=${Number(synTot) / 1e6} cUSDT | targetMet=${synMet}`);

  if (
    v1 !== 1_000_000n ||
    v2 !== 0n ||
    !q2 ||
    v3 !== 0n ||
    !q3 ||
    escPay !== 2_000_000n ||
    escRef !== 3_000_000n ||
    synTot !== 10_000_000n ||
    !synMet
  ) {
    throw new Error("KMS verification mismatch on NullCapAegis!");
  }

  existingProof.contracts = {
    ...(existingProof.contracts || {}),
    NullCapAegis: aegisAddr,
  };
  existingProof.aegisSourcify = {
    status: sourcify.status,
    url: `https://repo.sourcify.dev/97/${aegisAddr}`,
    bscScanUrl: `https://testnet.bscscan.com/address/${aegisAddr}`,
    deployTxHash,
  };
  existingProof.transactions = {
    ...(existingProof.transactions || {}),
    aegisTripwireNormalSpend: {
      hash: txSpend1.hash,
      blockNumber: rcpt1.blockNumber,
      gasUsed: rcpt1.gasUsed.toString(),
      kmsDecryptedSettledPlain: "1.00 cUSDT",
      kmsDecryptedQuarantined: false,
      bscScanUrl: `https://testnet.bscscan.com/tx/${txSpend1.hash}`,
    },
    aegisTripwireTrapTriggered: {
      hash: txSpend2.hash,
      blockNumber: rcpt2.blockNumber,
      gasUsed: rcpt2.gasUsed.toString(),
      kmsDecryptedSettledPlain: "0.00 cUSDT",
      kmsDecryptedQuarantined: q2,
      bscScanUrl: `https://testnet.bscscan.com/tx/${txSpend2.hash}`,
    },
    aegisTripwireSilentJail: {
      hash: txSpend3.hash,
      blockNumber: rcpt3.blockNumber,
      gasUsed: rcpt3.gasUsed.toString(),
      attemptedPlain: "0.50 cUSDT (Normally Legal)",
      kmsDecryptedSettledPlain: "0.00 cUSDT (SILENTLY JAILED!)",
      kmsDecryptedQuarantined: q3,
      bscScanUrl: `https://testnet.bscscan.com/tx/${txSpend3.hash}`,
    },
    aegisBlindEscrowSettled: {
      hash: txEscrowSettle.hash,
      blockNumber: rcptEscrowS.blockNumber,
      gasUsed: rcptEscrowS.gasUsed.toString(),
      escrowId,
      anomaPayHash,
      kmsDecryptedPayoutPlain: "2.00 cUSDT",
      kmsDecryptedRefundPlain: "3.00 cUSDT",
      tierEvaluated: "MID_TIER (score 74 >= 60, < 85)",
      bscScanUrl: `https://testnet.bscscan.com/tx/${txEscrowSettle.hash}`,
    },
    aegisSyndicateFinalized: {
      hash: txPoolFin.hash,
      blockNumber: rcptPoolFin.blockNumber,
      gasUsed: rcptPoolFin.gasUsed.toString(),
      poolId,
      contributorCount: 2,
      kmsDecryptedTotalRaisedPlain: "10.00 cUSDT",
      kmsDecryptedTargetMet: synMet,
      bscScanUrl: `https://testnet.bscscan.com/tx/${txPoolFin.hash}`,
    },
  };
  existingProof.aegisProofUpdatedAt = new Date().toISOString();

  fs.writeFileSync(proofPath, JSON.stringify(existingProof, null, 2));
  console.log("SUCCESS: Saved all 25 live Chain 97 Zama FHEVM TXs to", proofPath);
  process.exit(0);
}

main().catch((err) => {
  console.error("FATAL:", err?.message || err);
  process.exit(1);
});
