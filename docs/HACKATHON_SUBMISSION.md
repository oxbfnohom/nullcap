# NullCap — BNB Chain Privacy Hackathon Submission Package

## 1. HackQuest Project Overview (Copy-Paste Ready)

- **Project Name:** NullCap — Confidential AI Agent Spending Vault, Nym 5-Hop RPC Shield, Official AnomaPay ARM Studio & Anti-Drain Firewall
- **Tagline:** Full-stack on-chain confidentiality (`Zama FHEVM` ERC-7984 `cUSDT` + exact 0-gas-diff Phantom Chaff), network metadata unlinkability (`Nym 5-Hop Sphinx Mixnet` RPC Proxy + Shadow-Fork Simulator), intent-based shielded UX (`@anomaorg/anoma-app-sdk@2.0.1` Rust-WASM ARM + 135B CRC32 PayAddresses), and 16-vector EIP-7702 & phishing anti-drain defense for BNB Chain wallets & AI agents.
- **Target Tracks (HackQuest — Deadline Jan 15, 2027 23:59 UTC):**
  1. **Zama — Confidential Onchain Finance / Developer Program Season 6 (\$10,000 cUSDT)**
  2. **Nym — Network Privacy for Wallets, Apps & Agents (\$10,000)**
  3. **AnomaPay — Onchain Privacy Made Easy (\$10,000)**
  4. **BNB Chain Privacy Hackathon Main Pool**

### Problem
Autonomous AI agents and everyday DeFi users on BNB Chain face four simultaneous privacy and security failures:
1. **Total On-Chain Leakage:** Public balances, spending limits, payroll salaries, and OTC/RFQ bids on BscScan allow competitors and MEV bots to front-run and fingerprint strategy. Even encrypted protocols leak *timing correlation* unless cover traffic matches exact real-spend gas.
2. **Network & RPC Surveillance:** Direct RPC dry-runs (`eth_call`) and x402 API calls leak host IPs, headers, emails, and pending trade intent to RPC providers.
3. **High UX Barrier to Shielded Payments:** Users struggle to understand why public BEP-20 transfers expose 5/5 metadata fields vs shielded resource commitments, nullifiers, and PayAddresses.
4. **Catastrophic Wallet Drain Risk:** Prompt-injection hijacks (`\$50` rogue charges, rapid micro-drain loops), 0-day obfuscated contracts, and **EIP-7702 `chainId=0` sweeper delegations** can empty an agent or owner wallet in a single signature.

### Solution
**NullCap** delivers end-to-end **data privacy (Zama FHEVM)** + **network privacy (Nym 5-hop Sphinx Mixnet)** + **shielded intent UX (Official AnomaPay Rust-WASM SDK)** + **execution safety (RLP RPC Firewall, Nym Shadow-Fork Simulator & 0-Gas EIP-7702 Rescue)** in one production-hardened stack:
- **Zama FHEVM Confidential Finance (`NullCapVault.sol`, BSC Testnet Chain 97, Sourcify `exact_match`):** Encrypted `euint64` `cUSDT` virtual cards, hidden per-call/total/rolling-window velocity caps, branchless `FHE.select` (`\$50` hijack settles `\$0.00` without leaking limits), **Atomic Confidential Batch Payroll**, **Anti-MEV Sealed-Bid Agent Auctions** (`FHE.gt` + `eaddress`), **2-Step Zama KMS Unwrap**, **Scoped Compliance (`FHE.allow`)**, **Zero-Leakage FHE Dark-Pool**, **Silent Duress Mirage Mode**, **Encrypted Dead-Man's Switch**, **Blind FHE Solvency Attestation (`FHE.ge`)**, and **World-First Live Chain 97 Phantom Chaff (`TX #15 enc(0.00)` vs `TX #16 enc(0.50)` = EXACT `531,103 == 531,103 gas`!)**.
- **Nym 5-Hop Sphinx Mixnet Gateway, Wallet RPC Proxy & Zero-Day Shadow Simulator:** Powered by `@nymproject/mix-fetch` (smolmix WASM) with RLP-decoding Anti-Drain Firewall directly inside `POST /rpc/bsc-testnet` & `POST /rpc/bsc-mainnet`, 1-click **Add Nym-Shielded BSC Testnet to MetaMask**, live **Nym-Private Zero-Day EVM Shadow-Fork Simulator** (`eth_getCode` CBOR-stripped opcode disassembly + live `eth_call` over Nym 5-Hop), and live Packet/Route Inspector.
- **Official AnomaPay SDK (`@anomaorg/anoma-app-sdk@2.0.1` + Rust-WASM `@anomaorg/arm-bindings`):** 1-click **135-byte CRC32 PayAddress** derivation & verification, real Rust-WASM Anoma Resource Machine (ARM) Transfer Resource **Commitment & Single-Spend Nullifier** generation bound to AnomaPay's live BSC `ProtocolAdapter` (`0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68`), interactive **Public BscScan (`5/5 exposed`) vs AnomaPay Shielded (`0/5 exposed`)** visual comparator, and 2-click **Private Payment Links & Scannable QR Invoices**.
- **16-Vector Zero-False-Positive Anti-Drain & Phishing Firewall + Chrome/Brave MV3 Extension + 0-Gas EIP-7702 Rescue:** Clean-room benchmarked against `MetaMask/eth-phishing-detect`, `ScamSniffer`, and `RevokeCash` (zero untrusted dependencies). Stops EIP-7702 sweepers, unlimited `approve`, `setApprovalForAll`, Permit2 Batch/Witness & Legacy DAI `permit()`, Seaport `\$0` & Dutch Auction `endAmount=0` traps, Blur `Root`, Safe/Proxy takeovers, blind `eth_sign`/`personal_sign` 32B hashes, `CREATE2` undeployed spenders, and Cyrillic/Punycode homoglyph domains while keeping zero false positives on PancakeSwap. Includes live BSC Testnet proof of clearing an active `0xef0100` sweeper with `0 tBNB` gas on the victim EOA + live sponsored relayer (`POST /api/security/rescue/relay-7702`).
- **Production Backend v2.1.0 & Real 22-Tool MCP Server (Spec `2025-03-26`, Remote HTTP + Stdio):** Native ACID SQLite WAL with AES-256-GCM key encryption at rest, EIP-4361 SIWE wallet authentication, SSE real-time telemetry, OpenAPI 3.1.0, and **22 live MCP tools** (`nullcap_smart_antidrain` 1-call scan + revoke, `3 resources`, `3 prompts`) ready for Claude Desktop, Cursor, Windsurf, or Hermes.

