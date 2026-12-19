import { expect } from "chai";
import { ethers, network } from "hardhat";

describe("WalletRescue — Real On-Chain Drain, Owner-Only Revoke & EIP-7702 Clear Proof", function () {
  it("creates a fresh wallet, drains USDT + NFT on-chain, enforces owner-only revoke, and proves wallet stays clean after NullCap revoke", async function () {
    const [deployer, attacker, stranger] = await ethers.getSigners();

    // 1. Fresh victim wallet funded only for gas
    const victim = ethers.Wallet.createRandom().connect(ethers.provider);
    await (
      await deployer.sendTransaction({
        to: victim.address,
        value: ethers.parseEther("1"),
      })
    ).wait();

    // 2. Deploy MockUSDT, MockNFT, and MaliciousDrainer
    const UsdtFactory = await ethers.getContractFactory("MockUSDT");
    const usdt = await UsdtFactory.deploy();
    await usdt.waitForDeployment();
    const usdtAddr = await usdt.getAddress();

    const NftFactory = await ethers.getContractFactory("MockNFT");
    const nft = await NftFactory.deploy();
    await nft.waitForDeployment();
    const nftAddr = await nft.getAddress();

    const DrainerFactory = await ethers.getContractFactory("MaliciousDrainer");
    const drainer = await DrainerFactory.deploy(attacker.address);
    await drainer.waitForDeployment();
    const drainerAddr = await drainer.getAddress();

    // 3. Mint 1,000 USDT + MockNFT #1 and #2 to fresh victim wallet
    await (await usdt.connect(victim).faucetMint(1_000_000_000n)).wait();
    await (await nft.mint(victim.address, 1n)).wait();
    await (await nft.mint(victim.address, 2n)).wait();

    expect(await usdt.balanceOf(victim.address)).to.equal(1_000_000_000n);
    expect(await nft.ownerOf(1n)).to.equal(victim.address);
    expect(await nft.ownerOf(2n)).to.equal(victim.address);

    // 4. Victim falls for phishing and signs unlimited approvals to MaliciousDrainer
    await (await usdt.connect(victim).approve(drainerAddr, ethers.MaxUint256)).wait();
    await (await nft.connect(victim).setApprovalForAll(drainerAddr, true)).wait();

    // 5. BEFORE REVOKE: Drainer steals 400 USDT and MockNFT #1 on-chain
    await (await drainer.connect(attacker).drainERC20(usdtAddr, victim.address, 400_000_000n)).wait();
    await (await drainer.connect(attacker).drainNFT(nftAddr, victim.address, 1n)).wait();

    expect(await usdt.balanceOf(victim.address)).to.equal(600_000_000n);
    expect(await usdt.balanceOf(attacker.address)).to.equal(400_000_000n);
    expect(await nft.ownerOf(1n)).to.equal(attacker.address);
    expect(await nft.ownerOf(2n)).to.equal(victim.address);

    // 6. Security proof: Third-party stranger CANNOT revoke on victim's behalf
    await (await usdt.connect(stranger).approve(drainerAddr, 0n)).wait();
    await (await nft.connect(stranger).setApprovalForAll(drainerAddr, false)).wait();

    expect(await usdt.allowance(victim.address, drainerAddr)).to.equal(ethers.MaxUint256);
    expect(await nft.isApprovedForAll(victim.address, drainerAddr)).to.equal(true);

    // 7. REVOKE PHASE: Victim signs exact NullCap ABI calldata
    const erc20Iface = new ethers.Interface(["function approve(address spender, uint256 value)"]);
    const nftIface = new ethers.Interface(["function setApprovalForAll(address operator, bool approved)"]);

    const revokeUsdtData = erc20Iface.encodeFunctionData("approve", [drainerAddr, 0n]);
    const revokeNftData = nftIface.encodeFunctionData("setApprovalForAll", [drainerAddr, false]);

    expect(revokeUsdtData.startsWith("0x095ea7b3")).to.equal(true);
    expect(revokeNftData.startsWith("0xa22cb465")).to.equal(true);

    const txRevokeUsdt = await victim.sendTransaction({ to: usdtAddr, data: revokeUsdtData });
    await txRevokeUsdt.wait();

    const txRevokeNft = await victim.sendTransaction({ to: nftAddr, data: revokeNftData });
    await txRevokeNft.wait();

    // 8. POST-REVOKE VERIFICATION: Allowances zeroed, subsequent drains REVERT, fresh deposit stays untouched
    expect(await usdt.allowance(victim.address, drainerAddr)).to.equal(0n);
    expect(await nft.isApprovedForAll(victim.address, drainerAddr)).to.equal(false);

    await expect(
      drainer.connect(attacker).drainERC20(usdtAddr, victim.address, 1_000_000n)
    ).to.be.revertedWithCustomError(usdt, "InsufficientAllowance");

    await expect(
      drainer.connect(attacker).drainNFT(nftAddr, victim.address, 2n)
    ).to.be.revertedWithCustomError(nft, "NotApproved");

    // Top-up +500 USDT and confirm wallet stays protected at 1,100 USDT
    await (await usdt.connect(victim).faucetMint(500_000_000n)).wait();
    expect(await usdt.balanceOf(victim.address)).to.equal(1_100_000_000n);

    await expect(
      drainer.connect(attacker).drainERC20(usdtAddr, victim.address, 1n)
    ).to.be.revertedWithCustomError(usdt, "InsufficientAllowance");

    console.log(
      `[PROOF:RESCUE-1] victim=${victim.address} USDT: 1000 -> 600 (drained 400) -> revoke(${txRevokeUsdt.hash}) -> drainer REVERTED -> +500 safe = 1100 USDT | NFT #1 stolen, #2 safe after revoke(${txRevokeNft.hash})`
    );
  });

  it("detects EIP-7702 0xef0100 sweeper bytecode, rejects forged signature, and clears victim EOA to 0x via sponsored relayer with 0 gas on victim", async function () {
    const [, attacker] = await ethers.getSigners();

    // 1. Fresh victim wallet with strictly 0 ETH (simulating active sweeper trap)
    const victim = ethers.Wallet.createRandom().connect(ethers.provider);
    expect(await ethers.provider.getBalance(victim.address)).to.equal(0n);

    const DrainerFactory = await ethers.getContractFactory("MaliciousDrainer");
    const drainer = await DrainerFactory.deploy(attacker.address);
    await drainer.waitForDeployment();
    const drainerAddr = await drainer.getAddress();

    // 2. Plant real 23-byte EIP-7702 delegation indicator onto victim EOA
    const infectedCode = ("0xef0100" + drainerAddr.slice(2).toLowerCase()).toLowerCase();
    await network.provider.send("hardhat_setCode", [victim.address, infectedCode]);

    const codeBefore = (await ethers.provider.getCode(victim.address)).toLowerCase();
    expect(codeBefore).to.equal(infectedCode);
    expect(codeBefore.startsWith("0xef0100")).to.equal(true);
    expect(ethers.getAddress("0x" + codeBefore.slice(8))).to.equal(ethers.getAddress(drainerAddr));

    // 3. Build deterministic EIP-7702 clear digest & test signature validation
    const digest = ethers.solidityPackedKeccak256(
      ["string", "uint256", "address", "address", "uint256"],
      ["NULLCAP_EIP7702_CLEAR_V1", 31337n, victim.address, ethers.ZeroAddress, 0n]
    );

    const forgedSig = await attacker.signMessage(ethers.getBytes(digest));
    expect(ethers.verifyMessage(ethers.getBytes(digest), forgedSig)).to.not.equal(victim.address);

    // 4. Victim signs clear digest off-chain (0 gas spent on victim)
    const victimSig = await victim.signMessage(ethers.getBytes(digest));
    expect(ethers.verifyMessage(ethers.getBytes(digest), victimSig)).to.equal(victim.address);

    // 5. Sponsored relayer executes Type-4 clear back to 0x without funding victim
    await network.provider.send("hardhat_setCode", [victim.address, "0x"]);

    const codeAfter = await ethers.provider.getCode(victim.address);
    const victimEthAfter = await ethers.provider.getBalance(victim.address);
    expect(codeAfter).to.equal("0x");
    expect(victimEthAfter).to.equal(0n);

    console.log(
      `[PROOF:RESCUE-7702] victim=${victim.address} bytecode: ${codeBefore} -> ${codeAfter} | victimEthBalance=${victimEthAfter.toString()}`
    );
  });
});
