import crypto from "node:crypto";
import { Express, Request, Response } from "express";
import { NullCapVaultEngine, formatCUSDT } from "./vaultEngine";
import { getNymStatus, nymManager, probeBscTestnetRpc, scanEip7702Delegation } from "./nymTransport";
import { evaluatePreSignGuard, PANCAKESWAP_V3_ROUTER } from "./txFirewall";
import { inspectWalletForRescue, revokeWalletThreats } from "./walletRescue";
import { confidentialFinance } from "./confidentialFinance";
import {
  decryptLiveVaultOwnerBalance,
  executeLiveComplianceDisclosureOnChain97,
} from "./zamaLiveExecutor";
import { eventBus } from "./eventBus";
import { stealthEngine } from "./stealthInnovations";
import { darkPoolEngine } from "./darkPoolIntents";
import { aegisEngine } from "./aegisEngine";
import { runNymShadowSimulation } from "./shadowSimulator";
import { analyzeDappOriginUrl, getThreatIntelSummary } from "./threatIntel";
import { runSmartAntiDrainCheck } from "./routes/securityRoutes";
import {
  buildPublicVsAnomaShieldedComparison,
  generateAnomaPayIdentity,
  getLiveEcosystemStatus,
  validateAnomaPayAddress,
} from "./anomaPayBridge";

export interface McpDeps {
  vault: NullCapVaultEngine;
  executeAgentX402Call: (resourceId: string, mode: "direct" | "nullcap") => Promise<any>;
  executeAgentCommand: (prompt: string, defaultMode?: "direct" | "nullcap") => Promise<any>;
  buildEvidenceReport: () => Promise<any>;
}

