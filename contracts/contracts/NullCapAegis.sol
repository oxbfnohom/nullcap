// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "./ZamaBscConfig.sol";

/**
 * @title NullCapAegis
 * @notice Three world-first Zama FHEVM + Nym + AnomaPay cryptographic primitives for BNB Chain AI agents:
 *   1. Encrypted FHE Honeypot Tripwire & Silent Quarantine (`ebool isCompromised`):
 *      Hidden tripwire threshold permanently jails a hijacked AI agent on-chain WITHOUT reverting —
 *      subsequent spends silently clamp to `0` so attackers never know they were trapped.
 *   2. Blind Performance-Based AI Escrow (A2A Confidential SLA + AnomaPay PayAddress binding):
 *      Computes tiered encrypted payouts (`FHE.ge` + nested `FHE.select`) and underflow-proof refunds
 *      without revealing contract prices, quality scores, or penalties on BscScan.
 *   3. Confidential Multi-Agent Syndicate Pool (Anti-Frontrun Collective Funding):
 *      Sums encrypted agent shares (`FHE.add`) against an encrypted target (`FHE.ge`) so no participant
 *      or MEV observer ever learns another member's capital contribution.
 */
contract NullCapAegis is ZamaBscConfig {
    uint256 private _reentrancyLock = 1;
    uint64 private _spendNonce;
    uint64 private _escrowNonce;
    uint64 private _poolNonce;

    // -------------------------------------------------------------------------
    // 1. Encrypted FHE Honeypot Tripwire & Silent Quarantine
    // -------------------------------------------------------------------------
    struct TripwirePolicy {
        address owner;
        bool active;
        uint32 totalAttempts;
        euint64 normalLimit;       // Encrypted normal max per-call limit
        euint64 tripwireThreshold; // Encrypted hidden honeypot trap threshold
        ebool isCompromised;       // Encrypted silent quarantine state (never visible on BscScan!)
    }

    struct GuardedSpendReceipt {
        address owner;
        address agent;
        uint64 timestamp;
        euint64 settledAmount;
        ebool approved;
        ebool quarantinedAfter;
    }

    mapping(address => TripwirePolicy) private _tripwires;
    mapping(bytes32 => GuardedSpendReceipt) private _spendReceipts;

    event TripwireArmed(address indexed owner, address indexed agent, uint64 timestamp);
    event GuardedSpendProcessed(bytes32 indexed spendId, address indexed agent, uint32 attemptNumber, uint64 timestamp);
    event QuarantineReset(address indexed owner, address indexed agent, uint64 timestamp);

    // -------------------------------------------------------------------------
    // 2. Blind Performance-Based AI Escrow (A2A Confidential SLA)
    // -------------------------------------------------------------------------
    struct BlindEscrow {
        address client;
        address workerAgent;
        bytes32 recipientAnomaPayHash; // keccak256 of recipient's 135-byte AnomaPay PayAddress
        bool settled;
        uint64 createdAt;
        euint64 highScoreThreshold;
        euint64 midScoreThreshold;
        euint64 fullPayout;
        euint64 partialPayout;
        euint64 evaluatedScore;
        euint64 settledPayout;
        euint64 clientRefund;
    }

    mapping(bytes32 => BlindEscrow) private _escrows;

    event BlindEscrowCreated(
        bytes32 indexed escrowId,
        address indexed client,
        address indexed workerAgent,
        bytes32 recipientAnomaPayHash
    );
    event BlindEscrowSettled(bytes32 indexed escrowId, address indexed evaluator, uint64 timestamp);

    // -------------------------------------------------------------------------
    // 3. Confidential Multi-Agent Syndicate Pool
    // -------------------------------------------------------------------------
    struct SyndicatePool {
        address coordinator;
        string label;
        bool finalized;
        uint32 contributorCount;
        uint64 createdAt;
        euint64 targetAmount;
        euint64 totalRaised;
        ebool targetMet;
    }

    mapping(bytes32 => SyndicatePool) private _pools;
    mapping(bytes32 => mapping(address => euint64)) private _poolShares;
    mapping(bytes32 => mapping(bytes32 => bool)) public usedPoolCommitments;

    event SyndicatePoolCreated(bytes32 indexed poolId, address indexed coordinator, string label);
    event SyndicateContributionCommitted(
        bytes32 indexed poolId,
        address indexed contributor,
        bytes32 indexed anomaCommitment,
        uint32 contributorCount
    );
    event SyndicatePoolFinalized(bytes32 indexed poolId, uint32 contributorCount, uint64 timestamp);

    error ZeroAddress();
    error ReentrancyBlocked();
    error NotAuthorized();
    error PolicyNotActive();
    error AlreadySettled();
    error InvalidCommitment();
    error CommitmentAlreadyUsed();

    modifier nonReentrant() {
        if (_reentrancyLock != 1) revert ReentrancyBlocked();
        _reentrancyLock = 2;
        _;
        _reentrancyLock = 1;
    }

    // =========================================================================
    // MODULE 1: ENCRYPTED FHE HONEYPOT TRIPWIRE & SILENT QUARANTINE
    // =========================================================================

    function armTripwirePolicy(
        address agent,
        externalEuint64 encNormalLimit,
        externalEuint64 encTripwireThreshold,
        bytes calldata inputProof
    ) external nonReentrant {
        if (agent == address(0)) revert ZeroAddress();
        TripwirePolicy storage existing = _tripwires[agent];
        if (existing.owner != address(0) && existing.owner != msg.sender) revert NotAuthorized();

        euint64 normalLimit = FHE.fromExternal(encNormalLimit, inputProof);
        euint64 tripwire = FHE.fromExternal(encTripwireThreshold, inputProof);
        ebool cleanState = FHE.asEbool(false);

        _tripwires[agent] = TripwirePolicy({
            owner: msg.sender,
            active: true,
            totalAttempts: 0,
            normalLimit: normalLimit,
            tripwireThreshold: tripwire,
            isCompromised: cleanState
        });

        FHE.allowThis(normalLimit);
        FHE.allow(normalLimit, msg.sender);
        FHE.allowThis(tripwire);
        FHE.allow(tripwire, msg.sender);
        FHE.allowThis(cleanState);
        FHE.allow(cleanState, msg.sender);

        emit TripwireArmed(msg.sender, agent, uint64(block.timestamp));
    }

    /**
     * @notice Processes an encrypted AI agent spend through the hidden FHE Tripwire.
     *         If `amount > tripwireThreshold`, `isCompromised` silently flips to `true` ON-CHAIN
     *         WITHOUT reverting, and all current + future spends silently clamp to `0`.
     */
    function executeGuardedSpend(
        address agent,
        externalEuint64 encAmount,
        bytes calldata inputProof
    ) external nonReentrant returns (bytes32 spendId) {
        TripwirePolicy storage p = _tripwires[agent];
        if (!p.active) revert PolicyNotActive();
        if (msg.sender != agent && msg.sender != p.owner) revert NotAuthorized();

        euint64 amount = FHE.fromExternal(encAmount, inputProof);

        // 1. Check hidden honeypot tripwire & latch encrypted quarantine permanently until owner resets
        ebool trippedNow = FHE.gt(amount, p.tripwireThreshold);
        ebool nextQuarantined = FHE.or(p.isCompromised, trippedNow);
        p.isCompromised = nextQuarantined;

        // 2. Only approve if NOT quarantined AND amount <= normalLimit
        ebool withinNormal = FHE.le(amount, p.normalLimit);
        ebool approved = FHE.and(FHE.not(nextQuarantined), withinNormal);
        euint64 settled = FHE.select(approved, amount, FHE.asEuint64(0));

        p.totalAttempts += 1;
        _spendNonce += 1;
        spendId = keccak256(abi.encodePacked(address(this), agent, _spendNonce, block.timestamp));

        _spendReceipts[spendId] = GuardedSpendReceipt({
            owner: p.owner,
            agent: agent,
            timestamp: uint64(block.timestamp),
            settledAmount: settled,
            approved: approved,
            quarantinedAfter: nextQuarantined
        });

        // Strict Zama ACL: ONLY the owner (not even the potentially compromised agent!) can read quarantine state
        FHE.allowThis(nextQuarantined);
        FHE.allow(nextQuarantined, p.owner);
        FHE.allowThis(settled);
        FHE.allow(settled, p.owner);
        FHE.allowThis(approved);
        FHE.allow(approved, p.owner);

        emit GuardedSpendProcessed(spendId, agent, p.totalAttempts, uint64(block.timestamp));
    }

    function resetQuarantine(address agent) external nonReentrant {
        TripwirePolicy storage p = _tripwires[agent];
        if (p.owner != msg.sender) revert NotAuthorized();
        ebool clean = FHE.asEbool(false);
        p.isCompromised = clean;
        FHE.allowThis(clean);
        FHE.allow(clean, msg.sender);
        emit QuarantineReset(msg.sender, agent, uint64(block.timestamp));
    }

    function getTripwireStatus(address agent)
        external
        view
        returns (address owner, bool active, uint32 totalAttempts, ebool isCompromised)
    {
        TripwirePolicy storage p = _tripwires[agent];
        return (p.owner, p.active, p.totalAttempts, p.isCompromised);
    }

    function getSpendReceipt(bytes32 spendId)
        external
        view
        returns (
            address owner,
            address agent,
            uint64 timestamp,
            euint64 settledAmount,
            ebool approved,
            ebool quarantinedAfter
        )
    {
        GuardedSpendReceipt storage r = _spendReceipts[spendId];
        return (r.owner, r.agent, r.timestamp, r.settledAmount, r.approved, r.quarantinedAfter);
    }

    // =========================================================================
    // MODULE 2: BLIND PERFORMANCE-BASED AI ESCROW (A2A CONFIDENTIAL SLA)
    // =========================================================================

    function createBlindEscrow(
        address workerAgent,
        bytes32 recipientAnomaPayHash,
        externalEuint64 encHighScore,
        externalEuint64 encMidScore,
        externalEuint64 encFullPayout,
        externalEuint64 encPartialPayout,
        bytes calldata inputProof
    ) external nonReentrant returns (bytes32 escrowId) {
        if (workerAgent == address(0)) revert ZeroAddress();
        if (recipientAnomaPayHash == bytes32(0)) revert InvalidCommitment();

        euint64 highScore = FHE.fromExternal(encHighScore, inputProof);
        euint64 midScore = FHE.fromExternal(encMidScore, inputProof);
        euint64 fullPay = FHE.fromExternal(encFullPayout, inputProof);
        // Clamp partialPayout <= fullPayout homomorphically so clientRefund can NEVER underflow
        euint64 rawPartial = FHE.fromExternal(encPartialPayout, inputProof);
        euint64 safePartial = FHE.min(rawPartial, fullPay);

        _escrowNonce += 1;
        escrowId = keccak256(
            abi.encodePacked(address(this), msg.sender, workerAgent, recipientAnomaPayHash, _escrowNonce)
        );

        BlindEscrow storage e = _escrows[escrowId];
        e.client = msg.sender;
        e.workerAgent = workerAgent;
        e.recipientAnomaPayHash = recipientAnomaPayHash;
        e.settled = false;
        e.createdAt = uint64(block.timestamp);
        e.highScoreThreshold = highScore;
        e.midScoreThreshold = midScore;
        e.fullPayout = fullPay;
        e.partialPayout = safePartial;

        FHE.allowThis(highScore);
        FHE.allow(highScore, msg.sender);
        FHE.allowThis(midScore);
        FHE.allow(midScore, msg.sender);
        FHE.allowThis(fullPay);
        FHE.allow(fullPay, msg.sender);
        FHE.allowThis(safePartial);
        FHE.allow(safePartial, msg.sender);

        emit BlindEscrowCreated(escrowId, msg.sender, workerAgent, recipientAnomaPayHash);
    }

    /**
     * @notice Homomorphically evaluates an AI worker's encrypted quality score against the hidden
     *         tiered SLA curve and computes both worker payout and client refund without leakage.
     */
    function evaluateAndSettleEscrow(
        bytes32 escrowId,
        externalEuint64 encActualScore,
        bytes calldata inputProof
    ) external nonReentrant {
        BlindEscrow storage e = _escrows[escrowId];
        if (e.client == address(0)) revert PolicyNotActive();
        if (e.settled) revert AlreadySettled();
        if (msg.sender != e.client) revert NotAuthorized();

        euint64 actualScore = FHE.fromExternal(encActualScore, inputProof);

        ebool hitsHigh = FHE.ge(actualScore, e.highScoreThreshold);
        ebool hitsMid = FHE.ge(actualScore, e.midScoreThreshold);

        euint64 zero = FHE.asEuint64(0);
        euint64 midOrZero = FHE.select(hitsMid, e.partialPayout, zero);
        euint64 payout = FHE.select(hitsHigh, e.fullPayout, midOrZero);
        euint64 refund = FHE.sub(e.fullPayout, payout);

        e.settled = true;
        e.evaluatedScore = actualScore;
        e.settledPayout = payout;
        e.clientRefund = refund;

        FHE.allowThis(actualScore);
        FHE.allow(actualScore, e.client);
        FHE.allow(actualScore, e.workerAgent);

        FHE.allowThis(payout);
        FHE.allow(payout, e.client);
        FHE.allow(payout, e.workerAgent);

        FHE.allowThis(refund);
        FHE.allow(refund, e.client);

        emit BlindEscrowSettled(escrowId, msg.sender, uint64(block.timestamp));
    }

    function getBlindEscrow(bytes32 escrowId)
        external
        view
        returns (
            address client,
            address workerAgent,
            bytes32 recipientAnomaPayHash,
            bool settled,
            euint64 evaluatedScore,
            euint64 settledPayout,
            euint64 clientRefund
        )
    {
        BlindEscrow storage e = _escrows[escrowId];
        return (
            e.client,
            e.workerAgent,
            e.recipientAnomaPayHash,
            e.settled,
            e.evaluatedScore,
            e.settledPayout,
            e.clientRefund
        );
    }

    // =========================================================================
    // MODULE 3: CONFIDENTIAL MULTI-AGENT SYNDICATE POOL
    // =========================================================================

    function createSyndicatePool(
        string calldata label,
        externalEuint64 encTargetAmount,
        bytes calldata inputProof
    ) external nonReentrant returns (bytes32 poolId) {
        euint64 target = FHE.fromExternal(encTargetAmount, inputProof);
        euint64 zeroTotal = FHE.asEuint64(0);
        ebool initialMet = FHE.asEbool(false);

        _poolNonce += 1;
        poolId = keccak256(abi.encodePacked(address(this), msg.sender, _poolNonce, label));

        _pools[poolId] = SyndicatePool({
            coordinator: msg.sender,
            label: label,
            finalized: false,
            contributorCount: 0,
            createdAt: uint64(block.timestamp),
            targetAmount: target,
            totalRaised: zeroTotal,
            targetMet: initialMet
        });

        FHE.allowThis(target);
        FHE.allow(target, msg.sender);
        FHE.allowThis(zeroTotal);
        FHE.allow(zeroTotal, msg.sender);
        FHE.allowThis(initialMet);
        FHE.allow(initialMet, msg.sender);

        emit SyndicatePoolCreated(poolId, msg.sender, label);
    }

    function contributeSyndicateBlind(
        bytes32 poolId,
        bytes32 anomaCommitment,
        externalEuint64 encShare,
        bytes calldata inputProof
    ) external nonReentrant {
        SyndicatePool storage pool = _pools[poolId];
        if (pool.coordinator == address(0)) revert PolicyNotActive();
        if (pool.finalized) revert AlreadySettled();
        if (anomaCommitment == bytes32(0)) revert InvalidCommitment();
        if (usedPoolCommitments[poolId][anomaCommitment]) revert CommitmentAlreadyUsed();

        usedPoolCommitments[poolId][anomaCommitment] = true;

        euint64 share = FHE.fromExternal(encShare, inputProof);
        euint64 prevShare = FHE.isInitialized(_poolShares[poolId][msg.sender])
            ? _poolShares[poolId][msg.sender]
            : FHE.asEuint64(0);

        euint64 nextMemberShare = FHE.add(prevShare, share);
        euint64 nextTotal = FHE.add(pool.totalRaised, share);

        _poolShares[poolId][msg.sender] = nextMemberShare;
        pool.totalRaised = nextTotal;
        pool.contributorCount += 1;

        // Member A can ONLY decrypt their own share — NEVER another member's share!
        FHE.allowThis(nextMemberShare);
        FHE.allow(nextMemberShare, msg.sender);

        FHE.allowThis(nextTotal);
        FHE.allow(nextTotal, pool.coordinator);

        emit SyndicateContributionCommitted(poolId, msg.sender, anomaCommitment, pool.contributorCount);
    }

    function finalizeSyndicateBlind(bytes32 poolId) external nonReentrant {
        SyndicatePool storage pool = _pools[poolId];
        if (pool.coordinator == address(0)) revert PolicyNotActive();
        if (pool.finalized) revert AlreadySettled();
        if (msg.sender != pool.coordinator) revert NotAuthorized();

        ebool met = FHE.ge(pool.totalRaised, pool.targetAmount);
        pool.targetMet = met;
        pool.finalized = true;

        FHE.allowThis(met);
        FHE.allow(met, pool.coordinator);
        FHE.makePubliclyDecryptable(met);

        emit SyndicatePoolFinalized(poolId, pool.contributorCount, uint64(block.timestamp));
    }

    function getSyndicatePool(bytes32 poolId)
        external
        view
        returns (
            address coordinator,
            string memory label,
            bool finalized,
            uint32 contributorCount,
            euint64 totalRaised,
            ebool targetMet
        )
    {
        SyndicatePool storage p = _pools[poolId];
        return (p.coordinator, p.label, p.finalized, p.contributorCount, p.totalRaised, p.targetMet);
    }

    function getMySyndicateShare(bytes32 poolId, address member) external view returns (euint64) {
        return _poolShares[poolId][member];
    }
}
