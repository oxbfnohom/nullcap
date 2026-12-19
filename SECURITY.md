# NullCap — Security Audit & Cryptographic Threat Model

This document details the security architecture, audited invariants, and adversarial test verification for **NullCapVault** (`Zama FHEVM` on BNB Smart Chain) and the **NullCap Nym Mixnet Gateway**.

---

## 1. Threat Model & Trust Boundaries

| Threat Actor | Capability | NullCap Defense |
| :--- | :--- | :--- |
| **Passive On-Chain Observer / BscScan Scraper** | Reads all BSC transactions, calldata, storage slots, and emitted events | All balances, budgets, per-call caps, cumulative spend, and settled invoice amounts are stored and computed as Zama FHE `euint64` ciphertexts; events emit zero financial numbers. |
| **Malicious x402 API / Prompt-Injection Attacker** | Controls API pricing & response payloads; attempts 100x drain or binary-search probing of hidden limits | Homomorphic `FHE.le(amount, maxPerCall)` + underflow-safe `budgetCap - spent` check + **branchless `FHE.select(approved, amount, 0)`** settles `0` silently without reverting, leaking zero cap information. Optional **Merchant Allowlist** blocks unknown attacker wallets immediately. |
| **Network Traffic / RPC Correlator** | Logs source IPs, HTTP headers, DNS queries, and JSON-RPC timestamps to link Web2 hosts to Web3 wallets | All outbound BSC RPC calls (`ethers` `mixGetUrl`) and external API calls (`mixFetch`) route through **Nym `smolmix` 5-hop Sphinx Mixnet** with encrypted DNS-over-HTTPS inside the tunnel and scrubbed HTTP headers. |
| **Compromised Facilitator / Relayer** | Attempts to replay old authorizations, alter amounts, or redirect funds to a rogue merchant | EIP-712 `X402Settlement` binds `agent`, `merchant`, `resourceHash`, `nonce`, `deadline`, and `amountHandle` to `block.chainid` and `address(this)`. Strict `secp256k1` low-`s` malleability check + per-agent nonce replay tracking. |
| **Compromised Ephemeral AI Agent Key** | Attempts to exceed owner budget, call non-allowlisted merchants, or operate after revocation | Agent never holds owner's private key. Enforced by encrypted `budgetCap`, encrypted `maxPerCall`, optional `merchantAllowlist`, time-bounded `expiresAt`, and owner `revokeAgentPolicy` emergency kill-switch. |

---

## 2. Audited Smart Contract Invariants (`NullCapVault.sol`)

