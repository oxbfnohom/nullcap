# NullCap Architecture (v2.1.0)

![NullCap Architecture](./architecture.svg)

## End-to-End Privacy & Anti-Drain Stack (BNB Chain)

1. **Layer 1 — Agent Identity, SIWE & PII Scrubber (`@nullcap/sdk`, `server/src/siweAuth.ts`):**
   - Ephemeral `0x` agent keypairs (encrypted at rest via **AES-256-GCM** inside ACID **SQLite WAL** `server/data/nullcap.db`) sign `EIP-712` payment authorizations via `@nullcap/sdk` (`nullcapFetch`), `POST /mcp` (**19 live MCP tools**, Spec `2025-03-26`), or the dashboard command bar.
   - Human owners authenticate via **EIP-4361 Sign-In With Ethereum (SIWE)** single-use nonces, and `scrubX402Payload()` redacts emails, API secrets, private keys, and identifying headers before packets leave the host.
2. **Layer 2 — Live Nym 5-Hop Sphinx Mixnet, RLP RPC Firewall & Zero-Day Shadow Simulator (`server/src/nymTransport.ts`, `rpcFirewall.ts`, `shadowSimulator.ts`):**
   - `@nymproject/mix-fetch` (`smolmix` WASM) boots an embedded 5-hop Sphinx mixnet tunnel inside Node.js and exposes standards-compliant **`POST /rpc/bsc-testnet`** & **`POST /rpc/bsc-mainnet`** (1-click MetaMask setup).
   - Every `eth_sendRawTransaction` is RLP-decoded **pre-broadcast** to block Type-4 EIP-7702 sweepers, unlimited `approve`, NFT `setApprovalForAll`, Permit2 traps, and blind `eth_sign` (`-32003` JSON-RPC rejection, zero false positives on PancakeSwap).
   - **Nym-Private Zero-Day EVM Shadow-Fork Simulator** executes live BSC `eth_getCode` (CBOR-stripped instruction-boundary opcode disassembly) + `eth_call` + `eth_estimateGas` over 5-hop Nym Mixnet with 0% IP leak.
3. **Layer 3 — Zama FHEVM Confidential Finance (`NullCapVault.sol` + `NullCapDarkPool.sol`, BSC Testnet Chain 97, Sourcify `exact_match`):**
   - **`NullCapVault` (`0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe`):** ERC-7984 `cUSDT`, encrypted `euint64` `maxPerCall` / `budgetCap` / rolling-window velocity caps, branchless `FHE.select` (`$50` hijack settles `$0.00`), 2-step KMS Unwrap (`FHE.checkSignatures`), Atomic Confidential Batch Payroll, Sealed-Bid Agent Auctions (`FHE.gt` + `eaddress`), Scoped Compliance (`FHE.allow`), and live **Phantom Chaff (`TX #15 enc(0.00)` == `TX #16 enc(0.50)` = exact `531,103 gas`)**.
   - **`NullCapDarkPool` (`0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0`):** On-chain homomorphic `FHE.le(ask, bid)` + overflow-proof encrypted midpoint `(ask >> 1) + (bid >> 1) + ((ask & bid) & 1)`, on-chain Anoma Resource Commitment & Single-Spend Nullifier registry (`usedNullifiers`), and on-chain Blind FHE Solvency (`FHE.ge`, KMS-verified `TRUE` with exact margin hidden).
   - **`NullCapAegis` (`0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca`):** Active cyber-deception **FHE Honeypot Tripwire & Silent Quarantine** (`ebool isCompromised`, `TX #21–#23`), **Blind Performance-Based AI Escrow** (A2A SLA × AnomaPay PayAddress, `TX #24`), and **Confidential Multi-Agent Syndicate Pool** (`FHE.add` + `FHE.ge`, `TX #25`).
4. **Layer 4 — Official AnomaPay Rust-WASM ARM Studio (`@anomaorg/anoma-app-sdk@2.0.1`, `server/src/anomaPayBridge.ts`):**
   - Executes real Rust-WASM `@anomaorg/arm-bindings` (`anoma-rm-risc0`) to derive/validate **135-byte CRC32 PayAddresses**, compile 2-resource ARM Commitments & Single-Spend Nullifiers bound to AnomaPay's live BSC **`ProtocolAdapter` (`0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68`)**, and visually contrast **Public BscScan (`5/5 exposed`) vs AnomaPay Shielded (`0/5 exposed`)**.
5. **Layer 5 — Observability, MV3 Extension & 0-Gas EIP-7702 Rescue:**
   - Chrome/Brave MV3 Extension (`extension/`) intercepts `window.ethereum` & EIP-6963 pre-sign; sponsored Type-4 EIP-7702 Rescue (`POST /api/security/rescue/relay-7702`) clears `0xef0100` sweepers back to `0x` with 0 gas on the victim EOA; indexed SQLite WAL `GET /api/audit-logs`, `GET /api/metrics`, real-time SSE (`GET /api/events`), and OpenAPI 3.1.0 (`GET /openapi.json`) power `/judge`.
