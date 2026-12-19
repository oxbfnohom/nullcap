// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, ebool, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "./ZamaBscConfig.sol";

interface IERC20DarkPool {
    function balanceOf(address account) external view returns (uint256);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

/**
 * @title NullCapDarkPool
 * @notice On-chain Zero-Leakage FHE Dark-Pool (Anoma Resource Commitments + Single-Spend Nullifiers)
 *         and Blind FHE Solvency Attestation contract for BNB Smart Chain (Zama FHEVM).
 *
 * Security Guarantees:
 * 1. Overflow-Proof Homomorphic Midpoint Matching: executes `FHE.le(ask, bid)` and computes the fair
 *    encrypted midpoint `(ask >> 1) + (bid >> 1) + ((ask & bid) & 1)` entirely on ciphertext with
 *    zero overflow even at `type(uint64).max` and zero solver spread extraction.
 * 2. Branchless Zero-Leakage Settlement: when `ask > bid`, settles `0` silently without reverting so
 *    counterparties and MEV observers never learn each other's reserve prices.
 * 3. On-Chain Anoma Resource Commitments & Single-Spend Nullifiers: prevents intent replay / double-spend.
 * 4. Blind FHE Solvency Attestation: computes `FHE.ge(shieldedMargin, publicThreshold)` on-chain and
 *    grants Zama ACL (`FHE.allow`) strictly to the single `ebool` verdict — never the underlying balance.
 */
contract NullCapDarkPool is ZamaBscConfig {
    IERC20DarkPool public immutable underlyingToken;

    uint256 private _reentrancyLock = 1;
    uint64 private _intentNonce;
    uint64 private _matchNonce;
    uint64 private _solvencyNonce;

    struct EncryptedIntent {
        address trader;
        bool isSell;
        bool active;
        bytes32 resourceCommitment; // Anoma ARM Resource Commitment (32 bytes)
        bytes32 nullifierHash;      // Anoma ARM Single-Spend Nullifier (32 bytes)
        uint64 createdAt;
        euint64 limitPrice;         // Encrypted limit price (6 decimals cUSDT)
        euint64 quantity;           // Encrypted order quantity
    }

    struct BlindMatchReceipt {
        bytes32 sellIntentId;
        bytes32 buyIntentId;
        address seller;
        address buyer;
        bytes32 sellNullifier;
        bytes32 buyNullifier;
        uint64 matchedAt;
        ebool matched;
        euint64 settledPrice;
        euint64 settledQty;
    }

    struct SolvencyAttestation {
        address owner;
        address verifier; // address(0) = publicly decryptable boolean proof
        uint64 publicThreshold;
        uint64 attestedAt;
        ebool isSolvent;
    }

    mapping(address => euint64) private _shieldedMargin;
    mapping(bytes32 => EncryptedIntent) private _intents;
    mapping(bytes32 => bool) public usedNullifiers;
    mapping(bytes32 => BlindMatchReceipt) private _matches;
    mapping(bytes32 => SolvencyAttestation) private _attestations;

    event ShieldedMarginDeposited(address indexed owner, uint64 timestamp);
    event EncryptedIntentCommitted(
        bytes32 indexed intentId,
        address indexed trader,
        bool isSell,
        bytes32 indexed resourceCommitment,
        bytes32 nullifierHash
    );
    event BlindDarkPoolMatched(
        bytes32 indexed matchId,
        bytes32 indexed sellIntentId,
        bytes32 indexed buyIntentId,
        bytes32 sellNullifier,
        bytes32 buyNullifier,
        uint64 timestamp
    );
    event BlindSolvencyAttested(
        bytes32 indexed attestationId,
        address indexed owner,
        address indexed verifier,
        uint64 publicThreshold,
        uint64 timestamp
    );

    error ZeroAddress();
    error ZeroAmount();
    error ReentrancyBlocked();
    error TokenTransferFailed();
    error FeeOnTransferUnsupported();
    error InvalidCommitment();
    error InvalidNullifier();
    error NullifierAlreadyBurned();
    error IntentNotActive();
    error InvalidIntentSides();

    modifier nonReentrant() {
        if (_reentrancyLock != 1) revert ReentrancyBlocked();
        _reentrancyLock = 2;
        _;
        _reentrancyLock = 1;
    }

    constructor(address underlyingTokenAddress) {
        if (underlyingTokenAddress == address(0)) revert ZeroAddress();
        underlyingToken = IERC20DarkPool(underlyingTokenAddress);
    }

    /**
     * @notice Deposits ERC-20 stablecoin (e.g. MockUSDT) into encrypted shielded margin for blind solvency proofs.
     */
    function depositShieldedMargin(uint64 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();
        uint256 beforeBal = underlyingToken.balanceOf(address(this));
        bool ok = underlyingToken.transferFrom(msg.sender, address(this), amount);
        if (!ok) revert TokenTransferFailed();
        uint256 afterBal = underlyingToken.balanceOf(address(this));
        if (afterBal - beforeBal != amount) revert FeeOnTransferUnsupported();

        euint64 current = _getOrInitZero(_shieldedMargin[msg.sender]);
        euint64 updated = FHE.add(current, FHE.asEuint64(amount));
        _shieldedMargin[msg.sender] = updated;
        FHE.allowThis(updated);
        FHE.allow(updated, msg.sender);

        emit ShieldedMarginDeposited(msg.sender, uint64(block.timestamp));
    }

    /**
     * @notice Commits an encrypted BUY or SELL Dark-Pool intent paired with an Anoma ARM Resource Commitment
     *         and single-spend Nullifier hash.
     */
    function submitEncryptedIntent(
        bool isSell,
        bytes32 resourceCommitment,
        bytes32 nullifierHash,
        externalEuint64 encPrice,
        externalEuint64 encQty,
        bytes calldata inputProof
    ) external nonReentrant returns (bytes32 intentId) {
        if (resourceCommitment == bytes32(0)) revert InvalidCommitment();
        if (nullifierHash == bytes32(0)) revert InvalidNullifier();
        if (usedNullifiers[nullifierHash]) revert NullifierAlreadyBurned();

        euint64 limitPrice = FHE.fromExternal(encPrice, inputProof);
        euint64 quantity = FHE.fromExternal(encQty, inputProof);

        _intentNonce++;
        intentId = keccak256(
            abi.encodePacked(address(this), msg.sender, _intentNonce, resourceCommitment, nullifierHash)
        );

        _intents[intentId] = EncryptedIntent({
            trader: msg.sender,
            isSell: isSell,
            active: true,
            resourceCommitment: resourceCommitment,
            nullifierHash: nullifierHash,
            createdAt: uint64(block.timestamp),
            limitPrice: limitPrice,
            quantity: quantity
        });

        FHE.allowThis(limitPrice);
        FHE.allow(limitPrice, msg.sender);
        FHE.allowThis(quantity);
        FHE.allow(quantity, msg.sender);

        emit EncryptedIntentCommitted(intentId, msg.sender, isSell, resourceCommitment, nullifierHash);
    }

    /**
     * @notice Matches one encrypted SELL intent against one encrypted BUY intent homomorphically.
     *         Computes `FHE.le(ask, bid)` and overflow-proof midpoint `(ask >> 1) + (bid >> 1) + ((ask & bid) & 1)`.
     *         If unmatched, settles `0` branchlessly so neither counterparty's limit price leaks.
     */
    function matchIntentsBlind(
        bytes32 sellIntentId,
        bytes32 buyIntentId
    ) external nonReentrant returns (bytes32 matchId) {
        EncryptedIntent storage sell = _intents[sellIntentId];
        EncryptedIntent storage buy = _intents[buyIntentId];

        if (!sell.active || !buy.active) revert IntentNotActive();
        if (!sell.isSell || buy.isSell) revert InvalidIntentSides();
        if (usedNullifiers[sell.nullifierHash] || usedNullifiers[buy.nullifierHash]) {
            revert NullifierAlreadyBurned();
        }

        // Burn both Anoma single-spend nullifiers on-chain
        sell.active = false;
        buy.active = false;
        usedNullifiers[sell.nullifierHash] = true;
        usedNullifiers[buy.nullifierHash] = true;

        // 1. Homomorphic price crossing check: ask <= bid
        ebool isMatch = FHE.le(sell.limitPrice, buy.limitPrice);

        // 2. Overflow-proof fair encrypted midpoint: (a >> 1) + (b >> 1) + ((a & b) & 1)
        euint64 halfAsk = FHE.shr(sell.limitPrice, uint8(1));
        euint64 halfBid = FHE.shr(buy.limitPrice, uint8(1));
        euint64 carry = FHE.and(FHE.and(sell.limitPrice, buy.limitPrice), FHE.asEuint64(1));
        euint64 midpoint = FHE.add(FHE.add(halfAsk, halfBid), carry);

        // 3. Matched quantity = min(sell.qty, buy.qty)
        euint64 minQty = FHE.select(FHE.le(sell.quantity, buy.quantity), sell.quantity, buy.quantity);

        // 4. Branchless zero-leakage outputs
        euint64 zero = FHE.asEuint64(0);
        euint64 settledPrice = FHE.select(isMatch, midpoint, zero);
        euint64 settledQty = FHE.select(isMatch, minQty, zero);

        _matchNonce++;
        matchId = keccak256(abi.encodePacked(address(this), _matchNonce, sellIntentId, buyIntentId));

        _matches[matchId] = BlindMatchReceipt({
            sellIntentId: sellIntentId,
            buyIntentId: buyIntentId,
            seller: sell.trader,
            buyer: buy.trader,
            sellNullifier: sell.nullifierHash,
            buyNullifier: buy.nullifierHash,
            matchedAt: uint64(block.timestamp),
            matched: isMatch,
            settledPrice: settledPrice,
            settledQty: settledQty
        });

        // Grant Zama ACL strictly to contract + matched counterparties (0% solver/public price visibility)
        FHE.allowThis(isMatch);
        FHE.allow(isMatch, sell.trader);
        FHE.allow(isMatch, buy.trader);

        FHE.allowThis(settledPrice);
        FHE.allow(settledPrice, sell.trader);
        FHE.allow(settledPrice, buy.trader);

        FHE.allowThis(settledQty);
        FHE.allow(settledQty, sell.trader);
        FHE.allow(settledQty, buy.trader);

        emit BlindDarkPoolMatched(
            matchId,
            sellIntentId,
            buyIntentId,
            sell.nullifierHash,
            buy.nullifierHash,
            uint64(block.timestamp)
        );
    }

    /**
     * @notice Proves on-chain via Zama FHEVM that `shieldedMargin[msg.sender] >= publicThreshold`
     *         without disclosing the owner's actual balance.
     *         If `verifier == address(0)`, marks ONLY the boolean result publicly decryptable via KMS;
     *         otherwise grants scoped Zama ACL strictly to `msg.sender` and `verifier`.
     */
    function proveBlindSolvency(
        uint64 publicThreshold,
        address verifier
    ) external nonReentrant returns (bytes32 attestationId) {
        if (publicThreshold == 0) revert ZeroAmount();

        euint64 bal = _getOrInitZero(_shieldedMargin[msg.sender]);
        ebool isSolvent = FHE.ge(bal, FHE.asEuint64(publicThreshold));

        _solvencyNonce++;
        attestationId = keccak256(
            abi.encodePacked(address(this), msg.sender, verifier, publicThreshold, _solvencyNonce)
        );

        _attestations[attestationId] = SolvencyAttestation({
            owner: msg.sender,
            verifier: verifier,
            publicThreshold: publicThreshold,
            attestedAt: uint64(block.timestamp),
            isSolvent: isSolvent
        });

        FHE.allowThis(isSolvent);
        FHE.allow(isSolvent, msg.sender);
        if (verifier == address(0)) {
            FHE.makePubliclyDecryptable(isSolvent);
        } else {
            FHE.allow(isSolvent, verifier);
        }

        emit BlindSolvencyAttested(
            attestationId,
            msg.sender,
            verifier,
            publicThreshold,
            uint64(block.timestamp)
        );
    }

    // -------------------------------------------------------------------------
    // Views
    // -------------------------------------------------------------------------

    function shieldedMarginOf(address account) external view returns (euint64) {
        return _shieldedMargin[account];
    }

    function getIntent(bytes32 intentId)
        external
        view
        returns (
            address trader,
            bool isSell,
            bool active,
            bytes32 resourceCommitment,
            bytes32 nullifierHash,
            uint64 createdAt,
            euint64 limitPrice,
            euint64 quantity
        )
    {
        EncryptedIntent storage it = _intents[intentId];
        return (
            it.trader,
            it.isSell,
            it.active,
            it.resourceCommitment,
            it.nullifierHash,
            it.createdAt,
            it.limitPrice,
            it.quantity
        );
    }

    function getMatchReceipt(bytes32 matchId)
        external
        view
        returns (
            bytes32 sellIntentId,
            bytes32 buyIntentId,
            address seller,
            address buyer,
            bytes32 sellNullifier,
            bytes32 buyNullifier,
            uint64 matchedAt,
            ebool matched,
            euint64 settledPrice,
            euint64 settledQty
        )
    {
        BlindMatchReceipt storage m = _matches[matchId];
        return (
            m.sellIntentId,
            m.buyIntentId,
            m.seller,
            m.buyer,
            m.sellNullifier,
            m.buyNullifier,
            m.matchedAt,
            m.matched,
            m.settledPrice,
            m.settledQty
        );
    }

    function getSolvencyAttestation(bytes32 attestationId)
        external
        view
        returns (
            address owner,
            address verifier,
            uint64 publicThreshold,
            uint64 attestedAt,
            ebool isSolvent
        )
    {
        SolvencyAttestation storage a = _attestations[attestationId];
        return (a.owner, a.verifier, a.publicThreshold, a.attestedAt, a.isSolvent);
    }

    function _getOrInitZero(euint64 val) internal returns (euint64) {
        return FHE.isInitialized(val) ? val : FHE.asEuint64(0);
    }
}
