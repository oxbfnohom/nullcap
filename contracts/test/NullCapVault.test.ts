import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";
import { FhevmType } from "@fhevm/hardhat-plugin";

describe("NullCapVault — Production Hardening & Adversarial FHEVM Suite", function () {
  const CUSDT = 1_000_000n; // 6 decimals

  async function deployFixture() {
    const [owner, agent, merchant, facilitator, auditor, attacker, coldWallet] =
      await ethers.getSigners();

    const UsdtFactory = await ethers.getContractFactory("MockUSDT");
    const usdt = await UsdtFactory.deploy();
    await usdt.waitForDeployment();
    const usdtAddress = await usdt.getAddress();

    const VaultFactory = await ethers.getContractFactory("NullCapVault");
    const vault = await VaultFactory.deploy(usdtAddress);
    await vault.waitForDeployment();
    const vaultAddress = await vault.getAddress();

    return {
      usdt,
      usdtAddress,
      vault,
      vaultAddress,
      owner,
      agent,
      merchant,
      facilitator,
      auditor,
      attacker,
      coldWallet,
    };
  }

  async function fundAndWrap(usdt: any, vault: any, user: any, amount: bigint) {
    await (await usdt.connect(user).faucetMint(amount)).wait();
    await (await usdt.connect(user).approve(await vault.getAddress(), amount)).wait();
    await (await vault.connect(user).wrapERC20(amount)).wait();
  }

  async function configurePolicy(
    vault: any,
    vaultAddress: string,
    owner: any,
    agentAddr: string,
    opts: {
      label?: string;
      enforceAllowlist?: boolean;
      expiresAt?: bigint;
      budgetCap: bigint;
      maxPerCall: bigint;
    }
  ) {
    const enc = await fhevm
      .createEncryptedInput(vaultAddress, owner.address)
      .add64(opts.budgetCap)
      .add64(opts.maxPerCall)
      .encrypt();

    await (
      await vault
        .connect(owner)
        .configureAgentPolicy(
          agentAddr,
          opts.label ?? "alpha-scout.ai",
          opts.enforceAllowlist ?? false,
          opts.expiresAt ?? 0n,
          enc.handles[0],
          enc.handles[1],
          enc.inputProof
        )
    ).wait();
  }

  async function signX402(
    vaultAddress: string,
    signer: any,
    params: {
      agent: string;
      merchant: string;
      resourceHash: string;
      nonce: string;
      deadline: bigint;
      amountHandle: string;
    }
  ) {
    const network = await ethers.provider.getNetwork();
    return signer.signTypedData(
      {
        name: "NullCapVault",
        version: "1",
        chainId: network.chainId,
        verifyingContract: vaultAddress,
      },
      {
        X402Settlement: [
          { name: "agent", type: "address" },
          { name: "merchant", type: "address" },
          { name: "resourceHash", type: "bytes32" },
          { name: "nonce", type: "bytes32" },
          { name: "deadline", type: "uint256" },
          { name: "amountHandle", type: "bytes32" },
        ],
      },
      params
    );
  }

  function findEvent(receipt: any, vault: any, name: string) {
    return receipt.logs
      .map((l: any) => {
        try {
          return vault.interface.parseLog(l);
        } catch {
          return null;
        }
      })
      .find((e: any) => e && e.name === name);
  }

  // -------------------------------------------------------------------------
  // 1. ERC-20 Wrap, Confidential Transfer & KMS-Verified Unwrap
  // -------------------------------------------------------------------------

  it("1. wraps real ERC-20 MockUSDT into encrypted cUSDT and rejects zero amount", async function () {
    const { usdt, vault, vaultAddress, owner } = await deployFixture();

    await expect(vault.connect(owner).wrapERC20(0)).to.be.revertedWithCustomError(
      vault,
      "ZeroAmount"
    );

    await fundAndWrap(usdt, vault, owner, 50n * CUSDT);

    expect(await usdt.balanceOf(vaultAddress)).to.equal(50n * CUSDT);
    expect(await usdt.balanceOf(owner.address)).to.equal(0n);

    const clearBal = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await vault.balanceOf(owner.address),
      vaultAddress,
      owner
    );
    expect(clearBal).to.equal(50n * CUSDT);
  });

  it("2. supports branchless confidential transfer (valid & over-balance zero leak)", async function () {
    const { usdt, vault, vaultAddress, owner, coldWallet } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 25n * CUSDT);

    // Valid transfer: 10 cUSDT to coldWallet
    const encValid = await fhevm
      .createEncryptedInput(vaultAddress, owner.address)
      .add64(10n * CUSDT)
      .encrypt();
    await (
      await vault
        .connect(owner)
        .transferConfidential(coldWallet.address, encValid.handles[0], encValid.inputProof)
    ).wait();

    // Over-balance transfer attempt: 99 cUSDT (> 15 remaining) -> branchless 0 transfer!
    const encOver = await fhevm
      .createEncryptedInput(vaultAddress, owner.address)
      .add64(99n * CUSDT)
      .encrypt();
    await (
      await vault
        .connect(owner)
        .transferConfidential(coldWallet.address, encOver.handles[0], encOver.inputProof)
    ).wait();

    const ownerBal = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await vault.balanceOf(owner.address),
      vaultAddress,
      owner
    );
    const coldBal = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await vault.balanceOf(coldWallet.address),
      vaultAddress,
      coldWallet
    );
    expect(ownerBal).to.equal(15n * CUSDT);
    expect(coldBal).to.equal(10n * CUSDT);
  });

  it("3. completes 2-step Zama KMS-verified unwrap from cUSDT back to ERC-20 USDT and blocks double-finalize", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 20n * CUSDT);
    await configurePolicy(vault, vaultAddress, owner, agent.address, {
      budgetCap: 10n * CUSDT,
      maxPerCall: 5n * CUSDT,
    });

    // Agent pays merchant 3.50 cUSDT
    const encPay = await fhevm
      .createEncryptedInput(vaultAddress, agent.address)
      .add64(3_500_000n)
      .encrypt();
    await (
      await vault
        .connect(agent)
        .settleX402ByAgent(
          merchant.address,
          ethers.id("/api/x402/alpha-signal"),
          ethers.id("n-unwrap-1"),
          encPay.handles[0],
          encPay.inputProof
        )
    ).wait();

    // Merchant requests unwrap of 2.00 cUSDT -> burns encrypted balance atomically
    const encUnwrap = await fhevm
      .createEncryptedInput(vaultAddress, merchant.address)
      .add64(2n * CUSDT)
      .encrypt();
    const reqTx = await vault
      .connect(merchant)
      .requestUnwrapERC20(encUnwrap.handles[0], encUnwrap.inputProof);
    const reqRcpt = await reqTx.wait();
    const unwrapEvent = findEvent(reqRcpt, vault, "UnwrapRequested");
    const unwrapId = unwrapEvent.args.unwrapId;
    const amountHandle = unwrapEvent.args.amountHandle;

    // Zama KMS public decryption proof over the exact burned ciphertext handle
    const pubDec = await fhevm.publicDecrypt([amountHandle]);

    // Step 2: Finalize unwrap using KMS signatures -> releases 2.00 USDT ERC-20 to merchant
    await (
      await vault
        .connect(merchant)
        .finalizeUnwrapERC20(unwrapId, pubDec.abiEncodedClearValues, pubDec.decryptionProof)
    ).wait();

    expect(await usdt.balanceOf(merchant.address)).to.equal(2n * CUSDT);

    const remainingMerchEncrypted = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await vault.balanceOf(merchant.address),
      vaultAddress,
      merchant
    );
    expect(remainingMerchEncrypted).to.equal(1_500_000n);

    // Replay finalize MUST revert
    await expect(
      vault
        .connect(merchant)
        .finalizeUnwrapERC20(unwrapId, pubDec.abiEncodedClearValues, pubDec.decryptionProof)
    ).to.be.revertedWithCustomError(vault, "UnwrapAlreadyFinalized");
  });

  it("4. clamps over-balance unwrap request to 0 USDT via KMS proof (zero balance leak)", async function () {
    const { usdt, vault, vaultAddress, owner } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 5n * CUSDT);

    // Owner attempts to unwrap 50 cUSDT (> 5 cUSDT balance)
    const encOver = await fhevm
      .createEncryptedInput(vaultAddress, owner.address)
      .add64(50n * CUSDT)
      .encrypt();
    const tx = await vault.connect(owner).requestUnwrapERC20(encOver.handles[0], encOver.inputProof);
    const rcpt = await tx.wait();
    const ev = findEvent(rcpt, vault, "UnwrapRequested");

    const pubDec = await fhevm.publicDecrypt([ev.args.amountHandle]);
    await (
      await vault.finalizeUnwrapERC20(
        ev.args.unwrapId,
        pubDec.abiEncodedClearValues,
        pubDec.decryptionProof
      )
    ).wait();

    expect(await usdt.balanceOf(owner.address)).to.equal(0n);
    const bal = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await vault.balanceOf(owner.address),
      vaultAddress,
      owner
    );
    expect(bal).to.equal(5n * CUSDT);
  });

  // -------------------------------------------------------------------------
  // 2. Facilitator EIP-712 Verification & Replay / Expiry Guards
  // -------------------------------------------------------------------------

  it("5. settles valid x402 payment gaslessly via Facilitator EIP-712", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant, facilitator } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 50n * CUSDT);
    await configurePolicy(vault, vaultAddress, owner, agent.address, {
      budgetCap: 10n * CUSDT,
      maxPerCall: 2n * CUSDT,
    });

    const encPrice = await fhevm
      .createEncryptedInput(vaultAddress, facilitator.address)
      .add64(500_000n)
      .encrypt();

    const resourceHash = ethers.id("/api/x402/alpha-signal");
    const nonce = ethers.id("fac-nonce-1");
    const deadline = BigInt((await time.latest()) + 600);
    const sig = await signX402(vaultAddress, agent, {
      agent: agent.address,
      merchant: merchant.address,
      resourceHash,
      nonce,
      deadline,
      amountHandle: ethers.hexlify(encPrice.handles[0]),
    });

    const tx = await vault
      .connect(facilitator)
      .settleX402Facilitator(
        agent.address,
        merchant.address,
        resourceHash,
        nonce,
        deadline,
        encPrice.handles[0],
        encPrice.inputProof,
        sig
      );
    const rcpt = await tx.wait();
    const ev = findEvent(rcpt, vault, "X402ConfidentialSettled");
    const r = await vault.getReceipt(ev.args.receiptId);

    expect(await fhevm.userDecryptEbool(r.approved, vaultAddress, owner)).to.equal(true);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, r.settledAmount, vaultAddress, merchant)
    ).to.equal(500_000n);
  });

  it("6. rejects expired EIP-712 deadline and tampered / forged signatures", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant, facilitator, attacker } =
      await deployFixture();
    await fundAndWrap(usdt, vault, owner, 20n * CUSDT);
    await configurePolicy(vault, vaultAddress, owner, agent.address, {
      budgetCap: 10n * CUSDT,
      maxPerCall: 2n * CUSDT,
    });

    const encPrice = await fhevm
      .createEncryptedInput(vaultAddress, facilitator.address)
      .add64(500_000n)
      .encrypt();
    const resourceHash = ethers.id("/api/x402/alpha-signal");
    const nonce = ethers.id("fac-expired");

    // Case A: Expired deadline
    const pastDeadline = BigInt((await time.latest()) - 10);
    const expiredSig = await signX402(vaultAddress, agent, {
      agent: agent.address,
      merchant: merchant.address,
      resourceHash,
      nonce,
      deadline: pastDeadline,
      amountHandle: ethers.hexlify(encPrice.handles[0]),
    });
    await expect(
      vault
        .connect(facilitator)
        .settleX402Facilitator(
          agent.address,
          merchant.address,
          resourceHash,
          nonce,
          pastDeadline,
          encPrice.handles[0],
          encPrice.inputProof,
          expiredSig
        )
    ).to.be.revertedWithCustomError(vault, "AuthorizationExpired");

    // Case B: Forged signature by attacker instead of agent
    const validDeadline = BigInt((await time.latest()) + 600);
    const forgedSig = await signX402(vaultAddress, attacker, {
      agent: agent.address,
      merchant: merchant.address,
      resourceHash,
      nonce,
      deadline: validDeadline,
      amountHandle: ethers.hexlify(encPrice.handles[0]),
    });
    await expect(
      vault
        .connect(facilitator)
        .settleX402Facilitator(
          agent.address,
          merchant.address,
          resourceHash,
          nonce,
          validDeadline,
          encPrice.handles[0],
          encPrice.inputProof,
          forgedSig
        )
    ).to.be.revertedWithCustomError(vault, "InvalidSignature");
  });

  // -------------------------------------------------------------------------
  // 3. Adversarial Prompt-Injection, uint64.max Overflow & Underflow Attacks
  // -------------------------------------------------------------------------

  it("7. blocks Prompt-Injection 50 cUSDT Rogue API charge silently (branchless 0 settlement)", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 100n * CUSDT);
    await configurePolicy(vault, vaultAddress, owner, agent.address, {
      budgetCap: 10n * CUSDT,
      maxPerCall: 2n * CUSDT,
    });

    const encRogue = await fhevm
      .createEncryptedInput(vaultAddress, agent.address)
      .add64(50n * CUSDT)
      .encrypt();
    const tx = await vault
      .connect(agent)
      .settleX402ByAgent(
        merchant.address,
        ethers.id("/api/x402/rogue"),
        ethers.id("rogue-1"),
        encRogue.handles[0],
        encRogue.inputProof
      );
    const rcpt = await tx.wait();
    const ev = findEvent(rcpt, vault, "X402ConfidentialSettled");
    const r = await vault.getReceipt(ev.args.receiptId);

    expect(await fhevm.userDecryptEbool(r.approved, vaultAddress, owner)).to.equal(false);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, r.settledAmount, vaultAddress, owner)
    ).to.equal(0n);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, await vault.balanceOf(owner.address), vaultAddress, owner)
    ).to.equal(100n * CUSDT);
  });

  it("8. defeats uint64.max overflow wraparound attack cleanly", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 50n * CUSDT);
    await configurePolicy(vault, vaultAddress, owner, agent.address, {
      budgetCap: 10n * CUSDT,
      maxPerCall: 5n * CUSDT,
    });

    const UINT64_MAX = (1n << 64n) - 1n;
    const encMax = await fhevm
      .createEncryptedInput(vaultAddress, agent.address)
      .add64(UINT64_MAX)
      .encrypt();

    const tx = await vault
      .connect(agent)
      .settleX402ByAgent(
        merchant.address,
        ethers.id("overflow-attack"),
        ethers.id("n-overflow"),
        encMax.handles[0],
        encMax.inputProof
      );
    const rcpt = await tx.wait();
    const ev = findEvent(rcpt, vault, "X402ConfidentialSettled");
    const r = await vault.getReceipt(ev.args.receiptId);

    expect(await fhevm.userDecryptEbool(r.approved, vaultAddress, owner)).to.equal(false);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, r.settledAmount, vaultAddress, owner)
    ).to.equal(0n);
  });

  it("9. defeats underflow when owner lowers budgetCap below existing spent via updateAgentLimits", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 50n * CUSDT);
    await configurePolicy(vault, vaultAddress, owner, agent.address, {
      budgetCap: 10n * CUSDT,
      maxPerCall: 5n * CUSDT,
    });

    // Spend 4 cUSDT first
    const encFirst = await fhevm
      .createEncryptedInput(vaultAddress, agent.address)
      .add64(4n * CUSDT)
      .encrypt();
    await (
      await vault
        .connect(agent)
        .settleX402ByAgent(
          merchant.address,
          ethers.id("res-first"),
          ethers.id("n-u1"),
          encFirst.handles[0],
          encFirst.inputProof
        )
    ).wait();

    // Owner lowers budgetCap to 2 cUSDT (BELOW already spent 4 cUSDT!)
    const encLower = await fhevm
      .createEncryptedInput(vaultAddress, owner.address)
      .add64(2n * CUSDT)
      .add64(2n * CUSDT)
      .encrypt();
    await (
      await vault
        .connect(owner)
        .updateAgentLimits(agent.address, 0n, encLower.handles[0], encLower.handles[1], encLower.inputProof)
    ).wait();

    // Agent attempts a tiny 0.10 cUSDT charge -> MUST settle 0 (no underflow bypass!)
    const encAfter = await fhevm
      .createEncryptedInput(vaultAddress, agent.address)
      .add64(100_000n)
      .encrypt();
    const tx = await vault
      .connect(agent)
      .settleX402ByAgent(
        merchant.address,
        ethers.id("res-after-lower"),
        ethers.id("n-u2"),
        encAfter.handles[0],
        encAfter.inputProof
      );
    const rcpt = await tx.wait();
    const ev = findEvent(rcpt, vault, "X402ConfidentialSettled");
    const r = await vault.getReceipt(ev.args.receiptId);

    expect(await fhevm.userDecryptEbool(r.approved, vaultAddress, owner)).to.equal(false);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, await vault.balanceOf(merchant.address), vaultAddress, merchant)
    ).to.equal(4n * CUSDT);
  });

  it("10. allows exact boundary settlement (amount == maxPerCall == remainingBudget) and blocks +1 wei", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 10n * CUSDT);
    await configurePolicy(vault, vaultAddress, owner, agent.address, {
      budgetCap: 2n * CUSDT,
      maxPerCall: 2n * CUSDT,
    });

    // Exact boundary: 2.00 cUSDT -> MUST SUCCEED
    const encExact = await fhevm
      .createEncryptedInput(vaultAddress, agent.address)
      .add64(2n * CUSDT)
      .encrypt();
    await (
      await vault
        .connect(agent)
        .settleX402ByAgent(
          merchant.address,
          ethers.id("exact"),
          ethers.id("n-ex-1"),
          encExact.handles[0],
          encExact.inputProof
        )
    ).wait();

    // Even 1 micro-unit (0.000001 cUSDT) over budget -> MUST SETTLE 0
    const encOneUnit = await fhevm
      .createEncryptedInput(vaultAddress, agent.address)
      .add64(1n)
      .encrypt();
    const tx = await vault
      .connect(agent)
      .settleX402ByAgent(
        merchant.address,
        ethers.id("over-by-1"),
        ethers.id("n-ex-2"),
        encOneUnit.handles[0],
        encOneUnit.inputProof
      );
    const rcpt = await tx.wait();
    const r = await vault.getReceipt(findEvent(rcpt, vault, "X402ConfidentialSettled").args.receiptId);
    expect(await fhevm.userDecryptEbool(r.approved, vaultAddress, owner)).to.equal(false);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, await vault.balanceOf(merchant.address), vaultAddress, merchant)
    ).to.equal(2n * CUSDT);
  });

  it("11. enforces owner solvency when owner balance < policy budgetCap", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 1n * CUSDT); // Only 1 cUSDT deposited
    await configurePolicy(vault, vaultAddress, owner, agent.address, {
      budgetCap: 50n * CUSDT,
      maxPerCall: 10n * CUSDT,
    });

    // Invoice 2 cUSDT (within policy, but exceeds owner's 1 cUSDT balance) -> silently settles 0
    const enc = await fhevm
      .createEncryptedInput(vaultAddress, agent.address)
      .add64(2n * CUSDT)
      .encrypt();
    const tx = await vault
      .connect(agent)
      .settleX402ByAgent(
        merchant.address,
        ethers.id("solvency"),
        ethers.id("n-solv"),
        enc.handles[0],
        enc.inputProof
      );
    const rcpt = await tx.wait();
    const r = await vault.getReceipt(findEvent(rcpt, vault, "X402ConfidentialSettled").args.receiptId);
    expect(await fhevm.userDecryptEbool(r.approved, vaultAddress, owner)).to.equal(false);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, await vault.balanceOf(owner.address), vaultAddress, owner)
    ).to.equal(1n * CUSDT);
  });

  // -------------------------------------------------------------------------
  // 4. Defense-in-Depth: Allowlist, Policy Expiry, Hijack & Kill-Switch
  // -------------------------------------------------------------------------

  it("12. enforces scoped Merchant Allowlist against prompt-injected attacker merchant", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant, attacker } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 20n * CUSDT);
    await configurePolicy(vault, vaultAddress, owner, agent.address, {
      enforceAllowlist: true,
      budgetCap: 10n * CUSDT,
      maxPerCall: 2n * CUSDT,
    });

    await (await vault.connect(owner).setMerchantAllowlist(agent.address, merchant.address, true)).wait();

    // Attacker merchant NOT allowlisted -> MUST revert immediately
    const encBad = await fhevm
      .createEncryptedInput(vaultAddress, agent.address)
      .add64(500_000n)
      .encrypt();
    await expect(
      vault
        .connect(agent)
        .settleX402ByAgent(
          attacker.address,
          ethers.id("rogue-merch"),
          ethers.id("n-al-1"),
          encBad.handles[0],
          encBad.inputProof
        )
    ).to.be.revertedWithCustomError(vault, "MerchantNotAllowlisted");

    // Allowlisted merchant -> succeeds
    const encGood = await fhevm
      .createEncryptedInput(vaultAddress, agent.address)
      .add64(500_000n)
      .encrypt();
    await (
      await vault
        .connect(agent)
        .settleX402ByAgent(
          merchant.address,
          ethers.id("good-merch"),
          ethers.id("n-al-2"),
          encGood.handles[0],
          encGood.inputProof
        )
    ).wait();

    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, await vault.balanceOf(merchant.address), vaultAddress, merchant)
    ).to.equal(500_000n);
  });

  it("13. enforces time-bounded policy expiry (expiresAt)", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 10n * CUSDT);
    const expiresAt = BigInt((await time.latest()) + 300);

    await configurePolicy(vault, vaultAddress, owner, agent.address, {
      expiresAt,
      budgetCap: 5n * CUSDT,
      maxPerCall: 2n * CUSDT,
    });

    // Advance block timestamp past expiry
    await time.increase(400);

    const enc = await fhevm
      .createEncryptedInput(vaultAddress, agent.address)
      .add64(500_000n)
      .encrypt();
    await expect(
      vault
        .connect(agent)
        .settleX402ByAgent(
          merchant.address,
          ethers.id("after-expiry"),
          ethers.id("n-exp"),
          enc.handles[0],
          enc.inputProof
        )
    ).to.be.revertedWithCustomError(vault, "PolicyExpired");
  });

  it("14. prevents policy takeover / unauthorized revocation / nonce replay", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant, attacker } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 20n * CUSDT);
    await configurePolicy(vault, vaultAddress, owner, agent.address, {
      budgetCap: 10n * CUSDT,
      maxPerCall: 2n * CUSDT,
    });

    // Attacker tries to hijack agent policy
    const encHijack = await fhevm
      .createEncryptedInput(vaultAddress, attacker.address)
      .add64(100n * CUSDT)
      .add64(100n * CUSDT)
      .encrypt();
    await expect(
      vault
        .connect(attacker)
        .configureAgentPolicy(
          agent.address,
          "hijack.ai",
          false,
          0n,
          encHijack.handles[0],
          encHijack.handles[1],
          encHijack.inputProof
        )
    ).to.be.revertedWithCustomError(vault, "PolicyAlreadyOwned");

    // Attacker tries to revoke or alter allowlist
    await expect(vault.connect(attacker).revokeAgentPolicy(agent.address)).to.be.revertedWithCustomError(
      vault,
      "NotPolicyOwner"
    );
    await expect(
      vault.connect(attacker).setMerchantAllowlist(agent.address, attacker.address, true)
    ).to.be.revertedWithCustomError(vault, "NotPolicyOwner");

    // Valid settlement + replay attack check
    const nonce = ethers.id("replay-test");
    const enc1 = await fhevm.createEncryptedInput(vaultAddress, agent.address).add64(500_000n).encrypt();
    await (
      await vault
        .connect(agent)
        .settleX402ByAgent(merchant.address, ethers.id("res"), nonce, enc1.handles[0], enc1.inputProof)
    ).wait();

    const enc2 = await fhevm.createEncryptedInput(vaultAddress, agent.address).add64(500_000n).encrypt();
    await expect(
      vault
        .connect(agent)
        .settleX402ByAgent(merchant.address, ethers.id("res"), nonce, enc2.handles[0], enc2.inputProof)
    ).to.be.revertedWithCustomError(vault, "NonceAlreadyUsed");

    // Owner triggers kill-switch -> subsequent settlement reverts
    await (await vault.connect(owner).revokeAgentPolicy(agent.address)).wait();
    const enc3 = await fhevm.createEncryptedInput(vaultAddress, agent.address).add64(500_000n).encrypt();
    await expect(
      vault
        .connect(agent)
        .settleX402ByAgent(
          merchant.address,
          ethers.id("res"),
          ethers.id("after-kill"),
          enc3.handles[0],
          enc3.inputProof
        )
    ).to.be.revertedWithCustomError(vault, "PolicyInactive");
  });

  // -------------------------------------------------------------------------
  // 5. Selective Disclosure (Zama ACL Isolation)
  // -------------------------------------------------------------------------

  it("15. supports scoped compliance selective disclosure (receipt & policy) with strict ACL isolation", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant, auditor, attacker } =
      await deployFixture();
    await fundAndWrap(usdt, vault, owner, 30n * CUSDT);
    await configurePolicy(vault, vaultAddress, owner, agent.address, {
      budgetCap: 12n * CUSDT,
      maxPerCall: 3n * CUSDT,
    });

    const encPay = await fhevm
      .createEncryptedInput(vaultAddress, agent.address)
      .add64(1_250_000n)
      .encrypt();
    const tx = await vault
      .connect(agent)
      .settleX402ByAgent(
        merchant.address,
        ethers.id("/api/x402/onchain-intel"),
        ethers.id("n-acl"),
        encPay.handles[0],
        encPay.inputProof
      );
    const rcpt = await tx.wait();
    const receiptId = findEvent(rcpt, vault, "X402ConfidentialSettled").args.receiptId;

    // Unauthorized attacker cannot disclose receipt
    await expect(
      vault.connect(attacker).grantAuditorReceiptAccess(receiptId, auditor.address)
    ).to.be.revertedWithCustomError(vault, "UnauthorizedReceiptAccess");

    // Owner grants single-receipt selective disclosure
    await (await vault.connect(owner).grantAuditorReceiptAccess(receiptId, auditor.address)).wait();
    const r = await vault.getReceipt(receiptId);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, r.settledAmount, vaultAddress, auditor)
    ).to.equal(1_250_000n);
    expect(await fhevm.userDecryptEbool(r.approved, vaultAddress, auditor)).to.equal(true);

    // Owner grants policy audit access
    await (await vault.connect(owner).grantAuditorPolicyAccess(agent.address, auditor.address)).wait();
    const encPol = await vault.getAgentPolicyEncrypted(agent.address);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, encPol.budgetCap, vaultAddress, auditor)
    ).to.equal(12n * CUSDT);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, encPol.spent, vaultAddress, auditor)
    ).to.equal(1_250_000n);
  });

  // -------------------------------------------------------------------------
  // 6. On-Chain Attacker Contract & Reentrancy Proof
  // -------------------------------------------------------------------------

  it("16. blocks NullCapAttacker contract from stealing or re-delegating victim balance handle", async function () {
    const { usdt, vault, vaultAddress, owner, attacker } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 25n * CUSDT);

    const AttackerFactory = await ethers.getContractFactory("NullCapAttacker");
    const attackerContract = await AttackerFactory.connect(attacker).deploy();
    await attackerContract.waitForDeployment();

    await expect(
      attackerContract.connect(attacker).stealBalanceHandle(vaultAddress, owner.address, attacker.address)
    ).to.be.reverted;
  });

  it("17. blocks NullCapAttacker contract from stealing encrypted receipt or budget policy handles", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant, attacker } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 20n * CUSDT);
    await configurePolicy(vault, vaultAddress, owner, agent.address, {
      budgetCap: 10n * CUSDT,
      maxPerCall: 2n * CUSDT,
    });

    const encPay = await fhevm
      .createEncryptedInput(vaultAddress, agent.address)
      .add64(500_000n)
      .encrypt();
    const tx = await vault
      .connect(agent)
      .settleX402ByAgent(
        merchant.address,
        ethers.id("/api/x402/alpha-signal"),
        ethers.id("n-att-2"),
        encPay.handles[0],
        encPay.inputProof
      );
    const rcpt = await tx.wait();
    const receiptId = findEvent(rcpt, vault, "X402ConfidentialSettled").args.receiptId;

    const AttackerFactory = await ethers.getContractFactory("NullCapAttacker");
    const attackerContract = await AttackerFactory.connect(attacker).deploy();
    await attackerContract.waitForDeployment();

    await expect(
      attackerContract.connect(attacker).stealReceiptHandle(vaultAddress, receiptId, attacker.address)
    ).to.be.reverted;

    await expect(
      attackerContract.connect(attacker).stealPolicyHandle(vaultAddress, agent.address, attacker.address)
    ).to.be.reverted;
  });

  it("18. blocks ERC-20 callback reentrancy during wrapERC20 via nonReentrant guard", async function () {
    const [, , , , , attacker] = await ethers.getSigners();
    const ReentrantFactory = await ethers.getContractFactory("ReentrantMockToken");
    const rToken = await ReentrantFactory.connect(attacker).deploy();
    await rToken.waitForDeployment();

    const VaultFactory = await ethers.getContractFactory("NullCapVault");
    const rVault = await VaultFactory.deploy(await rToken.getAddress());
    await rVault.waitForDeployment();
    const rVaultAddr = await rVault.getAddress();

    await (await rToken.mint(attacker.address, 10n * CUSDT)).wait();
    await (await rToken.connect(attacker).approve(rVaultAddr, 10n * CUSDT)).wait();
    await (await rToken.armAttack(rVaultAddr, true)).wait();

    await expect(
      rVault.connect(attacker).wrapERC20(5n * CUSDT)
    ).to.be.revertedWithCustomError(rVault, "ReentrancyBlocked");
  });

  it("19. supports ERC-7984 confidentialBalanceOf & confidentialTransfer(externalEuint64) with FHE.allowTransient", async function () {
    const { usdt, vault, vaultAddress, owner, coldWallet } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 20n * CUSDT);

    expect(await vault.name()).to.equal("NullCap Confidential USDT");
    expect(await vault.symbol()).to.equal("cUSDT");
    expect(await vault.decimals()).to.equal(6);

    const encAmt = await fhevm
      .createEncryptedInput(vaultAddress, owner.address)
      .add64(7n * CUSDT)
      .encrypt();

    const tx = await vault
      .connect(owner)
      ["confidentialTransfer(address,bytes32,bytes)"](
        coldWallet.address,
        encAmt.handles[0],
        encAmt.inputProof
      );
    const rcpt = await tx.wait();
    const handleEv = findEvent(rcpt, vault, "ConfidentialTransferHandle");
    expect(handleEv).to.not.equal(undefined);

    const ownerClear = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await vault.confidentialBalanceOf(owner.address),
      vaultAddress,
      owner
    );
    const coldClear = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await vault.confidentialBalanceOf(coldWallet.address),
      vaultAddress,
      coldWallet
    );
    expect(ownerClear).to.equal(13n * CUSDT);
    expect(coldClear).to.equal(7n * CUSDT);
  });

  it("20. enforces FHE.isSenderAllowed on ERC-7984 confidentialTransfer(euint64) against unauthorized handle injection", async function () {
    const { usdt, vault, vaultAddress, owner, attacker, coldWallet } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 15n * CUSDT);

    const victimBalHandle = await vault.confidentialBalanceOf(owner.address);

    // Attacker tries injecting victim's encrypted balance handle without ACL permission -> MUST REVERT
    await expect(
      vault
        .connect(attacker)
        ["confidentialTransfer(address,bytes32)"](attacker.address, victimBalHandle)
    ).to.be.revertedWithCustomError(vault, "UnauthorizedCiphertextAccess");

    // Owner (ACL-authorized for own handle) transfers full balance using handle directly -> SUCCEEDS
    await (
      await vault
        .connect(owner)
        ["confidentialTransfer(address,bytes32)"](coldWallet.address, victimBalHandle)
    ).wait();

    const coldClear = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await vault.confidentialBalanceOf(coldWallet.address),
      vaultAddress,
      coldWallet
    );
    const ownerClear = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await vault.confidentialBalanceOf(owner.address),
      vaultAddress,
      owner
    );
    expect(coldClear).to.equal(15n * CUSDT);
    expect(ownerClear).to.equal(0n);
  });

  it("21. defeats rapid prompt-injection loop drain via encrypted rolling-window velocity cap and resets cleanly after windowDuration", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 20n * CUSDT);
    await configurePolicy(vault, vaultAddress, owner, agent.address, {
      budgetCap: 10n * CUSDT,
      maxPerCall: 2n * CUSDT,
    });

    // Configure 1-hour encrypted rolling-window velocity cap = 1.50 cUSDT
    const encWinCap = await fhevm
      .createEncryptedInput(vaultAddress, owner.address)
      .add64(1_500_000n)
      .encrypt();
    await (
      await vault
        .connect(owner)
        .configureAgentVelocity(agent.address, 3600, encWinCap.handles[0], encWinCap.inputProof)
    ).wait();

    // Call 1: 1.00 cUSDT (<= 2.00 maxPerCall, <= 1.50 hourly window) -> APPROVED
    const enc1 = await fhevm.createEncryptedInput(vaultAddress, agent.address).add64(1_000_000n).encrypt();
    const rcpt1 = await (
      await vault
        .connect(agent)
        .settleX402ByAgent(merchant.address, ethers.id("/loop/1"), ethers.id("v-1"), enc1.handles[0], enc1.inputProof)
    ).wait();
    const rid1 = findEvent(rcpt1, vault, "X402ConfidentialSettled").args.receiptId;

    // Call 2 (rapid loop attack 1s later): 1.00 cUSDT (<= 2.00 maxPerCall, BUT 1.00+1.00 > 1.50 hourly cap) -> BLOCKED (0)!
    const enc2 = await fhevm.createEncryptedInput(vaultAddress, agent.address).add64(1_000_000n).encrypt();
    const rcpt2 = await (
      await vault
        .connect(agent)
        .settleX402ByAgent(merchant.address, ethers.id("/loop/2"), ethers.id("v-2"), enc2.handles[0], enc2.inputProof)
    ).wait();
    const rid2 = findEvent(rcpt2, vault, "X402ConfidentialSettled").args.receiptId;

    // Advance time past 3600s rolling window -> window resets automatically!
    await time.increase(3605);

    // Call 3 (new hour): 1.00 cUSDT -> APPROVED again!
    const enc3 = await fhevm.createEncryptedInput(vaultAddress, agent.address).add64(1_000_000n).encrypt();
    const rcpt3 = await (
      await vault
        .connect(agent)
        .settleX402ByAgent(merchant.address, ethers.id("/loop/3"), ethers.id("v-3"), enc3.handles[0], enc3.inputProof)
    ).wait();
    const rid3 = findEvent(rcpt3, vault, "X402ConfidentialSettled").args.receiptId;

    const r1 = await vault.getReceipt(rid1);
    const r2 = await vault.getReceipt(rid2);
    const r3 = await vault.getReceipt(rid3);

    expect(await fhevm.userDecryptEuint(FhevmType.euint64, r1.settledAmount, vaultAddress, owner)).to.equal(1_000_000n);
    expect(await fhevm.userDecryptEuint(FhevmType.euint64, r2.settledAmount, vaultAddress, owner)).to.equal(0n);
    expect(await fhevm.userDecryptEuint(FhevmType.euint64, r3.settledAmount, vaultAddress, owner)).to.equal(1_000_000n);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, await vault.confidentialBalanceOf(merchant.address), vaultAddress, merchant)
    ).to.equal(2_000_000n);
  });

  it("22. executes atomic Confidential Batch Payroll (3 recipients, private per-recipient ACL, branchless over-balance guard)", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant, auditor } = await deployFixture();
    await fundAndWrap(usdt, vault, owner, 30n * CUSDT);

    // Atomic confidential payroll to 3 recipients in 1 FHE tx: 10 + 5 + 3 = 18 cUSDT
    const encBatch = await fhevm
      .createEncryptedInput(vaultAddress, owner.address)
      .add64(10n * CUSDT)
      .add64(5n * CUSDT)
      .add64(3n * CUSDT)
      .encrypt();

    await (
      await vault
        .connect(owner)
        .batchConfidentialTransfer(
          [agent.address, merchant.address, auditor.address],
          [encBatch.handles[0], encBatch.handles[1], encBatch.handles[2]],
          encBatch.inputProof
        )
    ).wait();

    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, await vault.confidentialBalanceOf(owner.address), vaultAddress, owner)
    ).to.equal(12n * CUSDT);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, await vault.confidentialBalanceOf(agent.address), vaultAddress, agent)
    ).to.equal(10n * CUSDT);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, await vault.confidentialBalanceOf(merchant.address), vaultAddress, merchant)
    ).to.equal(5n * CUSDT);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, await vault.confidentialBalanceOf(auditor.address), vaultAddress, auditor)
    ).to.equal(3n * CUSDT);

    // Over-balance batch (20 + 20 = 40 > remaining 12 cUSDT) -> branchlessly settles 0 to everyone!
    const encOver = await fhevm
      .createEncryptedInput(vaultAddress, owner.address)
      .add64(20n * CUSDT)
      .add64(20n * CUSDT)
      .encrypt();
    await (
      await vault
        .connect(owner)
        .batchConfidentialTransfer(
          [agent.address, merchant.address],
          [encOver.handles[0], encOver.handles[1]],
          encOver.inputProof
        )
    ).wait();

    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, await vault.confidentialBalanceOf(owner.address), vaultAddress, owner)
    ).to.equal(12n * CUSDT);
    expect(
      await fhevm.userDecryptEuint(FhevmType.euint64, await vault.confidentialBalanceOf(agent.address), vaultAddress, agent)
    ).to.equal(10n * CUSDT);
  });

  it("23. runs Confidential Sealed-Bid Agent Auction via FHE.gt + FHE.select (reveals only winner, hides losing bids)", async function () {
    const { usdt, vault, vaultAddress, owner, agent, merchant, auditor } = await deployFixture();

    // Fund 3 bidding AI agents with encrypted cUSDT balances
    await fundAndWrap(usdt, vault, agent, 20n * CUSDT);
    await fundAndWrap(usdt, vault, merchant, 20n * CUSDT);
    await fundAndWrap(usdt, vault, auditor, 20n * CUSDT);

    // Owner creates a confidential sealed-bid RFQ / auction
    const createRcpt = await (
      await vault.connect(owner).createSealedAuction("BNB Whale Alpha Slot #1", 3600)
    ).wait();
    const auctionId = findEvent(createRcpt, vault, "SealedAuctionCreated").args.auctionId;

    // 3 agents submit encrypted bids: agent=3 cUSDT, merchant=7 cUSDT (winner!), auditor=5 cUSDT
    const bid1 = await fhevm.createEncryptedInput(vaultAddress, agent.address).add64(3n * CUSDT).encrypt();
    await (await vault.connect(agent).submitSealedBid(auctionId, bid1.handles[0], bid1.inputProof)).wait();

    const bid2 = await fhevm.createEncryptedInput(vaultAddress, merchant.address).add64(7n * CUSDT).encrypt();
    await (await vault.connect(merchant).submitSealedBid(auctionId, bid2.handles[0], bid2.inputProof)).wait();

    const bid3 = await fhevm.createEncryptedInput(vaultAddress, auditor.address).add64(5n * CUSDT).encrypt();
    await (await vault.connect(auditor).submitSealedBid(auctionId, bid3.handles[0], bid3.inputProof)).wait();

    // Finalize auction -> marks ONLY highestBid & highestBidder publicly decryptable
    await (await vault.connect(owner).finalizeSealedAuction(auctionId)).wait();

    const info = await vault.getSealedAuction(auctionId);
    expect(info.finalized).to.equal(true);
    expect(info.bidCount).to.equal(3);

    const pubBid = await fhevm.publicDecrypt([info.highestBid]);
    const pubWinner = await fhevm.publicDecrypt([info.highestBidder]);
    const clearWinBid = BigInt(Object.values(pubBid.clearValues)[0] as any);
    const clearWinner = String(Object.values(pubWinner.clearValues)[0]);

    expect(clearWinBid).to.equal(7n * CUSDT);
    expect(ethers.getAddress(clearWinner)).to.equal(ethers.getAddress(merchant.address));

    // Losing bidder (agent) can still decrypt their own bid (3 cUSDT) via ACL
    const ownBid = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      await vault.getMySealedBid(auctionId, agent.address),
      vaultAddress,
      agent
    );
    expect(ownBid).to.equal(3n * CUSDT);
  });
});
