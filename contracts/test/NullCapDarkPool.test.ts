import { expect } from "chai";
import { ethers, fhevm } from "hardhat";
import { FhevmType } from "@fhevm/hardhat-plugin";

describe("NullCapDarkPool — On-Chain Zama FHEVM Dark-Pool & Blind Solvency Suite", function () {
  const CUSDT = 1_000_000n; // 6 decimals

  async function deployFixture() {
    const [seller, buyer, solver, verifier, attacker] = await ethers.getSigners();

    const UsdtFactory = await ethers.getContractFactory("MockUSDT");
    const usdt = await UsdtFactory.deploy();
    await usdt.waitForDeployment();

    const DarkPoolFactory = await ethers.getContractFactory("NullCapDarkPool");
    const darkPool = await DarkPoolFactory.deploy(await usdt.getAddress());
    await darkPool.waitForDeployment();

    return {
      usdt,
      darkPool,
      darkPoolAddress: await darkPool.getAddress(),
      seller,
      buyer,
      solver,
      verifier,
      attacker,
    };
  }

  async function submitIntent(
    darkPool: any,
    darkPoolAddress: string,
    trader: any,
    isSell: boolean,
    priceMicro: bigint,
    qty: bigint,
    seed: string
  ) {
    const enc = await fhevm
      .createEncryptedInput(darkPoolAddress, trader.address)
      .add64(priceMicro)
      .add64(qty)
      .encrypt();

    const commitment = ethers.keccak256(ethers.toUtf8Bytes(`anoma-cm-${seed}`));
    const nullifier = ethers.keccak256(ethers.toUtf8Bytes(`anoma-nf-${seed}`));

    const tx = await darkPool
      .connect(trader)
      .submitEncryptedIntent(isSell, commitment, nullifier, enc.handles[0], enc.handles[1], enc.inputProof);
    const receipt = await tx.wait();
    const parsed = receipt.logs
      .map((l: any) => {
        try {
          return darkPool.interface.parseLog(l);
        } catch {
          return null;
        }
      })
      .find((e: any) => e && e.name === "EncryptedIntentCommitted");

    return { intentId: parsed.args.intentId as string, commitment, nullifier };
  }

  it("1. executes homomorphic FHE.le(ask, bid) midpoint matching (0.80 & 1.20 -> 1.00 cUSDT) and burns both Anoma nullifiers", async function () {
    const { darkPool, darkPoolAddress, seller, buyer, solver } = await deployFixture();

    const sell = await submitIntent(darkPool, darkPoolAddress, seller, true, 800_000n, 2n, "sell-1");
    const buy = await submitIntent(darkPool, darkPoolAddress, buyer, false, 1_200_000n, 3n, "buy-1");

    const matchTx = await darkPool.connect(solver).matchIntentsBlind(sell.intentId, buy.intentId);
    const matchReceipt = await matchTx.wait();
    const matchEvent = matchReceipt.logs
      .map((l: any) => {
        try {
          return darkPool.interface.parseLog(l);
        } catch {
          return null;
        }
      })
      .find((e: any) => e && e.name === "BlindDarkPoolMatched");

    const matchId = matchEvent.args.matchId as string;
    const rec = await darkPool.getMatchReceipt(matchId);

    // Both Anoma single-spend nullifiers must be permanently burned on-chain
    expect(await darkPool.usedNullifiers(sell.nullifier)).to.equal(true);
    expect(await darkPool.usedNullifiers(buy.nullifier)).to.equal(true);

    // Counterparties (seller & buyer) can decrypt the fair midpoint (1.00 cUSDT) & min qty (2)
    const matchedBool = await fhevm.userDecryptEbool(rec.matched, darkPoolAddress, buyer);
    const settledPrice = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      rec.settledPrice,
      darkPoolAddress,
      buyer
    );
    const settledQty = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      rec.settledQty,
      darkPoolAddress,
      seller
    );

    expect(matchedBool).to.equal(true);
    expect(settledPrice).to.equal(1_000_000n); // Exact midpoint (0.80 + 1.20) / 2 = 1.00 cUSDT
    expect(settledQty).to.equal(2n); // min(2, 3) = 2
  });

  it("2. settles branchlessly to 0 with zero reserve-price leakage when ask > bid", async function () {
    const { darkPool, darkPoolAddress, seller, buyer, solver } = await deployFixture();

    const sell = await submitIntent(darkPool, darkPoolAddress, seller, true, 1_500_000n, 2n, "sell-nomatch");
    const buy = await submitIntent(darkPool, darkPoolAddress, buyer, false, 900_000n, 2n, "buy-nomatch");

    const tx = await darkPool.connect(solver).matchIntentsBlind(sell.intentId, buy.intentId);
    const receipt = await tx.wait();
    const matchId = receipt.logs
      .map((l: any) => {
        try {
          return darkPool.interface.parseLog(l);
        } catch {
          return null;
        }
      })
      .find((e: any) => e && e.name === "BlindDarkPoolMatched").args.matchId;

    const rec = await darkPool.getMatchReceipt(matchId);
    const matchedBool = await fhevm.userDecryptEbool(rec.matched, darkPoolAddress, seller);
    const settledPrice = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      rec.settledPrice,
      darkPoolAddress,
      seller
    );
    const settledQty = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      rec.settledQty,
      darkPoolAddress,
      buyer
    );

    expect(matchedBool).to.equal(false);
    expect(settledPrice).to.equal(0n);
    expect(settledQty).to.equal(0n);
  });

  it("3. rejects Anoma nullifier replay / double-spend on-chain", async function () {
    const { darkPool, darkPoolAddress, seller, buyer, solver } = await deployFixture();

    const sell = await submitIntent(darkPool, darkPoolAddress, seller, true, 900_000n, 1n, "replay-s");
    const buy = await submitIntent(darkPool, darkPoolAddress, buyer, false, 1_100_000n, 1n, "replay-b");
    await (await darkPool.connect(solver).matchIntentsBlind(sell.intentId, buy.intentId)).wait();

    // Attempting to submit another intent reusing the burned nullifier MUST revert
    const enc = await fhevm
      .createEncryptedInput(darkPoolAddress, seller.address)
      .add64(900_000n)
      .add64(1n)
      .encrypt();

    await expect(
      darkPool
        .connect(seller)
        .submitEncryptedIntent(
          true,
          ethers.keccak256(ethers.toUtf8Bytes("new-cm")),
          sell.nullifier,
          enc.handles[0],
          enc.handles[1],
          enc.inputProof
        )
    ).to.be.revertedWithCustomError(darkPool, "NullifierAlreadyBurned");
  });

  it("4. computes exact overflow-proof midpoint at uint64.max without wraparound", async function () {
    const { darkPool, darkPoolAddress, seller, buyer, solver } = await deployFixture();
    const MAX_U64 = (1n << 64n) - 1n;

    const sell = await submitIntent(darkPool, darkPoolAddress, seller, true, MAX_U64 - 2n, 1n, "max-s");
    const buy = await submitIntent(darkPool, darkPoolAddress, buyer, false, MAX_U64, 1n, "max-b");
    const tx = await darkPool.connect(solver).matchIntentsBlind(sell.intentId, buy.intentId);
    const receipt = await tx.wait();
    const matchId = receipt.logs
      .map((l: any) => {
        try {
          return darkPool.interface.parseLog(l);
        } catch {
          return null;
        }
      })
      .find((e: any) => e && e.name === "BlindDarkPoolMatched").args.matchId;

    const rec = await darkPool.getMatchReceipt(matchId);
    const settledPrice = await fhevm.userDecryptEuint(
      FhevmType.euint64,
      rec.settledPrice,
      darkPoolAddress,
      buyer
    );
    expect(settledPrice).to.equal(MAX_U64 - 1n);
  });

  it("5. enforces strict Zama ACL isolation so unauthorized solvers/attackers cannot decrypt matched prices", async function () {
    const { darkPool, darkPoolAddress, seller, buyer, solver, attacker } = await deployFixture();

    const sell = await submitIntent(darkPool, darkPoolAddress, seller, true, 800_000n, 2n, "acl-s");
    const buy = await submitIntent(darkPool, darkPoolAddress, buyer, false, 1_200_000n, 2n, "acl-b");
    const tx = await darkPool.connect(solver).matchIntentsBlind(sell.intentId, buy.intentId);
    const receipt = await tx.wait();
    const matchId = receipt.logs
      .map((l: any) => {
        try {
          return darkPool.interface.parseLog(l);
        } catch {
          return null;
        }
      })
      .find((e: any) => e && e.name === "BlindDarkPoolMatched").args.matchId;

    const rec = await darkPool.getMatchReceipt(matchId);
    // Even the solver who executed matchIntentsBlind CANNOT decrypt the settled price!
    let solverBlocked = false;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint64, rec.settledPrice, darkPoolAddress, solver);
    } catch {
      solverBlocked = true;
    }
    expect(solverBlocked).to.equal(true);

    let attackerBlocked = false;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint64, rec.settledPrice, darkPoolAddress, attacker);
    } catch {
      attackerBlocked = true;
    }
    expect(attackerBlocked).to.equal(true);
  });

  it("6. proves Blind FHE Solvency (FHE.ge) on-chain for scoped verifier without disclosing shielded margin balance", async function () {
    const { usdt, darkPool, darkPoolAddress, seller, verifier } = await deployFixture();

    // Deposit 25.00 USDT into encrypted shielded margin
    await (await usdt.connect(seller).faucetMint(25n * CUSDT)).wait();
    await (await usdt.connect(seller).approve(darkPoolAddress, 25n * CUSDT)).wait();
    await (await darkPool.connect(seller).depositShieldedMargin(25n * CUSDT)).wait();

    // Prove solvency >= 10.00 USDT to scoped verifier (should be TRUE)
    const txTrue = await darkPool.connect(seller).proveBlindSolvency(10n * CUSDT, verifier.address);
    const recTrue = await txTrue.wait();
    const attIdTrue = recTrue.logs
      .map((l: any) => {
        try {
          return darkPool.interface.parseLog(l);
        } catch {
          return null;
        }
      })
      .find((e: any) => e && e.name === "BlindSolvencyAttested").args.attestationId;

    const attTrue = await darkPool.getSolvencyAttestation(attIdTrue);
    const verifierResultTrue = await fhevm.userDecryptEbool(attTrue.isSolvent, darkPoolAddress, verifier);
    expect(verifierResultTrue).to.equal(true);

    // Prove solvency >= 100.00 USDT to scoped verifier (should be FALSE)
    const txFalse = await darkPool.connect(seller).proveBlindSolvency(100n * CUSDT, verifier.address);
    const recFalse = await txFalse.wait();
    const attIdFalse = recFalse.logs
      .map((l: any) => {
        try {
          return darkPool.interface.parseLog(l);
        } catch {
          return null;
        }
      })
      .find((e: any) => e && e.name === "BlindSolvencyAttested").args.attestationId;

    const attFalse = await darkPool.getSolvencyAttestation(attIdFalse);
    const verifierResultFalse = await fhevm.userDecryptEbool(attFalse.isSolvent, darkPoolAddress, verifier);
    expect(verifierResultFalse).to.equal(false);

    // Crucial Privacy Invariant: Verifier CANNOT decrypt the owner's underlying shielded margin balance!
    const marginHandle = await darkPool.shieldedMarginOf(seller.address);
    let balanceHidden = false;
    try {
      await fhevm.userDecryptEuint(FhevmType.euint64, marginHandle, darkPoolAddress, verifier);
    } catch {
      balanceHidden = true;
    }
    expect(balanceHidden).to.equal(true);
  });
});
