# NullCap — 2:45 Hackathon Video Pitch & Live Demo Script (Strictly Under 3:00 Cap)

**Target Tracks:** Zama Season 6 (*Confidential Onchain Finance* — \$10k cUSDT) · Nym (*Network Privacy for Wallets, Apps & Agents* — \$10k) · AnomaPay (*Onchain Privacy Made Easy* — \$10k) · BNB Chain Privacy Hackathon Main Pool

---

## Scene 1 — The Hook (0:00 – 0:25)
- **Visual:** Open `NullCap` dashboard (`AI CARD` tab, Dark Mode) on screen with the live 3D holographic virtual card and animated 4-hop privacy visualizer.
- **Voiceover:**
  > "AI agents and DeFi users on BNB Chain face **four critical privacy and security failures**:
  > 1. **Every balance, spending limit, and salary is public on BscScan** — and even encrypted TXs leak timing metadata.
  > 2. **Every RPC dry-run and x402 API call leaks your real IP and prompt secrets.**
  > 3. **Shielded privacy feels too complex for everyday users.**
  > 4. **One prompt-injection, 0-day drainer, or EIP-7702 sweeper drains the entire wallet.**
  > Meet **NullCap** — full-stack confidential finance (`Zama FHEVM`), 5-hop `Nym Mixnet` RPC shield, official `AnomaPay` Rust-WASM PayAddress studio, and 16-vector anti-drain & phishing defense."

---

## Scene 2 — 4-Stage Privacy Pipeline & Branchless FHE Firewall (0:25 – 0:55)
- **Visual:** On `AI CARD`, click **`Safe + PII Scrub`**, then **`Prompt-Inject $50`**.
- **Voiceover:**
  > "When an AI agent triggers an x402 payment carrying a user email and live API key:
  > - **Stage 1 (PII Scrubber)** redacts secrets before anything leaves the host.
  > - **Stage 2 (16-Vector Anti-Drain & Phishing Guard)** blocks EIP-7702 sweepers, Seaport Dutch traps, Safe takeovers, homoglyph domains, and unlimited approvals with **zero false positives** on PancakeSwap.
  > - **Stage 3 (Nym 5-Hop Sphinx Mixnet)** hides our IP behind a live Nym Exit IPR.
  > - **Stage 4 (Zama FHE Firewall)** settles `1.00 cUSDT` inside an **encrypted `euint64` spending cap**.
  > When a prompt-injection tries to steal **\$50**, Zama FHE branchlessly clamps settlement to **\$0.00** — without reverting and without leaking the hidden cap."

---

## Scene 3 — Zama Season 6 Live Chain 97 Proofs + Exact `0`-Gas Phantom Chaff (0:55 – 1:35)
- **Visual:**
  1. Switch to `STEALTH LAB` → highlight **Panel 1 (LIVE TX #15 `0.00 cUSDT` Decoy vs LIVE TX #16 `0.50 cUSDT` Real Spend — both `531,103 gas` on BscScan!)** and scroll to **Official Protocol Ecosystem Registry** (`NullCapVault` Sourcify `exact_match`, Zama ACL, Coprocessor, KMSVerifier, `WrappersRegistry`, `cUSDCMock`).
  2. Briefly flash `FINANCE & MCP` → **Private Batch Payroll**, **Sealed-Bid Auction (`FHE.gt` + `eaddress`)**, & **Compliance (`FHE.allow`)** + **Live Zama KMS Decrypt**.
- **Voiceover:**
  > "For the **Zama Season 6 Track**, `NullCapVault`, `NullCapDarkPool`, and `NullCapAegis` are all live on **BSC Testnet Chain 97**, Sourcify `exact_match` verified, with **25 confirmed Zama FHEVM transactions** using `@zama-fhe/sdk@3.9.2`.
  > Look at our world-first on-chain proofs on BscScan: **Phantom Chaff (`TX #15` vs `TX #16`)** consumes **exact `531,103 == 531,103` gas**; **`NullCapDarkPool` (`TX #17–#20`)** executes homomorphic midpoint matching (`1.00 cUSDT`) and Blind Solvency (`FHE.ge`); and **`NullCapAegis` (`TX #21–#25`)** proves **FHE Honeypot Tripwire Silent Quarantine** (jailing post-trap legal `$0.50` spends to `$0.00` without reverting!), **Blind A2A Performance Escrow**, and **Confidential Multi-Agent Syndicate Pooling**!"

---

## Scene 4 — Nym 5-Hop Shadow-Fork Simulator & Official AnomaPay Rust-WASM Studio (1:35 – 2:20)
- **Visual:**
  1. On `STEALTH LAB`, click **`EXECUTE BLIND FHE MATCH`** (Zero-Leakage Dark-Pool → `OPPONENT LIMIT LEAKED: FALSE`).
  2. Click **`Preset: Unknown 0-Day Selector (BSC Mainnet)`** inside **Nym-Private Zero-Day EVM Shadow-Fork Simulator** → show live `NYM 5-HOP` Exit IP badge + `VERDICT: ZERO_DAY_RISK_DETECTED`.
  3. Scroll to **Official AnomaPay PayAddress Studio** → click **`GENERATE 135B CRC32 PAYADDRESS`** and **`COMPARE PUBLIC BSCSCAN VS ANOMAPAY ARM`** → show **`5/5 PUBLIC → 0/5 SHIELDED`** + live Rust-WASM ARM Commitment & Nullifier bound to BSC `ProtocolAdapter` (`0xFC44...2B68`).
- **Voiceover:**
  > "For the **Nym Track**, NullCap embeds `@nymproject/mix-fetch` into both a **1-click MetaMask JSON-RPC Proxy** with an **RLP-decoding Anti-Drain Firewall** AND our **Nym-Private Zero-Day Shadow-Fork Simulator** — running live BSC `eth_getCode` opcode disassembly and `eth_call` dry-runs over 5-hop Nym Mixnet so RPC providers never learn your IP or pending trade.
  > And for the **AnomaPay Track**, we integrated the official **`@anomaorg/anoma-app-sdk@2.0.1` Rust-WASM engine**: anyone generates a CRC32-verified **135-byte PayAddress** in one click, compiles real ARM commitments and nullifiers bound to AnomaPay's live BSC `ProtocolAdapter`, and sees public BscScan's **5/5 exposed fields** drop to **0/5 shielded**."

---

## Scene 5 — EIP-7702 0-Gas Rescue, 22-Tool MCP & Production Verification (2:20 – 2:45)
- **Visual:** Briefly show `ANTI-DRAIN` → **1-Click Unified Anti-Drain Shield + 5 live Chain 97 Type-4 EIP-7702 0-gas rescue TXs**, `JUDGE` → **Persistent SQLite WAL Security Audit Ledger + SIWE + Metrics**, and terminal running `npm run verify:all` (`88/88 passing` + `22 live MCP tools`).
- **Voiceover:**
  > "Finally, NullCap protects live wallets via a **Chrome MV3 Extension**, **5 live-proven 0-gas EIP-7702 sweeper rescue transactions**, **EIP-4361 SIWE + SQLite WAL Audit Ledger**, and a **real 22-tool MCP server (Spec `2025-03-26`)** so any user's own AI agent can scan scammers & revoke wallets in 1 call — verified end-to-end with **88 passing automated tests** and **30 live BSC Testnet transactions**.
  > **NullCap** — complete confidential finance, network privacy, and anti-drain defense on BNB Chain. Thank you!"
