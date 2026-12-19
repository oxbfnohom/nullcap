# NullCap

**Confidential x402 / B402 Payment Firewall, Private Batch Payroll, Sealed-Bid Agent Auctions, Real MCP Server & Nym Mixnet Gateway on BNB Chain**

Built for the **BNB Chain Privacy Hackathon** (Targeting **Zama — Confidential Onchain Finance ($10k)**, **Nym — Network Privacy for Wallets, Apps, and Agents ($10k)**, and **AnomaPay — Onchain Privacy Made Easy ($10k)**).

- **Live Public App (Vercel):** https://nullcap-livid.vercel.app
- **1-Click Backend Deploy (Render Docker + Nym 5-Hop + SQLite WAL + 22-Tool MCP):** https://render.com/deploy?repo=https://github.com/oxbfnohom/nullcap

---

## Live Verified Deployments on BNB Smart Chain Testnet (Chain ID 97)

| Contract | Live BSC Testnet Address | Verification & Explorer |
| :--- | :--- | :--- |
| **`NullCapVault` (ERC-7984 + Velocity Cap + Batch Payroll + Sealed-Bid Auction)** | `0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe` | [BscScan](https://testnet.bscscan.com/address/0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe) · [Sourcify `exact_match`](https://repo.sourcify.dev/97/0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe) |
| **`NullCapDarkPool` (On-Chain FHE Dark-Pool Midpoint + Blind Solvency `FHE.ge`)** | `0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0` | [BscScan](https://testnet.bscscan.com/address/0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0) · [Sourcify `exact_match`](https://repo.sourcify.dev/97/0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0) |
| **`NullCapAegis` (FHE Honeypot Tripwire + Blind A2A Escrow + Confidential Syndicate)** | `0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca` | [BscScan](https://testnet.bscscan.com/address/0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca) · [Sourcify `exact_match`](https://repo.sourcify.dev/97/0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca) |
| **`MockUSDT` (6-dec ERC-20 Underlying)** | `0xE173004B83FC165f2623373A64b33832956a6506` | [BscScan](https://testnet.bscscan.com/address/0xE173004B83FC165f2623373A64b33832956a6506) · [Sourcify `exact_match`](https://repo.sourcify.dev/97/0xE173004B83FC165f2623373A64b33832956a6506) |
| **Zama Coprocessor (`BNB_FHEVM_EXECUTOR`)** | `0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08` | [BscScan](https://testnet.bscscan.com/address/0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08) (Protocol ID `10001`) |
| **Zama ACL (`BNB_ACL_HOST`)** | `0x9Adac873Ae2f737AF011f0778305Cff0B220ac36` | [BscScan](https://testnet.bscscan.com/address/0x9Adac873Ae2f737AF011f0778305Cff0B220ac36) |
| **Zama KMS (`BNB_KMS_VERIFIER`)** | `0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB` | [BscScan](https://testnet.bscscan.com/address/0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB) |
| **Zama Wrapper Registry (`BNB_TOKEN_WRAPPER_REGISTRY`)** | `0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43` | [BscScan](https://testnet.bscscan.com/address/0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43) (Live Chain 97 Probed) |
| **Zama Official `cUSDCMock` (ERC-7984 Reference)** | `0xbD875FBC6048461f703691793049Da082CeF9e78` | [BscScan](https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78) (Live Chain 97 Probed) |
| **AnomaPay Live BSC `ProtocolAdapter` (Chain 56)** | `0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68` | [BscScan](https://bscscan.com/address/0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68) (`@anomaorg/anoma-app-sdk@2.0.1`) |

---

## Live On-Chain Proofs (Verified on BSC Testnet 97)

### 1. Real Zama FHEVM + `@zama-fhe/sdk@3.9.2` + KMS Decryption Proof (`25 Live TXs`)
Executed via Zama's live testnet relayer (`https://relayer.testnet.zama.org`, Gateway Chain `10901`). Manifest: [live-zama-fhe-proof-chain-97.json](./contracts/deployments/live-zama-fhe-proof-chain-97.json).

| Step | Live BSC Testnet TX | KMS-Verified On-Chain Result |
| :--- | :--- | :--- |
| 1. Wrap `50.00 USDT` -> Encrypted `cUSDT` | [`0x4972...622d`](https://testnet.bscscan.com/tx/0x497221ac247d402b00e94489b629058da514c5495a85c9cc351289588522622d) | `euint64` handle `0xcce1...00610500` created |
| 2. Encrypted Policy (`10` cap / `2` maxPerCall) | [`0x9641...3562`](https://testnet.bscscan.com/tx/0x96411bc614a739e6b3ec2da732933205903309a30694af51b612f0cc55a43562) | ZK Input Proof verified by `BNB_INPUT_VERIFIER` |
| 3. **Encrypted Anti-Loop Velocity Cap (`1.50/hr`)** | [`0x5d25...b994`](https://testnet.bscscan.com/tx/0x5d256fd63f6c7b3350544879113091565fb8145b9e697c001d999f16aef2b994) | Rolling-window anti-loop cap active on-chain |
| 4. Valid Confidential x402 Payment (`1.00 cUSDT`) | [`0xeb55...bd63`](https://testnet.bscscan.com/tx/0xeb557c95f68c702b6bf5b25fb9278f1664a6652d99c266c781dda3bb3454bd63) | KMS User-Decrypted: **`1.00 cUSDT` (`APPROVED`)** |
| 5. Rogue `$50` Prompt-Injection Attack | [`0x5a0e...5928`](https://testnet.bscscan.com/tx/0x5a0ed1adba60cc5c02f2d12b6d507e9ef052bdb3576ba8ea791679d1d67c5928) | KMS User-Decrypted: **`0.00 cUSDT` (`BLOCKED`)** |
| 6. **Rapid Loop Drain (`$1 #2` in same hour)** | [`0xbcbd...9050`](https://testnet.bscscan.com/tx/0xbcbd916576293b0231bfe7781da4656afbfa2b33dc87ec794c9d46587e3d9050) | KMS User-Decrypted: **`0.00 cUSDT` (`VELOCITY BLOCKED`)** |
| 7. Request Unwrap (`1.00 cUSDT` Burn Handle) | [`0x960c...f142`](https://testnet.bscscan.com/tx/0x960c29e63d7718ba7ccba5ecba3d1f2f3a95c918532a76aa7c1fbbfe88d3f142) | Handle `0xdaca...00610500` marked publicly decryptable |
| 8. Finalize Unwrap via Zama KMS Proof | [`0x3450...94b1`](https://testnet.bscscan.com/tx/0x3450c005bcd2ccc4f6ccfb21e8d97a290da5bb033895731fc0b6b397308f94b1) | `FHE.checkSignatures` verified -> **`+1.00 USDT` released** |
| 9. **Confidential Batch Payroll (`2.00 + 3.00 cUSDT`)** | [`0xd730...be8e`](https://testnet.bscscan.com/tx/0xd730d60f71c01c2864158f31a41bd89bbed0b2451d7066ec8fef08a7feaabe8e) | Atomic 2-recipient payout (per-recipient Zama ACL) |
| 10. **Sealed-Bid Agent Auction Created** | [`0xcea4...15f1`](https://testnet.bscscan.com/tx/0xcea4504c656645f383239665c702cba93d3749d70a0f83f2ea97a4c5e91c15f1) | `FHE.gt` + `FHE.select` + encrypted `eaddress` winner |
| 11. **Encrypted Sealed Bid (`5.00 cUSDT`)** | [`0x3bf1...25d3`](https://testnet.bscscan.com/tx/0x3bf1cfc2744cd71fcef9d89bfc9c4685ae04d2dc94f13ca46596bc90c0cc25d3) | Homomorphically balance-clamped & hidden on-chain |
| 12. **Sealed-Bid Finalize & KMS Winner Reveal** | [`0xde42...3ff2`](https://testnet.bscscan.com/tx/0xde420ff51ad3596b52f33d5b4af3817130e1a19da67a030f6b61c80500ef3ff2) | KMS Public Decrypt: Winner **`0x0358...3F9b` (`5.00 cUSDT`)** |
| 13. **Compliance Selective Disclosure (`FHE.allow`)** | [`0xde69...61bc`](https://testnet.bscscan.com/tx/0xde698a89a69f63dc2e00e3658878423ec0e8bf919eab40882f34b678714261bc) | `grantAuditorReceiptAccess` — Scoped auditor viewing key granted on-chain |
| 14. **Private Payment Link (`confidentialTransfer`)** | [`0xcbe9...b2ef`](https://testnet.bscscan.com/tx/0xcbe9315d5d05a405959632a6a68abf69cd48ab8aaabf7b8a69c88f2c2a24b2ef) | ERC-7984 encrypted transfer (`euint64` handle `0x1935...610500`) |
| 15. **World-First Phantom Chaff DECOY (`enc(0.00)`)** | [`0x34bd...6847`](https://testnet.bscscan.com/tx/0x34bdfac3cae6a8c5b08611efff49f2be898df2b1635db403641ba791da7c6847) | Block `#149240093` · **`531,103 gas`** — 0.00 cUSDT FHE Chaff Decoy |
| 16. **World-First Phantom Chaff REAL (`enc(0.50)`)** | [`0x425f...e11a`](https://testnet.bscscan.com/tx/0x425fa24e68efc5804a069217dbd52b7825f2fa923436efe56fb05d2546a3e11a) | Block `#149240122` · **`531,103 gas` (EXACT 0-gas diff!)** — 100% indistinguishable on BscScan |
| 17. **On-Chain Dark-Pool SELL (`enc(0.80) × 2`)** | [`0x1188...93bf`](https://testnet.bscscan.com/tx/0x118850de9d362b6b86a09326515fc43c37a798c3d7b40ff55d3b487c5a1c93bf) | Block `#149347616` · `NullCapDarkPool` + Anoma commitment & nullifier |
| 18. **On-Chain Dark-Pool BUY (`enc(1.20) × 2`)** | [`0xdc34...d2d2`](https://testnet.bscscan.com/tx/0xdc34267a009a8128270f9f09ab14d4d62f2a176a5ecfce28aea61096dcc0d2d2) | Block `#149347653` · Encrypted BUY intent stored on-chain |
| 19. **On-Chain Homomorphic Dark-Pool Match** | [`0x911e...5d55`](https://testnet.bscscan.com/tx/0x911e642120607afe6592ed3ad93afd60cd50ee1618e08a2b14c689f8ae5d5d55) | KMS Verified: **`matched=TRUE`, exact `1.00 cUSDT` midpoint, qty `2`, 2 nullifiers burned!** |
| 20. **On-Chain Blind FHE Solvency (`FHE.ge`)** | [`0xbe74...535c`](https://testnet.bscscan.com/tx/0xbe7454f7293bf7876ee9640f8fdc3cfae2cf4c33e877739712b0eeec75bf535c) | KMS Verified: **`SOLVENT >= 10.00 cUSDT (TRUE)`** — exact `$25` margin 100% hidden! |
| 21. **Aegis FHE Tripwire Normal Spend (`$1.00`)** | [`0xc23c...893c`](https://testnet.bscscan.com/tx/0xc23c2a2516bc7657804d6271a72aa94d3fa76ac7f26f87653bb1710c00b9893c) | KMS Verified: **`1.00 cUSDT`** (`ebool isCompromised = FALSE`) |
| 22. **Aegis FHE Honeypot Trap Hit (`$50.00`)** | [`0xb6f1...8f87`](https://testnet.bscscan.com/tx/0xb6f18c5e7d104ec2bd10139ee24a43475954f6bafd8e8d8f88ac34eb9ddd8f87) | KMS Verified: **`0.00 cUSDT` + `isCompromised = TRUE`** (Silent On-Chain Trap, No Revert!) |
| 23. **Aegis Silent Quarantine Jail (`$0.50`)** | [`0x1235...5dae`](https://testnet.bscscan.com/tx/0x123519e14c694c82d57c0488a5f7fd96cbd8aa462fb55a8dd1934ef3573d5dae) | KMS Verified: Normally legal `$0.50` **SILENTLY JAILED → `0.00 cUSDT`**! |
| 24. **Aegis Blind Performance AI Escrow (`Score 74`)** | [`0xcbee...45ad`](https://testnet.bscscan.com/tx/0xcbee5ea947887c310d56d4a3fd81720cc229805dbc4d3b68b1b72ad4d45245ad) | KMS Verified: Mid-tier **`2.00 cUSDT` payout + `3.00 cUSDT` refund** (AnomaPay PayAddress bound) |
| 25. **Aegis Confidential AI Syndicate (`$4 + $6`)** | [`0x1941...49fc`](https://testnet.bscscan.com/tx/0x19415608fdfd165d20ac73db632981829a0e89e593fe481f6d5465c2d21c49fc) | KMS Verified: **`10.00 cUSDT >= $9.00 targetMet=TRUE`** (0% peer share leakage!) |

---

## World-First Cryptographic Stealth Innovations (v2.1.0 — Built Only in NullCap)

1. **Phantom Chaff Engine (Anti-Timing-Correlation — Proven LIVE on Chain 97 with Exact `531,103 == 531,103` Gas!):** Fuses Zama FHE constant-gas `enc(0.00 cUSDT)` decoy indistinguishability with synchronized Nym Sphinx cover-traffic bursts (`H = log₂(N)` bits Shannon entropy) so MEV bots & Chainalysis cannot even infer *when* an AI agent transacts.
2. **Official AnomaPay SDK (`@anomaorg/anoma-app-sdk@2.0.1` + Rust-WASM `@anomaorg/arm-bindings`) & Zero-Leakage FHE Dark-Pool:** Generates/validates real **135-byte CRC32 PayAddresses**, compiles genuine **Rust-WASM Anoma Resource Machine (ARM)** Transfer Resource Commitments & Single-Spend Nullifiers bound to AnomaPay's live BSC `ProtocolAdapter` (`0xFC44b66a...`), visualizes **Public BscScan (`5/5 exposed`) vs AnomaPay Shielded (`0/5 exposed`)**, and powers homomorphic `FHE.le(ask, bid)` midpoint Dark-Pool matching with **0% solver spread capture**.
3. **Nym-Private Zero-Day EVM Shadow-Fork Simulator ("Pre-Sign Time Machine"):** Runs live BSC `eth_getCode` opcode fingerprinting (`DELEGATECALL`, `SELFDESTRUCT`, embedded `transferFrom`/`setApprovalForAll`, EIP-7702 `0xef0100`) + live `eth_call` dry-run **routed over 5-hop Nym Mixnet** to catch 0-day obfuscated drainers without leaking user IP to RPC providers.
4. **Silent Duress Honeypot ("Mirage Mode") + Encrypted Dead-Man's Switch:** Under coercion, Silent Mirage returns convincing HTTP 200 decoy receipts while `$0.00` leaves the real vault and dispatches an encrypted SOS alert via Nym; if owner liveness heartbeats expire, all AI cards auto-freeze and `FHE.allow` ACL shifts to an encrypted beneficiary commitment.
5. **Blind FHE Solvency & Reputation Attestation (`FHE.ge`):** EIP-712 verifiable proof (`SOLVENT: TRUE >= threshold`, `AAA-SHIELDED`) for agent-to-agent commerce without ever disclosing whether the treasury holds `$10` or `$5,000,000`.
6. **Production Backend v2.1.0 (`SQLite WAL` + `AES-256-GCM` + `EIP-4361 SIWE` + `RLP RPC Firewall`):**
   - Built-in ACID SQLite WAL (`server/data/nullcap.db`) with AES-256-GCM encryption-at-rest for ephemeral keys and SQL-indexed `GET /api/audit-logs`.
   - RLP-decoding Anti-Drain Firewall directly inside `/rpc/bsc-testnet` & `/rpc/bsc-mainnet` (blocks Type-4 EIP-7702, unlimited approve, NFT drainer pre-broadcast before Nym Mixnet).
   - 0-Gas EIP-7702 Sponsored Rescue Relayer (`POST /api/security/rescue/relay-7702`), `Idempotency-Key` double-spend lock, SSE real-time telemetry (`GET /api/events`), OpenAPI 3.1.0 (`GET /openapi.json`), unified 1-Box Smart Anti-Drain (`POST /api/security/smart-check`), and **22 live MCP tools**.
7. **World-First `NullCapAegis.sol` Active Cyber-Deception & Multi-Agent Finance (LIVE Chain 97 + Sourcify `exact_match`):**
   - **Encrypted FHE Honeypot Tripwire & Silent Quarantine (`TX #21–#23`):** Hidden `ebool isCompromised` jails hijacked AI agents silently (`$0.50 → $0.00`) without reverting so attackers never know they are trapped.
   - **Blind Performance-Based AI Escrow (`TX #24`):** Tiered A2A SLA payouts (`FHE.ge` + `FHE.min` underflow-proof refunds) bound to 135-byte AnomaPay PayAddresses.
   - **Confidential Multi-Agent Syndicate Pool (`TX #25`):** Anti-frontrun collective AI funding (`FHE.add` + `FHE.ge`) with 0% peer share visibility.

### 2. Real Sponsored Type-4 (`0x04`) EIP-7702 0-Gas Sweeper Rescue Proof (`5 Live TXs`)
Executed natively on BNB Chain's Pascal Hardfork (Chain ID `97`). Manifest: [live-eip7702-rescue-proof-chain-97.json](./contracts/deployments/live-eip7702-rescue-proof-chain-97.json).

| Step | Live BSC Testnet TX | Verified On-Chain State |
| :--- | :--- | :--- |
| 1. Deploy `Malicious7702Forwarder` Sweeper | [`0xfb5d...e596`](https://testnet.bscscan.com/tx/0xfb5de68cc121375a6db68e2a4ed0e0bbaa5f63b03e51666b01dbb0b099d4e596) | Auto-sweeps incoming native BNB in same tx |
| 2. Type-4 Infect Victim EOA (`0.0000 tBNB`) | [`0x30c3...408e`](https://testnet.bscscan.com/tx/0x30c3ce7e225c61d3ad6e88b80713c50c046429f1ff167a7f41906ae9d85a408e) | `eth_getCode` = **`0xef0100dfdbc8f956...`** |
| 3. Trap Test: Send `0.001 tBNB` to Victim | [`0x2162...9c30`](https://testnet.bscscan.com/tx/0x2162b3ac50dec97fc230365f04c00bd052a317e77a7073e41979d8076e299c30) | Victim balance = **`0 tBNB` (AUTO-SWEPT!)** |
| 4. **NullCap Sponsored Type-4 Clear (0 Gas Victim)** | [`0x8564...b230`](https://testnet.bscscan.com/tx/0x8564b0e87753f5d0af434e0f71bbcf09c5a84b38b3db513fbdf7342292fdb230) | `eth_getCode` reset to **`0x`** (Sponsor paid gas) |
| 5. Post-Rescue Deposit (`0.001 tBNB`) | [`0xf4e8...2712`](https://testnet.bscscan.com/tx/0xf4e88f4b74c57715ba4aeec78bb281a1440ee6e34a85ee4f629d081f2fd92712) | Victim balance = **`0.001 tBNB` (100% SAFE)** |

---

## Architecture & Full Privacy + Confidential Finance Stack

```mermaid
flowchart LR
  Agent["AI Agent / MetaMask / MCP Client"] --> Scrub["1. PII & Secret Scrubber (@nullcap/sdk)"]
  Scrub --> Guard["2. 16-Vector Anti-Drain & Phishing Firewall (Zero False Positives)"]
  Guard --> Nym["3. Nym 5-Hop Sphinx Mixnet (@nymproject/mix-fetch)"]
  Nym -->|"0% IP Leak · /rpc/bsc-testnet"| BSC["4. NullCapVault ERC-7984 (BSC Testnet 97)"]
  BSC -->|"euint64 · FHE.select · FHE.gt · FHE.allow"| KMS["Zama KMS Relayer (Gateway 10901)"]
```

| Capability | Standard AI Wallet on BNB Chain | NullCap (Zama FHEVM + Nym Mixnet) |
| :--- | :--- | :--- |
| **On-Chain Balances & AI Spending Caps** | Plaintext on BscScan (trivially front-run) | Encrypted `euint64` (`cUSDT` ERC-7984) + EIP-712 KMS User Decrypt |
| **Prompt-Injection $50 Hijack / Loop Drain** | Drains wallet immediately | Branchless `FHE.select` clamps to `$0.00` + Encrypted Rolling Velocity Cap |
| **RPC & x402 API Network Traffic** | Direct HTTPS (exposes real IP + headers) | 5-Hop Nym Sphinx Mixnet + Standards JSON-RPC Proxy (`/rpc/bsc-testnet`) |
| **Multi-Agent Payroll & Sealed-Bid RFQ** | Public amounts & visible competing bids | Atomic per-recipient Zama ACL + `FHE.gt` / `eaddress` winner-only KMS reveal |
| **EIP-7702 `0xef0100`, Permit2 & Phishing Drainers** | Permanent wallet compromise | 16-Vector Pre-Sign & Phishing Firewall (clean-room benchmarked vs MetaMask/ScamSniffer/RevokeCash) + 0-Gas Type-4 Rescue |
| **Institutional Compliance** | All-or-nothing transparency | Scoped `FHE.allow` viewing key for 1 receipt (`grantAuditorReceiptAccess`) |

![NullCap v2.1.0 Full-Stack Architecture](./docs/architecture.svg)

![NullCap AI Card — Zama ERC-7984 Vault & Live Cryptographic Packet Flow](./docs/shots/nullcap-dashboard.png)

![NullCap All-in-One 16-Vector Anti-Drain Shield (Emerald Safe & Crimson Blocked)](./docs/shots/nullcap-antidrain-safe.png)

![NullCap Universal 1-Click MCP Hub — Claude Code, OpenAI Codex, Hermes & Other Agents](./docs/shots/nullcap-mcp-hub.png)

![NullCap Stealth Lab — FHE Dark-Pool, Aegis Tripwire & Official AnomaPay ARM](./docs/shots/nullcap-stealth-lab.png)

1. **Layer 1 — HTTP PII & Prompt-Metadata Scrubber (`@nullcap/sdk`):**
   - `scrubX402Metadata()` strips emails, private keys, API secrets, host IPs, wallet addresses, and sensitive headers (`X-Agent-Prompt`, `X-User-Email`, `Authorization`) before traffic leaves the agent.
2. **Layer 2 — Live Nym 5-Hop Sphinx Mixnet & Wallet JSON-RPC Proxy (`@nymproject/mix-fetch` smolmix WASM):**
   - Zero-binary mixnet embedded directly inside Node.js with automatic dead-egress IPR rotation and Port-443 multi-RPC failover.
   - Exposes standards-compliant **`POST /rpc/bsc-testnet`** & **`POST /rpc/bsc-mainnet`** (plus 1-click **Add Nym-Shielded BSC Testnet to MetaMask** and a live **Packet & Route Inspector** in `/judge`).
3. **Layer 3 — Zama FHEVM Confidential Onchain Finance (`NullCapVault.sol`, ERC-7984):**
   - **Homomorphic AI Card Firewall:** Enforces encrypted `maxPerCall`, `budgetCap - spent`, owner solvency, and **Encrypted Rolling-Window Anti-Loop Velocity Cap** branchlessly via `FHE.select`.
   - **Real Live Chain 97 Execution & Browser EIP-712 KMS Decrypt:** On-demand live BSC Testnet execution (`batchConfidentialTransfer`, `grantAuditorReceiptAccess`) plus real MetaMask `eth_signTypedData_v4` Zama KMS user decryption (`sdk.offline.preparePermit` + `registerPermit` + `decryptValues`).
   - **Confidential Batch Payroll & Sealed-Bid Agent Auctions:** Atomic per-recipient ACL payouts and anti-MEV `FHE.gt` + `FHE.select` + `eaddress` sealed-bid auctions.
   - **Confidential Payment Links & Scannable QR Invoices (`Pay Me Privately`):** Create shareable `?pay=<invoiceId>` links + real ISO-18004 QR codes settled privately via ERC-7984 `confidentialTransfer` + Nym Mixnet in 2 clicks.
   - **Compliance Selective Disclosure (`FHE.allow`):** Grant scoped viewing keys for 1 specific receipt on-chain without leaking global balances or other agent policies.
4. **Layer 4 — 16-Vector Zero-False-Positive Anti-Drain & Phishing Firewall + Chrome/Brave MV3 Extension (`extension/`) + Live Wallet Rescue:**
   - Pre-sign firewall + clean-room Phishing Domain / Cyrillic-Greek Homoglyph / Punycode / Levenshtein Brand-Typosquat engine (`threatIntel.ts`), Permit2 Batch/Witness + Legacy DAI `permit()`, Seaport `$0` & Dutch Auction `endAmount=0`, Blur `Root`, Safe/Proxy takeover selectors, blind `personal_sign` 32-byte hashes, and live `CREATE2` undeployed-spender probing — paired with an installable **Chrome / Brave / Edge Manifest V3 Browser Extension (`extension/`, `8/8` checks pass)** and live 0-gas Type-4 EIP-7702 rescue.
5. **Layer 5 — Real Production MCP Server (Remote HTTP + Stdio · `22 Tools · 3 Resources · 3 Prompts`):**
   - Full Spec `2025-03-26` compliant (`initialize`, `ping`, `tools/list`, `tools/call`, `resources/list`, `resources/read`, `prompts/list`, `prompts/get`, `Mcp-Session-Id`). Drop directly into Claude Desktop, Cursor, Windsurf, or Hermes with zero repo clone via Remote URL or local stdio!

---

## Connect Real AI Agents (Claude Code · OpenAI Codex · Hermes · Other)

Open **`FINANCE & MCP → 3. Create Card & Real MCP (22 Tools)`** for 1-click copy with official brand logos, or copy directly below:

### 1. Claude Code (1-Line CLI)
```bash
claude mcp add --transport http nullcap http://127.0.0.1:4020/mcp
```

### 2. OpenAI Codex (`~/.codex/config.toml`)
```toml
[mcp_servers.nullcap]
url = "http://127.0.0.1:4020/mcp"
enabled = true
```

### 3. Hermes Agent (`~/.hermes/config.yaml`)
```yaml
mcp_servers:
  nullcap:
    url: "http://127.0.0.1:4020/mcp"
    transport: "streamable-http"
    tools:
      - nullcap_smart_antidrain
      - nullcap_pay_x402
```

### 4. Other MCP Agents (Cursor · Windsurf · Claude Desktop · VS Code · Cline · Zed · LangChain)
```json
{
  "mcpServers": {
    "nullcap": {
      "url": "http://127.0.0.1:4020/mcp"
    }
  }
}
```
*(For stdio-only clients such as Claude Desktop, use `"command": "npx", "args": ["-y", "mcp-remote", "http://127.0.0.1:4020/mcp"]`.)*

Includes **22 live MCP tools** (`nullcap_smart_antidrain`, `nullcap_get_status`, `nullcap_agent_command`, `nullcap_pay_x402`, `nullcap_batch_payroll`, `nullcap_sealed_bid`, `nullcap_private_invoice`, `nullcap_live_kms_decrypt`, `nullcap_compliance_disclose`, `nullcap_guard_tx`, `nullcap_check_domain`, `nullcap_rescue_revoke`, `nullcap_scan_eip7702`, `nullcap_probe_nym_rpc`, `nullcap_export_evidence`, `nullcap_phantom_chaff`, `nullcap_blind_solvency`, `nullcap_stealth_shield`, `nullcap_darkpool_intent`, `nullcap_shadow_simulate`, `nullcap_anomapay_payaddress`, `nullcap_aegis_suite`), **3 live resources** (`nullcap://status`, `nullcap://live-chain-97-proof`, `nullcap://nym-packets`), and **3 slash prompts**.

---

## Execution Transparency (Instant Sandbox Mirror vs Live BSC Testnet Chain 97)

To make NullCap effortless for both judges and non-technical users, the dashboard cleanly separates **sub-second demo flows** from **real BSC Testnet Chain 97 transactions**:

| Action / Surface | Execution Mode | Notes |
| :--- | :--- | :--- |
| **30 Verified BscScan TX Proofs (`#1–#25` Zama FHE + `5` EIP-7702 Rescue)** | **100% Live On-Chain (BSC Testnet 97)** | Confirmed on-chain across 4 Sourcify `exact_match` contracts & decrypted via Zama Gateway `10901`. |
| **`Live Zama KMS`, `Live Chain 97`, `MetaMask Chain 97`, `Check Live Chain 97`, `Probe BSC RPC over Nym`** | **100% Live Network / On-Chain** | Executes directly against BSC Testnet 97, Zama KMS Relayer, Nym 5-Hop Mixnet (`@nymproject/mix-fetch`), and live AnomaPay Rust-WASM ARM bindings. |
| **Instant Playground Buttons (`AI CARD` / `SIMPLE MODE` quick deposit, settle, attack, sandbox revoke)** | **Instant Local FHE Mirror (`SQLite WAL`)** | Mirrors the exact `NullCapVault.sol` branchless logic in sub-second latency without waiting 20–30s per testnet block or requiring judge tBNB. |

---

## Project Structure, Runnable Proofs & Production Deployment

- `contracts/` — Hardhat + `@fhevm/solidity` + `@zama-fhe/sdk@3.9.2` (**`37/37 PASS`**: 23 `NullCapVault` + 6 `NullCapDarkPool` + 6 `NullCapAegis` + 2 Real On-Chain Drain/Revoke Rescue tests)
- `sdk/` — `@nullcap/sdk` (**`9/9 PASS`**)
- `server/` — Modular v2.1.0 Express backend (`SQLite WAL` + `AES-256-GCM` + `EIP-4361 SIWE` + `RLP RPC Firewall`), live Nym 5-Hop Mixnet & JSON-RPC Proxy (`/rpc/bsc-testnet`), live Chain 97 Zama FHEVM Executor & EIP-712 KMS User Decryptor (`zamaLiveExecutor.ts`), official **`@anomaorg/anoma-app-sdk@2.0.1` Rust-WASM ARM bridge** (`anomaPayBridge.ts`), clean-room Phishing Domain & Threat Intel (`threatIntel.ts`), Dark-Pool (`darkPoolIntents.ts`), Aegis Suite (`aegisEngine.ts`), Nym Shadow-Fork Simulator (`shadowSimulator.ts`), and real MCP HTTP + Stdio (**`22 tools`**, **`33/33 backend tests PASS`**)
- `web/` — Tailwind CSS v4 + Framer Motion dashboard (`SIMPLE MODE` 3-card playground + `PRO MODE`: `AI CARD`, `ANTI-DRAIN` with Phishing Domain Scanner & 16-Vector Shield, `FINANCE & MCP`, `STEALTH LAB`, and `/judge`)
- `extension/` — Installable Chrome/Brave/Edge Manifest V3 Anti-Drain Extension (`node extension/test-extension.mjs` → **`8/8 PASS`**)
- `examples/` — 1-command runnable proofs: `examples/ai-agent-quickstart.mjs` & `examples/mcp-live-demo.mjs` (**`11/11 LIVE MCP STDIO CHECKS PASS`**)
- `docs/` — [Video Pitch Script (2:45 — under 3:00 cap)](./docs/VIDEO_PITCH_SCRIPT.md) & [HackQuest Submission + 3-Track Judge Notes + X Launch Thread](./docs/HACKATHON_SUBMISSION.md)
- **Production Deployment Ready:** `web/vercel.json` (Vercel frontend) + `Dockerfile` (`node:24-slim`), `render.yaml` ([1-Click Deploy Backend on Render](https://render.com/deploy?repo=https://github.com/oxbfnohom/nullcap)), and `fly.toml` (backend with native SQLite WAL, live Nym Mixnet, Rust-WASM ARM, & `/api/health`)

### Confidentiality Design (Zama ACL) & Path to BSC Mainnet
| Actor | What They See On-Chain | Decryption Permission |
| :--- | :--- | :--- |
| **Public BscScan / MEV Bot** | Opaque `euint64` / `ebool` / `eaddress` ciphertext handles only | None (0% plaintext leakage) |
| **AI Agent (`defi-sniper.ai`)** | Branchless `FHE.select` execution result | Cannot inspect or probe hidden `budgetCap` / `maxPerCall` |
| **Vault Owner** | Decrypted balances, active limits, & tripwire status | Full EIP-712 Zama KMS User Decrypt (`Gateway 10901`) |
| **Scoped Compliance Auditor** | Single authorized receipt handle | Scoped `FHE.allow(receipt)` for 1 TX only |

**Mainnet Graduation Path (Chain 97 → BSC Mainnet 56):**
1. **Contract Config Swap:** Point `NullCapVault` ERC-7984 wrapper from `MockUSDT` to canonical BSC USDT (`0x55d398326f99059fF775485246999027B3197955`) and Zama Mainnet `ACL` / `Coprocessor` / `KMSVerifier` addresses (zero Solidity business-logic changes).
2. **HSM / KMS Sponsor Relayer:** Replace `.env` sponsor key with AWS KMS / Fireblocks HSM for x402 facilitator & 0-gas EIP-7702 rescue gas sponsorship.
3. **Production Ops & Audit:** Persistent encrypted volume / Postgres for `nullcap.db`, multisig Timelock governance, and external Solidity + FHE ACL security audit prior to mainnet liquidity launch.

```bash
# 1. Run complete monorepo verification (37 Hardhat + 33 Backend + 9 SDK + 8 Extension = 87/87 + TS + Vite)
npm run verify:all

# 2. Terminal 1: Start backend + live Nym Mixnet + JSON-RPC Proxy + 22-tool MCP server
npm run server:dev

# 3. Terminal 2: Start dashboard + /judge guide (http://localhost:5173)
npm run web:dev

# 4. Verify real AI Agent Quickstart & Real 22-Tool MCP Stdio (11 live JSON-RPC checks incl. scan + auto-revoke)
node examples/ai-agent-quickstart.mjs
node examples/mcp-live-demo.mjs
```
