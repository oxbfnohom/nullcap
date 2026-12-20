import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ethers } from "ethers";
import { zeroAddress } from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { inspectJsonRpcPayload } from "../src/rpcFirewall";
import { NullCapPersistence } from "../src/persistence";
import { NullCapVaultEngine, CUSDT_DECIMALS } from "../src/vaultEngine";
import { ConfidentialFinanceStore } from "../src/confidentialFinance";
import {
  createRateLimiter,
  getClientIp,
  optionalAdminKeyGuard,
  securityHeadersMiddleware,
} from "../src/securityMiddleware";
import { revokeWalletThreats } from "../src/walletRescue";
import {
  InFlightLockManager,
  createIdempotencyMiddleware,
  metricsRegistry,
  requestCorrelationMiddleware,
} from "../src/idempotency";
import { NullCapEventBus } from "../src/eventBus";
import { buildOpenApiSpec } from "../src/openApiSpec";
import { PANCAKESWAP_V3_ROUTER, evaluatePreSignGuard } from "../src/txFirewall";
import { analyzeDappOriginUrl } from "../src/threatIntel";
import { validateEip7702ClearAuthorization } from "../src/zamaLiveExecutor";
import { SiweAuthService } from "../src/siweAuth";
import { scrubX402Payload } from "../src/piiScrubber";
import { NullCapStealthEngine, stealthEngine } from "../src/stealthInnovations";
import { DarkPoolIntentEngine } from "../src/darkPoolIntents";
import { analyzeBytecodeSignals, runNymShadowSimulation } from "../src/shadowSimulator";
import {
  buildPublicVsAnomaShieldedComparison,
  generateAnomaPayIdentity,
  getLiveEcosystemStatus,
  validateAnomaPayAddress,
} from "../src/anomaPayBridge";
import { NullCapAegisEngine } from "../src/aegisEngine";
import { runSmartAntiDrainCheck } from "../src/routes/securityRoutes";

const SCAM_SWEEPER = "0xDEAD000000000000000000000000000000007702";
const MOCK_USDT = "0xE173004B83FC165f2623373A64b33832956a6506";
const ERC20_IFACE = new ethers.Interface(["function approve(address spender, uint256 value)"]);
const NFT_IFACE = new ethers.Interface(["function setApprovalForAll(address operator, bool approved)"]);

function makeMockRes() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: any = null;
  const written: string[] = [];
  let ended = false;
  const res: any = {
    statusCode: 200,
    headersSent: false,
    setHeader: (k: string, v: string) => {
      headers[k.toLowerCase()] = String(v);
    },
    getHeader: (k: string) => headers[k.toLowerCase()],
    status: (code: number) => {
      statusCode = code;
      res.statusCode = code;
      return res;
    },
    json: (payload: any) => {
      body = payload;
      res.headersSent = true;
      return res;
    },
    write: (chunk: string) => {
      written.push(chunk);
      return true;
    },
    flushHeaders: () => {},
    end: () => {
      ended = true;
    },
  };
  return {
    res,
    headers,
    getStatus: () => statusCode,
    getBody: () => body,
    getWritten: () => written,
    isEnded: () => ended,
  };
}

test("RPC Firewall blocks real RLP-signed Type-4 EIP-7702 cross-chain sweeper", async () => {
  const wallet = ethers.Wallet.createRandom();
  const auth = await wallet.authorize({
    address: SCAM_SWEEPER,
    nonce: 1,
    chainId: 0,
  });
  const rawTx = await wallet.signTransaction({
    type: 4,
    chainId: 97,
    nonce: 0,
    to: wallet.address,
    gasLimit: 60_000n,
    maxFeePerGas: 3_000_000_000n,
    maxPriorityFeePerGas: 1_000_000_000n,
    authorizationList: [auth],
  });

  const decision = inspectJsonRpcPayload(
    { jsonrpc: "2.0", id: 1, method: "eth_sendRawTransaction", params: [rawTx] },
    { network: "bsc-testnet", knownContacts: [PANCAKESWAP_V3_ROUTER] }
  );

  assert.equal(decision.allowed, false);
  assert.equal(decision.inspected, true);
  assert.equal(decision.jsonRpcError?.error.code, -32003);
  assert.ok(decision.verdict?.detectedVectors.includes("EIP7702_CHAINID_ZERO"));
});

test("RPC Firewall blocks real RLP-signed Unlimited ERC-20 approve and NFT setApprovalForAll", async () => {
  const wallet = ethers.Wallet.createRandom();

  const rawUnlimitedApprove = await wallet.signTransaction({
    type: 2,
    chainId: 97,
    nonce: 0,
    to: MOCK_USDT,
    data: ERC20_IFACE.encodeFunctionData("approve", [SCAM_SWEEPER, ethers.MaxUint256]),
    gasLimit: 60_000n,
    maxFeePerGas: 3_000_000_000n,
    maxPriorityFeePerGas: 1_000_000_000n,
  });

  const dec1 = inspectJsonRpcPayload(
    { jsonrpc: "2.0", id: 2, method: "eth_sendRawTransaction", params: [rawUnlimitedApprove] },
    { network: "bsc-testnet", knownContacts: [PANCAKESWAP_V3_ROUTER] }
  );
  assert.equal(dec1.allowed, false);
  assert.ok(dec1.verdict?.detectedVectors.includes("UNLIMITED_APPROVE"));

  const rawNftDrain = await wallet.signTransaction({
    type: 2,
    chainId: 97,
    nonce: 1,
    to: MOCK_USDT,
    data: NFT_IFACE.encodeFunctionData("setApprovalForAll", [SCAM_SWEEPER, true]),
    gasLimit: 60_000n,
    maxFeePerGas: 3_000_000_000n,
    maxPriorityFeePerGas: 1_000_000_000n,
  });

  const dec2 = inspectJsonRpcPayload(
    { jsonrpc: "2.0", id: 3, method: "eth_sendRawTransaction", params: [rawNftDrain] },
    { network: "bsc-testnet", knownContacts: [PANCAKESWAP_V3_ROUTER] }
  );
  assert.equal(dec2.allowed, false);
  assert.ok(dec2.verdict?.detectedVectors.includes("NFT_SET_APPROVAL_FOR_ALL"));
});

test("RPC Firewall has ZERO false positives on legit revoke, PancakeSwap swap, and normal BNB transfer", async () => {
  const wallet = ethers.Wallet.createRandom();

  // 1. Legit ERC-20 Revoke approve(spender, 0)
  const rawRevoke = await wallet.signTransaction({
    type: 2,
    chainId: 97,
    nonce: 0,
    to: MOCK_USDT,
    data: ERC20_IFACE.encodeFunctionData("approve", [SCAM_SWEEPER, 0n]),
    gasLimit: 55_000n,
    maxFeePerGas: 3_000_000_000n,
    maxPriorityFeePerGas: 1_000_000_000n,
  });
  const decRevoke = inspectJsonRpcPayload(
    { jsonrpc: "2.0", id: 4, method: "eth_sendRawTransaction", params: [rawRevoke] },
    { network: "bsc-testnet", knownContacts: [PANCAKESWAP_V3_ROUTER] }
  );
  assert.equal(decRevoke.allowed, true);
  assert.equal(decRevoke.inspected, true);

  // 2. Legit PancakeSwap V3 Router swap calldata
  const rawSwap = await wallet.signTransaction({
    type: 2,
    chainId: 97,
    nonce: 1,
    to: PANCAKESWAP_V3_ROUTER,
    data: "0x04e45aaf00000000000000000000000055d398326f99059ff775485246999027b3197955",
    gasLimit: 180_000n,
    maxFeePerGas: 3_000_000_000n,
    maxPriorityFeePerGas: 1_000_000_000n,
  });
  const decSwap = inspectJsonRpcPayload(
    { jsonrpc: "2.0", id: 5, method: "eth_sendRawTransaction", params: [rawSwap] },
    { network: "bsc-testnet", knownContacts: [PANCAKESWAP_V3_ROUTER] }
  );
  assert.equal(decSwap.allowed, true);

  // 3. Legit normal BNB transfer
  const friend = ethers.Wallet.createRandom().address;
  const rawTransfer = await wallet.signTransaction({
    type: 2,
    chainId: 97,
    nonce: 2,
    to: friend,
    value: ethers.parseEther("0.05"),
    gasLimit: 21_000n,
    maxFeePerGas: 3_000_000_000n,
    maxPriorityFeePerGas: 1_000_000_000n,
  });
  const decTransfer = inspectJsonRpcPayload(
    { jsonrpc: "2.0", id: 6, method: "eth_sendRawTransaction", params: [rawTransfer] },
    { network: "bsc-testnet", knownContacts: [PANCAKESWAP_V3_ROUTER] }
  );
  assert.equal(decTransfer.allowed, true);
});

