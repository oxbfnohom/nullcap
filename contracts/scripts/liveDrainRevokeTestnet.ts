import { ethers } from "hardhat";
import * as fs from "fs";
import * as path from "path";

async function main() {
  const manifestPath = path.join(__dirname, "..", "deployments", "chain-97.json");
  if (!fs.existsSync(manifestPath)) {
    throw new Error("Missing deployments/chain-97.json — run deploy:bscTestnet first");
  }
  const chain97 = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const usdtAddr: string = chain97.contracts.MockUSDT;
  const vaultAddr: string = chain97.contracts.NullCapVault;

  const [deployer] = await ethers.getSigners();
  const net = await ethers.provider.getNetwork();
  if (Number(net.chainId) !== 97) {
    throw new Error(`Expected chainId 97, got ${net.chainId}`);
  }

  console.log("=== NullCap LIVE BSC Testnet (97) Drain & Revoke Proof ===");
  console.log("Deployer / Attacker:", deployer.address);
  console.log("Live MockUSDT:", usdtAddr);
  console.log("Live NullCapVault:", vaultAddr);

  const usdt = await ethers.getContractAt("MockUSDT", usdtAddr, deployer);
  const vault = await ethers.getContractAt("NullCapVault", vaultAddr, deployer);
  const protocolId = await vault.confidentialProtocolId();
  const vaultToken = await vault.underlyingToken();
  if (ethers.getAddress(vaultToken) !== ethers.getAddress(usdtAddr)) {
    throw new Error("NullCapVault underlyingToken mismatch");
  }

  // 1. Deploy MockNFT and MaliciousDrainer live on BSC Testnet
  const NftFactory = await ethers.getContractFactory("MockNFT");
  const nft = await NftFactory.deploy();
  await nft.waitForDeployment();
  const nftAddr = await nft.getAddress();
  console.log("MockNFT deployed:", nftAddr);

  const DrainerFactory = await ethers.getContractFactory("MaliciousDrainer");
  const drainer = await DrainerFactory.deploy(deployer.address);
  await drainer.waitForDeployment();
  const drainerAddr = await drainer.getAddress();
  console.log("MaliciousDrainer deployed:", drainerAddr);

  // 2. Generate brand-new fresh Victim Wallet and fund 0.01 tBNB for gas
  const victim = ethers.Wallet.createRandom().connect(ethers.provider);
  console.log("Fresh Victim Wallet:", victim.address);

  const txFund = await deployer.sendTransaction({
    to: victim.address,
    value: ethers.parseEther("0.01"),
  });
  await txFund.wait(1);
  console.log("Funded Victim 0.01 tBNB:", txFund.hash);

  const attackerUsdtBefore = await usdt.balanceOf(deployer.address);

  // 3. Mint 1,000 USDT + MockNFT #1 & #2 to fresh Victim Wallet
  const txMintUsdt = await usdt.connect(victim).faucetMint(1_000_000_000n);
  await txMintUsdt.wait(1);
  const txMintNft1 = await nft.connect(deployer).mint(victim.address, 1n);
  await txMintNft1.wait(1);
  const txMintNft2 = await nft.connect(deployer).mint(victim.address, 2n);
  await txMintNft2.wait(1);

  const victimUsdtInitial = await usdt.balanceOf(victim.address);
  if (victimUsdtInitial !== 1_000_000_000n) {
    throw new Error(`Expected 1000 USDT, got ${victimUsdtInitial}`);
  }

  // 4. Victim signs unlimited phishing approvals
  const txApproveUsdt = await usdt.connect(victim).approve(drainerAddr, ethers.MaxUint256);
  await txApproveUsdt.wait(1);
  const txApproveNft = await nft.connect(victim).setApprovalForAll(drainerAddr, true);
  await txApproveNft.wait(1);

  // 5. LIVE DRAIN BEFORE REVOKE: Drainer steals 400 USDT and MockNFT #1 on BSC Testnet!
  const txDrainUsdt = await drainer.connect(deployer).drainERC20(usdtAddr, victim.address, 400_000_000n);
  await txDrainUsdt.wait(1);
  const txDrainNft = await drainer.connect(deployer).drainNFT(nftAddr, victim.address, 1n);
  await txDrainNft.wait(1);

  const victimUsdtAfterDrain = await usdt.balanceOf(victim.address);
  const attackerUsdtAfterDrain = await usdt.balanceOf(deployer.address);
  const nft1OwnerAfterDrain = await nft.ownerOf(1n);
  const nft2OwnerAfterDrain = await nft.ownerOf(2n);

  if (
    victimUsdtAfterDrain !== 600_000_000n ||
    attackerUsdtAfterDrain - attackerUsdtBefore !== 400_000_000n ||
    ethers.getAddress(nft1OwnerAfterDrain) !== ethers.getAddress(deployer.address) ||
    ethers.getAddress(nft2OwnerAfterDrain) !== ethers.getAddress(victim.address)
  ) {
    throw new Error("Live drain state check failed");
  }
  console.log("LIVE DRAIN CONFIRMED: Victim 1000 -> 600 USDT, NFT #1 stolen, #2 still with victim.");

  // 6. REAL LIVE REVOKE: Victim signs exact NullCap ABI calldata
  const erc20Iface = new ethers.Interface(["function approve(address spender, uint256 value)"]);
  const nftIface = new ethers.Interface(["function setApprovalForAll(address operator, bool approved)"]);

  const revokeUsdtData = erc20Iface.encodeFunctionData("approve", [drainerAddr, 0n]);
  const revokeNftData = nftIface.encodeFunctionData("setApprovalForAll", [drainerAddr, false]);

  const txRevokeUsdt = await victim.sendTransaction({ to: usdtAddr, data: revokeUsdtData });
  await txRevokeUsdt.wait(1);
  const txRevokeNft = await victim.sendTransaction({ to: nftAddr, data: revokeNftData });
  await txRevokeNft.wait(1);

  const allowanceAfter = await usdt.allowance(victim.address, drainerAddr);
  const nftApprovedAfter = await nft.isApprovedForAll(victim.address, drainerAddr);
  if (allowanceAfter !== 0n || nftApprovedAfter !== false) {
    throw new Error("Allowance or NFT approval not cleared after revoke");
  }

  // 7. POST-REVOKE VERIFICATION: Confirm drainer calls REVERT via staticCall
  let usdtDrainReverted = false;
  try {
    await drainer.drainERC20.staticCall(usdtAddr, victim.address, 1_000_000n);
  } catch {
    usdtDrainReverted = true;
  }
  if (!usdtDrainReverted) throw new Error("Expected drainERC20 to revert after revoke");

  let nftDrainReverted = false;
  try {
    await drainer.drainNFT.staticCall(nftAddr, victim.address, 2n);
  } catch {
    nftDrainReverted = true;
  }
  if (!nftDrainReverted) throw new Error("Expected drainNFT to revert after revoke");

  // 8. Top-up +500 USDT to prove clean wallet stays safe at 1,100 USDT
  const txTopup = await usdt.connect(victim).faucetMint(500_000_000n);
  await txTopup.wait(1);

  const victimUsdtFinal = await usdt.balanceOf(victim.address);
  if (victimUsdtFinal !== 1_100_000_000n) {
    throw new Error(`Expected 1100 USDT after topup, got ${victimUsdtFinal}`);
  }

  let usdtTopupDrainReverted = false;
  try {
    await drainer.drainERC20.staticCall(usdtAddr, victim.address, 1n);
  } catch {
    usdtTopupDrainReverted = true;
  }
  if (!usdtTopupDrainReverted) throw new Error("Expected drainERC20 to revert after topup");

  const deployerRemainingTbnb = ethers.formatEther(await ethers.provider.getBalance(deployer.address));

  const txUrl = (h: string) => `https://testnet.bscscan.com/tx/${h}`;
  const addrUrl = (a: string) => `https://testnet.bscscan.com/address/${a}`;

  const proof = {
    network: "bscTestnet",
    chainId: 97,
    executedAt: new Date().toISOString(),
    deployerAddress: deployer.address,
    deployerRemainingTbnb,
    freshVictimAddress: victim.address,
    contracts: {
      NullCapVault: { address: vaultAddr, bscScanUrl: addrUrl(vaultAddr), confidentialProtocolId: protocolId.toString() },
      MockUSDT: { address: usdtAddr, bscScanUrl: addrUrl(usdtAddr) },
      MockNFT: { address: nftAddr, bscScanUrl: addrUrl(nftAddr) },
      MaliciousDrainer: { address: drainerAddr, bscScanUrl: addrUrl(drainerAddr) },
    },
    balances: {
      victimInitialUsdt: "1000.00",
      victimAfterDrainUsdt: "600.00",
      attackerStolenUsdt: "400.00",
      victimFinalAfterTopupUsdt: "1100.00",
      nft1OwnerAfterDrain: nft1OwnerAfterDrain,
      nft2OwnerFinal: nft2OwnerAfterDrain,
    },
    postRevokeChecks: {
      usdtAllowanceAfterRevoke: allowanceAfter.toString(),
      nftIsApprovedForAllAfterRevoke: nftApprovedAfter,
      drainerUsdtStaticCallReverted: usdtDrainReverted,
      drainerNftStaticCallReverted: nftDrainReverted,
      drainerPostTopupStaticCallReverted: usdtTopupDrainReverted,
    },
    transactions: {
      fundVictimGas: { hash: txFund.hash, bscScanUrl: txUrl(txFund.hash) },
      mintInitialUsdt: { hash: txMintUsdt.hash, bscScanUrl: txUrl(txMintUsdt.hash) },
      approveUsdtUnlimited: { hash: txApproveUsdt.hash, bscScanUrl: txUrl(txApproveUsdt.hash) },
      approveNftAll: { hash: txApproveNft.hash, bscScanUrl: txUrl(txApproveNft.hash) },
      drainUsdt400: { hash: txDrainUsdt.hash, bscScanUrl: txUrl(txDrainUsdt.hash) },
      drainNft1: { hash: txDrainNft.hash, bscScanUrl: txUrl(txDrainNft.hash) },
      revokeUsdtZero: { hash: txRevokeUsdt.hash, bscScanUrl: txUrl(txRevokeUsdt.hash) },
      revokeNftFalse: { hash: txRevokeNft.hash, bscScanUrl: txUrl(txRevokeNft.hash) },
      topupUsdt500Safe: { hash: txTopup.hash, bscScanUrl: txUrl(txTopup.hash) },
    },
  };

  const proofPath = path.join(__dirname, "..", "deployments", "live-rescue-proof-chain-97.json");
  fs.writeFileSync(proofPath, JSON.stringify(proof, null, 2));

  console.log("=== LIVE TESTNET RESCUE PROOF COMPLETE ===");
  console.log("Victim final USDT:", proof.balances.victimFinalAfterTopupUsdt);
  console.log("Revoke USDT TX:", proof.transactions.revokeUsdtZero.bscScanUrl);
  console.log("Revoke NFT TX:", proof.transactions.revokeNftFalse.bscScanUrl);
  console.log("Topup +500 Safe TX:", proof.transactions.topupUsdt500Safe.bscScanUrl);
  console.log("Deployer remaining tBNB:", deployerRemainingTbnb);
  console.log("Proof saved to:", proofPath);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