---

## 2. Track-Specific Judge Notes

### Zama Track (*Confidential Onchain Finance / Developer Program Season 6* — \$10,000 cUSDT)
- **Live Verified Contracts (BSC Testnet Chain ID 97 — Sourcify `exact_match`):**
  - `NullCapVault` (ERC-7984 `cUSDT`): [`0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe`](https://testnet.bscscan.com/address/0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe) · [Sourcify Exact Match](https://repo.sourcify.dev/97/0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe)
  - `NullCapDarkPool` (On-Chain FHE Dark-Pool Midpoint & `FHE.ge` Blind Solvency): [`0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0`](https://testnet.bscscan.com/address/0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0) · [Sourcify Exact Match](https://repo.sourcify.dev/97/0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0)
  - `NullCapAegis` (FHE Honeypot Tripwire + Blind A2A Escrow + Confidential Syndicate): [`0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca`](https://testnet.bscscan.com/address/0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca) · [Sourcify Exact Match](https://repo.sourcify.dev/97/0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca)
  - `MockUSDT`: [`0xE173004B83FC165f2623373A64b33832956a6506`](https://testnet.bscscan.com/address/0xE173004B83FC165f2623373A64b33832956a6506) · [Sourcify Exact Match](https://repo.sourcify.dev/97/0xE173004B83FC165f2623373A64b33832956a6506)
  - **Live Zama Official Chain 97 Ecosystem Probe (`GET /api/ecosystem/live`):** Verifies live bytecode across Zama ACL (`0x9Adac8...20ac36`), Coprocessor (`0x24f6bB...8Ece08`), KMSVerifier (`0x1F7CAD...10cdcB`), `WrappersRegistry` (`0x84c5B9...c4Db43`), and `cUSDCMock` (`0xbD875F...eF9e78`), using `@zama-fhe/sdk@3.9.2`.
- **Why Confidentiality Is Essential (Product Breaks Without FHE):**
  1. **Anti-Probing AI Spending Caps:** Public caps let rogue x402 APIs charge `cap - 1 wei` repeatedly. Encrypted `euint64` per-call + rolling-window velocity caps + branchless `FHE.select` make cap probing mathematically impossible.
  2. **Empirical `0`-Gas Timing Indistinguishability (LIVE on BscScan!):**
     - **TX #15 (`FHE_ZERO_DECOY`, `0.00 cUSDT`):** [`0x34bd...6847`](https://testnet.bscscan.com/tx/0x34bdfac3cae6a8c5b08611efff49f2be898df2b1635db403641ba791da7c6847) — **`531,103 gas`**
     - **TX #16 (`REAL_CONFIDENTIAL_SPEND`, `0.50 cUSDT`):** [`0x425f...e11a`](https://testnet.bscscan.com/tx/0x425fa24e68efc5804a069217dbd52b7825f2fa923436efe56fb05d2546a3e11a) — **`531,103 gas`** (**EXACT 0-gas difference!**)
  3. **On-Chain Homomorphic Dark-Pool (`TX #17–#19`) & Blind Solvency (`TX #20`) — LIVE & KMS-Verified:** `NullCapDarkPool.sol` computes overflow-proof encrypted midpoint `(ask >> 1) + (bid >> 1) + ((ask & bid) & 1)` via `FHE.le(ask, bid)` (`TX #19` KMS decrypted: **`1.00 cUSDT` midpoint, qty `2`, 2 Anoma nullifiers burned**) and `FHE.ge(shieldedMargin, threshold)` (`TX #20` KMS decrypted: **`SOLVENT >= 10.00 cUSDT: TRUE`** with exact margin permanently hidden).
  4. **World-First `NullCapAegis.sol` Active Cyber-Deception & Multi-Agent Finance (`TX #21–#25`):** Encrypted `ebool isCompromised` Honeypot Tripwire silently jails post-trap legal `$0.50` spends to `$0.00` without reverting; Blind Performance A2A Escrow settles `$2.00` payout / `$3.00` refund bound to 135B AnomaPay PayAddress; Confidential Syndicate Pool sums hidden shares (`$4 + $6 = $10 >= $9`, `targetMet = TRUE`) with 0% peer share leakage!
- **Verified Proofs:** **25 live BSC Testnet Zama FHEVM + KMS TXs** (4 Sourcify `exact_match` contracts) + **37/37 Hardhat FHEVM & Rescue tests** + **34/34 Backend tests**.

### Nym Track (*Network Privacy for Wallets, Apps & Agents* — \$10,000)
- **Real Mixnet Integration:** Uses official `@nymproject/mix-fetch` (smolmix WASM) connecting live to Nym Entry Gateways + 3 Sphinx mix nodes + verified Exit IPRs.
- **Covers Wallets + Apps + Agents End-to-End:**
  - **Wallets:** 1-click **`ADD NYM RPC TO METAMASK`** (`wallet_addEthereumChain` → `/rpc/bsc-testnet`) + RLP-decoding Anti-Drain Firewall inspecting `eth_sendRawTransaction` pre-broadcast before Nym Mixnet relay.
  - **Apps:** **Nym-Private Zero-Day EVM Shadow-Fork Simulator** runs live BSC `eth_getCode` + `eth_call` + `eth_estimateGas` over 5-hop Nym Mixnet (0% IP leak to RPC providers), plus PII-scrubbed x402 Gateway (`scrubX402Payload`) & synchronized Phantom Chaff Sphinx cover traffic.
  - **Agents:** 22-tool MCP server (`nullcap_smart_antidrain`, `nullcap_probe_nym_rpc`, `nullcap_shadow_simulate`, `nullcap_check_domain`, `nullcap_agent_command`) + live **Nym Packet & Route Inspector** proving `Direct IP ≠ Nym Exit IP`.

### AnomaPay Track (*Onchain Privacy Made Easy* — \$10,000)
- **Real Official SDK Integration (`@anomaorg/anoma-app-sdk@2.0.1` + `@anomaorg/arm-bindings@2.0.0` Rust-WASM):**
  - **1-Click 135-Byte CRC32 `PayAddress` Studio (`STEALTH LAB` & `POST /api/anomapay/payaddress`):** Derives real AnomaPay keyrings (`Authority 33B + Discovery 33B + Encryption 33B + NullifierKeyCommitment 32B + CRC32 4B = 135 bytes`) and validates integrity via `isValidPayAddress` / `decodePayAddress`.
  - **Real Rust-WASM Anoma Resource Machine (ARM) Proofs (`POST /api/anomapay/compare`):** Compiles live `TransferLogic.createTransferResource(...)` commitments and `NullifierKey` single-spend nullifiers bound directly to AnomaPay's live BSC Mainnet **`ProtocolAdapter` (`0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68`, live-probed `20,137B`)**.
  - **Interactive Educational Comparator ("Public BscScan vs AnomaPay Shielded ARM"):** Visually contrasts 5/5 leaked public BEP-20 fields (sender, recipient, amount, graph, RPC IP) against 0/5 exposed fields under AnomaPay ARM + 135B PayAddress + Nym 5-Hop Mixnet — plus **Zero-Leakage FHE Dark-Pool Blind Intent Matching** and 2-click **Private Payment Links & QR Invoices** so any non-technical user understands and uses on-chain privacy effortlessly.
  - **AI Agent Access:** Exposed directly to Claude/Cursor/Hermes via MCP tool `nullcap_anomapay_payaddress`.

---

## 3. Ready-to-Post X (Twitter) Launch Thread

**Tweet 1/5 (Hook):**
AI agents on @BNBCHAIN shouldn't hold naked wallets.

One prompt injection drains the vault. One RPC call leaks your IP. One public transfer exposes 5/5 metadata fields.

Introducing **NullCap** — confidential AI virtual cards (`Zama FHEVM`), 5-hop @nymproject Mixnet RPC & Shadow Simulator, official @anoma AnomaPay Rust-WASM PayAddress Studio, and 16-vector EIP-7702 & phishing anti-drain defense. 🧵👇

**Tweet 2/5 (Zama FHEVM Season 6 + Exact `0`-Gas Live Phantom Chaff Proof):**
Built live on BNB Smart Chain Testnet (Chain 97) with @zama_fhe FHEVM (`@zama-fhe/sdk@3.9.2`, ERC-7984 `cUSDT`, Sourcify `exact_match`):
🔐 Encrypted `euint64` AI caps + anti-loop velocity limits (branchless `$50` hijack → `$0.00`)
👻 **World-First LIVE Phantom Chaff Proof on BscScan:** Decoy `enc(0.00)` TX #15 = **`531,103 gas`** vs Real `enc(0.50)` TX #16 = **`531,103 gas`** (**EXACT 0-gas diff!**)
💸 Atomic Confidential Batch Payroll, Anti-MEV Sealed-Bid Auctions, Blind Dark-Pool & Scoped Compliance (`FHE.allow`)

**Tweet 3/5 (Nym 5-Hop Mixnet for Wallets, Apps & Agents):**
On-chain privacy fails if your RPC dry-runs leak your IP & pending trade intent.

NullCap embeds `@nymproject/mix-fetch` (5-hop Sphinx mixnet) into:
🌐 A standards-compliant JSON-RPC 2.0 Proxy (`/rpc/bsc-testnet`) with **RLP Anti-Drain Firewall** pre-broadcast
🦊 1-Click "Add Nym-Shielded BSC Testnet to MetaMask"
🕵️ **Nym-Private Zero-Day EVM Shadow-Fork Simulator** (`eth_getCode` opcode scan + live `eth_call` over Nym 5-Hop — 0% IP leak!)

**Tweet 4/5 (Official AnomaPay Rust-WASM SDK + EIP-7702 0-Gas Rescue):**
Making on-chain privacy effortless with official **`@anomaorg/anoma-app-sdk@2.0.1`** (`@anomaorg/arm-bindings` Rust-WASM):
🛡️ 1-click **135-byte CRC32 PayAddresses** & live BSC `ProtocolAdapter` (`0xFC44...2B68`) ARM Commitments/Nullifiers
🔍 Interactive **Public BscScan (5/5 leaked) vs AnomaPay Shielded (0/5 leaked)** comparator + QR Private Pay Links
🚨 16-Vector Anti-Drain & Phishing Guard + Chrome MV3 Extension + live-proven **0-gas Type-4 EIP-7702 Rescue** (`0xef0100...` → `0x`)!

**Tweet 5/5 (22-Tool MCP Server + Verified Proofs + CTA):**
NullCap is production-hardened (`SQLite WAL` + `AES-256-GCM` + `SIWE`) and ships a **real 22-tool MCP server (Spec `2025-03-26`, Remote HTTP + Stdio)** so any AI agent can scan scammers & revoke wallets in 1 call (`nullcap_smart_antidrain`).

✅ 37/37 Hardhat FHEVM + 34/34 Backend + 9/9 SDK + 8/8 MV3 Extension Tests (88/88 passing!)
✅ **25 Live Zama FHEVM TXs** (4 Sourcify `exact_match` contracts incl. `NullCapDarkPool` & `NullCapAegis`) + **5 Live EIP-7702 Rescue TXs** on BSC Testnet 97
🔗 Repo: https://github.com/oxbfnohom/nullcap
🚀 Live App: https://nullcap-livid.vercel.app

Built for the @BNBCHAIN Privacy Hackathon with @zama_fhe, @nymproject & @anoma! #BNBChain #Zama #Nym #AnomaPay #FHE #AIAgents

---

## 4. Judge Demo Note (Copy-Paste Ready for HackQuest Form)

- **On-Chain Proof:** All 4 smart contracts (`NullCapVault`, `NullCapDarkPool`, `NullCapAegis`, `MockUSDT`) are live and Sourcify `exact_match` verified on **BSC Testnet (Chain 97)** with **30 live transactions** linked above.
- **Live Web App:** `https://nullcap-livid.vercel.app` runs 24/7 on Vercel with interactive Docs (`/docs`), 5-step beginner guide, Universal EIP-6963 multi-wallet connect, verified Chain 97 proof snapshot, and client-side anti-drain fallback.
- **Full Backend & 22-Tool MCP:** Run locally in 1 command with `npm run server:dev` (or deploy via included `Dockerfile` / `render.yaml`) for the live Nym 5-hop Mixnet proxy, Zama KMS decryptor, SQLite WAL audit ledger, and MCP server (`88/88` automated tests passing).