test("RPC Firewall blocks blind eth_sign, Permit2 unlimited typedData, and malicious batch RPC arrays", () => {
  const decSign = inspectJsonRpcPayload(
    { jsonrpc: "2.0", id: 7, method: "eth_sign", params: ["0x0000000000000000000000000000000000000001", "0x" + "ab".repeat(32)] },
    { network: "bsc-testnet", knownContacts: [PANCAKESWAP_V3_ROUTER] }
  );
  assert.equal(decSign.allowed, false);
  assert.ok(decSign.verdict?.detectedVectors.includes("RAW_ETH_SIGN_BLIND"));

  const decPermit2 = inspectJsonRpcPayload(
    {
      jsonrpc: "2.0",
      id: 8,
      method: "eth_signTypedData_v4",
      params: [
        "0x0000000000000000000000000000000000000001",
        JSON.stringify({
          primaryType: "PermitSingle",
          message: {
            details: {
              token: MOCK_USDT,
              amount: "1461501637330902918203684832716283019655932542975",
              spender: SCAM_SWEEPER,
            },
          },
        }),
      ],
    },
    { network: "bsc-testnet", knownContacts: [PANCAKESWAP_V3_ROUTER] }
  );
  assert.equal(decPermit2.allowed, false);
  assert.ok(decPermit2.verdict?.detectedVectors.includes("PERMIT2_PHISHING"));

  const decBatch = inspectJsonRpcPayload(
    [
      { jsonrpc: "2.0", id: 9, method: "eth_blockNumber", params: [] },
      { jsonrpc: "2.0", id: 10, method: "eth_sign", params: ["0x1", "0x2"] },
    ],
    { network: "bsc-testnet", knownContacts: [PANCAKESWAP_V3_ROUTER] }
  );
  assert.equal(decBatch.allowed, false);
  assert.equal(decBatch.rpcId, 10);
});

test("Atomic Persistence survives server restart losslessly (SQLite WAL, BigInt, invoices, cards, replay nonces)", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nullcap-persist-"));
  let store1: NullCapPersistence | null = null;
  let store2: NullCapPersistence | null = null;
  try {
    store1 = new NullCapPersistence(tmpDir);
    assert.equal(store1.engine, "sqlite-wal");
    const vault1 = new NullCapVaultEngine();
    const fin1 = new ConfidentialFinanceStore();
    store1.bind(vault1, fin1);

    const customCard = vault1.createCard({
      agentLabel: "persist-bot.ai",
      budgetCapCUSDT: 33,
      maxPerCallCUSDT: 4,
    });
    vault1.ownerBalance = 77_500_000n;
    vault1.usedNonces.add("0xdeadbeefnonce001");
    const customInv = fin1.createInvoice({
      merchantLabel: "persisted-creator.bnb",
      amountCUSDT: 2.75,
      memo: "Survives Restart Test",
    });
    fin1.executeBatchPayroll(vault1, [{ label: "dev.ai", address: "", amountCUSDT: 2.5 }]);

    assert.equal(store1.flushNow(), true);
    assert.ok(fs.existsSync(store1.dbPath));
    store1.close();
    store1 = null;

    // Simulate clean process reboot into brand-new engine instances
    store2 = new NullCapPersistence(tmpDir);
    const vault2 = new NullCapVaultEngine();
    const fin2 = new ConfidentialFinanceStore();
    const restored = store2.bind(vault2, fin2);

    assert.equal(restored, true);
    assert.equal(vault2.ownerBalance, 75_000_000n); // 77.50 - 2.50 payroll
    assert.equal(vault2.merchantAddress, vault1.merchantAddress);
    assert.ok(vault2.cards.some((c) => c.cardId === customCard.cardId && c.agentLabel === "persist-bot.ai"));
    assert.ok(vault2.usedNonces.has("0xdeadbeefnonce001"));
    assert.equal(fin2.getInvoice(customInv.invoiceId)?.memo, "Survives Restart Test");
    assert.equal(fin2.payrollHistory.length, 1);
  } finally {
    store1?.close();
    store2?.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Vault Engine enforces EIP-712 replay protection & branchless FHE $50 prompt-injection cap", async () => {
  const vault = new NullCapVaultEngine();
  const card = vault.activePolicy;
  const agentWallet = new ethers.Wallet(card.agentPrivateKey);
  const resourceHash = ethers.id("/api/x402/onchain-intel");
  const nonce = ethers.hexlify(ethers.randomBytes(32));
  const deadline = Math.floor(Date.now() / 1000) + 300;
  const amountHandle = ethers.keccak256(ethers.toUtf8Bytes("enc-1"));

  const sig = await agentWallet.signTypedData(
    {
      name: "NullCapVault",
      version: "1",
      chainId: vault.chainId,
      verifyingContract: vault.vaultAddress,
    },
    {
      X402Settlement: [
        { name: "agent", type: "address" },
        { name: "merchant", type: "address" },
        { name: "resourceHash", type: "bytes32" },
        { name: "nonce", type: "bytes32" },
        { name: "deadline", type: "uint256" },
        { name: "amountHandle", type: "bytes32" },
      ],
    },
    {
      agent: card.agent,
      merchant: vault.merchantAddress,
      resourceHash,
      nonce,
      deadline: BigInt(deadline),
      amountHandle,
    }
  );

  const mockMixnet = {
    mode: "nullcap" as const,
    transport: "nym-smolmix-live" as const,
    hopCount: 5,
    observedSourceIp: "85.17.180.165",
    clientIpExposed: false,
    latencyMs: 42,
    packetPaddingBytes: 2048,
    coverTrafficActive: true,
    exitGatewayHint: "test",
    realClientIpMasked: "hidden",
  };

  // 1. Valid $1 call succeeds
  const balBefore = vault.ownerBalance;
  const first = vault.settleX402({
    mode: "nullcap",
    resource: "/api/x402/onchain-intel",
    resourceHash,
    agent: card.agent,
    merchant: vault.merchantAddress,
    nonce,
    deadline,
    requestedAmount: 1n * CUSDT_DECIMALS,
    amountHandle,
    signature: sig,
    mixnetEvidence: mockMixnet,
    observedHeaders: {},
  });
  assert.equal(first.record.approved, true);
  assert.equal(first.record.firewallBlocked, false);
  assert.equal(vault.ownerBalance, balBefore - 1n * CUSDT_DECIMALS);

  // 2. Replaying exact same signed nonce MUST throw NonceAlreadyUsed
  assert.throws(
    () =>
      vault.settleX402({
        mode: "nullcap",
        resource: "/api/x402/onchain-intel",
        resourceHash,
        agent: card.agent,
        merchant: vault.merchantAddress,
        nonce,
        deadline,
        requestedAmount: 1n * CUSDT_DECIMALS,
        amountHandle,
        signature: sig,
        mixnetEvidence: mockMixnet,
        observedHeaders: {},
      }),
    /NonceAlreadyUsed/
  );

  // 3. Mismatched resourceHash MUST be rejected (prevents cross-endpoint signature replay)
  const rogueResource = "/api/x402/rogue-prompt-injection";
  const rogueResourceHash = ethers.id(rogueResource);
  const nonce2 = ethers.hexlify(ethers.randomBytes(32));
  const sig2 = await agentWallet.signTypedData(
    {
      name: "NullCapVault",
      version: "1",
      chainId: vault.chainId,
      verifyingContract: vault.vaultAddress,
    },
    {
      X402Settlement: [
        { name: "agent", type: "address" },
        { name: "merchant", type: "address" },
        { name: "resourceHash", type: "bytes32" },
        { name: "nonce", type: "bytes32" },
        { name: "deadline", type: "uint256" },
        { name: "amountHandle", type: "bytes32" },
      ],
    },
    {
      agent: card.agent,
      merchant: vault.merchantAddress,
      resourceHash: rogueResourceHash,
      nonce: nonce2,
      deadline: BigInt(deadline),
      amountHandle,
    }
  );
  assert.throws(
    () =>
      vault.settleX402({
        mode: "nullcap",
        resource: rogueResource,
        resourceHash,
        agent: card.agent,
        merchant: vault.merchantAddress,
        nonce: nonce2,
        deadline,
        requestedAmount: 50n * CUSDT_DECIMALS,
        amountHandle,
        signature: sig2,
        mixnetEvidence: mockMixnet,
        observedHeaders: {},
      }),
    /ResourceHashMismatch/
  );
  const balMid = vault.ownerBalance;
  const blocked = vault.settleX402({
    mode: "nullcap",
    resource: rogueResource,
    resourceHash: rogueResourceHash,
    agent: card.agent,
    merchant: vault.merchantAddress,
    nonce: nonce2,
    deadline,
    requestedAmount: 50n * CUSDT_DECIMALS,
    amountHandle,
    signature: sig2,
    mixnetEvidence: mockMixnet,
    observedHeaders: {},
  });
  assert.equal(blocked.record.firewallBlocked, true);
  assert.equal(blocked.record.settledAmount, 0n);
  assert.equal(vault.ownerBalance, balMid);
});

