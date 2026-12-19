export function buildOpenApiSpec(baseUrl: string) {
  return {
    openapi: "3.1.0",
    info: {
      title: "NullCap Privacy Gateway & Confidential AI Agent API",
      version: "2.1.0",
      description:
        "Modular Express backend with ACID SQLite WAL persistence (AES-256-GCM encrypted keys at rest), EIP-4361 SIWE wallet authentication, Zama FHEVM ERC-7984 live BSC Testnet executors, 5-hop Nym Mixnet JSON-RPC proxy with RLP Anti-Drain Firewall, 0-gas EIP-7702 rescue relayer, SSE telemetry, and MCP 2025-03-26 server.",
    },
    servers: [{ url: baseUrl, description: "Active NullCap Server" }],
    tags: [
      { name: "Health & Telemetry", description: "Health checks, real-time SSE stream, operational metrics, and OpenAPI discovery" },
      { name: "SIWE Wallet Auth (EIP-4361)", description: "Cryptographic Sign-In With Ethereum challenge/verify & SQLite-backed session tokens" },
      { name: "World-First Stealth Lab", description: "Phantom Chaff FHE enc(0) decoys + Nym cover traffic, Silent Duress Mirage, Encrypted Dead-Man Switch & Blind FHE Solvency Attestations" },
      { name: "x402 & AI Vault", description: "Spec-compliant x402 v2 / BNB B402 confidential payments, virtual AI cards, and PII scrubber" },
      { name: "Nym Mixnet & RPC Firewall", description: "5-hop Nym Mixnet JSON-RPC 2.0 proxy with RLP anti-drain firewall" },
      { name: "Anti-Drain & Wallet Rescue", description: "10-vector zero-false-positive pre-sign firewall and emergency EIP-7702 / approval rescue" },
      { name: "Zama FHEVM Live (Chain 97)", description: "Real Zama KMS decryption and on-chain ERC-7984 execution on BSC Testnet" },
      { name: "Confidential Finance", description: "Atomic private batch payroll, sealed-bid agent auctions, and private QR payment links" },
      { name: "MCP & Discovery", description: "Model Context Protocol (2025-03-26) and ERC-8004 agent card" },
    ],
    paths: {
      "/api/health": {
        get: {
          tags: ["Health & Telemetry"],
          summary: "Server health, persistence status, SSE clients, and Nym Mixnet state",
          responses: { "200": { description: "Healthy service telemetry JSON" } },
        },
      },
      "/api/events": {
        get: {
          tags: ["Health & Telemetry"],
          summary: "Real-time Server-Sent Events (SSE) security & settlement telemetry stream",
          responses: { "200": { description: "text/event-stream continuous stream" } },
        },
      },
      "/api/metrics": {
        get: {
          tags: ["Health & Telemetry"],
          summary: "Live operational metrics: uptime, p50/p95 latency, RPC firewall counts, blocked threat vectors & memory",
          responses: { "200": { description: "Operational metrics JSON" } },
        },
      },
      "/api/auth/siwe/nonce": {
        post: {
          tags: ["SIWE Wallet Auth (EIP-4361)"],
          summary: "Issue single-use EIP-4361 SIWE challenge message for wallet sign-in",
          responses: { "200": { description: "Canonical EIP-4361 message & nonce" } },
        },
      },
      "/api/auth/siwe/verify": {
        post: {
          tags: ["SIWE Wallet Auth (EIP-4361)"],
          summary: "Verify EIP-4361 wallet signature and issue HMAC-signed SQLite-persisted session token",
          responses: { "200": { description: "Session token & verified wallet address" }, "401": { description: "Invalid or replayed SIWE signature" } },
        },
      },
      "/api/auth/siwe/me": {
        get: {
          tags: ["SIWE Wallet Auth (EIP-4361)"],
          summary: "Inspect current authenticated SIWE wallet session",
          responses: { "200": { description: "Authenticated wallet session" }, "401": { description: "Unauthenticated" } },
        },
      },
      "/api/auth/siwe/logout": {
        post: {
          tags: ["SIWE Wallet Auth (EIP-4361)"],
          summary: "Revoke current SIWE session immediately in SQLite",
          responses: { "200": { description: "Session revoked" } },
        },
      },
      "/api/audit-logs": {
        get: {
          tags: ["Anti-Drain & Wallet Rescue"],
          summary: "Query SQLite-indexed security & firewall audit logs (filter by severity, category, limit)",
          responses: { "200": { description: "Indexed audit log rows" } },
        },
      },
      "/api/stealth/phantom-chaff": {
        post: {
          tags: ["World-First Stealth Lab"],
          summary: "Execute Phantom Chaff burst: 1 real encrypted TX hidden inside N constant-gas FHE enc(0) decoys + Nym Sphinx cover traffic",
          responses: { "200": { description: "PhantomChaffBurstResult with Shannon entropy & MEV vs Owner KMS comparison" } },
        },
      },
      "/api/stealth/duress/toggle": {
        post: {
          tags: ["World-First Stealth Lab"],
          summary: "Arm/disarm Silent Duress Honeypot ('Mirage Mode'): coerced spends silently settle $0 while returning decoy receipts & firing Nym SOS",
          responses: { "200": { description: "DuressMirageState" } },
        },
      },
      "/api/stealth/deadman/heartbeat": {
        post: {
          tags: ["World-First Stealth Lab"],
          summary: "Renew Encrypted Dead-Man Switch liveness timer over Nym Mixnet",
          responses: { "200": { description: "DeadManSwitchState" } },
        },
      },
      "/api/stealth/deadman/simulate-timeout": {
        post: {
          tags: ["World-First Stealth Lab"],
          summary: "Simulate liveness timeout: auto-freezes all AI agent cards & shifts FHE.allow ACL to encrypted beneficiary",
          responses: { "200": { description: "Triggered DeadManSwitchState" } },
        },
      },
      "/api/privacy/attest-solvency": {
        post: {
          tags: ["World-First Stealth Lab"],
          summary: "Issue EIP-712 signed Blind FHE Solvency & Reputation Attestation (proves balance >= threshold without exposing exact balance)",
          responses: { "200": { description: "BlindSolvencyAttestation" } },
        },
      },
      "/api/privacy/verify-attestation": {
        post: {
          tags: ["World-First Stealth Lab"],
          summary: "Cryptographically verify a merchant/peer Blind FHE Solvency Attestation (ethers.verifyTypedData)",
          responses: { "200": { description: "Cryptographic verification verdict" } },
        },
      },
      "/api/darkpool/intents": {
        get: {
          tags: ["World-First Stealth Lab"],
          summary: "Inspect public encrypted Dark-Pool orderbook (Anoma resource commitments + Zama euint64 handles, 0% price leakage)",
          responses: { "200": { description: "Encrypted intent orderbook" } },
        },
      },
      "/api/darkpool/submit": {
        post: {
          tags: ["World-First Stealth Lab"],
          summary: "Submit encrypted BUY/SELL intent with Anoma resource commitment & nullifier via Nym Mixnet",
          responses: { "200": { description: "Encrypted intent receipt" } },
        },
      },
      "/api/darkpool/match": {
        post: {
          tags: ["World-First Stealth Lab"],
          summary: "Execute Homomorphic Blind Intent Match (FHE.le + encrypted midpoint price; $0 branchless if unmatched)",
          responses: { "200": { description: "DarkPoolMatchResult" } },
        },
      },
      "/api/security/smart-check": {
        post: {
          tags: ["Anti-Drain & Wallet Rescue"],
          summary: "Unified 1-Box Smart Anti-Drain Shield (auto-detects Website URL, 0x Wallet/Contract, Calldata/TypedData JSON, or AI Prompt across all 16 vectors + Wallet Rescue)",
          responses: { "200": { description: "SmartAntiDrainResult" } },
        },
      },
      "/api/security/simulate-shadow": {
        post: {
          tags: ["Anti-Drain & Wallet Rescue"],
          summary: "Nym-Private Zero-Day EVM Shadow-Fork Simulator (live BSC eth_getCode opcode scan + eth_call dry-run over Nym Mixnet)",
          responses: { "200": { description: "ShadowSimulationResult" } },
        },
      },
      "/api/zama/live-execute/phantom-chaff": {
        post: {
          tags: ["Zama FHEVM Live (Chain 97)"],
          summary: "Broadcast REAL Chain 97 Phantom Chaff Pair: enc(0.00) Decoy TX + enc(0.50) Real TX on NullCapVault",
          responses: { "200": { description: "Both live BscScan TX hashes & identical gas proof" } },
        },
      },
      "/openapi.json": {
        get: {
          tags: ["Health & Telemetry"],
          summary: "OpenAPI 3.1.0 specification document",
          responses: { "200": { description: "OpenAPI 3.1 JSON" } },
        },
      },
      "/rpc/bsc-testnet": {
        post: {
          tags: ["Nym Mixnet & RPC Firewall"],
          summary: "Standards-compliant BSC Testnet (97) JSON-RPC 2.0 Privacy Proxy + RLP Anti-Drain Firewall over 5-Hop Nym Mixnet",
          description:
            "Use directly as a Custom RPC URL in MetaMask, Rabby, ethers.js, viem, or AI Agents. Decodes signed raw transactions (eth_sendRawTransaction) pre-broadcast to block Type-4 EIP-7702 drainers, unlimited approvals, NFT setApprovalForAll, and Permit2 traps before routing clean calls through Nym 5-hop Mixnet.",
          responses: {
            "200": { description: "JSON-RPC 2.0 response (or code -32003 when NullCap RPC Firewall blocks a drainer)" },
            "502": { description: "Upstream RPC proxy error" },
          },
        },
      },
      "/rpc/bsc-mainnet": {
        post: {
          tags: ["Nym Mixnet & RPC Firewall"],
          summary: "Standards-compliant BSC Mainnet (56) JSON-RPC 2.0 Privacy Proxy + RLP Anti-Drain Firewall over 5-Hop Nym Mixnet",
          responses: {
            "200": { description: "JSON-RPC 2.0 response (or code -32003 when NullCap RPC Firewall blocks a drainer)" },
          },
        },
      },
      "/api/x402/{resourceId}": {
        get: {
          tags: ["x402 & AI Vault"],
          summary: "Spec-compliant HTTP 402 (x402 v2 / BNB B402) paid resource challenge & confidential FHE settlement",
          parameters: [
            {
              name: "resourceId",
              in: "path",
              required: true,
              schema: { type: "string", enum: ["alpha-signal", "onchain-intel", "rogue-prompt-injection"] },
            },
          ],
          responses: {
            "200": { description: "Settled confidentially + paid intel payload" },
            "402": { description: "Payment Required challenge with PAYMENT-REQUIRED header" },
            "403": { description: "Blocked branchlessly by Zama FHE Firewall ($0 settled)" },
          },
        },
      },
      "/api/agent/command": {
        post: {
          tags: ["x402 & AI Vault"],
          summary: "Execute natural-language AI agent instruction through 4-stage Privacy & Anti-Drain Pipeline",
          responses: { "200": { description: "4-stage pipeline execution trace" } },
        },
      },
      "/api/security/guard-tx": {
        post: {
          tags: ["Anti-Drain & Wallet Rescue"],
          summary: "Evaluate any EVM transaction or typed signature against 10 zero-false-positive anti-drain vectors",
          responses: { "200": { description: "Verdict (SAFE or BLOCKED) with decoded action & vectors" } },
        },
      },
      "/api/security/rescue/inspect": {
        post: {
          tags: ["Anti-Drain & Wallet Rescue"],
          summary: "Inspect wallet on BSC Mainnet/Testnet for active EIP-7702 delegation & dangerous token/NFT approvals",
          responses: { "200": { description: "WalletRescueSnapshot" } },
        },
      },
      "/api/security/rescue/revoke": {
        post: {
          tags: ["Anti-Drain & Wallet Rescue"],
          summary: "Record or execute revocation of detected wallet threats",
          responses: { "200": { description: "Updated WalletRescueSnapshot" } },
        },
      },
      "/api/security/rescue/relay-7702": {
        post: {
          tags: ["Anti-Drain & Wallet Rescue"],
          summary: "0-Gas Sponsored EIP-7702 Clear Relayer on BSC Testnet (Chain 97) — ONLY permits clearing delegation to address(0)",
          responses: { "200": { description: "Relayed Type-4 clear TX hash & clean bytecode 0x proof" }, "400": { description: "Invalid signature or non-zero delegate rejected" } },
        },
      },
      "/api/zama/user-decrypt/demo-owner": {
        post: {
          tags: ["Zama FHEVM Live (Chain 97)"],
          summary: "Live Zama KMS Relayer (Gateway 10901) decryption of deployed Chain 97 NullCapVault owner cUSDT balance",
          responses: { "200": { description: "Decrypted balance + ciphertext handle + relayer metadata" } },
        },
      },
      "/api/zama/live-execute/x402": {
        post: {
          tags: ["Zama FHEVM Live (Chain 97)"],
          summary: "Execute REAL encrypted x402 v2 settlement (configureAgentPolicy + settleX402Facilitator) on BSC Testnet (Chain 97) [Rate-Limited]",
          responses: { "200": { description: "Confirmed Chain 97 receiptId, txHash & encrypted settled/approved handles" }, "429": { description: "Rate limited" } },
        },
      },
      "/api/zama/live-execute/payroll": {
        post: {
          tags: ["Zama FHEVM Live (Chain 97)"],
          summary: "Execute REAL encrypted batchConfidentialTransfer on BSC Testnet (Chain 97) [Rate-Limited]",
          responses: { "200": { description: "Confirmed Chain 97 txHash + per-recipient euint64 handles" }, "429": { description: "Rate limited" } },
        },
      },
      "/api/zama/live-execute/auction": {
        post: {
          tags: ["Zama FHEVM Live (Chain 97)"],
          summary: "Execute REAL encrypted createSealedAuction + submitSealedBid on BSC Testnet (Chain 97) [Rate-Limited]",
          responses: { "200": { description: "Confirmed Chain 97 auctionId, txHashes & encrypted highestBid handle" }, "429": { description: "Rate limited" } },
        },
      },
      "/api/zama/live-execute/disclose": {
        post: {
          tags: ["Zama FHEVM Live (Chain 97)"],
          summary: "Execute REAL selective disclosure grantAuditorReceiptAccess (FHE.allow) on BSC Testnet (Chain 97) [Rate-Limited]",
          responses: { "200": { description: "Confirmed Chain 97 txHash + auditor ACL proof" }, "429": { description: "Rate limited" } },
        },
      },
      "/api/payroll/batch-payout": {
        post: {
          tags: ["Confidential Finance"],
          summary: "Execute atomic confidential batch payroll (1-10 recipients)",
          responses: { "200": { description: "PayrollBatchRecord" } },
        },
      },
      "/api/auctions": {
        get: {
          tags: ["Confidential Finance"],
          summary: "List active & finalized confidential sealed-bid agent auctions",
          responses: { "200": { description: "Auction list" } },
        },
      },
      "/api/invoices": {
        get: {
          tags: ["Confidential Finance"],
          summary: "List persistent private payment link & QR invoices",
          responses: { "200": { description: "Invoice list" } },
        },
      },
      "/api/invoices/{id}/pay": {
        post: {
          tags: ["Confidential Finance"],
          summary: "Pay private invoice confidentially (optional live Chain 97 ERC-7984 settlement)",
          parameters: [{ name: "id", in: "path", required: true, schema: { type: "string" } }],
          responses: { "200": { description: "Settled invoice receipt" } },
        },
      },
      "/gateway/nym-packets": {
        get: {
          tags: ["Nym Mixnet & RPC Firewall"],
          summary: "Inspect live Nym 5-hop Mixnet Sphinx packet telemetry and RPC proxy configuration",
          responses: { "200": { description: "Nym packet inspector telemetry" } },
        },
      },
      "/api/ecosystem/live": {
        get: {
          tags: ["Zama FHEVM Live (Chain 97)"],
          summary: "Live on-chain probe of Zama Official Chain 97 WrappersRegistry/cUSDCMock/ACL/Coprocessor/KMSVerifier & AnomaPay BSC ProtocolAdapter",
          responses: { "200": { description: "LiveEcosystemStatus" } },
        },
      },
      "/api/anomapay/payaddress": {
        post: {
          tags: ["Confidential Finance"],
          summary: "Generate or CRC32-validate real 135-byte AnomaPay PayAddresses using official @anomaorg/anoma-app-sdk@2.0.1",
          responses: { "200": { description: "AnomaPayIdentity or validation result" } },
        },
      },
      "/api/anomapay/compare": {
        post: {
          tags: ["Confidential Finance"],
          summary: "Compile a real Rust-WASM Anoma Resource Machine (ARM) Transfer Resource commitment + nullifier and compare Public BscScan (5/5 leaked) vs AnomaPay Shielded (0/5 leaked)",
          responses: { "200": { description: "PublicVsAnomaComparison" } },
        },
      },
      "/api/aegis/state": {
        get: {
          tags: ["Confidential Finance"],
          summary: "Inspect NullCapAegis (FHE Honeypot Tripwire, Blind A2A Escrow × AnomaPay, & Confidential Syndicate Pool)",
          responses: { "200": { description: "NullCapAegis public state" } },
        },
      },
      "/api/aegis/tripwire/spend": {
        post: {
          tags: ["Anti-Drain & Wallet Rescue"],
          summary: "Execute a spend through NullCapAegis FHE Honeypot Tripwire & Silent Quarantine",
          responses: { "200": { description: "TripwireSpendRecord" } },
        },
      },
      "/api/aegis/escrow/evaluate": {
        post: {
          tags: ["Confidential Finance"],
          summary: "Homomorphically settle Blind Performance-Based AI Escrow (A2A SLA) bound to 135B AnomaPay PayAddress",
          responses: { "200": { description: "Settled BlindEscrowRecord" } },
        },
      },
      "/api/aegis/syndicate/finalize": {
        post: {
          tags: ["Confidential Finance"],
          summary: "Finalize Confidential Multi-Agent Syndicate Pool (FHE.ge sum >= hidden target with 0% peer share leakage)",
          responses: { "200": { description: "Syndicate finalization proof" } },
        },
      },
      "/api/security/check-domain": {
        post: {
          tags: ["Anti-Drain & Wallet Rescue"],
          summary: "Check dApp URL/domain for Punycode, Cyrillic homoglyphs, typosquatting, and wallet-drainer lures (0% false positives on canonical Web3 domains)",
          responses: { "200": { description: "DomainPhishingVerdict" } },
        },
      },
      "/api/security/threat-intel": {
        get: {
          tags: ["Anti-Drain & Wallet Rescue"],
          summary: "Inspect NullCap 16-Vector Clean-Room Anti-Drain & Threat Intelligence Engine metadata",
          responses: { "200": { description: "Threat intelligence summary" } },
        },
      },
      "/mcp": {
        post: {
          tags: ["MCP & Discovery"],
          summary: "Model Context Protocol (Spec 2025-03-26) JSON-RPC 2.0 endpoint (22 tools, 3 resources, 3 prompts)",
          responses: { "200": { description: "MCP JSON-RPC 2.0 response" } },
        },
      },
      "/.well-known/agent-card.json": {
        get: {
          tags: ["MCP & Discovery"],
          summary: "ERC-8004 / A2A machine-readable agent discovery card",
          responses: { "200": { description: "Agent card JSON" } },
        },
      },
    },
  };
}
