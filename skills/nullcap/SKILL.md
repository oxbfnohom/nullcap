---
name: nullcap
description: Connect an AI assistant (Claude, Cursor, Hermes, BNB Agent Studio) to NullCap's real MCP server (Remote HTTP + Stdio, 13 tools, 3 resources, 3 prompts) for private x402 payments over Nym Mixnet, Zama FHEVM encrypted budget & velocity caps, Confidential Batch Payroll, Sealed-Bid Agent Auctions, Private Payment Links & QR, Compliance FHE.allow, 10-vector anti-drain protection, and live BSC wallet rescue.
---

# NullCap Agent Skill

NullCap shields autonomous AI agents across five layers on BNB Chain (Chain ID 97 live verified contract: `0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe`, Sourcify `exact_match`):
1. **HTTP PII & Prompt Scrubber (`scrubX402Metadata`):** Strips emails, private keys, API keys, wallet addresses, and strategy headers before traffic leaves the agent.
2. **Network Metadata Privacy (Nym 5-Hop Mixnet + Wallet RPC Proxy):** Routes HTTP and BNB Chain JSON-RPC traffic (`/rpc/bsc-testnet`) through Nym (`@nymproject/mix-fetch`).
3. **Confidential Onchain Finance (`NullCapVault.sol` — ERC-7984 on Zama FHEVM):** Encrypted `maxPerCall`, `budgetCap`, **Anti-Loop Velocity Cap**, **Atomic Batch Payroll (`batchConfidentialTransfer`)**, **Sealed-Bid Agent Auctions (`FHE.gt` + `FHE.select` + `eaddress`)**, **Live Zama KMS User Decrypt**, and **Selective Compliance Disclosure (`FHE.allow`)**.
4. **10-Vector Zero-False-Positive Anti-Drain & Live Wallet Rescue:** Blocks EIP-7702 (`Type-4`/`0xef0100`/`chainId=0`), unlimited approvals, Permit2/Seaport phishing, blind `eth_sign`, address poisoning, multicall drains, and prompt hijacking — plus scans live BSC Mainnet/Testnet approvals & EIP-7702 delegations.
5. **Real MCP Server (Spec `2025-03-26`, Remote HTTP + Stdio):** 12 live tools, 3 live resources, and 3 slash prompts directly usable in Claude Desktop, Cursor, Hermes, or any MCP client.

## Option A — Remote Streamable HTTP MCP (Zero-Install)

```json
{
  "mcpServers": {
    "nullcap": {
      "url": "http://127.0.0.1:4020/mcp"
    }
  }
}
```

## Option B — Local Stdio Bridge (`mcp.json`)

```json
{
  "mcpServers": {
    "nullcap": {
      "command": "npx",
      "args": ["tsx", "./server/src/mcpStdio.ts"],
      "env": {
        "NULLCAP_MCP_URL": "http://127.0.0.1:4020/mcp"
      }
    }
  }
}
```

## Available MCP Tools (13 Total)
- `nullcap_get_status` — Live BSC Testnet `NullCapVault` status, active FHE policy, Nym tunnel state, and Sourcify verification URL.
- `nullcap_agent_command` — Run any natural-language agent prompt through the full 4-Stage Privacy & Anti-Drain Pipeline.
- `nullcap_pay_x402` — Execute a confidential x402 v2 payment (`alpha-signal`, `onchain-intel`, or `rogue-prompt-injection`).
- `nullcap_batch_payroll` — Execute atomic multi-recipient encrypted cUSDT batch payroll (1–10 recipients).
- `nullcap_sealed_bid` — `list` / `create` / `bid` / `finalize` a Confidential Sealed-Bid Agent Auction (losing bids stay permanently encrypted).
- `nullcap_private_invoice` — `list` / `create` / `pay` shareable Confidential Payment Links & QR Invoices (`cUSDT` + Nym).
- `nullcap_live_kms_decrypt` — Decrypt the live Chain 97 `NullCapVault` `euint64` balance via Zama KMS Relayer (`Gateway 10901`).
- `nullcap_compliance_disclose` — Grant a live on-chain `FHE.allow` scoped auditor viewing key (`grantAuditorReceiptAccess`) on Chain 97.
- `nullcap_guard_tx` — Run the 10-vector zero-false-positive anti-drain firewall before signing.
- `nullcap_rescue_revoke` — Inspect live on-chain EIP-7702 + ERC-20/NFT approvals and prepare revoke calldata.
- `nullcap_scan_eip7702` — Scan any EVM address for active EIP-7702 delegation bytecode (`0xef0100...`).
- `nullcap_probe_nym_rpc` — Query live BSC Testnet (`chainId: 97`) block height via Nym 5-hop Sphinx mixnet.
- `nullcap_export_evidence` — Export verifiable routing and firewall evidence JSON.

## Live MCP Resources (3) & Prompts (3)
- **Resources:** `nullcap://status`, `nullcap://live-chain-97-proof`, `nullcap://nym-packets`
- **Prompts:** `audit-wallet-drainers`, `private-x402-spend`, `private-batch-payroll`
