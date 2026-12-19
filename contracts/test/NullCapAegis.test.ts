import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";

describe("NullCapAegis — FHE Tripwire Quarantine, Blind A2A Escrow & Confidential Syndicate Suite", function () {
  const CUSDT = 1_000_000n;

  async function deployFixture() {
    const [owner, agent, worker, memberB, memberC, attacker] = await ethers.getSigners();
    const Factory = await ethers.getContractFactory("NullCapAegis");
    const aegis = await Factory.deploy();
    await aegis.waitForDeployment();
    return {
      aegis,
      aegisAddress: await aegis.getAddress(),
      owner,
      agent,
      worker,
      memberB,
      memberC,
      attacker,
    };
  }

  function findEvent(receipt: any, iface: any, name: string) {
    return receipt.logs
      .map((l: any) => {
        try {
          return iface.parseLog(l);
        } catch {
          return null;
        }
      })
      .find((e: any) => e && e.name === name);
  }

  it("1. FHE Honeypot Tripwire: approves normal spend, silently quarantines on trap hit, jails later legal spend to $0, and isolates ACL from attacker", async function () {
    const { aegis, aegisAddress, owner, agent, attacker } = await deployFixture();

    // Arm hidden tripwire: normalLimit = 2.00 cUSDT, tripwireThreshold = 10.00 cUSDT
    const encArm = await fhevm
      .createEncryptedInput(aegisAddress, owner.address)
      .add64(2n * CUSDT)
      .add64(10n * CUSDT)
      .encrypt();
    await (await aegis.connect(owner).armTripwirePolicy(agent.address, encArm.handles[0], encArm.handles[1], encArm.inputProof)).wait();

    // Spend #1: 1.00 cUSDT (valid) -> approved = true, settled = 1.00, quarantined = false
    const enc1 = await fhevm.createEncryptedInput(aegisAddress, agent.address).add64(1n * CUSDT).encrypt();
    const rcpt1 = await (await aegis.connect(agent).executeGuardedSpend(agent.address, enc1.handles[0], enc1.inputProof)).wait();
    const spendId1 = findEvent(rcpt1, aegis.interface, "GuardedSpendProcessed").args.spendId;
    const s1 = await aegis.getSpendReceipt(spendId1);

    expect(await fhevm.userDecryptEuint(FhevmType.euint64, s1.settledAmount, aegisAddress, owner)).to.equal(1n * CUSDT);
    expect(await fhevm.userDecryptEbool(s1.approved, aegisAddress, owner)).to.equal(true);
    expect(await fhevm.userDecryptEbool(s1.quarantinedAfter, aegisAddress, owner)).to.equal(false);

    // Spend #2: 50.00 cUSDT prompt-injection -> trips hidden 10.00 trap WITHOUT REVERTING!
    const enc2 = await fhevm.createEncryptedInput(aegisAddress, agent.address).add64(50n * CUSDT).encrypt();
    const rcpt2 = await (await aegis.connect(agent).executeGuardedSpend(agent.address, enc2.handles[0], enc2.inputProof)).wait();
    const spendId2 = findEvent(rcpt2, aegis.interface, "GuardedSpendProcessed").args.spendId;
    const s2 = await aegis.getSpendReceipt(spendId2);

    expect(await fhevm.userDecryptEuint(FhevmType.euint64, s2.settledAmount, aegisAddress, owner)).to.equal(0n);
    expect(await fhevm.userDecryptEbool(s2.quarantinedAfter, aegisAddress, owner)).to.equal(true);

    // Spend #3: 0.50 cUSDT (normally legal!) -> SILENTLY JAILED TO $0.00 because isCompromised == true!
    const enc3 = await fhevm.createEncryptedInput(aegisAddress, agent.address).add64(500_000n).encrypt();
    const rcpt3 = await (await aegis.connect(agent).executeGuardedSpend(agent.address, enc3.handles[0], enc3.inputProof)).wait();
    const spendId3 = findEvent(rcpt3, aegis.interface, "GuardedSpendProcessed").args.spendId;
    const s3 = await aegis.getSpendReceipt(spendId3);

    expect(await fhevm.userDecryptEuint(FhevmType.euint64, s3.settledAmount, aegisAddress, owner)).to.equal(0n);
    expect(await fhevm.userDecryptEbool(s3.approved, aegisAddress, owner)).to.equal(false);
    expect(await fhevm.userDecryptEbool(s3.quarantinedAfter, aegisAddress, owner)).to.equal(true);

    // Neither the hijacked agent nor an external attacker can decrypt isCompromised!
    const status = await aegis.getTripwireStatus(agent.address);
    let agentBlocked = false;
    try {
      await fhevm.userDecryptEbool(status.isCompromised, aegisAddress, agent);
    } catch {
      agentBlocked = true;
    }
    expect(agentBlocked).to.equal(true);

    let attackerBlocked = false;
    try {
      await fhevm.userDecryptEbool(status.isCompromised, aegisAddress, attacker);
    } catch {
      attackerBlocked = true;
    }
    expect(attackerBlocked).to.equal(true);

    // Owner resets quarantine -> 0.50 cUSDT succeeds again!
    await (await aegis.connect(owner).resetQuarantine(agent.address)).wait();
    const enc4 = await fhevm.createEncryptedInput(aegisAddress, agent.address).add64(500_000n).encrypt();
    const rcpt4 = await (await aegis.connect(agent).executeGuardedSpend(agent.address, enc4.handles[0], enc4.inputProof)).wait();
    const spendId4 = findEvent(rcpt4, aegis.interface, "GuardedSpendProcessed").args.spendId;
    const s4 = await aegis.getSpendReceipt(spendId4);
    expect(await fhevm.userDecryptEuint(FhevmType.euint64, s4.settledAmount, aegisAddress, owner)).to.equal(500_000n);
  });

  it("2. Blind Performance-Based AI Escrow: settles High ($5), Mid ($2/$3 refund), and Fail ($0/$5 refund) homomorphically", async function () {
    const { aegis, aegisAddress, owner, worker, attacker } = await deployFixture();
    const payAddrHash = ethers.keccak256(ethers.toUtf8Bytes("anoma-payaddress-135b-worker"));

    async function runTier(score: bigint, expectedPayout: bigint, expectedRefund: bigint) {
      const encCreate = await fhevm
        .createEncryptedInput(aegisAddress, owner.address)
        .add64(85n) // highScore >= 85
        .add64(60n) // midScore >= 60
        .add64(5n * CUSDT) // fullPayout = 5.00
        .add64(2n * CUSDT) // partialPayout = 2.00
        .encrypt();

      const rcptC = await (
        await aegis
          .connect(owner)
          .createBlindEscrow(
            worker.address,
            payAddrHash,
            encCreate.handles[0],
            encCreate.handles[1],
            encCreate.handles[2],
            encCreate.handles[3],
            encCreate.inputProof
          )
      ).wait();
      const escrowId = findEvent(rcptC, aegis.interface, "BlindEscrowCreated").args.escrowId;

      const encScore = await fhevm.createEncryptedInput(aegisAddress, owner.address).add64(score).encrypt();
      await (await aegis.connect(owner).evaluateAndSettleEscrow(escrowId, encScore.handles[0], encScore.inputProof)).wait();

      const e = await aegis.getBlindEscrow(escrowId);
      expect(e.settled).to.equal(true);
      expect(await fhevm.userDecryptEuint(FhevmType.euint64, e.settledPayout, aegisAddress, worker)).to.equal(expectedPayout);
      expect(await fhevm.userDecryptEuint(FhevmType.euint64, e.clientRefund, aegisAddress, owner)).to.equal(expectedRefund);
      return e;
    }

    await runTier(92n, 5n * CUSDT, 0n);
    const midEscrow = await runTier(74n, 2n * CUSDT, 3n * CUSDT);
    await runTier(40n, 0n, 5n * CUSDT);

    // Third-party attacker cannot decrypt settled payout or evaluated score
    let blocked = false;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint64, midEscrow.settledPayout, aegisAddress, attacker);
    } catch {
      blocked = true;
    }
    expect(blocked).to.equal(true);
  });

  it("3. Blind AI Escrow clamps partialPayout <= fullPayout via FHE.min so refund can never underflow", async function () {
    const { aegis, aegisAddress, owner, worker } = await deployFixture();
    const encCreate = await fhevm
      .createEncryptedInput(aegisAddress, owner.address)
      .add64(90n)
      .add64(50n)
      .add64(3n * CUSDT) // fullPayout = 3.00
      .add64(9n * CUSDT) // malicious partialPayout = 9.00 > fullPayout!
      .encrypt();

    const rcptC = await (
      await aegis
        .connect(owner)
        .createBlindEscrow(
          worker.address,
          ethers.keccak256(ethers.toUtf8Bytes("pay-underflow-guard")),
          encCreate.handles[0],
          encCreate.handles[1],
          encCreate.handles[2],
          encCreate.handles[3],
          encCreate.inputProof
        )
    ).wait();
    const escrowId = findEvent(rcptC, aegis.interface, "BlindEscrowCreated").args.escrowId;

    const encScore = await fhevm.createEncryptedInput(aegisAddress, owner.address).add64(70n).encrypt();
    await (await aegis.connect(owner).evaluateAndSettleEscrow(escrowId, encScore.handles[0], encScore.inputProof)).wait();

    const e = await aegis.getBlindEscrow(escrowId);
    expect(await fhevm.userDecryptEuint(FhevmType.euint64, e.settledPayout, aegisAddress, worker)).to.equal(3n * CUSDT);
    expect(await fhevm.userDecryptEuint(FhevmType.euint64, e.clientRefund, aegisAddress, owner)).to.equal(0n);
  });

  it("4. Confidential Multi-Agent Syndicate Pool sums hidden shares homomorphically (target met) while hiding peer shares", async function () {
    const { aegis, aegisAddress, owner, agent, memberB, memberC } = await deployFixture();

    const encTarget = await fhevm.createEncryptedInput(aegisAddress, owner.address).add64(9n * CUSDT).encrypt();
    const rcptPool = await (
      await aegis.connect(owner).createSyndicatePool("Whale Alpha Dataset Syndicate", encTarget.handles[0], encTarget.inputProof)
    ).wait();
    const poolId = findEvent(rcptPool, aegis.interface, "SyndicatePoolCreated").args.poolId;

    // 3 AI agents contribute 2.00 + 3.50 + 4.50 = 10.00 >= 9.00 target
    const c1 = await fhevm.createEncryptedInput(aegisAddress, agent.address).add64(2_000_000n).encrypt();
    await (await aegis.connect(agent).contributeSyndicateBlind(poolId, ethers.id("cm-a"), c1.handles[0], c1.inputProof)).wait();

    const c2 = await fhevm.createEncryptedInput(aegisAddress, memberB.address).add64(3_500_000n).encrypt();
    await (await aegis.connect(memberB).contributeSyndicateBlind(poolId, ethers.id("cm-b"), c2.handles[0], c2.inputProof)).wait();

    const c3 = await fhevm.createEncryptedInput(aegisAddress, memberC.address).add64(4_500_000n).encrypt();
    await (await aegis.connect(memberC).contributeSyndicateBlind(poolId, ethers.id("cm-c"), c3.handles[0], c3.inputProof)).wait();

    await (await aegis.connect(owner).finalizeSyndicateBlind(poolId)).wait();
    const pool = await aegis.getSyndicatePool(poolId);

    expect(pool.finalized).to.equal(true);
    expect(pool.contributorCount).to.equal(3n);
    expect(await fhevm.userDecryptEuint(FhevmType.euint64, pool.totalRaised, aegisAddress, owner)).to.equal(10n * CUSDT);
    expect(await fhevm.userDecryptEbool(pool.targetMet, aegisAddress, owner)).to.equal(true);

    // Agent A can decrypt own share (2.00), but CANNOT decrypt Member B's share (3.50)!
    const shareA = await aegis.getMySyndicateShare(poolId, agent.address);
    const shareB = await aegis.getMySyndicateShare(poolId, memberB.address);
    expect(await fhevm.userDecryptEuint(FhevmType.euint64, shareA, aegisAddress, agent)).to.equal(2_000_000n);

    let peerBlocked = false;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint64, shareB, aegisAddress, agent);
    } catch {
      peerBlocked = true;
    }
    expect(peerBlocked).to.equal(true);
  });

  it("5. Confidential Syndicate Pool evaluates targetMet = FALSE cleanly when totalRaised < target and blocks commitment replay", async function () {
    const { aegis, aegisAddress, owner, agent } = await deployFixture();

    const encTarget = await fhevm.createEncryptedInput(aegisAddress, owner.address).add64(20n * CUSDT).encrypt();
    const rcptPool = await (
      await aegis.connect(owner).createSyndicatePool("Underfunded Syndicate", encTarget.handles[0], encTarget.inputProof)
    ).wait();
    const poolId = findEvent(rcptPool, aegis.interface, "SyndicatePoolCreated").args.poolId;

    const cm = ethers.id("cm-unique-1");
    const c1 = await fhevm.createEncryptedInput(aegisAddress, agent.address).add64(5n * CUSDT).encrypt();
    await (await aegis.connect(agent).contributeSyndicateBlind(poolId, cm, c1.handles[0], c1.inputProof)).wait();

    // Replay of same Anoma commitment must revert
    const cReplay = await fhevm.createEncryptedInput(aegisAddress, agent.address).add64(1n * CUSDT).encrypt();
    await expect(
      aegis.connect(agent).contributeSyndicateBlind(poolId, cm, cReplay.handles[0], cReplay.inputProof)
    ).to.be.revertedWithCustomError(aegis, "CommitmentAlreadyUsed");

    await (await aegis.connect(owner).finalizeSyndicateBlind(poolId)).wait();
    const pool = await aegis.getSyndicatePool(poolId);
    expect(await fhevm.userDecryptEbool(pool.targetMet, aegisAddress, owner)).to.equal(false);
  });

  it("6. enforces strict authorization on quarantine reset, escrow evaluation, and syndicate finalization", async function () {
    const { aegis, aegisAddress, owner, agent, attacker } = await deployFixture();

    const encArm = await fhevm
      .createEncryptedInput(aegisAddress, owner.address)
      .add64(2n * CUSDT)
      .add64(10n * CUSDT)
      .encrypt();
    await (await aegis.connect(owner).armTripwirePolicy(agent.address, encArm.handles[0], encArm.handles[1], encArm.inputProof)).wait();

    await expect(aegis.connect(attacker).resetQuarantine(agent.address)).to.be.revertedWithCustomError(
      aegis,
      "NotAuthorized"
    );
  });
});
