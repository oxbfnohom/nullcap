<div align="center">

# NullCap

### Confidential spending layer, 5-hop mixnet RPC shield & anti-drain firewall for BNB Chain

**Give autonomous AI agents encrypted spending limits (`Zama FHEVM`), hide every RPC dry-run behind a 5-hop `Nym Mixnet`, send zero-leak `AnomaPay` ARM intents, and block 16 wallet-drainer vectors before you sign.**
No plaintext balance or limit ever leaks on-chain. Live on BSC Testnet (Chain ID 97).

<br/>

[![Built on Zama FHEVM](https://img.shields.io/badge/Built%20on-Zama%20FHEVM-FFD208?style=for-the-badge&labelColor=111827)](https://docs.zama.ai/protocol)
[![Nym 5-Hop Mixnet](https://img.shields.io/badge/Network-Nym%205--Hop%20Mixnet-FB6E4E?style=for-the-badge&labelColor=111827)](https://nym.com/)
[![AnomaPay SDK](https://img.shields.io/badge/Intents-AnomaPay%20Rust--WASM-EF4444?style=for-the-badge&labelColor=111827)](https://anoma.net/)
[![BNB Chain Testnet](https://img.shields.io/badge/BNB%20Chain-Testnet%2097-F0B90B?style=for-the-badge&labelColor=111827)](https://testnet.bscscan.com/)
[![MCP Spec](https://img.shields.io/badge/MCP-22%20Live%20Tools-38BDF8?style=for-the-badge&labelColor=111827)](#connect-real-ai-agents-mcp-22-tools)

[![Live App](https://img.shields.io/badge/Live%20Demo-nullcap--livid.vercel.app-22c55e?style=flat-square)](https://nullcap-livid.vercel.app)
[![Contracts](https://img.shields.io/badge/contracts-4%20exact__match-success?style=flat-square)](#deployed-contracts-bsc-testnet-97)
[![Live TXs](https://img.shields.io/badge/BSC%20Testnet%20proofs-30%20verified%20TXs-38bdf8?style=flat-square)](#live-on-chain-proofs-30-verified-txs)
[![Tests](https://img.shields.io/badge/tests-88%2F88%20passing-brightgreen?style=flat-square)](#testing--verification)
[![License](https://img.shields.io/badge/license-MIT-blue?style=flat-square)](./LICENSE)

**[Live App](https://nullcap-livid.vercel.app) · [Deployed Contracts](#deployed-contracts-bsc-testnet-97) · [30 On-Chain Proofs](#live-on-chain-proofs-30-verified-txs) · [How It Works](#how-it-works--fhe-native-engineering) · [MCP Setup](#connect-real-ai-agents-mcp-22-tools) · [Testing](#testing--verification) · [Submission Docs](./docs/HACKATHON_SUBMISSION.md)**

</div>

---

## Table of Contents

- [Why NullCap](#why-nullcap)
- [Target Hackathon Tracks](#target-hackathon-tracks)
- [Architecture & Product Preview](#architecture--product-preview)
- [How It Works — FHE-Native Engineering](#how-it-works--fhe-native-engineering)
- [What's Hidden vs Public (Zama ACL)](#whats-hidden-vs-public-zama-acl)
- [Deployed Contracts (BSC Testnet 97)](#deployed-contracts-bsc-testnet-97)
- [Live On-Chain Proofs (30 Verified TXs)](#live-on-chain-proofs-30-verified-txs)
- [Connect Real AI Agents (MCP, 22 Tools)](#connect-real-ai-agents-mcp-22-tools)
- [Honest Execution Scope](#honest-execution-scope)
- [Local Development & Production Deploy](#local-development--production-deploy)
- [Testing & Verification](#testing--verification)
- [Limitations & Mainnet Roadmap](#limitations--mainnet-roadmap)

---

## Why NullCap

Every autonomous AI agent and DeFi wallet on BNB Chain faces **four simultaneous failures**:

1. **Every balance, cap, and salary is public.** On BscScan, rogue x402 APIs and MEV bots can inspect your exact spending limit, probe it down to `cap - 1 wei`, front-run sealed bids, or infer *when* your agent trades via gas-timing correlation.
2. **Direct RPC calls leak your IP and intent.** Calling `eth_call` or `eth_sendRawTransaction` over standard HTTPS exposes your host IP, headers, and pending trades to RPC providers before a transaction even lands.
3. **Shielded privacy feels unusable.** Everyday users cannot easily see which 5/5 fields leak on a public transfer versus what stays hidden behind commitments, nullifiers, and PayAddresses.
4. **One bad signature empties the wallet.** Prompt-injection hijacks, Cyrillic homoglyph phishing, Permit2 batch drains, Seaport `$0` Dutch traps, and **EIP-7702 `chainId=0` sweeper delegations** drain naked EOAs in one click.

> **NullCap combines the missing layers into one stack:** encrypted on-chain spending policy (`Zama FHEVM`), 5-hop network unlinkability (`Nym Mixnet`), effortless shielded UX (`AnomaPay` Rust-WASM ARM), and 16-vector anti-drain + 0-gas EIP-7702 rescue — all callable by humans in a browser or by any AI agent via **22 live MCP tools**.

---

## Target Hackathon Tracks

Built for the **BNB Chain Privacy Hackathon** (Dec 15, 2026 – Jan 15, 2027). NullCap integrates all three privacy partners end-to-end into one working stack:

### 1. Zama — Confidential Onchain Finance
*Goal: Show what becomes possible when balances, spending limits, and payouts stay encrypted on-chain.*
- **4 Sourcify `exact_match` contracts live on BSC Testnet (Chain 97):** `NullCapVault`, `NullCapDarkPool`, `NullCapAegis`, and `MockUSDT` — backed by **25 confirmed Zama FHEVM + KMS transactions**.
- **Anti-probing AI agent wallets:** Virtual cards enforce encrypted `euint64` per-call caps, total budgets, and rolling velocity windows. A rogue `$50` prompt-injection hijack silently settles to `$0.00` via `FHE.select` without reverting or revealing the limit.
- **Exact `0`-gas timing indistinguishability (Phantom Chaff):** Decoy `enc(0.00 cUSDT)` and real `enc(0.50 cUSDT)` transactions both consume **exactly `531,103 gas`** on BscScan, hiding *when* an agent actually spends.
- **Confidential finance suite:** Atomic batch payroll (per-recipient Zama ACL), sealed-bid auctions (`FHE.gt` + `eaddress` winner), homomorphic dark-pool midpoint matching, blind solvency proofs (`FHE.ge`), honeypot tripwire silent quarantine, blind A2A escrow, and multi-agent syndicate pools.

### 2. Nym — Network Privacy for Wallets, Apps & Agents
*Goal: Stop RPC nodes and API providers from logging user IPs, headers, and pending trade intent.*
- **5-hop Sphinx mixnet built into the RPC proxy:** Embeds `@nymproject/mix-fetch` (smolmix WASM) directly behind `POST /rpc/bsc-testnet` and `POST /rpc/bsc-mainnet` with an **RLP-decoding anti-drain firewall** that inspects raw transactions before broadcast.
- **1-click wallet protection:** Users add the Nym-shielded BSC Testnet RPC to MetaMask in one click and inspect live tunnel status (honestly reporting live vs warming/direct fallback states).
- **Zero-Day Shadow-Fork Simulator:** Runs live `eth_getCode` opcode fingerprinting and `eth_call` dry-runs over the 5-hop mixnet so RPC providers never link your IP to the contract you are simulating.

### 3. AnomaPay — Onchain Privacy Made Easy
*Goal: Make shielded payments understandable and usable in two clicks, even for non-technical users.*
- **Official Rust-WASM SDK integration:** Uses `@anomaorg/anoma-app-sdk@2.0.1` + `@anomaorg/arm-bindings` to generate and validate real **135-byte CRC32 `PayAddress` identities** in one click.
- **Live BSC `ProtocolAdapter` ARM proofs:** Compiles genuine transfer resource commitments and single-spend nullifiers bound to AnomaPay's deployed BSC adapter (`0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68`).
- **Clear visual learning UX:** Side-by-side **Public BscScan (`5/5 exposed`) vs AnomaPay Shielded (`0/5 exposed`)** comparator plus 2-click shareable **Private Payment Links & QR Invoices** so anyone grasps what stays private immediately.

---

## Architecture & Product Preview

![NullCap v2.1.0 Full-Stack Architecture](./docs/architecture.svg)

Every transaction, RPC call, and AI agent payment flows through **5 clear protection stages** from left to right:

| Step | Layer | Plain-Language Purpose | Under the Hood |
| :--- | :--- | :--- | :--- |
| **1** | **PII & Secret Scrubber** | Prevents private data from ever leaving your machine. | `@nullcap/sdk` strips emails, host IPs, private keys, API tokens, and sensitive HTTP headers before transmission. |
| **2** | **16-Vector Anti-Drain Firewall** | Stops scams and drainer signatures before your wallet popup opens. | Checks EIP-7702 sweepers, unlimited `approve`/Permit2, Seaport `$0` Dutch traps, Safe takeovers, CREATE2 spenders, and Cyrillic/Punycode phishing domains with zero false positives on normal trades. |
| **3** | **Nym 5-Hop Sphinx Mixnet** | Hides your real IP address from RPC nodes and API servers. | Routes requests via `@nymproject/mix-fetch` (Entry Gateway → 3 Mix Nodes → Exit IPR) with RLP pre-broadcast checks inside `/rpc/bsc-testnet`. |
| **4** | **Zama FHEVM Smart Contracts** | Keeps balances, limits, bids, and salaries encrypted on BSC Testnet (97). | `NullCapVault`, `NullCapDarkPool`, and `NullCapAegis` compute directly on `euint64` / `ebool` / `eaddress` ciphertexts using branchless `FHE.select` and `FHE.allow`. |
| **5** | **Zama KMS Relayer (Gateway `10901`)** | Lets only authorized people decrypt their own data. | Owners decrypt balances via EIP-712 signature; compliance auditors receive a scoped viewing key for **1 single receipt** — strangers see only opaque handles. |

| Dashboard (AI Card & Live Packet Flow) | 16-Vector Anti-Drain Shield |
| :---: | :---: |
| ![NullCap AI Card — Zama ERC-7984 Vault & Live Cryptographic Packet Flow](./docs/shots/nullcap-dashboard.png) | ![NullCap All-in-One 16-Vector Anti-Drain Shield](./docs/shots/nullcap-antidrain-safe.png) |
| **Universal 1-Click MCP Hub (22 Tools)** | **Stealth Lab (Dark-Pool, Aegis & AnomaPay)** |
| ![NullCap Universal 1-Click MCP Hub](./docs/shots/nullcap-mcp-hub.png) | ![NullCap Stealth Lab](./docs/shots/nullcap-stealth-lab.png) |

---

## How It Works — FHE-Native Engineering

The hard problems we solved directly in ciphertext and transport layers:

1. **Exact `0`-Gas Timing Indistinguishability (Phantom Chaff — Live Chain 97 Proof):**
   Even when amounts are encrypted, MEV bots track *when* an agent sends a transaction. `NullCapVault` fuses constant-gas `enc(0.00 cUSDT)` decoys with synchronized Nym Sphinx cover-traffic bursts (`H = log₂(N)` Shannon entropy). On BscScan, **TX #15 (`0.00 cUSDT` decoy)** and **TX #16 (`0.50 cUSDT` real spend)** both consume **exactly `531,103 gas`**.
2. **Branchless Anti-Probing Caps & Rolling Velocity Window:**
   A `$50` prompt-injection hijack or rapid micro-drain loop never reverts with a leaky error string — `FHE.select` silently clamps settlement to `0.00 cUSDT` while enforcing encrypted `maxPerCall`, `budgetCap - spent`, owner solvency, and a rolling-window velocity cap.
3. **Overflow-Proof Homomorphic Dark-Pool (`NullCapDarkPool.sol`):**
   Computes the encrypted midpoint `(ask >> 1) + (bid >> 1) + ((ask & bid) & 1)` under `FHE.le(ask, bid)` without `uint64` wraparound, burns both Anoma nullifiers on match, and verifies **Blind Solvency (`FHE.ge`)** without revealing whether the treasury holds `$10` or `$5M`.
4. **Silent Honeypot Tripwire & Quarantine (`NullCapAegis.sol`):**
   Crossing a hidden `euint64` honeypot threshold latches an encrypted `ebool isCompromised = TRUE` on-chain with no revert — silently jailing later legitimate `$0.50` spends to `0.00 cUSDT` until the owner resets quarantine.
5. **Security-Hardened Gateway & Zero-False-Positive Firewall:**
   Clean-room 16-vector engine benchmarked against `MetaMask/eth-phishing-detect`, `ScamSniffer`, and `RevokeCash` (zero untrusted dependencies). Hardened against 4 HIGH, 10 MEDIUM, and 8 LOW audit findings — including 18-decimal normal approval/permit decoding (`>= 2^255` threshold), trusted-attestor verification, fail-closed `NULLCAP_ADMIN_API_KEY` (`timingSafeEqual`) in production, on-chain receipt verification before marking live revokes clean, strict EIP-4361 SIWE parsing, caller-scoped idempotency, mutex deadlock prevention, and corrupt-snapshot write protection.

---

## What's Hidden vs Public (Zama ACL)

| Actor | Sees On-Chain | Decryption Permission |
| :--- | :--- | :--- |
| **Public BscScan / MEV Bot** | Opaque `euint64` / `ebool` / `eaddress` handles only | None (`0%` plaintext amount or cap leakage) |
| **AI Agent (`defi-sniper.ai`)** | Branchless `FHE.select` execution result | Cannot inspect or probe hidden `budgetCap`, `maxPerCall`, or tripwire |
| **Vault Owner** | Decrypted balances, active policies & quarantine status | Full EIP-712 Zama KMS User Decrypt (`Gateway 10901`) |
| **Compliance Auditor** | Single authorized receipt handle | Scoped `FHE.allow(receipt)` for 1 transaction only |

---

## Deployed Contracts (BSC Testnet 97)

| Contract | Address | Verification & Explorer |
| :--- | :--- | :--- |
| **`NullCapVault`** *(ERC-7984 + Velocity Cap + Payroll + Sealed Auction)* | `0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe` | [BscScan](https://testnet.bscscan.com/address/0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe) · [Sourcify `exact_match`](https://repo.sourcify.dev/97/0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe) |
| **`NullCapDarkPool`** *(FHE Dark-Pool Midpoint + Blind Solvency `FHE.ge`)* | `0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0` | [BscScan](https://testnet.bscscan.com/address/0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0) · [Sourcify `exact_match`](https://repo.sourcify.dev/97/0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0) |
| **`NullCapAegis`** *(FHE Tripwire + Blind Escrow + Syndicate Pool)* | `0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca` | [BscScan](https://testnet.bscscan.com/address/0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca) · [Sourcify `exact_match`](https://repo.sourcify.dev/97/0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca) |
| **`MockUSDT`** *(6-dec ERC-20 Underlying)* | `0xE173004B83FC165f2623373A64b33832956a6506` | [BscScan](https://testnet.bscscan.com/address/0xE173004B83FC165f2623373A64b33832956a6506) · [Sourcify `exact_match`](https://repo.sourcify.dev/97/0xE173004B83FC165f2623373A64b33832956a6506) |
| **Zama Coprocessor** (`BNB_FHEVM_EXECUTOR`) | `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08` | [BscScan](https://testnet.bscscan.com/address/0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08) (Protocol ID `10001`) |
| **Zama ACL** (`BNB_ACL_HOST`) | `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36` | [BscScan](https://testnet.bscscan.com/address/0x9Adac873Ae2f737AF011f0778305Cff0B220ac36) |
| **Zama KMS** (`BNB_KMS_VERIFIER`) | `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB` | [BscScan](https://testnet.bscscan.com/address/0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB) |
| **Zama Wrapper Registry** (`BNB_TOKEN_WRAPPER_REGISTRY`) | `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43` | [BscScan](https://testnet.bscscan.com/address/0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43) |
| **Zama `cUSDCMock`** *(ERC-7984 Reference)* | `0xbD875FBC6048461f703691793049Da082CeF9e78` | [BscScan](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) |
| **AnomaPay Live BSC `ProtocolAdapter`** *(Chain 56)* | `0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68` | [BscScan](https://bscscan.com/address/0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68) (`@anomaorg/anoma-app-sdk@2.0.1`) |

---

## Live On-Chain Proofs (30 Verified TXs)

### 1. Real Zama FHEVM + `@zama-fhe/sdk@3.9.2` + KMS Decryption (`25 Live TXs`)
Manifest: [`contracts/deployments/live-zama-fhe-proof-chain-97.json`](./contracts/deployments/live-zama-fhe-proof-chain-97.json)

| # | Step | Live BSC Testnet TX | KMS-Verified Result |
| :--- | :--- | :--- | :--- |
| 1 | Wrap `50.00 USDT` → Encrypted `cUSDT` | [`0x4972...622d`](https://testnet.bscscan.com/tx/0x497221ac247d402b00e94489b629058da514c5495a85c9cc351289588522622d) | `euint64` handle `0xcce1...00610500` created |
| 2 | Encrypted Policy (`10` cap / `2` maxPerCall) | [`0x9641...3562`](https://testnet.bscscan.com/tx/0x96411bc614a739e6b3ec2da732933205903309a30694af51b612f0cc55a43562) | ZK Input Proof verified by `BNB_INPUT_VERIFIER` |
| 3 | Encrypted Anti-Loop Velocity Cap (`1.50/hr`) | [`0x5d25...b994`](https://testnet.bscscan.com/tx/0x5d256fd63f6c7b3350544879113091565fb8145b9e697c001d999f16aef2b994) | Rolling-window anti-loop cap active on-chain |
| 4 | Valid Confidential x402 Payment (`1.00 cUSDT`) | [`0xeb55...bd63`](https://testnet.bscscan.com/tx/0xeb557c95f68c702b6bf5b25fb9278f1664a6652d99c266c781dda3bb3454bd63) | KMS Decrypted: **`1.00 cUSDT` (`APPROVED`)** |
| 5 | Rogue `$50` Prompt-Injection Attack | [`0x5a0e...5928`](https://testnet.bscscan.com/tx/0x5a0ed1adba60cc5c02f2d12b6d507e9ef052bdb3576ba8ea791679d1d67c5928) | KMS Decrypted: **`0.00 cUSDT` (`BLOCKED`)** |
| 6 | Rapid Loop Drain (`$1 #2` in same hour) | [`0xbcbd...9050`](https://testnet.bscscan.com/tx/0xbcbd916576293b0231bfe7781da4656afbfa2b33dc87ec794c9d46587e3d9050) | KMS Decrypted: **`0.00 cUSDT` (`VELOCITY BLOCKED`)** |
| 7 | Request Unwrap (`1.00 cUSDT` Burn Handle) | [`0x960c...f142`](https://testnet.bscscan.com/tx/0x960c29e63d7718ba7ccba5ecba3d1f2f3a95c918532a76aa7c1fbbfe88d3f142) | Handle `0xdaca...00610500` marked decryptable |
| 8 | Finalize Unwrap via Zama KMS Proof | [`0x3450...94b1`](https://testnet.bscscan.com/tx/0x3450c005bcd2ccc4f6ccfb21e8d97a290da5bb033895731fc0b6b397308f94b1) | `FHE.checkSignatures` verified → **`+1.00 USDT`** |
| 9 | Confidential Batch Payroll (`2.00 + 3.00 cUSDT`) | [`0xd730...be8e`](https://testnet.bscscan.com/tx/0xd730d60f71c01c2864158f31a41bd89bbed0b2451d7066ec8fef08a7feaabe8e) | Atomic 2-recipient payout (per-recipient ACL) |
| 10 | Sealed-Bid Agent Auction Created | [`0xcea4...15f1`](https://testnet.bscscan.com/tx/0xcea4504c656645f383239665c702cba93d3749d70a0f83f2ea97a4c5e91c15f1) | `FHE.gt` + `FHE.select` + `eaddress` winner |
| 11 | Encrypted Sealed Bid (`5.00 cUSDT`) | [`0x3bf1...25d3`](https://testnet.bscscan.com/tx/0x3bf1cfc2744cd71fcef9d89bfc9c4685ae04d2dc94f13ca46596bc90c0cc25d3) | Homomorphically balance-clamped & hidden |
| 12 | Sealed-Bid Finalize & KMS Winner Reveal | [`0xde42...3ff2`](https://testnet.bscscan.com/tx/0xde420ff51ad3596b52f33d5b4af3817130e1a19da67a030f6b61c80500ef3ff2) | Winner **`0x0358...3F9b` (`5.00 cUSDT`)** |
| 13 | Compliance Selective Disclosure (`FHE.allow`) | [`0xde69...61bc`](https://testnet.bscscan.com/tx/0xde698a89a69f63dc2e00e3658878423ec0e8bf919eab40882f34b678714261bc) | Scoped auditor viewing key granted for 1 receipt |
| 14 | Private Payment Link (`confidentialTransfer`) | [`0xcbe9...b2ef`](https://testnet.bscscan.com/tx/0xcbe9315d5d05a405959632a6a68abf69cd48ab8aaabf7b8a69c88f2c2a24b2ef) | ERC-7984 encrypted transfer (`0x1935...610500`) |
| 15 | **Phantom Chaff DECOY (`enc(0.00)`)** | [`0x34bd...6847`](https://testnet.bscscan.com/tx/0x34bdfac3cae6a8c5b08611efff49f2be898df2b1635db403641ba791da7c6847) | Block `#149240093` · **`531,103 gas`** |
| 16 | **Phantom Chaff REAL (`enc(0.50)`)** | [`0x425f...e11a`](https://testnet.bscscan.com/tx/0x425fa24e68efc5804a069217dbd52b7825f2fa923436efe56fb05d2546a3e11a) | Block `#149240122` · **`531,103 gas` (0-gas diff!)** |
| 17 | On-Chain Dark-Pool SELL (`enc(0.80) × 2`) | [`0x1188...93bf`](https://testnet.bscscan.com/tx/0x118850de9d362b6b86a09326515fc43c37a798c3d7b40ff55d3b487c5a1c93bf) | Block `#149347616` · Anoma commitment + nullifier |
| 18 | On-Chain Dark-Pool BUY (`enc(1.20) × 2`) | [`0xdc34...d2d2`](https://testnet.bscscan.com/tx/0xdc34267a009a8128270f9f09ab14d4d62f2a176a5ecfce28aea61096dcc0d2d2) | Block `#149347653` · Encrypted BUY intent stored |
| 19 | Homomorphic Dark-Pool Match | [`0x911e...5d55`](https://testnet.bscscan.com/tx/0x911e642120607afe6592ed3ad93afd60cd50ee1618e08a2b14c689f8ae5d5d55) | KMS: **`matched=TRUE`, `1.00 cUSDT` midpoint, 2 nullifiers burned** |
| 20 | Blind FHE Solvency (`FHE.ge`) | [`0xbe74...535c`](https://testnet.bscscan.com/tx/0xbe7454f7293bf7876ee9640f8fdc3cfae2cf4c33e877739712b0eeec75bf535c) | KMS: **`SOLVENT >= 10.00 cUSDT`** (exact `$25` hidden) |
| 21 | Aegis Tripwire Normal Spend (`$1.00`) | [`0xc23c...893c`](https://testnet.bscscan.com/tx/0xc23c2a2516bc7657804d6271a72aa94d3fa76ac7f26f87653bb1710c00b9893c) | KMS: **`1.00 cUSDT`** (`isCompromised = FALSE`) |
| 22 | Aegis Honeypot Trap Hit (`$50.00`) | [`0xb6f1...8f87`](https://testnet.bscscan.com/tx/0xb6f18c5e7d104ec2bd10139ee24a43475954f6bafd8e8d8f88ac34eb9ddd8f87) | KMS: **`0.00 cUSDT` + `isCompromised = TRUE`** |
| 23 | Aegis Silent Quarantine Jail (`$0.50`) | [`0x1235...5dae`](https://testnet.bscscan.com/tx/0x123519e14c694c82d57c0488a5f7fd96cbd8aa462fb55a8dd1934ef3573d5dae) | Legal `$0.50` **silently jailed → `0.00 cUSDT`** |
| 24 | Aegis Blind AI Escrow (`Score 74`) | [`0xcbee...45ad`](https://testnet.bscscan.com/tx/0xcbee5ea947887c310d56d4a3fd81720cc229805dbc4d3b68b1b72ad4d45245ad) | Mid-tier **`2.00` payout + `3.00` refund** |
| 25 | Aegis Confidential Syndicate (`$4 + $6`) | [`0x1941...49fc`](https://testnet.bscscan.com/tx/0x19415608fdfd165d20ac73db632981829a0e89e593fe481f6d5465c2d21c49fc) | **`10.00 >= $9.00 targetMet=TRUE`** (0% peer leak) |

### 2. Sponsored Type-4 (`0x04`) EIP-7702 0-Gas Sweeper Rescue (`5 Live TXs`)
Manifest: [`contracts/deployments/live-eip7702-rescue-proof-chain-97.json`](./contracts/deployments/live-eip7702-rescue-proof-chain-97.json)

| Step | Live BSC Testnet TX | Verified On-Chain State |
| :--- | :--- | :--- |
| 1. Deploy `Malicious7702Forwarder` Sweeper | [`0xfb5d...e596`](https://testnet.bscscan.com/tx/0xfb5de68cc121375a6db68e2a4ed0e0bbaa5f63b03e51666b01dbb0b099d4e596) | Auto-sweeps incoming native BNB in same TX |
| 2. Type-4 Infect Victim EOA (`0.0000 tBNB`) | [`0x30c3...408e`](https://testnet.bscscan.com/tx/0x30c3ce7e225c61d3ad6e88b80713c50c046429f1ff167a7f41906ae9d85a408e) | `eth_getCode` = **`0xef0100dfdbc8f956...`** |
| 3. Trap Test: Send `0.001 tBNB` to Victim | [`0x2162...9c30`](https://testnet.bscscan.com/tx/0x2162b3ac50dec97fc230365f04c00bd052a317e77a7073e41979d8076e299c30) | Victim balance = **`0 tBNB` (auto-swept)** |
| 4. **NullCap Sponsored Type-4 Clear (0 Gas)** | [`0x8564...b230`](https://testnet.bscscan.com/tx/0x8564b0e87753f5d0af434e0f71bbcf09c5a84b38b3db513fbdf7342292fdb230) | `eth_getCode` reset to **`0x`** (sponsor paid gas) |
| 5. Post-Rescue Deposit (`0.001 tBNB`) | [`0xf4e8...2712`](https://testnet.bscscan.com/tx/0xf4e88f4b74c57715ba4aeec78bb281a1440ee6e34a85ee4f629d081f2fd92712) | Victim balance = **`0.001 tBNB` (safe)** |

---

## Connect Real AI Agents (MCP, 22 Tools)

Spec **`2025-03-26`** compliant (`Remote HTTP + Stdio`, `22 tools`, `3 resources`, `3 prompts`). Open **`FINANCE & MCP → 3. Create Card & Real MCP`** in the UI for 1-click copy, or use directly:

**Claude Code (1-line CLI)**
```bash
claude mcp add --transport http nullcap http://127.0.0.1:4020/mcp
```

**OpenAI Codex (`~/.codex/config.toml`)**
```toml
[mcp_servers.nullcap]
url = "http://127.0.0.1:4020/mcp"
enabled = true
```

**Hermes Agent (`~/.hermes/config.yaml`)**
```yaml
mcp_servers:
  nullcap:
    url: "http://127.0.0.1:4020/mcp"
    transport: "streamable-http"
    tools:
      - nullcap_smart_antidrain
      - nullcap_pay_x402
```

**Cursor / Windsurf / Claude Desktop / VS Code / Cline / Zed**
```json
{
  "mcpServers": {
    "nullcap": {
      "url": "http://127.0.0.1:4020/mcp"
    }
  }
}
```
*(Stdio-only clients: `"command": "npx", "args": ["-y", "mcp-remote", "http://127.0.0.1:4020/mcp"]`.)*

---

## Honest Execution Scope

We keep the boundary between live on-chain verification and instant local demo crystal clear:

| Surface | Mode | What Actually Happens |
| :--- | :--- | :--- |
| **30 BscScan Proof TXs (`#1–#25` FHE + `5` Rescue)** | **Live On-Chain (Chain 97)** | Confirmed on BSC Testnet across 4 Sourcify `exact_match` contracts & decrypted via Zama Gateway `10901` |
| **Hosted Vercel Frontend (`nullcap-livid.vercel.app`)** | **Live Static App + Client Fallback** | Works 24/7 with no wallet required: interactive Docs (`/docs`), 5-step guide, EIP-6963 multi-wallet connect, verified Chain 97 snapshot, and deterministic client-side anti-drain checks |
| **Local / Docker Backend (`server/`, `Dockerfile`, `render.yaml`)** | **Live Express v2.1.0 + Nym + KMS + MCP** | Native SQLite WAL (`AES-256-GCM` keys at rest), EIP-4361 SIWE auth, `@nymproject/mix-fetch` RPC proxy, Rust-WASM AnomaPay ARM bridge, and 22-tool MCP server. Mixnet evidence strictly reports actual live tunnel state (never fabricates routing when warming/offline) |
| **Instant Playground Buttons (`SIMPLE MODE` / `AI CARD`)** | **Local FHE Mirror** | Sub-second mirror of `NullCapVault.sol` branchless logic so judges can test `$50` hijacks and velocity caps without spending tBNB |

---

## Local Development & Production Deploy

```bash
# 1. Run full monorepo verification (88/88 tests + server typecheck + web build)
npm run verify:all

# 2. Terminal 1 — Start backend + Nym Mixnet proxy + 22-tool MCP server
npm run server:dev

# 3. Terminal 2 — Start web dashboard (http://localhost:5173)
npm run web:dev

# 4. Run live AI Agent & MCP stdio demos
node examples/ai-agent-quickstart.mjs
node examples/mcp-live-demo.mjs
```

- **Production configs included:** `web/vercel.json` (Vercel frontend), `Dockerfile` (`node:24-slim`), `render.yaml` (`WEB_ORIGIN` + auto-generated `NULLCAP_ADMIN_API_KEY`), and `fly.toml`.
- **No VPS required for hackathon evaluation** — Vercel runs continuously for judges, and the full Docker backend starts locally in one command (`npm run server:dev`).

---

## Testing & Verification

| Package | Suite | Result |
| :--- | :--- | :--- |
| **`contracts/`** | Hardhat + `@fhevm/solidity` (`NullCapVault`, `NullCapDarkPool`, `NullCapAegis`, Rescue) | **`37/37 PASS`** |
| **`server/`** | Express v2.1.0, RPC firewall, SIWE, persistence, stealth, dark-pool, Aegis & **security audit regressions** | **`34/34 PASS`** |
| **`sdk/`** | `@nullcap/sdk` x402 v2, EIP-712, pre-sign guard & PII scrubber | **`9/9 PASS`** |
| **`extension/`** | Chrome / Brave / Edge Manifest V3 anti-drain extension | **`8/8 PASS`** |
| **Total (`npm run verify:all`)** | Contracts + Server + SDK + Extension + `tsc --noEmit` + `vite build` | **`88/88 PASS`** |

---

## Limitations & Mainnet Roadmap

- **Current testnet scope:** Deployed on BSC Testnet (Chain 97) with `MockUSDT`. AnomaPay live shielded transfers rely on Heliax indexer/credentials when moving beyond local ARM resource compilation and verification.
- **Production hardening path (Chain 97 → BSC Mainnet 56):**
  1. Swap `MockUSDT` → canonical BSC USDT (`0x55d398326f99059fF775485246999027B3197955`) and Zama Mainnet `ACL` / `Coprocessor` / `KMSVerifier` addresses (zero Solidity logic rewrites).
  2. Move the optional Chain 97 sponsor key to an HSM / AWS KMS signer and host `nullcap.db` on a persistent encrypted volume (or Postgres).
  3. Complete an independent external Solidity + FHE ACL security audit before mainnet liquidity launch.

<div align="center">

**[MIT License](./LICENSE)** · Built for the **BNB Chain Privacy Hackathon** with **Zama**, **Nym** & **AnomaPay**

[Submission & X Thread](./docs/HACKATHON_SUBMISSION.md) · [Video Pitch Script](./docs/VIDEO_PITCH_SCRIPT.md) · [Architecture](./docs/ARCHITECTURE.md)

</div>
