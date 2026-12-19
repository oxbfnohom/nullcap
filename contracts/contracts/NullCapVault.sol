// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, eaddress, ebool, euint32, euint64, externalEuint64} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaBscConfig} from "./ZamaBscConfig.sol";

interface IERC20Minimal {
    function balanceOf(address account) external view returns (uint256);
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

/**
 * @title NullCapVault
 * @notice Production-hardened Confidential x402 / B402 Payment Firewall & Encrypted Budget Vault
 *         for BNB Chain AI Agents, powered by Zama FHEVM (BSC Testnet 97 / BSC Mainnet 56).
 *
 * Security Guarantees:
 * 1. Real Homomorphic Policy Firewall: enforces encrypted `maxPerCall` (anti prompt-injection drain),
 *    underflow/overflow-proof encrypted `budgetCap - spent`, and encrypted owner solvency entirely on ciphertext.
 * 2. Branchless Settlement: rejected over-limit invoices settle `0` silently so malicious APIs cannot
 *    binary-search or probe hidden spending ceilings via revert side-channels.
 * 3. Real ERC-20 Wrap & KMS-Verified Unwrap: wraps standard ERC-20 stablecoins into encrypted `cUSDT`
 *    and unwraps via 2-step Zama KMS threshold proof (`makePubliclyDecryptable` + `FHE.checkSignatures`).
 * 4. Defense-in-Depth: optional scoped Merchant Allowlist, time-bounded policy expiry, EIP-712 signature
 *    malleability protection, per-agent nonce replay guard, emergency kill-switch, and Zama ACL selective disclosure.
 */
contract NullCapVault is ZamaBscConfig {
    string public constant name = "NullCap Confidential USDT";
    string public constant symbol = "cUSDT";
    uint8 public constant decimals = 6;

    uint256 private constant SECP256K1_N_HALF =
        0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    bytes32 public constant X402_SETTLEMENT_TYPEHASH =
        keccak256(
            "X402Settlement(address agent,address merchant,bytes32 resourceHash,bytes32 nonce,uint256 deadline,bytes32 amountHandle)"
        );

    bytes32 private constant EIP712_DOMAIN_TYPEHASH =
        keccak256("EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)");

    IERC20Minimal public immutable underlyingToken;

    uint256 private _reentrancyLock = 1;
    uint64 private _unwrapNonce;
    uint64 private _auctionNonce;

    struct AgentPolicy {
        address owner;
        bool active;
        bool enforceAllowlist;
        uint64 expiresAt; // 0 = no expiry; otherwise unix timestamp ceiling
        string agentLabel; // Optional ERC-8004 URI or .ai Agent ID metadata
        euint64 budgetCap; // Encrypted lifetime budget ceiling (6 decimals)
        euint64 maxPerCall; // Encrypted max charge per single x402 call
        euint64 spent; // Encrypted cumulative settled spend
        euint32 approvedCalls; // Encrypted count of approved settlements
        uint32 totalAttempts; // Public count of settlement attempts
    }

    struct VelocityPolicy {
        uint64 windowDuration; // 0 = disabled; e.g. 3600 = 1h rolling anti-loop window
        uint64 windowStart;
        euint64 windowCap; // Encrypted max cumulative spend within windowDuration
        euint64 windowSpent; // Encrypted cumulative spend inside current window
    }

    struct ConfidentialReceipt {
        address owner;
        address agent;
        address merchant;
        bytes32 resourceHash;
        uint64 timestamp;
        euint64 settledAmount;
        ebool approved;
    }

    struct UnwrapRequest {
        address recipient;
        euint64 encryptedAmount;
        bool finalized;
    }

    struct SealedAuction {
        address creator;
        string itemLabel;
        uint64 endTime;
        uint32 bidCount;
        bool finalized;
        euint64 highestBid;
        eaddress highestBidder;
    }

    /// @dev Encrypted cUSDT balances (6 decimals: 1_000_000 = 1.00 cUSDT)
    mapping(address => euint64) private _balances;

    /// @dev Agent address => Confidential spending policy
    mapping(address => AgentPolicy) private _policies;

    /// @dev Agent address => Encrypted rolling-window velocity policy (anti prompt-injection loop drain)
    mapping(address => VelocityPolicy) private _velocityPolicies;

    /// @dev Agent address => Merchant address => Allowed flag (when policy.enforceAllowlist == true)
    mapping(address => mapping(address => bool)) public merchantAllowlist;

    /// @dev Replay protection: keccak256(agent, nonce) => used
    mapping(bytes32 => bool) public usedNonces;

    /// @dev Settlement receipt ID => ConfidentialReceipt
    mapping(bytes32 => ConfidentialReceipt) private _receipts;

    /// @dev Unwrap request ID => UnwrapRequest (2-step KMS-verified ERC-20 withdrawal)
    mapping(bytes32 => UnwrapRequest) private _unwrapRequests;

    /// @dev Confidential Sealed-Bid Agent RFQ / Auction state
    mapping(bytes32 => SealedAuction) private _auctions;
    mapping(bytes32 => mapping(address => bool)) public hasBidInAuction;
    mapping(bytes32 => mapping(address => euint64)) private _auctionBids;

    /// @dev Events intentionally omit all plaintext financial amounts and limits
    event ConfidentialWrapped(address indexed account, uint64 timestamp);
    event ConfidentialTransfer(address indexed from, address indexed to, uint64 timestamp);
    event ConfidentialTransferHandle(address indexed from, address indexed to, bytes32 indexed amountHandle);
    event ConfidentialBatchPayout(address indexed sender, uint32 recipientCount, uint64 timestamp);
    event SealedAuctionCreated(bytes32 indexed auctionId, address indexed creator, string itemLabel, uint64 endTime);
    event SealedBidSubmitted(bytes32 indexed auctionId, address indexed bidder, uint32 bidCount);
    event SealedAuctionFinalized(bytes32 indexed auctionId, bytes32 highestBidHandle, bytes32 highestBidderHandle);
    event UnwrapRequested(bytes32 indexed unwrapId, address indexed recipient, bytes32 amountHandle);
    event UnwrapFinalized(bytes32 indexed unwrapId, address indexed recipient, uint64 amount);
    event AgentPolicyConfigured(
        address indexed owner,
        address indexed agent,
        string agentLabel,
        bool enforceAllowlist,
        uint64 expiresAt
    );
    event AgentLimitsUpdated(address indexed owner, address indexed agent, uint64 expiresAt);
    event AgentVelocityConfigured(address indexed owner, address indexed agent, uint64 windowDuration);
    event AgentPolicyRevoked(address indexed owner, address indexed agent);
    event MerchantAllowlistUpdated(address indexed agent, address indexed merchant, bool allowed);
    event X402ConfidentialSettled(
        bytes32 indexed receiptId,
        address indexed agent,
        address indexed merchant,
        bytes32 resourceHash,
        uint64 timestamp
    );
    event AuditorAccessGranted(bytes32 indexed targetId, address indexed granter, address indexed auditor);

    error ZeroAddress();
    error ZeroAmount();
    error ReentrancyBlocked();
    error TokenTransferFailed();
    error FeeOnTransferUnsupported();
    error NotPolicyOwner();
    error PolicyInactive();
    error PolicyExpired();
    error PolicyAlreadyOwned();
    error MerchantNotAllowlisted();
    error NonceAlreadyUsed();
    error AuthorizationExpired();
    error InvalidSignature();
    error ReceiptNotFound();
    error UnauthorizedReceiptAccess();
    error UnwrapNotFound();
    error UnwrapAlreadyFinalized();
    error UnauthorizedCiphertextAccess();
    error InvalidBatchSize();
    error AuctionNotFound();
    error AuctionClosed();
    error AlreadyBid();
    error NotAuctionCreator();

    modifier nonReentrant() {
        if (_reentrancyLock != 1) revert ReentrancyBlocked();
        _reentrancyLock = 2;
        _;
        _reentrancyLock = 1;
    }

    constructor(address _underlyingToken) {
        if (_underlyingToken == address(0)) revert ZeroAddress();
        underlyingToken = IERC20Minimal(_underlyingToken);
    }

    /**
     * @notice Returns the EIP-712 domain separator bound to the active chainId and contract address.
     */
    function domainSeparator() public view returns (bytes32) {
        return
            keccak256(
                abi.encode(
                    EIP712_DOMAIN_TYPEHASH,
                    keccak256(bytes("NullCapVault")),
                    keccak256(bytes("1")),
                    block.chainid,
                    address(this)
                )
            );
    }

    // -------------------------------------------------------------------------
    // 1. ERC-20 Wrap, Confidential Transfer & KMS-Verified Unwrap
    // -------------------------------------------------------------------------

    /**
     * @notice Wraps standard ERC-20 stablecoin (USDT) into confidential encrypted `cUSDT`.
     * @dev Rejects fee-on-transfer tokens via exact balance-delta verification.
     */
    function wrapERC20(uint64 amount) external nonReentrant {
        if (amount == 0) revert ZeroAmount();

        uint256 beforeBal = underlyingToken.balanceOf(address(this));
        bool ok = underlyingToken.transferFrom(msg.sender, address(this), amount);
        if (!ok) revert TokenTransferFailed();
        uint256 afterBal = underlyingToken.balanceOf(address(this));
        if (afterBal - beforeBal != amount) revert FeeOnTransferUnsupported();

        euint64 current = _getOrInitZero(_balances[msg.sender]);
        euint64 updated = FHE.add(current, FHE.asEuint64(amount));

        _balances[msg.sender] = updated;
        FHE.allowThis(updated);
        FHE.allow(updated, msg.sender);

        emit ConfidentialWrapped(msg.sender, uint64(block.timestamp));
    }

    /**
     * @notice Transfers encrypted `cUSDT` privately (e.g., Merchant moving API revenue to cold wallet).
     * @dev Branchless: if `amount > senderBalance`, settles `0` silently without balance oracle leak.
     */
    function transferConfidential(
        address to,
        externalEuint64 encAmount,
        bytes calldata inputProof
    ) external nonReentrant {
        _transferEncrypted(msg.sender, to, FHE.fromExternal(encAmount, inputProof));
    }

    /**
     * @notice ERC-7984 canonical external confidential transfer returning the encrypted transfer handle
     *         with transient ACL access for gas-efficient single-tx DeFi/AI composability.
     */
    function confidentialTransfer(
        address to,
        externalEuint64 encryptedAmount,
        bytes calldata inputProof
    ) external nonReentrant returns (euint64 transferred) {
        return _transferEncrypted(msg.sender, to, FHE.fromExternal(encryptedAmount, inputProof));
    }

    /**
     * @notice ERC-7984 composable confidential transfer using an existing encrypted `euint64` handle.
     * @dev Enforces Zama ACL `FHE.isSenderAllowed` to block unauthorized ciphertext handle injection.
     */
    function confidentialTransfer(
        address to,
        euint64 amount
    ) external nonReentrant returns (euint64 transferred) {
        if (!FHE.isSenderAllowed(amount)) revert UnauthorizedCiphertextAccess();
        return _transferEncrypted(msg.sender, to, amount);
    }

    function _transferEncrypted(
        address from,
        address to,
        euint64 amount
    ) internal returns (euint64 transferred) {
        if (to == address(0)) revert ZeroAddress();
        if (to == from) {
            transferred = FHE.asEuint64(0);
            FHE.allowTransient(transferred, msg.sender);
            return transferred;
        }

        euint64 senderBal = _getOrInitZero(_balances[from]);
        euint64 recipientBal = _getOrInitZero(_balances[to]);

        ebool canSend = FHE.le(amount, senderBal);
        transferred = FHE.select(canSend, amount, FHE.asEuint64(0));

        euint64 newSenderBal = FHE.sub(senderBal, transferred);
        euint64 newRecipientBal = FHE.add(recipientBal, transferred);

        _balances[from] = newSenderBal;
        _balances[to] = newRecipientBal;

        FHE.allowThis(newSenderBal);
        FHE.allow(newSenderBal, from);
        FHE.allowThis(newRecipientBal);
        FHE.allow(newRecipientBal, to);

        FHE.allowThis(transferred);
        FHE.allow(transferred, from);
        FHE.allow(transferred, to);
        FHE.allowTransient(transferred, msg.sender);

        emit ConfidentialTransfer(from, to, uint64(block.timestamp));
        emit ConfidentialTransferHandle(from, to, euint64.unwrap(transferred));
    }

    /**
     * @notice Step 1 of trustless ERC-20 withdrawal: atomically burns encrypted `cUSDT` (clamped to balance)
     *         and marks the burned handle publicly decryptable for Zama KMS threshold proof.
     */
    function requestUnwrapERC20(
        externalEuint64 encAmount,
        bytes calldata inputProof
    ) external nonReentrant returns (bytes32 unwrapId) {
        euint64 reqAmount = FHE.fromExternal(encAmount, inputProof);
        euint64 currentBal = _getOrInitZero(_balances[msg.sender]);

        ebool hasFunds = FHE.le(reqAmount, currentBal);
        euint64 burnAmount = FHE.select(hasFunds, reqAmount, FHE.asEuint64(0));
        euint64 newBal = FHE.sub(currentBal, burnAmount);

        _balances[msg.sender] = newBal;
        FHE.allowThis(newBal);
        FHE.allow(newBal, msg.sender);

        // Allow Zama KMS to produce a verifiable decryption proof for burnAmount only
        FHE.allowThis(burnAmount);
        FHE.makePubliclyDecryptable(burnAmount);

        _unwrapNonce += 1;
        unwrapId = keccak256(abi.encodePacked(msg.sender, _unwrapNonce, block.chainid, address(this)));
        _unwrapRequests[unwrapId] = UnwrapRequest({
            recipient: msg.sender,
            encryptedAmount: burnAmount,
            finalized: false
        });

        emit UnwrapRequested(unwrapId, msg.sender, euint64.unwrap(burnAmount));
    }

    /**
     * @notice Step 2 of trustless ERC-20 withdrawal: verifies Zama KMS decryption proof and releases USDT.
     */
    function finalizeUnwrapERC20(
        bytes32 unwrapId,
        bytes calldata abiEncodedCleartexts,
        bytes calldata decryptionProof
    ) external nonReentrant {
        UnwrapRequest storage req = _unwrapRequests[unwrapId];
        if (req.recipient == address(0)) revert UnwrapNotFound();
        if (req.finalized) revert UnwrapAlreadyFinalized();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = euint64.unwrap(req.encryptedAmount);

        // Cryptographically verifies KMS threshold signatures over the exact burned ciphertext handle
        FHE.checkSignatures(handles, abiEncodedCleartexts, decryptionProof);

        req.finalized = true;
        uint64 clearAmount = abi.decode(abiEncodedCleartexts, (uint64));

        if (clearAmount > 0) {
            bool ok = underlyingToken.transfer(req.recipient, clearAmount);
            if (!ok) revert TokenTransferFailed();
        }

        emit UnwrapFinalized(unwrapId, req.recipient, clearAmount);
    }

    // -------------------------------------------------------------------------
    // 2. AI Agent Encrypted Policy Management & Allowlist Controls
    // -------------------------------------------------------------------------

    /**
     * @notice Configures a fresh AI agent spending policy (resets spent counter to 0).
     */
    function configureAgentPolicy(
        address agent,
        string calldata agentLabel,
        bool enforceAllowlist,
        uint64 expiresAt,
        externalEuint64 encBudgetCap,
        externalEuint64 encMaxPerCall,
        bytes calldata inputProof
    ) external {
        if (agent == address(0)) revert ZeroAddress();

        AgentPolicy storage policy = _policies[agent];
        if (policy.owner != address(0) && policy.owner != msg.sender) {
            revert PolicyAlreadyOwned();
        }

        euint64 budgetCap = FHE.fromExternal(encBudgetCap, inputProof);
        euint64 maxPerCall = FHE.fromExternal(encMaxPerCall, inputProof);
        euint64 zeroSpent = FHE.asEuint64(0);
        euint32 zeroCalls = FHE.asEuint32(0);

        policy.owner = msg.sender;
        policy.active = true;
        policy.enforceAllowlist = enforceAllowlist;
        policy.expiresAt = expiresAt;
        policy.agentLabel = agentLabel;
        policy.budgetCap = budgetCap;
        policy.maxPerCall = maxPerCall;
        policy.spent = zeroSpent;
        policy.approvedCalls = zeroCalls;

        _allowPolicyHandles(policy, msg.sender);

        emit AgentPolicyConfigured(msg.sender, agent, agentLabel, enforceAllowlist, expiresAt);
    }

    /**
     * @notice Updates encrypted budgetCap / maxPerCall / expiry WITHOUT resetting cumulative `spent`.
     * @dev Underflow-safe even if owner lowers `budgetCap` below existing `spent`.
     */
    function updateAgentLimits(
        address agent,
        uint64 newExpiresAt,
        externalEuint64 encBudgetCap,
        externalEuint64 encMaxPerCall,
        bytes calldata inputProof
    ) external {
        AgentPolicy storage policy = _policies[agent];
        if (policy.owner != msg.sender) revert NotPolicyOwner();

        euint64 budgetCap = FHE.fromExternal(encBudgetCap, inputProof);
        euint64 maxPerCall = FHE.fromExternal(encMaxPerCall, inputProof);

        policy.budgetCap = budgetCap;
        policy.maxPerCall = maxPerCall;
        policy.expiresAt = newExpiresAt;

        FHE.allowThis(budgetCap);
        FHE.allow(budgetCap, msg.sender);
        FHE.allowThis(maxPerCall);
        FHE.allow(maxPerCall, msg.sender);

        emit AgentLimitsUpdated(msg.sender, agent, newExpiresAt);
    }

    /**
     * @notice Configures an encrypted rolling-window velocity cap (anti prompt-injection loop drain).
     * @dev Pass `windowDuration == 0` to disable velocity capping.
     */
    function configureAgentVelocity(
        address agent,
        uint64 windowDuration,
        externalEuint64 encWindowCap,
        bytes calldata inputProof
    ) external {
        AgentPolicy storage policy = _policies[agent];
        if (policy.owner != msg.sender) revert NotPolicyOwner();

        VelocityPolicy storage vp = _velocityPolicies[agent];
        if (windowDuration == 0) {
            vp.windowDuration = 0;
            emit AgentVelocityConfigured(msg.sender, agent, 0);
            return;
        }

        euint64 windowCap = FHE.fromExternal(encWindowCap, inputProof);
        euint64 zeroWindowSpent = FHE.asEuint64(0);

        vp.windowDuration = windowDuration;
        vp.windowStart = uint64(block.timestamp);
        vp.windowCap = windowCap;
        vp.windowSpent = zeroWindowSpent;

        FHE.allowThis(windowCap);
        FHE.allow(windowCap, msg.sender);
        FHE.allowThis(zeroWindowSpent);
        FHE.allow(zeroWindowSpent, msg.sender);

        emit AgentVelocityConfigured(msg.sender, agent, windowDuration);
    }

    /**
     * @notice Adds or removes a trusted x402 merchant for a specific AI agent.
     */
    function setMerchantAllowlist(address agent, address merchant, bool allowed) external {
        if (merchant == address(0)) revert ZeroAddress();
        if (_policies[agent].owner != msg.sender) revert NotPolicyOwner();
        merchantAllowlist[agent][merchant] = allowed;
        emit MerchantAllowlistUpdated(agent, merchant, allowed);
    }

    /**
     * @notice Toggles whether merchant allowlist enforcement is required for this agent.
     */
    function setEnforceAllowlist(address agent, bool enforce) external {
        AgentPolicy storage policy = _policies[agent];
        if (policy.owner != msg.sender) revert NotPolicyOwner();
        policy.enforceAllowlist = enforce;
    }

    /**
     * @notice Immediately revokes an AI agent's spending permission (emergency kill-switch).
     */
    function revokeAgentPolicy(address agent) external {
        AgentPolicy storage policy = _policies[agent];
        if (policy.owner != msg.sender) revert NotPolicyOwner();
        policy.active = false;
        emit AgentPolicyRevoked(msg.sender, agent);
    }

    // -------------------------------------------------------------------------
    // 3. Confidential x402 / B402 Settlement Engine (Homomorphic Firewall)
    // -------------------------------------------------------------------------

    function settleX402ByAgent(
        address merchant,
        bytes32 resourceHash,
        bytes32 nonce,
        externalEuint64 encAmount,
        bytes calldata inputProof
    ) external nonReentrant returns (bytes32 receiptId) {
        return _executeSettlement(msg.sender, merchant, resourceHash, nonce, encAmount, inputProof);
    }

    function settleX402Facilitator(
        address agent,
        address merchant,
        bytes32 resourceHash,
        bytes32 nonce,
        uint256 deadline,
        externalEuint64 encAmount,
        bytes calldata inputProof,
        bytes calldata agentSignature
    ) external nonReentrant returns (bytes32 receiptId) {
        if (block.timestamp > deadline) revert AuthorizationExpired();

        bytes32 structHash = keccak256(
            abi.encode(
                X402_SETTLEMENT_TYPEHASH,
                agent,
                merchant,
                resourceHash,
                nonce,
                deadline,
                externalEuint64.unwrap(encAmount)
            )
        );
        bytes32 digest = keccak256(abi.encodePacked("\x19\x01", domainSeparator(), structHash));

        if (_recoverSigner(digest, agentSignature) != agent) {
            revert InvalidSignature();
        }

        return _executeSettlement(agent, merchant, resourceHash, nonce, encAmount, inputProof);
    }

    function _executeSettlement(
        address agent,
        address merchant,
        bytes32 resourceHash,
        bytes32 nonce,
        externalEuint64 encAmount,
        bytes calldata inputProof
    ) internal returns (bytes32 receiptId) {
        if (merchant == address(0)) revert ZeroAddress();

        AgentPolicy storage policy = _policies[agent];
        if (!policy.active || policy.owner == address(0)) revert PolicyInactive();
        if (policy.expiresAt != 0 && block.timestamp > policy.expiresAt) revert PolicyExpired();
        if (policy.enforceAllowlist && !merchantAllowlist[agent][merchant]) {
            revert MerchantNotAllowlisted();
        }

        bytes32 nonceKey = keccak256(abi.encodePacked(agent, nonce));
        if (usedNonces[nonceKey]) revert NonceAlreadyUsed();
        usedNonces[nonceKey] = true;

        address owner = policy.owner;
        euint64 amount = FHE.fromExternal(encAmount, inputProof);
        euint64 ownerBalance = _getOrInitZero(_balances[owner]);
        euint64 merchantBalance = _getOrInitZero(_balances[merchant]);

        // --- HOMOMORPHIC POLICY FIREWALL (100% UNDERFLOW & OVERFLOW PROOF) ---
        // 1. Prompt-Injection / Rogue API Guard: amount <= maxPerCall
        ebool withinPerCall = FHE.le(amount, policy.maxPerCall);

        // 2. Underflow-proof & Overflow-proof Total Budget Guard:
        //    Even if owner lowered budgetCap below spent, budgetNotExhausted clamps remaining to 0.
        ebool budgetNotExhausted = FHE.le(policy.spent, policy.budgetCap);
        euint64 remainingBudget = FHE.select(
            budgetNotExhausted,
            FHE.sub(policy.budgetCap, policy.spent),
            FHE.asEuint64(0)
        );
        ebool withinBudget = FHE.and(budgetNotExhausted, FHE.le(amount, remainingBudget));

        // 3. Solvency Guard: amount <= ownerBalance
        ebool hasBalance = FHE.le(amount, ownerBalance);

        // Combined encrypted verdict
        ebool approved = FHE.and(FHE.and(withinPerCall, withinBudget), hasBalance);

        // 4. Encrypted Rolling-Window Velocity Guard (Anti Prompt-Injection Loop Drain)
        VelocityPolicy storage vp = _velocityPolicies[agent];
        bool hasVelocity = vp.windowDuration > 0;
        bool velocityRolled = false;
        euint64 activeWindowSpent;
        if (hasVelocity) {
            velocityRolled = block.timestamp >= uint256(vp.windowStart) + uint256(vp.windowDuration);
            activeWindowSpent = velocityRolled ? FHE.asEuint64(0) : vp.windowSpent;
            ebool windowNotExhausted = FHE.le(activeWindowSpent, vp.windowCap);
            euint64 remainingWindow = FHE.select(
                windowNotExhausted,
                FHE.sub(vp.windowCap, activeWindowSpent),
                FHE.asEuint64(0)
            );
            ebool withinWindow = FHE.and(windowNotExhausted, FHE.le(amount, remainingWindow));
            approved = FHE.and(approved, withinWindow);
        }

        // Branchless confidential transfer: settles `amount` if approved, else `0`
        euint64 settledAmount = FHE.select(approved, amount, FHE.asEuint64(0));

        if (hasVelocity) {
            if (velocityRolled) {
                vp.windowStart = uint64(block.timestamp);
            }
            euint64 nextWindowSpent = FHE.add(activeWindowSpent, settledAmount);
            vp.windowSpent = nextWindowSpent;
            FHE.allowThis(nextWindowSpent);
            FHE.allow(nextWindowSpent, owner);
        }

        euint64 newOwnerBalance = FHE.sub(ownerBalance, settledAmount);
        euint64 newMerchantBalance = FHE.add(merchantBalance, settledAmount);
        euint64 newSpent = FHE.add(policy.spent, settledAmount);
        euint32 newApprovedCalls = FHE.add(
            policy.approvedCalls,
            FHE.select(approved, FHE.asEuint32(1), FHE.asEuint32(0))
        );

        _balances[owner] = newOwnerBalance;
        _balances[merchant] = newMerchantBalance;
        policy.spent = newSpent;
        policy.approvedCalls = newApprovedCalls;
        policy.totalAttempts += 1;

        // Refresh Zama ACL permissions
        FHE.allowThis(newOwnerBalance);
        FHE.allow(newOwnerBalance, owner);

        FHE.allowThis(newMerchantBalance);
        FHE.allow(newMerchantBalance, merchant);

        FHE.allowThis(newSpent);
        FHE.allow(newSpent, owner);

        FHE.allowThis(newApprovedCalls);
        FHE.allow(newApprovedCalls, owner);

        // Store confidential receipt with role-scoped ACL
        receiptId = keccak256(abi.encodePacked(agent, merchant, resourceHash, nonce, block.chainid));
        _receipts[receiptId] = ConfidentialReceipt({
            owner: owner,
            agent: agent,
            merchant: merchant,
            resourceHash: resourceHash,
            timestamp: uint64(block.timestamp),
            settledAmount: settledAmount,
            approved: approved
        });

        FHE.allowThis(settledAmount);
        FHE.allow(settledAmount, owner);
        FHE.allow(settledAmount, merchant);

        FHE.allowThis(approved);
        FHE.allow(approved, owner);
        FHE.allow(approved, merchant);

        emit X402ConfidentialSettled(receiptId, agent, merchant, resourceHash, uint64(block.timestamp));
    }

    // -------------------------------------------------------------------------
    // 4. Compliance Selective Disclosure (Zama ACL)
    // -------------------------------------------------------------------------

    function grantAuditorReceiptAccess(bytes32 receiptId, address auditor) external {
        if (auditor == address(0)) revert ZeroAddress();
        ConfidentialReceipt storage receipt = _receipts[receiptId];
        if (receipt.owner == address(0)) revert ReceiptNotFound();
        if (msg.sender != receipt.owner && msg.sender != receipt.merchant) {
            revert UnauthorizedReceiptAccess();
        }

        FHE.allow(receipt.settledAmount, auditor);
        FHE.allow(receipt.approved, auditor);

        emit AuditorAccessGranted(receiptId, msg.sender, auditor);
    }

    function grantAuditorPolicyAccess(address agent, address auditor) external {
        if (auditor == address(0)) revert ZeroAddress();
        AgentPolicy storage policy = _policies[agent];
        if (policy.owner != msg.sender) revert NotPolicyOwner();

        FHE.allow(policy.budgetCap, auditor);
        FHE.allow(policy.maxPerCall, auditor);
        FHE.allow(policy.spent, auditor);
        FHE.allow(policy.approvedCalls, auditor);

        emit AuditorAccessGranted(bytes32(uint256(uint160(agent))), msg.sender, auditor);
    }

    // -------------------------------------------------------------------------
    // 4b. Confidential Batch Payroll (Multi-Agent / Team Encrypted Payout)
    // -------------------------------------------------------------------------

    /**
     * @notice Pays up to 10 recipients (AI agents or team payroll) in a single atomic FHE tx.
     * @dev Recipient A cannot decrypt Recipient B's salary. Over-balance batches settle 0 atomically.
     */
    function batchConfidentialTransfer(
        address[] calldata recipients,
        externalEuint64[] calldata encAmounts,
        bytes calldata inputProof
    ) external nonReentrant {
        uint256 len = recipients.length;
        if (len == 0 || len > 10 || len != encAmounts.length) revert InvalidBatchSize();

        euint64[] memory amounts = new euint64[](len);
        euint64 total = FHE.asEuint64(0);
        ebool noOverflow = FHE.asEbool(true);

        for (uint256 i = 0; i < len; i++) {
            if (recipients[i] == address(0)) revert ZeroAddress();
            euint64 amt = FHE.fromExternal(encAmounts[i], inputProof);
            amounts[i] = amt;
            euint64 nextTotal = FHE.add(total, amt);
            noOverflow = FHE.and(noOverflow, FHE.ge(nextTotal, total));
            total = nextTotal;
        }

        euint64 senderBal = _getOrInitZero(_balances[msg.sender]);
        ebool canPayAll = FHE.and(noOverflow, FHE.le(total, senderBal));
        euint64 totalDebit = FHE.select(canPayAll, total, FHE.asEuint64(0));

        euint64 newSenderBal = FHE.sub(senderBal, totalDebit);
        _balances[msg.sender] = newSenderBal;
        FHE.allowThis(newSenderBal);
        FHE.allow(newSenderBal, msg.sender);

        for (uint256 i = 0; i < len; i++) {
            address r = recipients[i];
            euint64 payout = FHE.select(canPayAll, amounts[i], FHE.asEuint64(0));
            euint64 rBal = _getOrInitZero(_balances[r]);
            euint64 nextRBal = FHE.add(rBal, payout);
            _balances[r] = nextRBal;
            FHE.allowThis(nextRBal);
            FHE.allow(nextRBal, r);
        }

        emit ConfidentialBatchPayout(msg.sender, uint32(len), uint64(block.timestamp));
    }

    // -------------------------------------------------------------------------
    // 4c. Confidential Sealed-Bid Agent Auction / Private RFQ (Anti-MEV)
    // -------------------------------------------------------------------------

    /**
     * @notice Creates a confidential sealed-bid auction where losing bids stay encrypted forever.
     */
    function createSealedAuction(
        string calldata itemLabel,
        uint64 biddingDuration
    ) external returns (bytes32 auctionId) {
        _auctionNonce += 1;
        auctionId = keccak256(
            abi.encodePacked(msg.sender, _auctionNonce, block.chainid, address(this))
        );
        uint64 endTime = biddingDuration > 0 ? uint64(block.timestamp) + biddingDuration : 0;

        euint64 zeroBid = FHE.asEuint64(0);
        eaddress zeroBidder = FHE.asEaddress(address(0));
        FHE.allowThis(zeroBid);
        FHE.allowThis(zeroBidder);

        _auctions[auctionId] = SealedAuction({
            creator: msg.sender,
            itemLabel: itemLabel,
            endTime: endTime,
            bidCount: 0,
            finalized: false,
            highestBid: zeroBid,
            highestBidder: zeroBidder
        });

        emit SealedAuctionCreated(auctionId, msg.sender, itemLabel, endTime);
    }

    /**
     * @notice Submits an encrypted bid clamped homomorphically to bidder's cUSDT balance.
     * @dev Updates encrypted highestBid & highestBidder via FHE.gt + FHE.select (zero front-run leak).
     */
    function submitSealedBid(
        bytes32 auctionId,
        externalEuint64 encBid,
        bytes calldata inputProof
    ) external nonReentrant {
        SealedAuction storage a = _auctions[auctionId];
        if (a.creator == address(0)) revert AuctionNotFound();
        if (a.finalized || (a.endTime != 0 && block.timestamp > a.endTime)) revert AuctionClosed();
        if (hasBidInAuction[auctionId][msg.sender]) revert AlreadyBid();

        euint64 bid = FHE.fromExternal(encBid, inputProof);
        euint64 bidderBal = _getOrInitZero(_balances[msg.sender]);
        ebool canAfford = FHE.le(bid, bidderBal);
        euint64 validBid = FHE.select(canAfford, bid, FHE.asEuint64(0));

        ebool isHigher = FHE.gt(validBid, a.highestBid);
        euint64 nextHighestBid = FHE.select(isHigher, validBid, a.highestBid);
        eaddress nextHighestBidder = FHE.select(
            isHigher,
            FHE.asEaddress(msg.sender),
            a.highestBidder
        );

        a.highestBid = nextHighestBid;
        a.highestBidder = nextHighestBidder;
        a.bidCount += 1;
        hasBidInAuction[auctionId][msg.sender] = true;
        _auctionBids[auctionId][msg.sender] = validBid;

        FHE.allowThis(nextHighestBid);
        FHE.allowThis(nextHighestBidder);
        FHE.allowThis(validBid);
        FHE.allow(validBid, msg.sender);

        emit SealedBidSubmitted(auctionId, msg.sender, a.bidCount);
    }

    /**
     * @notice Finalizes the sealed auction and marks ONLY the winning bid & winner publicly decryptable.
     * @dev All losing bids remain permanently private under Zama ACL.
     */
    function finalizeSealedAuction(bytes32 auctionId) external {
        SealedAuction storage a = _auctions[auctionId];
        if (a.creator == address(0)) revert AuctionNotFound();
        if (a.finalized) revert AuctionClosed();
        if (msg.sender != a.creator && (a.endTime == 0 || block.timestamp <= a.endTime)) {
            revert NotAuctionCreator();
        }

        a.finalized = true;
        FHE.makePubliclyDecryptable(a.highestBid);
        FHE.makePubliclyDecryptable(a.highestBidder);

        emit SealedAuctionFinalized(
            auctionId,
            euint64.unwrap(a.highestBid),
            eaddress.unwrap(a.highestBidder)
        );
    }

    function getSealedAuction(bytes32 auctionId)
        external
        view
        returns (
            address creator,
            string memory itemLabel,
            uint64 endTime,
            uint32 bidCount,
            bool finalized,
            euint64 highestBid,
            eaddress highestBidder
        )
    {
        SealedAuction storage a = _auctions[auctionId];
        return (a.creator, a.itemLabel, a.endTime, a.bidCount, a.finalized, a.highestBid, a.highestBidder);
    }

    function getMySealedBid(bytes32 auctionId, address bidder) external view returns (euint64) {
        return _auctionBids[auctionId][bidder];
    }

    // -------------------------------------------------------------------------
    // 5. Read Views (Encrypted Ciphertext Handles)
    // -------------------------------------------------------------------------

    function balanceOf(address account) external view returns (euint64) {
        return _balances[account];
    }

    /**
     * @notice ERC-7984 canonical balance view returning the encrypted `euint64` handle.
     */
    function confidentialBalanceOf(address account) external view returns (euint64) {
        return _balances[account];
    }

    function getAgentPolicyMeta(address agent)
        external
        view
        returns (
            address owner,
            bool active,
            bool enforceAllowlist,
            uint64 expiresAt,
            string memory agentLabel,
            uint32 totalAttempts
        )
    {
        AgentPolicy storage p = _policies[agent];
        return (p.owner, p.active, p.enforceAllowlist, p.expiresAt, p.agentLabel, p.totalAttempts);
    }

    function getAgentPolicyEncrypted(address agent)
        external
        view
        returns (euint64 budgetCap, euint64 maxPerCall, euint64 spent, euint32 approvedCalls)
    {
        AgentPolicy storage p = _policies[agent];
        return (p.budgetCap, p.maxPerCall, p.spent, p.approvedCalls);
    }

    function getAgentVelocityPolicy(address agent)
        external
        view
        returns (uint64 windowDuration, uint64 windowStart, euint64 windowCap, euint64 windowSpent)
    {
        VelocityPolicy storage vp = _velocityPolicies[agent];
        return (vp.windowDuration, vp.windowStart, vp.windowCap, vp.windowSpent);
    }

    function getReceipt(bytes32 receiptId)
        external
        view
        returns (
            address owner,
            address agent,
            address merchant,
            bytes32 resourceHash,
            uint64 timestamp,
            euint64 settledAmount,
            ebool approved
        )
    {
        ConfidentialReceipt storage r = _receipts[receiptId];
        return (r.owner, r.agent, r.merchant, r.resourceHash, r.timestamp, r.settledAmount, r.approved);
    }

    function getUnwrapRequest(bytes32 unwrapId)
        external
        view
        returns (address recipient, euint64 encryptedAmount, bool finalized)
    {
        UnwrapRequest storage u = _unwrapRequests[unwrapId];
        return (u.recipient, u.encryptedAmount, u.finalized);
    }

    function _allowPolicyHandles(AgentPolicy storage policy, address owner) internal {
        FHE.allowThis(policy.budgetCap);
        FHE.allowThis(policy.maxPerCall);
        FHE.allowThis(policy.spent);
        FHE.allowThis(policy.approvedCalls);

        FHE.allow(policy.budgetCap, owner);
        FHE.allow(policy.maxPerCall, owner);
        FHE.allow(policy.spent, owner);
        FHE.allow(policy.approvedCalls, owner);
    }

    function _getOrInitZero(euint64 val) internal returns (euint64) {
        return FHE.isInitialized(val) ? val : FHE.asEuint64(0);
    }

    function _recoverSigner(bytes32 digest, bytes calldata signature) internal pure returns (address) {
        if (signature.length != 65) revert InvalidSignature();
        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := calldataload(signature.offset)
            s := calldataload(add(signature.offset, 32))
            v := byte(0, calldataload(add(signature.offset, 64)))
        }
        if (v < 27) v += 27;
        if (v != 27 && v != 28) revert InvalidSignature();
        if (uint256(s) > SECP256K1_N_HALF) revert InvalidSignature();

        address signer = ecrecover(digest, v, r, s);
        if (signer == address(0)) revert InvalidSignature();
        return signer;
    }
}
