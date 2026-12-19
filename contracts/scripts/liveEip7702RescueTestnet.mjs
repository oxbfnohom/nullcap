import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import {
  createPublicClient,
  createWalletClient,
  formatEther,
  http,
  parseEther,
  zeroAddress,
} from "viem";
import { bscTestnet } from "viem/chains";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const contractsRoot = path.resolve(__dirname, "..");

dotenv.config({ path: path.join(contractsRoot, ".env") });

const RPC_URL = process.env.BSC_TESTNET_RPC || "https://bsc-testnet-rpc.publicnode.com";
let rawPk = (process.env.DEPLOYER_PRIVATE_KEY || "").trim().replace(/^["']|["']$/g, "");
if (!rawPk) throw new Error("Missing DEPLOYER_PRIVATE_KEY in contracts/.env");
if (!rawPk.startsWith("0x")) rawPk = `0x${rawPk}`;

async function waitCode(publicClient, address, expectCleared, maxAttempts = 8) {
  for (let i = 0; i < maxAttempts; i++) {
    const code = (await publicClient.getCode({ address })) || "0x";
    if (expectCleared ? code === "0x" : code.toLowerCase().startsWith("0xef0100")) {
      return code;
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  return (await publicClient.getCode({ address })) || "0x";
}

async function main() {
  const artifact = JSON.parse(
    fs.readFileSync(
      path.join(contractsRoot, "artifacts/contracts/test/Malicious7702Forwarder.sol/Malicious7702Forwarder.json"),
      "utf8"
    )
  );

  const sponsorAccount = privateKeyToAccount(rawPk);
  const victimAccount = privateKeyToAccount(generatePrivateKey());

  const publicClient = createPublicClient({
    chain: bscTestnet,
    transport: http(RPC_URL),
  });
  const sponsorClient = createWalletClient({
    account: sponsorAccount,
    chain: bscTestnet,
    transport: http(RPC_URL),
  });
  const victimClient = createWalletClient({
    account: victimAccount,
    chain: bscTestnet,
    transport: http(RPC_URL),
  });

  console.log("=== NullCap LIVE Type-4 (0x04) EIP-7702 Sweeper & 0-Gas Rescue Proof (BSC Testnet 97) ===");
  console.log("Sponsor Relayer / Test Attacker:", sponsorAccount.address);
  console.log("Fresh Victim EOA (0.0000 tBNB):", victimAccount.address);

  const victimBalInit = await publicClient.getBalance({ address: victimAccount.address });
  if (victimBalInit !== 0n) throw new Error("Expected fresh victim with 0 tBNB");

  // 1. Deploy Malicious7702Forwarder live on BSC Testnet
  const deployHash = await sponsorClient.deployContract({
    abi: artifact.abi,
    bytecode: artifact.bytecode,
    args: [sponsorAccount.address],
  });
  const deployRcpt = await publicClient.waitForTransactionReceipt({ hash: deployHash });
  const forwarderAddr = deployRcpt.contractAddress;
  if (!forwarderAddr) throw new Error("Failed to deploy Malicious7702Forwarder");
  console.log("[1/5] Deployed Malicious7702Forwarder:", forwarderAddr, "| TX:", deployHash);

  // 2. Infect Victim EOA with REAL Type-4 (0x04) EIP-7702 Delegation (0xef0100<forwarder>)
  const infectAuth = await victimClient.signAuthorization({
    contractAddress: forwarderAddr,
    nonce: 0,
  });
  const infectHash = await sponsorClient.sendTransaction({
    to: sponsorAccount.address,
    value: 0n,
    authorizationList: [infectAuth],
    gas: 100_000n,
  });
  await publicClient.waitForTransactionReceipt({ hash: infectHash, confirmations: 2 });

  const infectedCode = await waitCode(publicClient, victimAccount.address, false);
  const expectedPrefix = `0xef0100${forwarderAddr.slice(2).toLowerCase()}`;
  console.log("[2/5] Type-4 Infect TX:", infectHash);
  console.log("      Live eth_getCode(victim):", infectedCode);
  if (infectedCode.toLowerCase() !== expectedPrefix) {
    throw new Error(`Expected EIP-7702 code ${expectedPrefix}, got ${infectedCode}`);
  }

  // 3. Send 0.001 tBNB to Infected Victim -> PROVE forwarder auto-sweeps it in the SAME tx!
  const sweepTestHash = await sponsorClient.sendTransaction({
    to: victimAccount.address,
    value: parseEther("0.001"),
    gas: 120_000n,
  });
  await publicClient.waitForTransactionReceipt({ hash: sweepTestHash, confirmations: 2 });

  const victimBalAfterTrap = await publicClient.getBalance({ address: victimAccount.address });
  console.log("[3/5] Sent 0.001 tBNB to infected victim -> TX:", sweepTestHash);
  console.log("      Victim balance right after receiving 0.001 tBNB:", formatEther(victimBalAfterTrap), "tBNB (AUTO-SWEPT!)");
  if (victimBalAfterTrap !== 0n) {
    throw new Error(`Expected forwarder to sweep 0.001 tBNB to 0, got ${victimBalAfterTrap}`);
  }

  // 4. REAL SPONSORED TYPE-4 RESCUE (0 gas sent to victim! Sponsor pays gas!)
  const victimNonceNow = await publicClient.getTransactionCount({ address: victimAccount.address });
  const clearAuth = await victimClient.signAuthorization({
    contractAddress: zeroAddress,
    nonce: victimNonceNow,
  });
  const rescueHash = await sponsorClient.sendTransaction({
    to: sponsorAccount.address,
    value: 0n,
    authorizationList: [clearAuth],
    gas: 100_000n,
  });
  await publicClient.waitForTransactionReceipt({ hash: rescueHash, confirmations: 2 });

  const clearedCode = await waitCode(publicClient, victimAccount.address, true);
  const victimBalAfterRescue = await publicClient.getBalance({ address: victimAccount.address });
  console.log("[4/5] NullCap Sponsored Type-4 Clear TX (0 gas on victim):", rescueHash);
  console.log("      Live eth_getCode(victim) AFTER rescue:", clearedCode);
  if (clearedCode !== "0x") {
    throw new Error(`Expected cleared bytecode 0x, got ${clearedCode}`);
  }
  if (victimBalAfterRescue !== 0n) {
    throw new Error("Victim should have needed 0 tBNB during sponsored rescue");
  }

  // 5. Send 0.001 tBNB to RESCUED Victim -> PROVE victim keeps full 0.001 tBNB safely!
  const safeDepositHash = await sponsorClient.sendTransaction({
    to: victimAccount.address,
    value: parseEther("0.001"),
    gas: 25_000n,
  });
  await publicClient.waitForTransactionReceipt({ hash: safeDepositHash, confirmations: 2 });

  const victimBalFinal = await publicClient.getBalance({ address: victimAccount.address });
  console.log("[5/5] Sent 0.001 tBNB to CLEANED victim -> TX:", safeDepositHash);
  console.log("      Victim final balance:", formatEther(victimBalFinal), "tBNB (100% SAFE!)");
  if (victimBalFinal !== parseEther("0.001")) {
    throw new Error(`Expected 0.001 tBNB retained after rescue, got ${victimBalFinal}`);
  }

  const sponsorRemainingTbnb = formatEther(
    await publicClient.getBalance({ address: sponsorAccount.address })
  );

  const txUrl = (h) => `https://testnet.bscscan.com/tx/${h}`;
  const addrUrl = (a) => `https://testnet.bscscan.com/address/${a}`;

  const proof = {
    network: "bscTestnet",
    chainId: 97,
    hardfork: "Pascal (EIP-7702 Type-4 Native)",
    executedAt: new Date().toISOString(),
    sponsorRelayerAddress: sponsorAccount.address,
    sponsorRemainingTbnb,
    freshVictimAddress: victimAccount.address,
    victimBscScanUrl: addrUrl(victimAccount.address),
    forwarderContract: {
      address: forwarderAddr,
      bscScanUrl: addrUrl(forwarderAddr),
    },
    bytecodeBeforeRescue: infectedCode,
    bytecodeAfterRescue: clearedCode,
    victimBalanceAfterTrapTbnb: formatEther(victimBalAfterTrap),
    victimBalanceDuringRescueTbnb: formatEther(victimBalAfterRescue),
    victimBalanceAfterSafeDepositTbnb: formatEther(victimBalFinal),
    transactions: {
      deployForwarder: { hash: deployHash, bscScanUrl: txUrl(deployHash) },
      type4Infect7702: { hash: infectHash, bscScanUrl: txUrl(infectHash) },
      trapAutoSweep0001Tbnb: { hash: sweepTestHash, bscScanUrl: txUrl(sweepTestHash) },
      type4SponsoredRescueClear: { hash: rescueHash, bscScanUrl: txUrl(rescueHash) },
      postRescueSafeDeposit0001Tbnb: { hash: safeDepositHash, bscScanUrl: txUrl(safeDepositHash) },
    },
  };

  const outPath = path.join(contractsRoot, "deployments", "live-eip7702-rescue-proof-chain-97.json");
  fs.writeFileSync(outPath, JSON.stringify(proof, null, 2));

  console.log("=== LIVE BSC TESTNET TYPE-4 EIP-7702 RESCUE PROOF COMPLETE! ===");
  console.log("Sponsor Remaining tBNB:", sponsorRemainingTbnb);
  console.log("Proof saved to:", outPath);
  process.exit(0);
}

main().catch((err) => {
  console.error("LIVE EIP-7702 RESCUE FAILED:", err);
  process.exit(1);
});