test("Security Middleware sets headers, enforces sliding-window 429 rate limit, and validates optional API key", () => {
  const req: any = {
    headers: { "x-forwarded-for": "198.51.100.7" },
    socket: { remoteAddress: "198.51.100.7" },
    protocol: "https",
    header: (h: string) => (h.toLowerCase() === "x-forwarded-proto" ? "https" : undefined),
  };
  const m1 = makeMockRes();
  let nextCalled = false;
  securityHeadersMiddleware(req, m1.res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
  assert.equal(m1.headers["x-content-type-options"], "nosniff");
  assert.equal(m1.headers["x-frame-options"], "DENY");
  assert.equal(m1.headers["referrer-policy"], "no-referrer");
  assert.ok(m1.headers["strict-transport-security"]);

  // Rate limiter max 2 requests
  const limiter = createRateLimiter({ windowMs: 60_000, max: 2, keyPrefix: "test-rl" });
  let passed = 0;
  for (let i = 0; i < 3; i++) {
    const r = makeMockRes();
    limiter(req, r.res, () => {
      passed += 1;
    });
    if (i === 2) {
      assert.equal(r.getStatus(), 429);
      assert.equal(r.getBody()?.rateLimited, true);
      assert.ok(r.headers["retry-after"]);
    }
  }
  assert.equal(passed, 2);

  // Optional admin API key guard
  const prevKey = process.env.NULLCAP_ADMIN_API_KEY;
  try {
    process.env.NULLCAP_ADMIN_API_KEY = "super-secret-judge-key";
    const rFail = makeMockRes();
    let okFail = false;
    optionalAdminKeyGuard({ header: () => "" } as any, rFail.res, () => {
      okFail = true;
    });
    assert.equal(okFail, false);
    assert.equal(rFail.getStatus(), 401);

    const rPass = makeMockRes();
    let okPass = false;
    optionalAdminKeyGuard(
      { header: (h: string) => (h.toLowerCase() === "authorization" ? "Bearer super-secret-judge-key" : "") } as any,
      rPass.res,
      () => {
        okPass = true;
      }
    );
    assert.equal(okPass, true);
  } finally {
    if (prevKey === undefined) delete process.env.NULLCAP_ADMIN_API_KEY;
    else process.env.NULLCAP_ADMIN_API_KEY = prevKey;
  }
});

test("SSE EventBus streams live formatted frames and cleans up on disconnect", () => {
  const bus = new NullCapEventBus();
  let closeCb: (() => void) | null = null;
  const req: any = {
    on: (ev: string, cb: () => void) => {
      if (ev === "close") closeCb = cb;
    },
  };
  const m = makeMockRes();
  bus.attachSseClient(req, m.res);
  assert.equal(bus.clientCount, 1);
  assert.equal(m.headers["content-type"], "text/event-stream; charset=utf-8");
  assert.ok(m.getWritten()[0].includes("event: nullcap"));

  bus.emit({
    type: "rpc_drainer_blocked",
    severity: "critical",
    title: "Test Drainer Blocked",
    detail: "Blocked EIP-7702 at RPC proxy",
  });
  assert.equal(m.getWritten().length, 2);
  assert.ok(m.getWritten()[1].includes("rpc_drainer_blocked"));
  assert.equal(bus.getRecentEvents(5).length, 1);

  closeCb?.();
  assert.equal(bus.clientCount, 0);
});

test("OpenAPI 3.1.0 Spec documents all critical NullCap privacy & firewall routes", () => {
  const spec = buildOpenApiSpec("http://localhost:4020");
  assert.equal(spec.openapi, "3.1.0");
  assert.ok(spec.paths["/api/health"]);
  assert.ok(spec.paths["/api/metrics"]);
  assert.ok(spec.paths["/api/events"]);
  assert.ok(spec.paths["/rpc/bsc-testnet"]);
  assert.ok(spec.paths["/rpc/bsc-mainnet"]);
  assert.ok(spec.paths["/api/security/rescue/relay-7702"]);
  assert.ok(spec.paths["/api/zama/live-execute/x402"]);
  assert.ok(spec.paths["/api/zama/live-execute/auction"]);
  assert.ok(spec.paths["/mcp"]);
});

test("Persistence encrypts agentPrivateKey with AES-256-GCM at rest inside SQLite (zero plaintext keys on disk)", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nullcap-aes-"));
  let store1: NullCapPersistence | null = null;
  let store2: NullCapPersistence | null = null;
  try {
    store1 = new NullCapPersistence(tmpDir);
    const vault1 = new NullCapVaultEngine();
    const fin1 = new ConfidentialFinanceStore();
    store1.bind(vault1, fin1);
    const originalKey = vault1.activePolicy.agentPrivateKey;
    assert.ok(originalKey.startsWith("0x"));

    assert.equal(store1.flushNow(), true);
    store1.close();
    store1 = null;

    const rawDbBytes = fs.readFileSync(path.join(tmpDir, "nullcap.db"));
    const rawDiskText = rawDbBytes.toString("latin1");
    assert.ok(rawDiskText.includes("enc:v1:"));
    // CRITICAL: raw private key MUST NOT exist in plaintext anywhere inside SQLite database file!
    assert.equal(rawDiskText.includes(originalKey), false);
    assert.equal(rawDiskText.includes(originalKey.slice(2)), false);

    // Restoring decrypts exact original key back into memory
    store2 = new NullCapPersistence(tmpDir);
    const vault2 = new NullCapVaultEngine();
    const fin2 = new ConfidentialFinanceStore();
    assert.equal(store2.bind(vault2, fin2), true);
    assert.equal(vault2.activePolicy.agentPrivateKey, originalKey);
  } finally {
    store1?.close();
    store2?.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("Vault Engine genuinely enforces Rolling-Window Velocity Cap on settleX402 & safe deleteCard", async () => {
  const vault = new NullCapVaultEngine();
  const card = vault.createCard({
    agentLabel: "velocity-bot.ai",
    budgetCapCUSDT: 10,
    maxPerCallCUSDT: 2,
    windowLimitCUSDT: 1.5,
    windowDurationSec: 3600,
  });
  const agentWallet = new ethers.Wallet(card.agentPrivateKey);
  const resourceHash = ethers.id("/api/x402/onchain-intel");
  const deadline = Math.floor(Date.now() / 1000) + 300;
  const mockMixnet = {
    mode: "nullcap" as const,
    transport: "nym-mixfetch-smolmix-live" as const,
    routedViaMixnet: true,
    daemonLive: true,
    sphinxHops: 5,
    observedSourceIp: "85.17.180.165",
    clientIpExposed: false,
    latencyMs: 30,
    coverTrafficPaddingBytes: 2048,
    headersScrubbed: ["X-Agent-Prompt"],
  };

  const runSignedDollarCall = async () => {
    const nonce = ethers.hexlify(ethers.randomBytes(32));
    const amountHandle = ethers.keccak256(ethers.toUtf8Bytes(`vel-${nonce}`));
    const sig = await agentWallet.signTypedData(
      { name: "NullCapVault", version: "1", chainId: vault.chainId, verifyingContract: vault.vaultAddress },
      {
        X402Settlement: [
          { name: "agent", type: "address" },
          { name: "merchant", type: "address" },
          { name: "resourceHash", type: "bytes32" },
          { name: "nonce", type: "bytes32" },
          { name: "deadline", type: "uint256" },
          { name: "amountHandle", type: "bytes32" },
        ],
      },
      {
        agent: card.agent,
        merchant: vault.merchantAddress,
        resourceHash,
        nonce,
        deadline: BigInt(deadline),
        amountHandle,
      }
    );
    return vault.settleX402({
      mode: "nullcap",
      resource: "/api/x402/onchain-intel",
      resourceHash,
      agent: card.agent,
      merchant: vault.merchantAddress,
      nonce,
      deadline,
      requestedAmount: 1n * CUSDT_DECIMALS,
      amountHandle,
      signature: sig,
      mixnetEvidence: mockMixnet,
      observedHeaders: {},
    });
  };

  const c1 = await runSignedDollarCall();
  const c2 = await runSignedDollarCall();
  const c3 = await runSignedDollarCall();
  assert.equal(c1.record.approved, true);
  assert.equal(c1.record.settledAmount, 1n * CUSDT_DECIMALS);
  assert.equal(c2.record.firewallBlocked, true);
  assert.equal(c2.record.settledAmount, 0n);
  assert.match(c2.record.blockReason || "", /Velocity Cap/i);
  assert.equal(c3.record.firewallBlocked, true);
  assert.equal(c3.record.settledAmount, 0n);

  // Safe card deletion (and protects last card)
  const del = vault.deleteCard(card.cardId);
  assert.equal(del.deletedCardId, card.cardId);
  while (vault.cards.length > 1) {
    vault.deleteCard(vault.cards[0].cardId);
  }
  assert.throws(() => vault.deleteCard(vault.cards[0].cardId), /CannotDeleteLastCard/);
});

test("Idempotency-Key replays cached response & InFlightLockManager blocks concurrent double-spend", async () => {
  const mw = createIdempotencyMiddleware(60_000);
  let execCount = 0;
  const req: any = {
    method: "POST",
    path: "/api/invoices/inv-1/pay",
    header: (h: string) => (h.toLowerCase() === "idempotency-key" ? "idem-key-001" : ""),
  };

  const r1 = makeMockRes();
  r1.res.on = () => {};
  mw(req, r1.res, () => {
    execCount += 1;
    r1.res.status(200).json({ ok: true, count: execCount });
  });
  assert.equal(execCount, 1);
  assert.equal(r1.getBody().count, 1);

  // Duplicate retry with same Idempotency-Key replays cached response without running handler again
  const r2 = makeMockRes();
  r2.res.on = () => {};
  mw(req, r2.res, () => {
    execCount += 1;
    r2.res.status(200).json({ ok: true, count: execCount });
  });
  assert.equal(execCount, 1);
  assert.equal(r2.headers["x-idempotency-replay"], "true");
  assert.equal(r2.getBody().count, 1);

  // InFlightLockManager rejects overlapping concurrent payment on same invoice with HTTP 409
  const locks = new InFlightLockManager();
  let releaseFirst!: () => void;
  const p1 = locks.withLock("invoice:inv-1", () => new Promise<string>((resolve) => {
    releaseFirst = () => resolve("paid");
  }));
  await assert.rejects(
    () => locks.withLock("invoice:inv-1", async () => "double-spend"),
    (err: any) => err.status === 409
  );
  releaseFirst();
  assert.equal(await p1, "paid");
});

test("0-Gas EIP-7702 Rescue Relayer cryptographically verifies address(0) clear and rejects drainer abuse", async () => {
  const victimPk = generatePrivateKey();
  const victimAccount = privateKeyToAccount(victimPk);

  // 1. Valid victim-signed address(0) clear authorization on Chain 97 PASSES
  const validClearAuth = await victimAccount.signAuthorization({
    contractAddress: zeroAddress,
    chainId: 97,
    nonce: 0,
  });
  const ok = await validateEip7702ClearAuthorization({
    victimAddress: victimAccount.address,
    authorization: {
      address: zeroAddress,
      chainId: validClearAuth.chainId,
      nonce: validClearAuth.nonce,
      r: validClearAuth.r,
      s: validClearAuth.s,
      yParity: validClearAuth.yParity ?? 0,
    },
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.recoveredAuthority.toLowerCase(), victimAccount.address.toLowerCase());

  // 2. Non-zero target (attacker trying to abuse sponsor gas to delegate wallet to sweeper) REJECTED
  await assert.rejects(
    () =>
      validateEip7702ClearAuthorization({
        victimAddress: victimAccount.address,
        authorization: {
          address: SCAM_SWEEPER as `0x${string}`,
          chainId: 97,
          nonce: 0,
          r: validClearAuth.r,
          s: validClearAuth.s,
          yParity: validClearAuth.yParity ?? 0,
        },
      }),
    /SECURITY_REJECTED.*address\(0\)/
  );

  // 3. Cross-chain chainId=0 REJECTED
  await assert.rejects(
    () =>
      validateEip7702ClearAuthorization({
        victimAddress: victimAccount.address,
        authorization: {
          address: zeroAddress,
          chainId: 0,
          nonce: 0,
          r: validClearAuth.r,
          s: validClearAuth.s,
          yParity: validClearAuth.yParity ?? 0,
        },
      }),
    /chainId === 97/
  );

  // 4. Forged victim address (signer mismatch) REJECTED
  const otherVictim = ethers.Wallet.createRandom().address;
  await assert.rejects(
    () =>
      validateEip7702ClearAuthorization({
        victimAddress: otherVictim,
        authorization: {
          address: zeroAddress,
          chainId: 97,
          nonce: 0,
          r: validClearAuth.r,
          s: validClearAuth.s,
          yParity: validClearAuth.yParity ?? 0,
        },
      }),
    /InvalidEip7702Signature/
  );
});

test("Request Correlation Middleware sets X-Request-Id and populates operational metrics", () => {
  let finishCb: (() => void) | null = null;
  const req: any = {
    path: "/api/state",
    header: () => "",
  };
  const m = makeMockRes();
  m.res.statusCode = 200;
  m.res.on = (ev: string, cb: () => void) => {
    if (ev === "finish") finishCb = cb;
  };
  const before = metricsRegistry.totalRequests;
  let nextOk = false;
  requestCorrelationMiddleware(req, m.res, () => {
    nextOk = true;
  });
  finishCb?.();
  assert.equal(nextOk, true);
  assert.ok(m.headers["x-request-id"]?.startsWith("nc-"));
  assert.equal(metricsRegistry.totalRequests, before + 1);
  assert.ok(metricsRegistry.snapshot().memoryMb.rss > 0);
});

test("SQLite WAL Audit Logs persist and support indexed severity & category filtering", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nullcap-audit-"));
  let store1: NullCapPersistence | null = null;
  let store2: NullCapPersistence | null = null;
  try {
    store1 = new NullCapPersistence(tmpDir);
    store1.insertAuditLog({
      category: "rpc-firewall",
      severity: "critical",
      endpoint: "/rpc/bsc-testnet",
      verdict: "BLOCKED Type-4 EIP-7702",
      vectors: ["EIP7702_CHAINID_ZERO"],
      targetAddress: SCAM_SWEEPER,
    });
    store1.insertAuditLog({
      category: "pre-sign-guard",
      severity: "info",
      endpoint: "/api/security/guard-tx",
      verdict: "ALLOWED PancakeSwap Swap",
      vectors: [],
      targetAddress: PANCAKESWAP_V3_ROUTER,
    });
    assert.equal(store1.getAuditLogCount(), 2);
    store1.close();
    store1 = null;

    store2 = new NullCapPersistence(tmpDir);
    const crit = store2.queryAuditLogs({ severity: "critical", category: "rpc-firewall" });
    assert.equal(crit.length, 1);
    assert.deepEqual(crit[0].vectors, ["EIP7702_CHAINID_ZERO"]);
    assert.equal(store2.getAuditLogCount(), 2);
  } finally {
    store1?.close();
    store2?.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("EIP-4361 SIWE Wallet Auth issues single-use nonce, verifies signature, persists session in SQLite, blocks replay & revokes", async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nullcap-siwe-"));
  let store1: NullCapPersistence | null = null;
  let store2: NullCapPersistence | null = null;
  try {
    store1 = new NullCapPersistence(tmpDir);
    const siwe1 = new SiweAuthService(store1);
    const wallet = ethers.Wallet.createRandom();
    const attacker = ethers.Wallet.createRandom();

    const ch = siwe1.issueChallenge({ address: wallet.address, chainId: 97, domain: "nullcap.app" });
    assert.ok(ch.message.includes(wallet.address));
    assert.ok(ch.message.includes(`Nonce: ${ch.nonce}`));

    // Forged signature by wrong wallet MUST fail (and consumes nonce)
    const chForForged = siwe1.issueChallenge({ address: wallet.address, chainId: 97 });
    const badSig = await attacker.signMessage(chForForged.message);
    assert.throws(
      () => siwe1.verifyAndCreateSession({ message: chForForged.message, signature: badSig }),
      /SIWE signer mismatch/
    );

    // Legit wallet signature succeeds & issues signed token
    const goodSig = await wallet.signMessage(ch.message);
    const { token, session } = siwe1.verifyAndCreateSession({
      message: ch.message,
      signature: goodSig,
    });
    assert.ok(token.startsWith("nc_siwe."));
    assert.equal(session.address, wallet.address);

    // Exact replay of same signed message & nonce MUST fail
    assert.throws(
      () => siwe1.verifyAndCreateSession({ message: ch.message, signature: goodSig }),
      /already consumed/
    );

    // Session survives SQLite restart
    store1.close();
    store1 = null;
    store2 = new NullCapPersistence(tmpDir);
    const siwe2 = new SiweAuthService(store2);
    const verified = siwe2.verifyToken(token);
    assert.equal(verified?.address, wallet.address);

    // Logout revokes session immediately in SQLite
    assert.equal(siwe2.revokeToken(token), true);
    assert.equal(siwe2.verifyToken(token), null);
  } finally {
    store1?.close();
    store2?.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("PII Scrubber redacts emails, API keys, private keys, wallets, IPs and sensitive HTTP headers", () => {
  const out = scrubX402Payload(
    "Pay for boss@fund.io using key sk-live-secret1234567890 from 182.253.144.91 wallet 0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b",
    {
      Authorization: "Bearer secret",
      "X-User-Email": "boss@fund.io",
      "X-NullCap-Mode": "nullcap",
    }
  );
  assert.equal(out.scrubbedText.includes("boss@fund.io"), false);
  assert.equal(out.scrubbedText.includes("sk-live-secret"), false);
  assert.equal(out.scrubbedText.includes("182.253.144.91"), false);
  assert.equal(out.scrubbedHeaders["Authorization"], undefined);
  assert.equal(out.scrubbedHeaders["X-User-Email"], undefined);
  assert.equal(out.scrubbedHeaders["X-NullCap-Mode"], "nullcap");
  assert.ok(out.redactedCount >= 6);
});

test("World-First Phantom Chaff Engine weaves 1 real spend inside N constant-gas FHE enc(0) decoys", () => {
  const engine = new NullCapStealthEngine();
  const vault = new NullCapVaultEngine();
  const balBefore = vault.ownerBalance;

  const burst = engine.executePhantomChaffBurst({
    vault,
    realAmountCUSDT: 1.25,
    decoyCount: 4,
    nymExitIp: "85.17.180.165",
  });

  assert.equal(burst.totalTxCount, 5);
  assert.equal(burst.anonymitySet, "1-in-5");
  assert.equal(burst.shannonEntropyBits, Math.round(Math.log2(5) * 100) / 100);
  assert.equal(burst.nymCoverPacketsDispatched, 25);
  // Vault only spent the 1 real amount (1.25 cUSDT), 4 decoys cost 0.00 cUSDT
  assert.equal(vault.ownerBalance, balBefore - 1_250_000n);
  const realSlots = burst.slots.filter((s) => s.ownerKmsView.kind === "REAL_SPEND");
  const decoySlots = burst.slots.filter((s) => s.ownerKmsView.kind === "FHE_ZERO_DECOY");
  assert.equal(realSlots.length, 1);
  assert.equal(decoySlots.length, 4);
  assert.ok(burst.slots.every((s) => s.mevObserverView.canDistinguishDecoy === false));
});

test("World-First Silent Duress Mirage settles $0 under coercion & Dead-Man Switch auto-freezes all AI cards", async () => {
  const vault = new NullCapVaultEngine();
  const balBefore = vault.ownerBalance;
  const card = vault.activePolicy;
  const agentWallet = new ethers.Wallet(card.agentPrivateKey);
  const nonce = ethers.hexlify(ethers.randomBytes(32));
  const resourceHash = ethers.id("/api/x402/onchain-intel");
  const deadline = Math.floor(Date.now() / 1000) + 300;
  const amountHandle = ethers.keccak256(ethers.toUtf8Bytes("mirage-enc-1"));

  const sig = await agentWallet.signTypedData(
    { name: "NullCapVault", version: "1", chainId: vault.chainId, verifyingContract: vault.vaultAddress },
    {
      X402Settlement: [
        { name: "agent", type: "address" },
        { name: "merchant", type: "address" },
        { name: "resourceHash", type: "bytes32" },
        { name: "nonce", type: "bytes32" },
        { name: "deadline", type: "uint256" },
        { name: "amountHandle", type: "bytes32" },
      ],
    },
    {
      agent: card.agent,
      merchant: vault.merchantAddress,
      resourceHash,
      nonce,
      deadline: BigInt(deadline),
      amountHandle,
    }
  );

  try {
    stealthEngine.armDuressMirage();
    const res = vault.settleX402({
      mode: "nullcap",
      resource: "/api/x402/onchain-intel",
      resourceHash,
      agent: card.agent,
      merchant: vault.merchantAddress,
      nonce,
      deadline,
      requestedAmount: 1n * CUSDT_DECIMALS,
      amountHandle,
      signature: sig,
      mixnetEvidence: {
        routedViaMixnet: true,
        daemonLive: true,
        transport: "nym-mixfetch-smolmix-live",
        clientIpExposed: false,
        observedSourceIp: "85.17.180.165",
        sphinxHops: 5,
        coverTrafficPaddingBytes: 2048,
        latencyMs: 25,
        headersScrubbed: [],
      },
      observedHeaders: {},
    });
    // Coercer sees decoy approved receipt while $0.00 leaves real vault!
    assert.equal(res.record.approved, true);
    assert.equal(res.record.settledAmount, 0n);
    assert.equal(vault.ownerBalance, balBefore);
    assert.ok(stealthEngine.duress.mirageTransactionsIntercepted >= 1);
  } finally {
    stealthEngine.disarmDuressMirage();
  }

  // Dead-Man Switch timeout freezes every active AI card & transfers FHE ACL
  const dmEngine = new NullCapStealthEngine();
  const dm = dmEngine.triggerDeadManTimeout(vault);
  assert.equal(dm.triggered, true);
  assert.equal(dm.aclTransferredToBeneficiary, true);
  assert.ok(dm.frozenCardsCount >= 1);
  assert.ok(vault.cards.every((c) => c.active === false));
});

test("World-First Blind FHE Solvency Attestation proves >= threshold without disclosing balance & detects tampering", async () => {
  const engine = new NullCapStealthEngine();
  const vault = new NullCapVaultEngine(); // starts with 100.00 cUSDT

  const att = await engine.issueBlindSolvencyAttestation({ vault, thresholdCUSDT: 25 });
  assert.equal(att.isSolvent, true);
  assert.equal(att.exactBalanceDisclosed, false);
  assert.equal(att.reputationTier, "AAA-SHIELDED");

  const verified = engine.verifyBlindSolvencyAttestation(att);
  assert.equal(verified.cryptographicallyValid, true);
  assert.equal(verified.isSolvent, true);
  assert.equal(verified.exactBalanceHidden, true);

  // Tampering with attested threshold MUST break EIP-712 cryptographic verification
  const tampered = {
    ...att,
    eip712Message: { ...att.eip712Message, thresholdMicro: "999999000000" },
  };
  const badVerify = engine.verifyBlindSolvencyAttestation(tampered);
  assert.equal(badVerify.cryptographicallyValid, false);
});

test("World-First FHE Dark-Pool Blind Intent Matcher settles fair midpoint, burns Anoma nullifiers, and leaks 0% on no-match", () => {
  const dp = new DarkPoolIntentEngine();
  const vault = new NullCapVaultEngine();
  const balBefore = vault.ownerBalance;

  // Seeded SELL minAsk=0.90 vs BUY maxBid=1.10 (2 units) -> Midpoint = 1.00 cUSDT/unit -> 2.00 cUSDT notional
  const pubBefore = dp.getPublicOrderbook();
  assert.equal(pubBefore.openCount, 2);
  assert.ok(pubBefore.intents.every((i) => i.publicPriceVisible === "ENCRYPTED (Zama euint64)"));

  const matched = dp.executeBlindMatch({ vault });
  assert.equal(matched.matched, true);
  assert.equal(matched.counterpartyKmsView.executionMidpointPlain, "1.00 cUSDT / unit");
  assert.equal(matched.counterpartyKmsView.totalNotionalPlain, "2.00 cUSDT");
  assert.equal(matched.publicView.nullifiersBurned.length, 2);
  assert.equal(vault.ownerBalance, balBefore - 2_000_000n);

  // Non-overlapping intents: SELL minAsk=5.00 vs BUY maxBid=2.00 -> Branchless 0.00 cUSDT, zero reserve leakage
  dp.submitIntent({ side: "SELL", traderLabel: "s2.ai", limitPriceCUSDT: 5.0, quantityUnits: 1 });
  dp.submitIntent({ side: "BUY", traderLabel: "b2.ai", limitPriceCUSDT: 2.0, quantityUnits: 1 });
  const balMid = vault.ownerBalance;
  const noMatch = dp.executeBlindMatch({ vault });
  assert.equal(noMatch.matched, false);
  assert.equal(noMatch.counterpartyKmsView.totalNotionalPlain, "0.00 cUSDT");
  assert.equal(noMatch.counterpartyKmsView.opponentLimitPriceLeaked, false);
  assert.equal(vault.ownerBalance, balMid);
});

test("Zero-Day Bytecode Opcode Analyzer detects EIP-7702 delegation & unknown selector hiding transferFrom/DELEGATECALL", () => {
  // 1. Active EIP-7702 delegated EOA
  const sig7702 = analyzeBytecodeSignals(
    "0xef0100dead00000000000000000000000000000000007702",
    "0x"
  );
  assert.equal(sig7702.isEip7702DelegatedEoa, true);
  assert.equal(sig7702.zeroDayObfuscationRisk, true);

  // 2. Obfuscated 0-day scam contract with unknown selector 0xdeadbeef embedding PUSH4 transferFrom (6323b872dd) + DELEGATECALL (f4)
  const sigZeroDay = analyzeBytecodeSignals(
    "0x60806040526323b872dd600052f400",
    "0xdeadbeef"
  );
  assert.equal(sigZeroDay.embedsTransferFromSelector, true);
  assert.equal(sigZeroDay.hasDelegatecallOpcode, true);
  assert.equal(sigZeroDay.zeroDayObfuscationRisk, true);

  // 3. Clean simple contract with known standard selector
  const sigClean = analyzeBytecodeSignals("0x608060405200", "0x095ea7b3");
  assert.equal(sigClean.zeroDayObfuscationRisk, false);
});

test("Nym-Private Shadow-Fork Simulator runs live eth_getCode + eth_call on BSC Testnet NullCapVault & blocks drainer approve", async () => {
  const safeSim = await runNymShadowSimulation({
    to: "0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe",
    data: "0x06fdde03", // name()
    network: "bsc-testnet",
    useMixnet: false, // direct BSC RPC for fast deterministic CI test
  });
  assert.equal(safeSim.ok, true);
  assert.equal(safeSim.bytecodeSignals.isContract, true);
  assert.ok(safeSim.bytecodeSignals.bytecodeBytes > 1000);
  assert.equal(safeSim.ethCallSuccess, true);
  assert.equal(safeSim.overallVerdict, "SAFE_TO_SIGN");

  const drainSim = await runNymShadowSimulation({
    to: "0xE173004B83FC165f2623373A64b33832956a6506",
    data: "0x095ea7b3000000000000000000000000dead000000000000000000000000000000007702ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff",
    network: "bsc-testnet",
    userIntent: "Claim free airdrop",
    useMixnet: false,
  });
  assert.equal(drainSim.overallVerdict, "BLOCKED_DRAINER");
  assert.ok(drainSim.staticGuardVectors.includes("UNLIMITED_APPROVE"));
});

test("Official @anomaorg/anoma-app-sdk generates 135B CRC32 PayAddress & real Rust-WASM ARM Resource commitment/nullifier", async () => {
  const id = await generateAnomaPayIdentity("Test Shielded Agent");
  assert.equal(id.rawByteLength, 135);
  assert.equal(id.crc32Valid, true);
  assert.equal(id.structureBreakdown.authorityPublicKeyBytes, 33);
  assert.equal(id.structureBreakdown.discoveryPublicKeyBytes, 33);
  assert.equal(id.structureBreakdown.encryptionPublicKeyBytes, 33);
  assert.equal(id.structureBreakdown.nullifierKeyCommitmentBytes, 32);
  assert.equal(id.structureBreakdown.crc32ChecksumBytes, 4);

  const validRes = await validateAnomaPayAddress(id.payAddress);
  assert.equal(validRes.valid, true);
  const invalidRes = await validateAnomaPayAddress("not-a-valid-payaddress-123");
  assert.equal(invalidRes.valid, false);

  const cmp = await buildPublicVsAnomaShieldedComparison({
    amountUsd: 42.5,
    recipientPayAddress: id.payAddress,
    tokenSymbol: "USDT",
  });
  assert.equal(cmp.ok, true);
  assert.equal(cmp.payAddress, id.payAddress);
  assert.match(cmp.armProof.resourceCommitment, /^0x[0-9a-f]{64}$/);
  assert.match(cmp.armProof.resourceNullifier, /^0x[0-9a-f]{64}$/);
  assert.equal(cmp.publicBscScanView.exposedFields, 5);
  // Honest Nym reporting: 0 when live Nym tunnel is ready, 1 (RPC IP) while offline/warming
  assert.ok(cmp.anomaShieldedView.exposedFields === 0 || cmp.anomaShieldedView.exposedFields === 1);
});

test("Live Ecosystem Probe verifies Zama Chain 97 WrappersRegistry/cUSDCMock/ACL & AnomaPay BSC ProtocolAdapter", async () => {
  const eco = await getLiveEcosystemStatus(true);
  assert.equal(eco.anomaPay.deployed, true);
  assert.ok(eco.anomaPay.bytecodeBytes > 10000);
  assert.equal(eco.zamaChain97.allContractsLive, true);
  assert.equal(eco.zamaChain97.contracts.length, 8);
  for (const c of eco.zamaChain97.contracts) {
    assert.equal(c.deployed, true, `Expected ${c.role} to have live bytecode`);
    assert.ok(c.bytecodeBytes > 0);
  }
});

test("World-First NullCapAegis FHE Honeypot Tripwire silently jails post-trap legal spends to $0 until owner reset", () => {
  const engine = new NullCapAegisEngine();
  const s1 = engine.executeTripwireSpend(1.0);
  assert.equal(s1.approved, true);
  assert.equal(s1.settledPlain, "1.00 cUSDT");
  assert.equal(s1.quarantinedAfter, false);

  const s2 = engine.executeTripwireSpend(50.0);
  assert.equal(s2.trippedNow, true);
  assert.equal(s2.quarantinedAfter, true);
  assert.equal(s2.settledPlain, "0.00 cUSDT");
  assert.equal(s2.publicBscScanStatus, "Success (0x1)");

  // Even a small normally-legal $0.50 spend is silently jailed to $0.00!
  const s3 = engine.executeTripwireSpend(0.5);
  assert.equal(s3.approved, false);
  assert.equal(s3.quarantinedAfter, true);
  assert.equal(s3.settledPlain, "0.00 cUSDT");

  engine.resetTripwireQuarantine();
  const s4 = engine.executeTripwireSpend(0.5);
  assert.equal(s4.approved, true);
  assert.equal(s4.settledPlain, "0.50 cUSDT");
});

test("World-First NullCapAegis Blind Performance AI Escrow evaluates tiered SLA payouts & refunds bound to AnomaPay PayAddress", async () => {
  const engine = new NullCapAegisEngine();
  const high = await engine.evaluateBlindEscrow(92);
  assert.equal(high.tierVerdict, "HIGH_TIER_FULL");
  assert.equal(high.settledPayoutPlain, "5.00 cUSDT");
  assert.equal(high.clientRefundPlain, "0.00 cUSDT");
  assert.match(high.recipientAnomaPayHash, /^0x[0-9a-f]{64}$/);

  const mid = await engine.evaluateBlindEscrow(74);
  assert.equal(mid.tierVerdict, "MID_TIER_PARTIAL");
  assert.equal(mid.settledPayoutPlain, "2.00 cUSDT");
  assert.equal(mid.clientRefundPlain, "3.00 cUSDT");

  const fail = await engine.evaluateBlindEscrow(40);
  assert.equal(fail.tierVerdict, "BELOW_SLA_REFUND");
  assert.equal(fail.settledPayoutPlain, "0.00 cUSDT");
  assert.equal(fail.clientRefundPlain, "5.00 cUSDT");
});

test("World-First NullCapAegis Confidential Multi-Agent Syndicate Pool sums hidden shares without peer leakage", () => {
  const engine = new NullCapAegisEngine();
  // Seeded with 4.00 + 3.50 = 7.50 (< 9.00 target)
  const under = engine.finalizeSyndicate();
  assert.equal(under.targetMet, false);
  assert.equal(under.peerSharesDisclosed, false);

  // Add 2.50 -> total 10.00 >= 9.00 target
  engine.contributeSyndicate({ memberLabel: "alpha-trader.ai", shareUsdt: 2.5 });
  const met = engine.finalizeSyndicate();
  assert.equal(met.targetMet, true);
  assert.equal(met.contributorCount, 3);
  assert.equal(met.totalRaisedKmsCoordinatorOnly, "10.00 cUSDT");
  assert.equal(met.peerSharesDisclosed, false);
});

test("GitHub Benchmark #1 — Phishing Domain, Punycode & Cyrillic Homoglyph Analyzer blocks lookalikes with ZERO false positives on official sites", () => {
  // Real official sites MUST pass cleanly
  assert.equal(analyzeDappOriginUrl("https://pancakeswap.finance/swap").allowed, true);
  assert.equal(analyzeDappOriginUrl("https://www.bnbchain.org/en").allowed, true);
  assert.equal(analyzeDappOriginUrl("https://anomapay.app").allowed, true);
  assert.equal(analyzeDappOriginUrl("https://zama.org").allowed, true);
  assert.equal(analyzeDappOriginUrl("http://localhost:5173").allowed, true);

  // Cyrillic 'а' (U+0430) homoglyph spoofing pancakeswap.finance MUST be blocked
  const homoglyph = analyzeDappOriginUrl("https://p\u0430ncakeswap.finance/claim");
  assert.equal(homoglyph.allowed, false);
  assert.ok(homoglyph.detectedVectors.includes("PHISHING_HOMOGLYPH_PUNYCODE"));

  // Typosquatted lookalike & drainer airdrop lure MUST be blocked
  const typo = analyzeDappOriginUrl("https://pancakeswapp.org");
  assert.equal(typo.allowed, false);
  assert.ok(typo.detectedVectors.includes("PHISHING_TYPOSQUAT_DOMAIN"));

  const lure = analyzeDappOriginUrl("https://bnb-airdrop-verify-wallet.xyz");
  assert.equal(lure.allowed, false);
  assert.ok(lure.detectedVectors.includes("PHISHING_DRAINER_LURE_DOMAIN"));
});

test("GitHub Benchmark #2 — 16-Vector Guard blocks Seaport Dutch Auction endAmount=0 trap & Blur Root / BulkOrder drainers", () => {
  const owner = "0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b";

  // Seaport Dutch Auction trap: startAmount = 10 ETH, endAmount = 0!
  const dutchTrap = evaluatePreSignGuard({
    userIntent: "sell my nft on opensea",
    targetAddress: "0x0000000000000068F116a894984e2DB1123eB395",
    ownerAddress: owner,
    merchantAllowlistEnabled: false,
    typedData: {
      primaryType: "OrderComponents",
      message: {
        consideration: [{ recipient: owner, startAmount: "10000000000000000000", endAmount: "0" }],
      },
    },
  });
  assert.equal(dutchTrap.allowed, false);
  assert.ok(dutchTrap.detectedVectors.includes("SEAPORT_DUTCH_AUCTION_TRAP"));

  // Legit fixed-price Seaport sale (startAmount == endAmount > 0) MUST remain ALLOWED!
  const legitSale = evaluatePreSignGuard({
    userIntent: "sell my nft on opensea",
    targetAddress: "0x0000000000000068F116a894984e2DB1123eB395",
    ownerAddress: owner,
    merchantAllowlistEnabled: false,
    typedData: {
      primaryType: "OrderComponents",
      message: {
        consideration: [{ recipient: owner, startAmount: "1000000000000000000", endAmount: "1000000000000000000" }],
      },
    },
  });
  assert.equal(legitSale.allowed, true);

  // Blur Bulk Merkle Root drainer MUST be blocked
  const blurRoot = evaluatePreSignGuard({
    userIntent: "claim blur reward",
    targetAddress: ethers.ZeroAddress,
    merchantAllowlistEnabled: false,
    typedData: { primaryType: "Root", message: { root: "0x" + "ab".repeat(32) } },
  });
  assert.equal(blurRoot.allowed, false);
  assert.ok(blurRoot.detectedVectors.includes("BLUR_BULK_ORDER_PHISHING"));
});

test("GitHub Benchmark #3 — 16-Vector Guard blocks PermitBatchTransferFrom, DAI permit(0x8fcbaf0c), Safe enableModule & raw 32B personal_sign hash", () => {
  // PermitBatchTransferFrom to unknown spender
  const batchPermit = evaluatePreSignGuard({
    userIntent: "swap token",
    targetAddress: "0x000000000022D473030F116dDEE9F6B43aC78BA3",
    merchantAllowlistEnabled: false,
    typedData: {
      primaryType: "PermitBatchTransferFrom",
      message: { spender: "0x1111111111111111111111111111111111111111", permitted: [{ amount: "1000" }] },
    },
  });
  assert.equal(batchPermit.allowed, false);
  assert.ok(batchPermit.detectedVectors.includes("PERMIT2_BATCH_WITNESS_PHISHING"));

  // Legacy DAI permit(holder, spender, nonce, expiry, allowed=true)
  const daiPermit = evaluatePreSignGuard({
    userIntent: "swap dai",
    targetAddress: "0x1AF3F329e8BE154074D8769D1FFa4eE058B1DBc3",
    merchantAllowlistEnabled: false,
    calldata: "0x8fcbaf0c" + "00".repeat(128),
  });
  assert.equal(daiPermit.allowed, false);
  assert.ok(daiPermit.detectedVectors.includes("DAI_UNLIMITED_PERMIT"));

  // Safe enableModule(address) takeover
  const safeHijack = evaluatePreSignGuard({
    userIntent: "claim staking yield",
    targetAddress: "0x2222222222222222222222222222222222222222",
    merchantAllowlistEnabled: false,
    calldata: "0x610b5925000000000000000000000000dead000000000000000000000000000000007702",
  });
  assert.equal(safeHijack.allowed, false);
  assert.ok(safeHijack.detectedVectors.includes("ACCOUNT_OWNERSHIP_TAKEOVER"));

  // personal_sign on raw 32-byte hex hash MUST be blocked, while SIWE text MUST be allowed
  const rawHashSign = evaluatePreSignGuard({
    userIntent: "login",
    targetAddress: ethers.ZeroAddress,
    rpcMethod: "personal_sign",
    rawMessage: "0x" + "cc".repeat(32),
    merchantAllowlistEnabled: false,
  });
  assert.equal(rawHashSign.allowed, false);
  assert.ok(rawHashSign.detectedVectors.includes("PERSONAL_SIGN_BLIND_HASH"));

  const siweSign = evaluatePreSignGuard({
    userIntent: "login",
    targetAddress: ethers.ZeroAddress,
    rpcMethod: "personal_sign",
    rawMessage: "localhost wants you to sign in with your Ethereum account: 0x0358...",
    merchantAllowlistEnabled: false,
  });
  assert.equal(siweSign.allowed, true);
});

test("GitHub Benchmark #4 — Live Shadow Simulator catches Counterfactual CREATE2 Undeployed 0-Byte Spender on BSC Testnet", async () => {
  // Exact small approval (10 USDT, NOT unlimited!) to a fresh random 0-byte undeployed CREATE2 address
  const freshCreate2Spender = "0x9999888877776666555544443333222211110000";
  const iface = new ethers.Interface(["function approve(address spender, uint256 amount)"]);
  const smallApproveData = iface.encodeFunctionData("approve", [freshCreate2Spender, 10_000_000n]);

  const sim = await runNymShadowSimulation({
    to: MOCK_USDT,
    data: smallApproveData,
    network: "bsc-testnet",
    userIntent: "approve swap",
    useMixnet: false,
  });
  assert.equal(sim.overallVerdict, "BLOCKED_DRAINER");
  assert.ok(sim.staticGuardVectors.includes("CREATE2_UNDEPLOYED_SPENDER"));
});

test("Unified 1-Box Smart Anti-Drain auto-detects domains, wallets, drainer addresses, calldata & Seaport JSON", async () => {
  // 1. Official website -> SAFE
  const safeSite = await runSmartAntiDrainCheck({ input: "https://pancakeswap.finance" });
  assert.equal(safeSite.detectedType, "domain");
  assert.equal(safeSite.safe, true);

  // 2. Cyrillic Homoglyph -> BLOCKED
  const fakeSite = await runSmartAntiDrainCheck({ input: "https://p\u0430ncakeswap.finance" });
  assert.equal(fakeSite.detectedType, "domain");
  assert.equal(fakeSite.safe, false);
  assert.ok(fakeSite.detectedVectors.includes("PHISHING_HOMOGLYPH_PUNYCODE"));

  // 3. Known Drainer 0x Address -> BLOCKED
  const badAddr = await runSmartAntiDrainCheck({ input: SCAM_SWEEPER });
  assert.equal(badAddr.detectedType, "address");
  assert.equal(badAddr.safe, false);
  assert.ok(badAddr.detectedVectors.includes("KNOWN_DRAINER_ADDRESS"));

  // 4. Drained Wallet Rescue Drill -> INFECTED + rescueSnapshot attached
  const drainedWallet = await runSmartAntiDrainCheck({
    input: "0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b",
    simulateDrained: true,
  });
  assert.equal(drainedWallet.detectedType, "wallet");
  assert.equal(drainedWallet.safe, false);
  assert.ok(drainedWallet.rescueSnapshot && drainedWallet.rescueSnapshot.remainingThreats > 0);

  // 5. EIP-7702 0xef0100 Calldata -> BLOCKED
  const tx7702 = await runSmartAntiDrainCheck({
    input: "0xef0100dead00000000000000000000000000000000007702",
  });
  assert.equal(tx7702.detectedType, "transaction");
  assert.equal(tx7702.safe, false);

  // 6. Seaport Dutch Auction JSON -> BLOCKED
  const dutchJson = await runSmartAntiDrainCheck({
    input: JSON.stringify({
      primaryType: "OrderComponents",
      message: { consideration: [{ startAmount: "10000000000000000000", endAmount: "0" }] },
    }),
  });
  assert.equal(dutchJson.detectedType, "transaction");
  assert.equal(dutchJson.safe, false);
  assert.ok(dutchJson.detectedVectors.includes("SEAPORT_DUTCH_AUCTION_TRAP"));
});

test("Security Audit Regression Suite — Zero False-Positive 18-decimal approvals, trusted attestor, fail-closed auth, rescue, SIWE, IP, idempotency & persistence", async () => {
  // HIGH #1: Normal 18-decimal approve (1e18 / 5e18), PermitSingle(1e18), and small EIP-2612 permit MUST be ALLOWED
  const approve1 = evaluatePreSignGuard({
    userIntent: "approve 1 USDT for swap",
    targetAddress: MOCK_USDT,
    merchantAllowlistEnabled: false,
    calldata: ERC20_IFACE.encodeFunctionData("approve", [PANCAKESWAP_V3_ROUTER, 10n ** 18n]),
  });
  assert.equal(approve1.allowed, true, `approve(1e18) falsely blocked: ${approve1.blockedReasons.join("; ")}`);

  const approve5 = evaluatePreSignGuard({
    userIntent: "approve 5 USDT for swap",
    targetAddress: MOCK_USDT,
    merchantAllowlistEnabled: false,
    calldata: ERC20_IFACE.encodeFunctionData("approve", [PANCAKESWAP_V3_ROUTER, 5n * 10n ** 18n]),
  });
  assert.equal(approve5.allowed, true, `approve(5e18) falsely blocked: ${approve5.blockedReasons.join("; ")}`);

  const approveMax = evaluatePreSignGuard({
    userIntent: "approve swap",
    targetAddress: MOCK_USDT,
    merchantAllowlistEnabled: false,
    calldata: ERC20_IFACE.encodeFunctionData("approve", [PANCAKESWAP_V3_ROUTER, ethers.MaxUint256]),
  });
  assert.equal(approveMax.allowed, false);
  assert.ok(approveMax.detectedVectors.includes("UNLIMITED_APPROVE"));

  const permitSingleOk = evaluatePreSignGuard({
    userIntent: "permit swap on router",
    targetAddress: "0x000000000022D473030F116dDEE9F6B43aC78BA3",
    merchantAllowlistEnabled: false,
    typedData: {
      primaryType: "PermitSingle",
      message: { details: { spender: PANCAKESWAP_V3_ROUTER, amount: (10n ** 18n).toString() } },
    },
  });
  assert.equal(permitSingleOk.allowed, true);

  const eip2612Iface = new ethers.Interface([
    "function permit(address owner, address spender, uint256 value, uint256 deadline, uint8 v, bytes32 r, bytes32 s)",
  ]);
  const owner = ethers.Wallet.createRandom().address;
  const smallPermitCall = eip2612Iface.encodeFunctionData("permit", [
    owner,
    PANCAKESWAP_V3_ROUTER,
    1_000_000n,
    Math.floor(Date.now() / 1000) + 3600,
    27,
    "0x" + "11".repeat(32),
    "0x" + "22".repeat(32),
  ]);
  const smallPermitVerdict = evaluatePreSignGuard({
    userIntent: "permit 1 USDT",
    targetAddress: MOCK_USDT,
    merchantAllowlistEnabled: false,
    calldata: smallPermitCall,
  });
  assert.equal(smallPermitVerdict.allowed, true);

  // HIGH #2: Forged self-signed solvency attestation MUST be rejected
  const engine = new NullCapStealthEngine();
  const vault = new NullCapVaultEngine();
  const attacker = ethers.Wallet.createRandom();
  const legitAtt = await engine.issueBlindSolvencyAttestation({ vault, thresholdCUSDT: 1 });
  const forgedMsg = { ...legitAtt.eip712Message, isSolvent: true, reputationScore: 999 };
  const forgedSig = await attacker.signTypedData(
    legitAtt.eip712Domain,
    {
      BlindSolvencyAttestation: [
        { name: "attestationId", type: "bytes32" },
        { name: "agent", type: "address" },
        { name: "thresholdMicro", type: "uint256" },
        { name: "isSolvent", type: "bool" },
        { name: "reputationScore", type: "uint256" },
        { name: "issuedAt", type: "uint256" },
        { name: "expiresAt", type: "uint256" },
        { name: "balanceHandle", type: "bytes32" },
      ],
    },
    {
      ...forgedMsg,
      thresholdMicro: BigInt(forgedMsg.thresholdMicro),
      reputationScore: BigInt(forgedMsg.reputationScore),
      issuedAt: BigInt(forgedMsg.issuedAt),
      expiresAt: BigInt(forgedMsg.expiresAt),
    }
  );
  const forgedCheck = engine.verifyBlindSolvencyAttestation({
    ...legitAtt,
    attestationSigner: attacker.address,
    eip712Message: forgedMsg,
    signature: forgedSig,
  });
  assert.equal(forgedCheck.cryptographicallyValid, false);

  // HIGH #3: optionalAdminKeyGuard fails CLOSED in NODE_ENV=production when key is unset
  const prevEnv = process.env.NODE_ENV;
  const prevKey = process.env.NULLCAP_ADMIN_API_KEY;
  try {
    process.env.NODE_ENV = "production";
    delete process.env.NULLCAP_ADMIN_API_KEY;
    const mock = makeMockRes();
    let passed = false;
    optionalAdminKeyGuard({ header: () => undefined } as any, mock.res, () => {
      passed = true;
    });
    assert.equal(passed, false);
    assert.equal(mock.getStatus(), 401);
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevKey !== undefined) process.env.NULLCAP_ADMIN_API_KEY = prevKey;
    else delete process.env.NULLCAP_ADMIN_API_KEY;
  }

  // HIGH #4: revokeWalletThreats rejects unknown session instead of returning fake CLEAN
  await assert.rejects(
    () =>
      revokeWalletThreats({
        address: ethers.Wallet.createRandom().address,
        network: "bsc-testnet",
        revokeAll: true,
      }),
    /No active wallet rescue scan session/
  );

  // MEDIUM #6: executeBatchPayroll rejects invalid recipient address & frozen card
  const fin = new ConfidentialFinanceStore();
  assert.throws(
    () => fin.executeBatchPayroll(vault, [{ label: "bad", address: "not-an-address", amountCUSDT: 1 }]),
    /Invalid recipient EVM address/
  );
  vault.toggleFreezeCard(vault.activeCardId);
  assert.throws(
    () => fin.executeBatchPayroll(vault, [{ label: "alice", amountCUSDT: 1 }]),
    /PolicyInactive/
  );
  vault.toggleFreezeCard(vault.activeCardId);

  // MEDIUM #7: SIWE rejects tampered domain even when signed with the right wallet
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "nullcap-sec-audit-"));
  const store = new NullCapPersistence(tmpDir);
  const siwe = new SiweAuthService(store);
  const userWallet = ethers.Wallet.createRandom();
  const challenge = siwe.issueChallenge({
    address: userWallet.address,
    chainId: 97,
    domain: "nullcap.local",
    uri: "http://localhost:5173",
  });
  const evilMsg = challenge.message.replace("nullcap.local", "evil.example");
  const evilSig = await userWallet.signMessage(evilMsg);
  assert.throws(
    () => siwe.verifyAndCreateSession({ message: evilMsg, signature: evilSig }),
    /SIWE domain mismatch/
  );

  // MEDIUM #8: getClientIp ignores spoofable X-Forwarded-For directly
  assert.equal(
    getClientIp({ ip: "203.0.113.10", headers: { "x-forwarded-for": "1.2.3.4" } } as any),
    "203.0.113.10"
  );

  // MEDIUM #10: idempotency isolates caller IPs and skips caching 4xx responses
  const idem = createIdempotencyMiddleware(60_000);
  const reqA = { method: "POST", path: "/api/test", ip: "10.0.0.1", headers: {}, header: (k: string) => (k === "idempotency-key" ? "k-1" : undefined) } as any;
  const reqB = { method: "POST", path: "/api/test", ip: "10.0.0.2", headers: {}, header: (k: string) => (k === "idempotency-key" ? "k-1" : undefined) } as any;
  const resA = makeMockRes();
  resA.res.on = () => {};
  idem(reqA, resA.res, () => {
    resA.res.status(400).json({ error: "bad" });
  });
  // Retry same IP after 400 -> NOT cached!
  const resA2 = makeMockRes();
  resA2.res.on = () => {};
  let reRanA = false;
  idem(reqA, resA2.res, () => {
    reRanA = true;
    resA2.res.status(200).json({ ok: "A" });
  });
  assert.equal(reRanA, true);
  // Different IP with same Idempotency-Key -> NOT collided!
  const resB = makeMockRes();
  resB.res.on = () => {};
  let ranB = false;
  idem(reqB, resB.res, () => {
    ranB = true;
    resB.res.status(200).json({ ok: "B" });
  });
  assert.equal(ranB, true);

  // MEDIUM #11: persistence refuses to overwrite a corrupt JSON snapshot
  const corruptDir = fs.mkdtempSync(path.join(os.tmpdir(), "nullcap-corrupt-"));
  const corruptJsonPath = path.join(corruptDir, "nullcap-state.json");
  fs.writeFileSync(corruptJsonPath, "{corrupt json!!!", "utf8");
  const corruptStore = new NullCapPersistence(corruptDir);
  const restored = corruptStore.bind(vault, fin);
  assert.equal(restored, false);
  assert.equal(corruptStore.flushNow(), false);
  corruptStore.close();
  store.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.rmSync(corruptDir, { recursive: true, force: true });
});