1. **Zero Overflow / Zero Underflow in Encrypted Arithmetic:**
   - Checking `amount <= budgetCap - spent` can underflow if an owner reduces `budgetCap` below existing `spent` via `updateAgentLimits`.
   - **Mitigation:** Contract evaluates `ebool budgetNotExhausted = FHE.le(policy.spent, policy.budgetCap)` first and clamps `remainingBudget = FHE.select(budgetNotExhausted, FHE.sub(policy.budgetCap, policy.spent), 0)`. Verified against both `uint64.max` overflow attacks (Test #8) and post-spend cap reduction underflow attacks (Test #9).
2. **Branchless Side-Channel Resistance:**
   - Rejected invoices (over `maxPerCall`, over `budgetCap`, or insufficient `ownerBalance`) execute the exact same state-update path with `settledAmount = 0`, preventing revert-oracle probing of hidden spending caps (Tests #7, #10, #11).
3. **Atomic Burn + Zama KMS Threshold Proof on ERC-20 Unwrap:**
   - `requestUnwrapERC20` atomically debits encrypted `_balances[msg.sender]` (clamped to available balance) BEFORE marking the burned handle publicly decryptable.
   - `finalizeUnwrapERC20` calls `FHE.checkSignatures(handles, abiEncodedCleartexts, decryptionProof)` and marks `req.finalized = true` before ERC-20 transfer (CEI + `nonReentrant`), preventing double-withdraw races and forged decryption proofs (Tests #3, #4).
4. **Fee-on-Transfer & Reentrancy Protection:**
   - `wrapERC20` verifies exact balance delta (`afterBal - beforeBal == amount`) and all token-touching paths use `nonReentrant` mutex protection (Test #1).
5. **EIP-712 Signature Integrity:**
   - Dynamic `domainSeparator()` binds `block.chainid` and `address(this)` (fork-safe).
   - `_recoverSigner` enforces `signature.length == 65`, `v in {27, 28}`, `s <= SECP256K1_N_HALF`, and `signer != address(0)` (Test #6).
6. **Role-Scoped Zama ACL & Selective Disclosure:**
   - `ownerBalance` readable only by `owner`; `merchantBalance` readable only by `merchant`; receipts readable only by `owner` and `merchant` unless explicitly shared via `grantAuditorReceiptAccess(receiptId, auditor)` (Test #15).

---

## 3. Adversarial Verification Matrix

All 18 adversarial & functional tests in `contracts/test/NullCapVault.test.ts` (including on-chain attacker contracts `NullCapAttacker.sol` and `ReentrantMockToken.sol`) pass against Zama's `@fhevm/hardhat-plugin`:

- **Test #1:** ERC-20 `MockUSDT` wrap into encrypted `cUSDT` + zero-amount rejection
- **Test #2:** Branchless `transferConfidential` (valid transfer + over-balance 0-leak clamp)
- **Test #3:** Full 2-step Zama KMS-verified unwrap (`requestUnwrapERC20` -> `publicDecrypt` -> `finalizeUnwrapERC20`) + double-finalize replay rejection
- **Test #4:** Over-balance unwrap clamped to `0 USDT` via KMS proof
- **Test #5:** Gasless Facilitator EIP-712 x402 settlement + encrypted receipt decryption
- **Test #6:** Expired EIP-712 deadline & forged attacker signature rejection
- **Test #7:** 50 cUSDT Prompt-Injection / Rogue API drain blocked branchlessly (`0` settled)
- **Test #8:** `uint64.max` arithmetic overflow wraparound attack defeated
- **Test #9:** Underflow attack when owner lowers `budgetCap` below existing `spent` defeated
- **Test #10:** Exact boundary (`amount == maxPerCall == remainingBudget`) + `+1 micro-unit` rejection
- **Test #11:** Solvency enforcement when `ownerBalance < policy.budgetCap`
- **Test #12:** Scoped Merchant Allowlist blocking prompt-injected attacker merchant
- **Test #13:** Time-bounded policy expiry (`expiresAt`) enforcement
- **Test #14:** Policy ownership hijack protection, unauthorized revocation block, nonce replay block, and emergency kill-switch
- **Test #15:** Scoped Compliance Selective Disclosure (single receipt & policy audit) with unauthorized-granter rejection
- **Test #16:** On-chain `NullCapAttacker.sol` blocked from stealing or re-delegating a victim's encrypted balance handle via `FHE.allow`
- **Test #17:** On-chain `NullCapAttacker.sol` blocked from stealing encrypted receipt or budget policy handles
- **Test #18:** Adversarial `ReentrantMockToken.sol` ERC-20 callback reentrancy blocked during `wrapERC20` via `ReentrancyBlocked`

---

## 4. Known Scope Boundaries & Mainnet Roadmap

- **Public Metadata Visibility:** On-chain addresses (`agent`, `merchant`, `resourceHash`) and `totalAttempts` remain visible on EVM public state; pairing NullCap with ephemeral agent wallets and Nym Mixnet prevents linking these addresses to real-world IPs or primary treasuries.
- **Mainnet Audit Prerequisite:** Before holding real mainnet liquidity on BSC Mainnet (`chainId: 56`), run external third-party Solidity + FHE circuit audit and configure multisig governance for contract upgrades/emergency pause if needed.