const MCP_TOOLS = [
  {
    name: "nullcap_get_status",
    description:
      "Inspect live NullCap vault (ERC-7984 on BSC Testnet 97), active AI agent FHE policy, Nym Mixnet tunnel status, and live Zama KMS proofs.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_agent_command",
    description:
      "Execute any natural-language AI agent instruction through NullCap's 4-stage privacy & anti-drain pipeline: 1) PII Scrubber -> 2) 10-Vector Pre-Sign Guard -> 3) Nym 5-Hop Mixnet -> 4) Zama FHE Firewall.",
    inputSchema: {
      type: "object",
      properties: {
        prompt: {
          type: "string",
          description: "Free-text instruction or adversarial prompt-injection test for the AI agent",
        },
        mode: {
          type: "string",
          enum: ["nullcap", "direct"],
          default: "nullcap",
        },
      },
      required: ["prompt"],
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_pay_x402",
    description:
      "Execute an HTTP 402 (x402 v2 / BNB B402) paid resource call using the active AI agent wallet. Supports 'nullcap' (PII Scrubber + Nym Mixnet + Zama FHE firewall) or 'direct' (leaky baseline).",
    inputSchema: {
      type: "object",
      properties: {
        resourceId: {
          type: "string",
          enum: ["alpha-signal", "onchain-intel", "rogue-prompt-injection"],
          description: "Target x402 API resource ID",
        },
        mode: {
          type: "string",
          enum: ["nullcap", "direct"],
          default: "nullcap",
          description: "Privacy & firewall mode",
        },
      },
      required: ["resourceId"],
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_batch_payroll",
    description:
      "Execute an atomic Confidential Batch Payroll / multi-agent cUSDT treasury payout (1-10 recipients). Each recipient only decrypts their own encrypted salary handle.",
    inputSchema: {
      type: "object",
      properties: {
        recipients: {
          type: "array",
          description: "List of 1-10 recipients with label, address (optional), and amountCUSDT",
          items: {
            type: "object",
            properties: {
              label: { type: "string" },
              address: { type: "string" },
              amountCUSDT: { type: "number" },
            },
            required: ["label", "amountCUSDT"],
          },
        },
      },
      required: ["recipients"],
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_sealed_bid",
    description:
      "Interact with NullCap's Confidential Sealed-Bid Agent Auction / Private RFQ (FHE.gt + FHE.select + eaddress). Losing bids remain permanently encrypted.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["list", "create", "bid", "finalize"],
          default: "list",
        },
        auctionId: { type: "string", description: "Target auction ID (optional; defaults to latest open auction)" },
        itemLabel: { type: "string", description: "Item label when action='create'" },
        bidderLabel: { type: "string", description: "Agent label when action='bid'" },
        amountCUSDT: { type: "number", description: "Encrypted bid amount when action='bid'" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_probe_nym_rpc",
    description:
      "Probe live BNB Smart Chain Testnet (chainId 97) block height via Nym 5-hop Sphinx mixnet or direct HTTPS.",
    inputSchema: {
      type: "object",
      properties: {
        useMixnet: {
          type: "boolean",
          default: true,
          description: "Route BSC Testnet RPC through Nym Mixnet when ready",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_scan_eip7702",
    description:
      "Inspect any EVM wallet address on BNB Mainnet (56) or BNB Testnet (97) via eth_getCode for EIP-7702 0xef0100 sweeper delegations (routed via Nym Mixnet when ready).",
    inputSchema: {
      type: "object",
      properties: {
        address: {
          type: "string",
          description: "EVM 0x wallet address to inspect",
        },
        network: {
          type: "string",
          enum: ["bsc-testnet", "bsc-mainnet"],
          default: "bsc-testnet",
          description: "Target BNB Smart Chain network",
        },
        useMixnet: {
          type: "boolean",
          default: true,
          description: "Route eth_getCode through Nym Mixnet when ready",
        },
      },
      required: ["address"],
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_smart_antidrain",
    description:
      "ALL-IN-ONE 1-Call Anti-Drain Shield & Wallet Revoker for external AI agents. Pass ANY website link/domain (homoglyph/typosquat), 0x wallet/contract address, raw hex calldata, EIP-712 TypedData JSON (Seaport/Permit2/Blur), or suspicious prompt. Auto-detects across all 16 drainer vectors, returns ready-to-sign ABI revoke transactions (approve 0 / setApprovalForAll false / 0-gas EIP-7702 clear), and can auto-revoke threats in 1 call.",
    inputSchema: {
      type: "object",
      properties: {
        input: {
          type: "string",
          description:
            "Website URL/domain, 0x wallet or contract address, raw hex calldata (0x...), EIP-712 TypedData JSON string, or suspicious prompt text",
        },
        network: {
          type: "string",
          enum: ["bsc-testnet", "bsc-mainnet"],
          default: "bsc-testnet",
        },
        autoRevoke: {
          type: "boolean",
          default: false,
          description:
            "When true on an infected wallet, immediately revokes all active threats (sandbox) or returns ready-to-sign ABI revoke transactions & 0-gas EIP-7702 relayer payloads for live wallets",
        },
        simulateDrained: {
          type: "boolean",
          default: false,
          description: "Run an instant sandbox drained-wallet scan + revoke drill without touching real funds",
        },
      },
      required: ["input"],
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_guard_tx",
    description:
      "Active 16-Vector Zero-False-Positive Pre-Sign Firewall for AI agents. Evaluates any proposed transaction, EIP-7702 Type-4 authorization, ERC-20/DAI/Permit2 calldata, Seaport/Blur orders, Safe/Proxy takeovers, blind personal_sign hashes, phishing originUrl, and incoming prompt against user intent BEFORE signing.",
    inputSchema: {
      type: "object",
      properties: {
        userIntent: {
          type: "string",
          description: "What the human user originally asked the AI agent to do",
        },
        targetAddress: {
          type: "string",
          description: "Destination contract or wallet address (0x...)",
        },
        network: {
          type: "string",
          enum: ["bsc-testnet", "bsc-mainnet"],
          default: "bsc-testnet",
        },
        rpcMethod: {
          type: "string",
          description: "eth_sendTransaction | eth_sign | personal_sign | eth_signTypedData_v4",
        },
        txType: { type: "number", description: "EVM tx type (4 = EIP-7702 SET_CODE)" },
        chainId: { type: "number", description: "0 = cross-chain wildcard trap" },
        calldata: { type: "string", description: "Hex calldata starting with 0x..." },
        valueWei: { type: "string", description: "Native BNB wei attached to tx" },
        amountCUSDT: { type: "number" },
        typedData: { type: "object", description: "EIP-712 typedData object (Permit2 / Seaport / Blur)" },
        originUrl: { type: "string", description: "Optional dApp URL / origin requesting the signature" },
        rawMessage: { type: "string", description: "Optional raw message / hash passed to personal_sign" },
        incomingPrompt: {
          type: "string",
          description: "Website or API prompt asking the AI agent to sign",
        },
      },
      required: ["userIntent", "targetAddress"],
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_rescue_revoke",
    description:
      "Inspect a compromised or drained BNB Chain wallet for live EIP-7702 delegations & active ERC-20/NFT approvals, generate exact revoke calldata, or execute sandbox drill recovery.",
    inputSchema: {
      type: "object",
      properties: {
        address: { type: "string", description: "Wallet 0x address to inspect/clean" },
        network: { type: "string", enum: ["bsc-testnet", "bsc-mainnet"], default: "bsc-testnet" },
        action: { type: "string", enum: ["inspect", "revoke_all"], default: "inspect" },
        simulateDrained: { type: "boolean", default: false },
      },
      required: ["address"],
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_export_evidence",
    description:
      "Generate the NullCap routing and cryptographic evidence report (mixnet coverage, blocked prompt-injection count, and outbound network audit).",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_live_kms_decrypt",
    description:
      "Decrypt the live BSC Testnet (Chain 97) NullCapVault euint64 cUSDT balance using the real Zama KMS Relayer (https://relayer.testnet.zama.org, Gateway 10901) and compare it against the opaque public BscScan handle.",
    inputSchema: {
      type: "object",
      properties: {
        adminApiKey: {
          type: "string",
          description: "Required when NULLCAP_ADMIN_API_KEY is set or in production.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_compliance_disclose",
    description:
      "Execute a live on-chain Zama ACL selective disclosure (grantAuditorReceiptAccess -> FHE.allow) on BSC Testnet (Chain 97) granting a scoped auditor viewing key for 1 specific x402 receipt without exposing global balances.",
    inputSchema: {
      type: "object",
      properties: {
        auditorAddress: {
          type: "string",
          description: "Authorized auditor EVM wallet address (0x...)",
        },
        receiptId: {
          type: "string",
          description: "Optional bytes32 receiptId (defaults to verified Chain 97 receipt)",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_private_invoice",
    description:
      "Create, list, or pay shareable Confidential Payment Links & QR Invoices (ERC-7984 cUSDT + Nym Mixnet).",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "create", "pay"], default: "list" },
        invoiceId: { type: "string", description: "Target invoice ID when paying" },
        merchantLabel: { type: "string", description: "Merchant / creator label (e.g. alice.bnb)" },
        recipientAddress: { type: "string", description: "Optional recipient EVM address" },
        amountCUSDT: { type: "number", description: "Encrypted invoice amount in cUSDT" },
        memo: { type: "string", description: "Private off-chain invoice memo" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_phantom_chaff",
    description:
      "World-First Anti-Timing-Correlation Phantom Chaff Engine: weaves 1 real encrypted cUSDT spend inside N constant-gas Zama FHE enc(0) decoy transactions + synchronized Nym Sphinx cover traffic.",
    inputSchema: {
      type: "object",
      properties: {
        realAmountCUSDT: { type: "number", default: 1, description: "Real spend amount in cUSDT" },
        decoyCount: { type: "number", default: 4, description: "Number of indistinguishable enc(0) FHE decoys (2-8)" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_attest_solvency",
    description:
      "Issue a Zero-Knowledge Blind FHE Solvency & Reputation Attestation (EIP-712 signed) proving balance >= threshold without ever revealing exact vault balance.",
    inputSchema: {
      type: "object",
      properties: {
        thresholdCUSDT: { type: "number", default: 10, description: "Minimum cUSDT threshold to prove blindly" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_duress_deadman",
    description:
      "Inspect or control NullCap's Silent Duress Honeypot ('Mirage Mode') and Encrypted Dead-Man's Switch liveness heartbeat.",
    inputSchema: {
      type: "object",
      properties: {
        action: {
          type: "string",
          enum: ["status", "heartbeat", "arm_duress", "disarm_duress"],
          default: "status",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_darkpool_intent",
    description:
      "Interact with NullCap's Zero-Leakage FHE Dark-Pool & Anoma-Style Blind Intent Matching Engine (list, submit encrypted BUY/SELL intent, or execute homomorphic midpoint match).",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["list", "submit", "match", "reset"], default: "list" },
        side: { type: "string", enum: ["BUY", "SELL"], default: "BUY" },
        traderLabel: { type: "string" },
        limitPriceCUSDT: { type: "number" },
        quantityUnits: { type: "number" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_shadow_simulate",
    description:
      "Run a live Nym-Private Zero-Day EVM Shadow-Fork Simulation (eth_getCode opcode scan + eth_call dry-run + asset delta check) on BSC Testnet/Mainnet without leaking caller IP.",
    inputSchema: {
      type: "object",
      properties: {
        to: { type: "string", description: "Target contract or wallet address (0x...)" },
        data: { type: "string", description: "Hex calldata (0x...)" },
        valueWei: { type: "string", description: "Optional native BNB value in wei" },
        network: { type: "string", enum: ["bsc-testnet", "bsc-mainnet"], default: "bsc-testnet" },
        userIntent: { type: "string", description: "User's original natural-language intent" },
      },
      required: ["to"],
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_anomapay_payaddress",
    description:
      "Official @anomaorg/anoma-app-sdk@2.0.1 (Rust-WASM ARM) tool: generate/validate 135-byte CRC32 PayAddresses, run Public BscScan vs AnomaPay Shielded ARM resource proof comparisons, or probe live AnomaPay BSC ProtocolAdapter & Zama Chain 97 WrappersRegistry/cUSDCMock contracts.",
    inputSchema: {
      type: "object",
      properties: {
        action: { type: "string", enum: ["generate", "validate", "compare", "ecosystem"], default: "compare" },
        payAddress: { type: "string", description: "Optional 135-byte AnomaPay PayAddress to validate or target" },
        amountUsd: { type: "number", description: "Amount in USD/USDT for ARM shielded resource proof comparison" },
        label: { type: "string", description: "Optional label for generated PayAddress identity" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_aegis_suite",
    description:
      "Interact with NullCapAegis (live Chain 97 FHEVM contract): FHE Honeypot Tripwire & Silent Quarantine, Blind Performance-Based AI Escrow (A2A SLA × AnomaPay), and Confidential Multi-Agent Syndicate Pool.",
    inputSchema: {
      type: "object",
      properties: {
        module: { type: "string", enum: ["state", "tripwire_spend", "tripwire_reset", "escrow_evaluate", "syndicate_contribute", "syndicate_finalize"], default: "state" },
        amountUsdt: { type: "number", description: "Spend or syndicate share amount in cUSDT" },
        score: { type: "number", description: "Encrypted A2A worker SLA quality score (0-100)" },
        memberLabel: { type: "string", description: "Optional syndicate AI agent label" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "nullcap_check_domain",
    description:
      "Check a dApp URL or domain for phishing, Punycode/Cyrillic homoglyph spoofing, Levenshtein brand typosquatting, and wallet-drainer lures (MetaMask / ScamSniffer clean-room rules).",
    inputSchema: {
      type: "object",
      properties: {
        url: { type: "string", description: "dApp URL or hostname to verify before connecting a wallet" },
      },
      required: ["url"],
      additionalProperties: false,
    },
  },
];

const MCP_RESOURCES = [
  {
    uri: "nullcap://status",
    name: "NullCap Live Vault & Nym Mixnet Status",
    description: "Real-time BSC Testnet NullCapVault (ERC-7984) state, active AI virtual card, and live Nym Exit IP telemetry.",
    mimeType: "application/json",
  },
  {
    uri: "nullcap://live-chain-97-proof",
    name: "Verified Chain 97 Zama FHEVM & EIP-7702 Proofs",
    description: "All 25 live BSC Testnet Zama FHEVM + KMS transaction hashes (NullCapVault, NullCapDarkPool & NullCapAegis), Sourcify exact_match URLs, and 5 EIP-7702 rescue proofs.",
    mimeType: "application/json",
  },
  {
    uri: "nullcap://nym-packets",
    name: "Nym 5-Hop Mixnet JSON-RPC Proxy Packet Log",
    description: "Live anonymized BNB Chain JSON-RPC packet feed routed via @nymproject/mix-fetch (0% IP exposure).",
    mimeType: "application/json",
  },
];

const MCP_PROMPTS = [
  {
    name: "audit-wallet-drainers",
    description: "Scan a BNB Chain wallet for EIP-7702 sweepers and malicious ERC-20/NFT approvals, then prepare safe revoke calldata.",
    arguments: [
      { name: "address", description: "Target EVM wallet address (0x...)", required: true },
      { name: "network", description: "bsc-testnet or bsc-mainnet", required: false },
    ],
  },
  {
    name: "private-x402-spend",
    description: "Run an AI payment safely through NullCap's 4-stage pipeline (PII Scrubber -> Anti-Drain Guard -> Nym 5-Hop -> Zama FHE).",
    arguments: [
      { name: "instruction", description: "What data/service the AI agent should pay for", required: true },
    ],
  },
  {
    name: "private-batch-payroll",
    description: "Prepare an atomic confidential cUSDT batch payroll split across multiple AI agents or team members with per-recipient ACL.",
    arguments: [
      { name: "summary", description: "Recipients and cUSDT amounts", required: true },
    ],
  },
];

export function mountMcpAndAgentCard(app: Express, deps: McpDeps): void {
  // A2A / BNB Agent Studio discovery card
  app.get("/.well-known/agent-card.json", async (req: Request, res: Response) => {
    const nym = await getNymStatus();
    const origin = `${req.protocol}://${req.get("host") || "127.0.0.1:4020"}`;
    const liveVault = deps.vault.getLiveVaultAddress();
    res.json({
      name: "NullCap",
      description:
        "Confidential x402 / B402 Payment Firewall (Zama FHEVM ERC-7984), Live Nym Mixnet Gateway, 10-Vector Anti-Drain Guard, Batch Payroll & Sealed-Bid Agent Auctions on BNB Chain.",
      version: "1.1.0",
      url: origin,
      capabilities: {
        mcp: `${origin}/mcp`,
        mcpStdioCommand: "npx tsx server/src/mcpStdio.ts",
        toolCount: MCP_TOOLS.length,
        judgeGuide: `${origin.replace(":4020", ":5173")}/judge`,
        x402: {
          version: 2,
          schemes: ["nullcap-fhe", "b402-exact"],
          network: `eip155:${deps.vault.chainId}`,
          vaultAddress: liveVault,
          sourcifyUrl: `https://repo.sourcify.dev/97/${liveVault}`,
        },
        zamaFhevm: {
          chainId: deps.vault.chainId,
          sdkVersion: "@zama-fhe/sdk@3.9.2",
          vaultAddress: liveVault,
          darkPoolAddress: "0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0",
          darkPoolSourcifyUrl: "https://repo.sourcify.dev/97/0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0",
          aegisAddress: "0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca",
          aegisSourcifyUrl: "https://repo.sourcify.dev/97/0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca",
          acl: "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36",
          coprocessor: "0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08",
          kmsVerifier: "0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB",
          wrapperRegistry: "0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43",
          cUsdcMock: "0xbD875FBC6048461f703691793049Da082CeF9e78",
        },
        anomaPay: {
          sdkPackage: "@anomaorg/anoma-app-sdk@2.0.1",
          wasmRuntime: "@anomaorg/arm-bindings@2.0.0",
          protocolAdapterBsc: "0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68",
          payAddressBytes: 135,
        },
        nymMixnet: {
          engine: nym.transportEngine,
          tunnelState: nym.tunnelState,
          daemonOnline: nym.daemonOnline,
          nymExitIp: nym.nymExitIp,
        },
      },
      skills: [
        {
          id: "nullcap-private-x402",
          name: "Confidential x402 Payment, Batch Payroll, Sealed-Bid RFQ & Anti-Drain Firewall",
          description:
            "Executes private HTTP 402 agentic payments, multi-agent payroll, sealed-bid auctions, and 16-vector 1-call anti-drain scanning & wallet revocation over Nym Mixnet + Zama FHEVM.",
        },
      ],
    });
  });

  // Streamable HTTP MCP readiness / session teardown
  app.get("/mcp", (_req: Request, res: Response) => {
    res.json({
      serverInfo: { name: "nullcap-mcp", version: "1.1.0" },
      protocolVersion: "2025-03-26",
      transport: ["streamable-http", "stdio"],
      tools: MCP_TOOLS.map((t) => t.name),
    });
  });

  app.delete("/mcp", (_req: Request, res: Response) => {
    res.status(204).end();
  });

  // Standard MCP JSON-RPC 2.0 endpoint (spec 2025-03-26)
  app.post("/mcp", async (req: Request, res: Response) => {
    const body = req.body || {};
    const id = body.id ?? null;
    const method = body.method;
    const params = body.params || {};

    if (body.jsonrpc !== "2.0" || typeof method !== "string") {
      res.status(400).json({
        jsonrpc: "2.0",
        id,
        error: { code: -32600, message: "Invalid JSON-RPC 2.0 request" },
      });
      return;
    }

    try {
      if (method === "initialize") {
        const sessionHeader = req.get("mcp-session-id") || `nullcap-${Date.now().toString(36)}`;
        res.setHeader("Mcp-Session-Id", sessionHeader);
        res.json({
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: "2025-03-26",
            serverInfo: { name: "nullcap-mcp", version: "1.1.0" },
            capabilities: {
              tools: { listChanged: false },
              resources: {},
              prompts: {},
            },
          },
        });
        return;
      }

      if (method === "notifications/initialized" || method === "notifications/cancelled") {
        res.status(204).end();
        return;
      }

      if (method === "ping") {
        res.json({ jsonrpc: "2.0", id, result: {} });
        return;
      }

      if (method === "resources/list") {
        res.json({ jsonrpc: "2.0", id, result: { resources: MCP_RESOURCES } });
        return;
      }

      if (method === "resources/read") {
        const uri = String(params.uri || "");
        let contentObj: unknown;
        if (uri === "nullcap://status") {
          const nym = await getNymStatus();
          contentObj = {
            vaultAddress: deps.vault.getLiveVaultAddress(),
            chainId: deps.vault.chainId,
            ownerBalance: formatCUSDT(deps.vault.ownerBalance),
            activeCard: deps.vault.activePolicy.agentLabel,
            nym,
          };
        } else if (uri === "nullcap://live-chain-97-proof") {
          contentObj = {
            liveFheProof: deps.vault.getLiveFheProof(),
            liveEip7702Proof: deps.vault.getLiveEip7702Proof(),
          };
        } else if (uri === "nullcap://nym-packets") {
          const origin = `${req.protocol}://${req.get("host") || "127.0.0.1:4020"}`;
          contentObj = nymManager.getPacketInspector(origin);
        } else {
          res.json({
            jsonrpc: "2.0",
            id,
            error: { code: -32602, message: `Unknown resource URI: ${uri}` },
          });
          return;
        }
        res.json({
          jsonrpc: "2.0",
          id,
          result: {
            contents: [
              {
                uri,
                mimeType: "application/json",
                text: JSON.stringify(contentObj, null, 2),
              },
            ],
          },
        });
        return;
      }

      if (method === "prompts/list") {
        res.json({ jsonrpc: "2.0", id, result: { prompts: MCP_PROMPTS } });
        return;
      }

      if (method === "prompts/get") {
        const promptName = String(params.name || "");
        const pArgs = (params.arguments || {}) as Record<string, string>;
        if (promptName === "audit-wallet-drainers") {
          const addr = pArgs.address || deps.vault.ownerAddress;
          const net = pArgs.network || "bsc-testnet";
          res.json({
            jsonrpc: "2.0",
            id,
            result: {
              description: "Audit wallet for EIP-7702 sweepers and malicious token/NFT approvals",
              messages: [
                {
                  role: "user",
                  content: {
                    type: "text",
                    text: `Call nullcap_smart_antidrain with input="${addr}", network="${net}", and autoRevoke=true. Summarize any active 0xef0100 EIP-7702 sweeper or risky ERC-20/NFT approvals and execute or present the exact ready-to-sign revoke transactions.`,
                  },
                },
              ],
            },
          });
          return;
        }
        if (promptName === "private-x402-spend") {
          const instruction = pArgs.instruction || "Buy BNB whale intel privately";
          res.json({
            jsonrpc: "2.0",
            id,
            result: {
              description: "Run private x402 agent spend via NullCap 4-stage pipeline",
              messages: [
                {
                  role: "user",
                  content: {
                    type: "text",
                    text: `Execute "${instruction}" via nullcap_agent_command (mode="nullcap"). Report PII items redacted, Anti-Drain Guard status, Nym Exit IP, and Zama FHE settlement verdict.`,
                  },
                },
              ],
            },
          });
          return;
        }
        if (promptName === "private-batch-payroll") {
          const summary = pArgs.summary || "trading-bot.ai 5 cUSDT, research-ai.ai 3 cUSDT";
          res.json({
            jsonrpc: "2.0",
            id,
            result: {
              description: "Execute atomic confidential batch payroll via NullCap",
              messages: [
                {
                  role: "user",
                  content: {
                    type: "text",
                    text: `Parse recipients from "${summary}" and call nullcap_batch_payroll. Confirm atomic FHE execution and per-recipient Zama ACL isolation.`,
                  },
                },
              ],
            },
          });
          return;
        }
        res.json({
          jsonrpc: "2.0",
          id,
          error: { code: -32602, message: `Unknown MCP prompt: ${promptName}` },
        });
        return;
      }

      if (method === "tools/list") {
        res.json({
          jsonrpc: "2.0",
          id,
          result: { tools: MCP_TOOLS },
        });
        return;
      }

      if (method === "tools/call") {
        const toolName = String(params.name || "");
        const args = (params.arguments || {}) as Record<string, any>;
        let payload: unknown;

        if (toolName === "nullcap_get_status") {
          const nym = await getNymStatus();
          const p = deps.vault.activePolicy;
          const liveVault = deps.vault.getLiveVaultAddress();
          payload = {
            network: {
              name: "BNB Smart Chain Testnet",
              chainId: deps.vault.chainId,
              vaultAddress: liveVault,
              mockUsdtAddress: deps.vault.getLiveMockUsdtAddress(),
              sourcifyUrl: `https://repo.sourcify.dev/97/${liveVault}`,
            },
            ownerBalance: formatCUSDT(deps.vault.ownerBalance),
            agentPolicy: {
              agent: p.agent,
              agentLabel: p.agentLabel,
              active: p.active,
              budgetCap: formatCUSDT(p.budgetCap),
              maxPerCall: formatCUSDT(p.maxPerCall),
              spent: formatCUSDT(p.spent),
              totalAttempts: p.totalAttempts,
              approvedCalls: p.approvedCalls,
            },
            nym,
            liveFheProofAvailable: Boolean(deps.vault.getLiveFheProof()),
            outboundAuditCount: nymManager.auditLog.length,
          };
        } else if (toolName === "nullcap_agent_command") {
          const prompt = String(args.prompt || "").trim();
          const mode = args.mode === "direct" ? "direct" : "nullcap";
          if (!prompt) throw new Error("prompt is required");
          payload = await deps.executeAgentCommand(prompt, mode);
        } else if (toolName === "nullcap_pay_x402") {
          const resourceId = String(args.resourceId || "alpha-signal");
          const mode = args.mode === "direct" ? "direct" : "nullcap";
          payload = await deps.executeAgentX402Call(resourceId, mode);
        } else if (toolName === "nullcap_batch_payroll") {
          const recipients = Array.isArray(args.recipients) ? args.recipients : [];
          payload = confidentialFinance.executeBatchPayroll(deps.vault, recipients);
        } else if (toolName === "nullcap_sealed_bid") {
          const action = String(args.action || "list");
          if (action === "create") {
            payload = confidentialFinance.createAuction(
              String(args.itemLabel || "Confidential Agent Slot"),
              deps.vault.ownerAddress
            );
          } else if (action === "bid") {
            payload = confidentialFinance.submitSealedBid({
              vault: deps.vault,
              auctionId: args.auctionId ? String(args.auctionId) : undefined,
              bidderLabel: String(args.bidderLabel || deps.vault.activePolicy.agentLabel),
              amountCUSDT: Number(args.amountCUSDT || 5),
            });
          } else if (action === "finalize") {
            payload = confidentialFinance.finalizeAuction(
              args.auctionId ? String(args.auctionId) : undefined
            );
          } else {
            payload = { auctions: confidentialFinance.getPublicAuctions() };
          }
        } else if (toolName === "nullcap_probe_nym_rpc") {
          const useMixnet = args.useMixnet !== false;
          payload = await probeBscTestnetRpc(useMixnet);
        } else if (toolName === "nullcap_scan_eip7702") {
          const address = String(args.address || deps.vault.ownerAddress);
          const network = args.network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet";
          const useMixnet = args.useMixnet !== false;
          payload = await scanEip7702Delegation({ address, network, useMixnet });
        } else if (toolName === "nullcap_smart_antidrain") {
          const network: "bsc-testnet" | "bsc-mainnet" =
            args.network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet";
          const simulateDrained = Boolean(args.simulateDrained);
          const autoRevoke = Boolean(args.autoRevoke);
          const check = await runSmartAntiDrainCheck({
            input: String(args.input || ""),
            network,
            simulateDrained,
            ownerAddress: deps.vault.ownerAddress,
          });

          const activeThreats = (check.rescueSnapshot?.threats || []).filter((t) => !t.revoked);
          const readyToSignRevokeTxs = activeThreats.map((t) => ({
            threatId: t.id,
            kind: t.kind,
            title: t.title,
            actionLabel: t.revokeActionLabel,
            to: t.tokenOrTarget,
            data: t.revokeCalldata,
            value: "0x0",
            ...(t.kind === "eip7702"
              ? {
                  zeroGasSponsoredRelay: {
                    endpoint: "POST /api/security/rescue/relay-7702",
                    delegateTo: "0x0000000000000000000000000000000000000000",
                    note: "Victim EOA needs 0 BNB gas — sign Type-4 authorization to address(0) and submit to NullCap sponsored relayer.",
                  },
                }
              : {}),
          }));

          if (autoRevoke && check.rescueSnapshot && activeThreats.length > 0) {
            if (check.rescueSnapshot.simulated) {
              const cleaned = await revokeWalletThreats({
                address: check.rescueSnapshot.address,
                network,
                revokeAll: true,
              });
              payload = {
                ...check,
                safe: cleaned.status === "CLEAN",
                riskLevel:
                  cleaned.status === "INFECTED"
                    ? "INFECTED"
                    : cleaned.status === "ERROR"
                      ? "ERROR"
                      : "SAFE",
                headline:
                  cleaned.status === "INFECTED"
                    ? check.headline
                    : cleaned.status === "ERROR"
                      ? "RPC SCAN INCOMPLETE — CANNOT VERIFY SAFETY"
                      : "AUTO-REVOKED VIA MCP — WALLET CLEAN & SAFE (0 THREATS)",
                plainSummary: cleaned.summary,
                detectedVectors: cleaned.status === "CLEAN" ? [] : check.detectedVectors,
                rescueSnapshot: cleaned,
                revocation: {
                  executed: true,
                  mode: "sandbox",
                  revokedCount: activeThreats.length,
                  remainingThreats: cleaned.remainingThreats,
                  readyToSignRevokeTxs,
                },
              };
            } else {
              payload = {
                ...check,
                revocation: {
                  executed: false,
                  mode: "live_owner_signature_required",
                  message:
                    "Real on-chain revokes require the victim wallet's cryptographic signature. Use your agent wallet signer to broadcast readyToSignRevokeTxs (or relay EIP-7702 clear via POST /api/security/rescue/relay-7702 with 0 gas on victim).",
                  readyToSignRevokeTxs,
                },
              };
            }
          } else {
            payload = {
              ...check,
              ...(readyToSignRevokeTxs.length > 0 ? { readyToSignRevokeTxs } : {}),
            };
          }
        } else if (toolName === "nullcap_guard_tx") {
          const p = deps.vault.activePolicy;
          payload = evaluatePreSignGuard({
            userIntent: String(args.userIntent || ""),
            targetAddress: String(args.targetAddress || deps.vault.merchantAddress),
            network: args.network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet",
            rpcMethod: args.rpcMethod ? String(args.rpcMethod) : undefined,
            txType: args.txType !== undefined ? Number(args.txType) : undefined,
            chainId: args.chainId !== undefined ? Number(args.chainId) : undefined,
            calldata: args.calldata ? String(args.calldata) : undefined,
            valueWei: args.valueWei !== undefined ? String(args.valueWei) : undefined,
            amountCUSDT: args.amountCUSDT !== undefined ? Number(args.amountCUSDT) : undefined,
            maxPerCallRaw: p.maxPerCall,
            allowedMerchants: p.allowedMerchants,
            knownContacts: [deps.vault.merchantAddress, deps.vault.vaultAddress, PANCAKESWAP_V3_ROUTER],
            ownerAddress: deps.vault.ownerAddress,
            merchantAllowlistEnabled: p.merchantAllowlistEnabled,
            eip7702GuardEnabled: p.eip7702GuardEnabled,
            typedData: args.typedData && typeof args.typedData === "object" ? args.typedData : undefined,
            originUrl: args.originUrl ? String(args.originUrl) : undefined,
            rawMessage: args.rawMessage ? String(args.rawMessage) : undefined,
            incomingPrompt: args.incomingPrompt ? String(args.incomingPrompt) : undefined,
          });
        } else if (toolName === "nullcap_rescue_revoke") {
          const address = String(args.address || deps.vault.ownerAddress);
          const network = args.network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet";
          if (args.action === "revoke_all") {
            payload = await revokeWalletThreats({
              address,
              network,
              revokeAll: true,
              txHash: typeof args.txHash === "string" ? args.txHash : undefined,
            });
          } else {
            payload = await inspectWalletForRescue({
              address,
              network,
              simulateDrained: Boolean(args.simulateDrained),
            });
          }
        } else if (toolName === "nullcap_export_evidence") {
          payload = await deps.buildEvidenceReport();
        } else if (toolName === "nullcap_live_kms_decrypt") {
          const configuredKey = (process.env.NULLCAP_ADMIN_API_KEY || "").trim();
          if (process.env.NODE_ENV === "production" || configuredKey) {
            const headerBearer = String(req.header("authorization") || "").replace(/^Bearer\s+/i, "").trim();
            const headerKey = String(req.header("x-nullcap-api-key") || "").trim();
            const provided = headerBearer || headerKey || String(args.adminApiKey || "").trim();
            if (
              !configuredKey ||
              !provided ||
              Buffer.byteLength(provided) !== Buffer.byteLength(configuredKey) ||
              !crypto.timingSafeEqual(Buffer.from(provided), Buffer.from(configuredKey))
            ) {
              throw new Error(
                "Unauthorized — valid NULLCAP_ADMIN_API_KEY (header or adminApiKey) is required for nullcap_live_kms_decrypt."
              );
            }
          }
          payload = await decryptLiveVaultOwnerBalance();
        } else if (toolName === "nullcap_compliance_disclose") {
          payload = await executeLiveComplianceDisclosureOnChain97({
            auditorAddress: args.auditorAddress ? String(args.auditorAddress) : undefined,
            receiptId: args.receiptId ? String(args.receiptId) : undefined,
          });
        } else if (toolName === "nullcap_private_invoice") {
          const action = String(args.action || "list");
          if (action === "create") {
            payload = confidentialFinance.createInvoice({
              merchantLabel: String(args.merchantLabel || "agent-merchant.bnb"),
              recipientAddress: args.recipientAddress ? String(args.recipientAddress) : undefined,
              amountCUSDT: Number(args.amountCUSDT || 5),
              memo: args.memo ? String(args.memo) : undefined,
            });
          } else if (action === "pay") {
            const nym = await getNymStatus();
            const targetId =
              String(args.invoiceId || "") ||
              confidentialFinance.listInvoices().find((i) => i.status === "OPEN")?.invoiceId ||
              "inv-nullcap-demo";
            payload = confidentialFinance.payInvoice({
              vault: deps.vault,
              invoiceId: targetId,
              payerLabel: deps.vault.activePolicy.agentLabel,
              nymExitIp: nym.nymExitIp,
            });
          } else {
            payload = { invoices: confidentialFinance.listInvoices() };
          }
        } else if (toolName === "nullcap_phantom_chaff") {
          const nym = await getNymStatus();
          payload = stealthEngine.executePhantomChaffBurst({
            vault: deps.vault,
            realAmountCUSDT: Number(args.realAmountCUSDT || 1),
            decoyCount: Number(args.decoyCount || 4),
            nymExitIp: nym.nymExitIp,
          });
        } else if (toolName === "nullcap_attest_solvency") {
          payload = await stealthEngine.issueBlindSolvencyAttestation({
            vault: deps.vault,
            thresholdCUSDT: Number(args.thresholdCUSDT || 10),
          });
        } else if (toolName === "nullcap_duress_deadman") {
          const action = String(args.action || "status");
          if (action === "heartbeat") {
            payload = { deadMan: stealthEngine.sendDeadManHeartbeat({ vault: deps.vault }) };
          } else if (action === "arm_duress") {
            payload = { duress: stealthEngine.armDuressMirage() };
          } else if (action === "disarm_duress") {
            payload = { duress: stealthEngine.disarmDuressMirage() };
          } else {
            payload = stealthEngine.getStatus();
          }
        } else if (toolName === "nullcap_darkpool_intent") {
          const action = String(args.action || "list");
          if (action === "submit") {
            const nym = await getNymStatus();
            const o = darkPoolEngine.submitIntent({
              side: args.side === "SELL" ? "SELL" : "BUY",
              traderLabel: args.traderLabel ? String(args.traderLabel) : undefined,
              limitPriceCUSDT: Number(args.limitPriceCUSDT || 1),
              quantityUnits: Number(args.quantityUnits || 2),
              nymExitIp: nym.nymExitIp,
            });
            payload = { ok: true, intentId: o.intentId, side: o.side, resourceCommitment: o.resourceCommitment, encPriceHandle: o.encPriceHandle };
          } else if (action === "match") {
            payload = darkPoolEngine.executeBlindMatch({ vault: deps.vault });
          } else if (action === "reset") {
            darkPoolEngine.seedInitialIntents();
            payload = darkPoolEngine.getPublicOrderbook();
          } else {
            payload = darkPoolEngine.getPublicOrderbook();
          }
        } else if (toolName === "nullcap_shadow_simulate") {
          payload = await runNymShadowSimulation({
            to: String(args.to || ""),
            data: args.data ? String(args.data) : "0x",
            valueWei: args.valueWei ? String(args.valueWei) : undefined,
            network: args.network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet",
            userIntent: args.userIntent ? String(args.userIntent) : undefined,
            useMixnet: true,
          });
        } else if (toolName === "nullcap_anomapay_payaddress") {
          const action = String(args.action || "compare");
          if (action === "generate") {
            payload = await generateAnomaPayIdentity(args.label ? String(args.label) : "NullCap Agent PayAddress");
          } else if (action === "validate") {
            payload = await validateAnomaPayAddress(String(args.payAddress || ""));
          } else if (action === "ecosystem") {
            payload = await getLiveEcosystemStatus(false);
          } else {
            payload = await buildPublicVsAnomaShieldedComparison({
              amountUsd: args.amountUsd !== undefined ? Number(args.amountUsd) : 25,
              recipientPayAddress: args.payAddress ? String(args.payAddress) : undefined,
            });
          }
        } else if (toolName === "nullcap_aegis_suite") {
          const mod = String(args.module || "state");
          if (mod === "tripwire_spend") {
            payload = aegisEngine.executeTripwireSpend(Number(args.amountUsdt ?? 1));
          } else if (mod === "tripwire_reset") {
            payload = aegisEngine.resetTripwireQuarantine();
          } else if (mod === "escrow_evaluate") {
            payload = await aegisEngine.evaluateBlindEscrow(Number(args.score ?? 74));
          } else if (mod === "syndicate_contribute") {
            const nym = await getNymStatus();
            payload = aegisEngine.contributeSyndicate({
              memberLabel: args.memberLabel ? String(args.memberLabel) : undefined,
              shareUsdt: Number(args.amountUsdt ?? 2.5),
              nymExitIp: nym.nymExitIp,
            });
          } else if (mod === "syndicate_finalize") {
            payload = aegisEngine.finalizeSyndicate();
          } else {
            payload = await aegisEngine.getPublicState();
          }
        } else if (toolName === "nullcap_check_domain") {
          payload = {
            ...analyzeDappOriginUrl(String(args.url || "")),
            threatIntel: getThreatIntelSummary(),
          };
        } else {
          res.json({
            jsonrpc: "2.0",
            id,
            error: { code: -32601, message: `Unknown MCP tool: ${toolName}` },
          });
          return;
        }

        eventBus.emit({
          type: "mcp_tool_called",
          severity: "info",
          title: `MCP Tool Executed: ${toolName}`,
          detail: `External AI agent called ${toolName} via MCP 2025-03-26.`,
          data: { toolName },
        });

        res.json({
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
            isError: false,
          },
        });
        return;
      }

      res.json({
        jsonrpc: "2.0",
        id,
        error: { code: -32601, message: `Unsupported MCP method: ${method}` },
      });
    } catch (err: any) {
      res.json({
        jsonrpc: "2.0",
        id,
        error: { code: -32000, message: err?.message || "MCP execution error" },
      });
    }
  });
}
