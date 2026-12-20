import { ethers } from "ethers";
import * as fs from "fs";
import * as path from "path";
import { scanEip7702Delegation } from "./nymTransport";
import { buildBscScanAddressUrl } from "./txFirewall";

export interface WalletThreatItem {
  id: string;
  kind: "eip7702" | "erc20_approve" | "nft_approval" | "permit2";
  title: string;
  maliciousContract: string;
  tokenOrTarget: string;
  severity: "CRITICAL" | "HIGH";
  revokeActionLabel: string;
  revokeCalldata: string;
  bscScanUrl: string;
  revoked: boolean;
  revokeTxHash?: string;
  revokedAt?: string;
}

export interface WalletRescueSnapshot {
  address: string;
  network: "bsc-mainnet" | "bsc-testnet";
  chainId: number;
  simulated: boolean;
  status: "CLEAN" | "INFECTED" | "ERROR";
  scanError?: string;
  bytecode: string;
  bscScanUrl: string;
  summary: string;
  threats: WalletThreatItem[];
  remainingThreats: number;
  revokedCount: number;
  lastUpdated: string;
}

const ERC20_IFACE = new ethers.Interface([
  "function approve(address spender, uint256 value)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function symbol() view returns (string)",
]);
const NFT_IFACE = new ethers.Interface([
  "function setApprovalForAll(address operator, bool approved)",
  "function isApprovedForAll(address owner, address operator) view returns (bool)",
]);

const TOPIC_ERC20_APPROVAL = ethers.id("Approval(address,address,uint256)");
const TOPIC_APPROVAL_FOR_ALL = ethers.id("ApprovalForAll(address,address,bool)");
const UNLIMITED_THRESHOLD = 1n << 128n;

const MAINNET_WATCH_TOKENS: Array<{ symbol: string; address: string }> = [
  { symbol: "USDT", address: "0x55d398326f99059fF775485246999027B3197955" },
  { symbol: "USDC", address: "0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d" },
  { symbol: "WBNB", address: "0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c" },
  { symbol: "CAKE", address: "0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82" },
];
const PERMIT2_ADDRESS = "0x000000000022D473030F116dDEE9F6B43aC78BA3";

function loadTestnetWatchTargets(): {
  erc20Tokens: Array<{ symbol: string; address: string }>;
  nftContracts: string[];
  spenders: string[];
} {
  const erc20Tokens: Array<{ symbol: string; address: string }> = [];
  const nftContracts: string[] = [];
  const spenders: string[] = [PERMIT2_ADDRESS];

  try {
    const c97Path = path.resolve(__dirname, "../../contracts/deployments/chain-97.json");
    if (fs.existsSync(c97Path)) {
      const c97 = JSON.parse(fs.readFileSync(c97Path, "utf8"));
      if (c97?.contracts?.MockUSDT) {
        erc20Tokens.push({ symbol: "MockUSDT", address: ethers.getAddress(c97.contracts.MockUSDT) });
      }
      if (c97?.contracts?.NullCapVault) {
        spenders.push(ethers.getAddress(c97.contracts.NullCapVault));
      }
    }
  } catch {
    // ignore
  }

  try {
    const rescuePath = path.resolve(
      __dirname,
      "../../contracts/deployments/live-rescue-proof-chain-97.json"
    );
    if (fs.existsSync(rescuePath)) {
      const rp = JSON.parse(fs.readFileSync(rescuePath, "utf8"));
      if (rp?.contracts?.MockUSDT?.address) {
        erc20Tokens.push({ symbol: "MockUSDT", address: ethers.getAddress(rp.contracts.MockUSDT.address) });
      }
      if (rp?.contracts?.MockNFT?.address) {
        nftContracts.push(ethers.getAddress(rp.contracts.MockNFT.address));
      }
      if (rp?.contracts?.MaliciousDrainer?.address) {
        spenders.push(ethers.getAddress(rp.contracts.MaliciousDrainer.address));
      }
    }
  } catch {
    // ignore
  }

  return { erc20Tokens, nftContracts, spenders };
}

async function scanLiveOnChainApprovals(
  ownerAddress: string,
  network: "bsc-mainnet" | "bsc-testnet"
): Promise<WalletThreatItem[]> {
  const rpcUrl =
    network === "bsc-mainnet"
      ? process.env.BSC_MAINNET_RPC || "https://bsc-rpc.publicnode.com"
      : process.env.BSC_TESTNET_RPC || "https://bsc-testnet-rpc.publicnode.com";
  const provider = new ethers.JsonRpcProvider(rpcUrl, network === "bsc-mainnet" ? 56 : 97, {
    staticNetwork: true,
  });

  const paddedOwner = ethers.zeroPadValue(ownerAddress, 32);
  const erc20Pairs = new Map<string, { token: string; spender: string; symbolHint?: string }>();
  const nftPairs = new Map<string, { nft: string; operator: string }>();

  // 1. Live eth_getLogs scan across recent blocks (~20,000 blocks on BSC)
  try {
    const latest = await provider.getBlockNumber();
    const fromBlock = Math.max(0, latest - 20_000);
    const [erc20Logs, nftLogs] = await Promise.all([
      provider
        .getLogs({
          fromBlock,
          toBlock: latest,
          topics: [TOPIC_ERC20_APPROVAL, paddedOwner],
        })
        .catch(() => []),
      provider
        .getLogs({
          fromBlock,
          toBlock: latest,
          topics: [TOPIC_APPROVAL_FOR_ALL, paddedOwner],
        })
        .catch(() => []),
    ]);

    for (const log of erc20Logs.slice(-40)) {
      if (log.topics.length >= 3) {
        try {
          const token = ethers.getAddress(log.address);
          const spender = ethers.getAddress(`0x${log.topics[2].slice(26)}`);
          erc20Pairs.set(`${token.toLowerCase()}:${spender.toLowerCase()}`, { token, spender });
        } catch {
          // ignore malformed
        }
      }
    }

    for (const log of nftLogs.slice(-25)) {
      if (log.topics.length >= 3) {
        try {
          const nft = ethers.getAddress(log.address);
          const operator = ethers.getAddress(`0x${log.topics[2].slice(26)}`);
          nftPairs.set(`${nft.toLowerCase()}:${operator.toLowerCase()}`, { nft, operator });
        } catch {
          // ignore malformed
        }
      }
    }
  } catch {
    // RPC log query optional; fall through to direct allowance checks
  }

  // 2. Direct live allowance matrix check for well-known tokens & test contracts
  if (network === "bsc-mainnet") {
    for (const tok of MAINNET_WATCH_TOKENS) {
      const k = `${tok.address.toLowerCase()}:${PERMIT2_ADDRESS.toLowerCase()}`;
      if (!erc20Pairs.has(k)) {
        erc20Pairs.set(k, { token: tok.address, spender: PERMIT2_ADDRESS, symbolHint: tok.symbol });
      }
    }
  } else {
    const watch = loadTestnetWatchTargets();
    for (const tok of watch.erc20Tokens) {
      for (const sp of watch.spenders) {
        const k = `${tok.address.toLowerCase()}:${sp.toLowerCase()}`;
        if (!erc20Pairs.has(k)) {
          erc20Pairs.set(k, { token: tok.address, spender: sp, symbolHint: tok.symbol });
        }
      }
    }
    for (const nft of watch.nftContracts) {
      for (const op of watch.spenders) {
        const k = `${nft.toLowerCase()}:${op.toLowerCase()}`;
        if (!nftPairs.has(k)) {
          nftPairs.set(k, { nft, operator: op });
        }
      }
    }
  }

  const threats: WalletThreatItem[] = [];

  // 3. Verify LIVE on-chain ERC-20 allowance > 0 for every discovered (token, spender)
  await Promise.all(
    Array.from(erc20Pairs.values()).map(async ({ token, spender, symbolHint }) => {
      try {
        const c = new ethers.Contract(token, ERC20_IFACE, provider);
        const currentAllowance: bigint = await c.allowance(ownerAddress, spender);
        if (currentAllowance > 0n) {
          let sym = symbolHint || "ERC20";
          if (!symbolHint) {
            try {
              sym = String(await c.symbol());
            } catch {
              sym = "ERC20";
            }
          }
          const isUnlimited = currentAllowance >= UNLIMITED_THRESHOLD;
          threats.push({
            id: `erc20-${token.slice(2, 8).toLowerCase()}-${spender.slice(2, 8).toLowerCase()}`,
            kind: "erc20_approve",
            title: isUnlimited
              ? `Active Unlimited ${sym} Approval (MAX_UINT256) -> ${spender.slice(0, 6)}...${spender.slice(-4)}`
              : `Active ${sym} Allowance (${currentAllowance.toString()} raw) -> ${spender.slice(0, 6)}...${spender.slice(-4)}`,
            maliciousContract: spender,
            tokenOrTarget: token,
            severity: isUnlimited ? "CRITICAL" : "HIGH",
            revokeActionLabel: "approve(spender, 0)",
            revokeCalldata: ERC20_IFACE.encodeFunctionData("approve", [spender, 0n]),
            bscScanUrl: buildBscScanAddressUrl(token, network),
            revoked: false,
          });
        }
      } catch {
        // non-standard contract or no code
      }
    })
  );

  // 4. Verify LIVE on-chain NFT isApprovedForAll === true
  await Promise.all(
    Array.from(nftPairs.values()).map(async ({ nft, operator }) => {
      try {
        const c = new ethers.Contract(nft, NFT_IFACE, provider);
        const approved: boolean = await c.isApprovedForAll(ownerAddress, operator);
        if (approved) {
          threats.push({
            id: `nft-${nft.slice(2, 8).toLowerCase()}-${operator.slice(2, 8).toLowerCase()}`,
            kind: "nft_approval",
            title: `Active NFT setApprovalForAll(true) -> ${operator.slice(0, 6)}...${operator.slice(-4)}`,
            maliciousContract: operator,
            tokenOrTarget: nft,
            severity: "HIGH",
            revokeActionLabel: "setApprovalForAll(operator, false)",
            revokeCalldata: NFT_IFACE.encodeFunctionData("setApprovalForAll", [operator, false]),
            bscScanUrl: buildBscScanAddressUrl(nft, network),
            revoked: false,
          });
        }
      } catch {
        // ignore non-ERC721
      }
    })
  );

  return threats;
}

const BSC_USDT = ethers.getAddress("0x55d398326f99059fF775485246999027B3197955");
const SCAM_SWEEPER = ethers.getAddress("0xdeAd000000000000000000000000000000007702");

const rescueSessions = new Map<string, WalletRescueSnapshot>();

function sessionKey(address: string, network: "bsc-mainnet" | "bsc-testnet"): string {
  return `${network}:${address.toLowerCase()}`;
}

function normalizeAddress(raw: string): string {
  const trimmed = String(raw || "").trim();
  if (/^0x[0-9a-fA-F]{40}$/.test(trimmed)) {
    return ethers.getAddress(trimmed.toLowerCase());
  }
  return trimmed;
}

function recomputeSnapshot(snap: WalletRescueSnapshot): WalletRescueSnapshot {
  const revokedCount = snap.threats.filter((t) => t.revoked).length;
  const remainingThreats = snap.threats.length - revokedCount;

  // Never locally fabricate a bytecode reset for live wallets;
  // only simulated sandbox sessions reset bytecode client-side.
  const hasActive7702 = snap.threats.some((t) => t.kind === "eip7702" && !t.revoked);
  if (snap.simulated && !hasActive7702 && snap.bytecode.toLowerCase().startsWith("0xef0100")) {
    snap.bytecode = "0x";
  }

  snap.revokedCount = revokedCount;
  snap.remainingThreats = remainingThreats;
  snap.lastUpdated = new Date().toISOString();

  if (snap.scanError) {
    snap.status = "ERROR";
    snap.summary = `Scan incomplete / RPC error: ${snap.scanError}. Cannot verify wallet safety — do NOT assume CLEAN.`;
  } else if (remainingThreats === 0) {
    snap.status = "CLEAN";
    snap.summary =
      revokedCount > 0
        ? snap.simulated
          ? "Sandbox wallet cleaned! Simulated EIP-7702 bytecode reset to 0x and malicious approvals revoked."
          : "Wallet cleaned & verified on-chain! Receipt confirmed and zero active drainer threats remain."
        : `Clean Wallet (EOA): Bytecode is ${snap.bytecode || "0x"} on ${
            snap.network === "bsc-mainnet" ? "BNB Mainnet (56)" : "BNB Testnet (97)"
          }. Zero active drainer threats detected.`;
  } else {
    snap.status = "INFECTED";
    snap.summary = `ALERT: ${remainingThreats} active drainer threat(s) detected on this wallet! Revoke them immediately (never send fresh BNB into an active 7702 sweeper without sponsored Type-4 relayer).`;
  }

  return snap;
}

export async function inspectWalletForRescue(params: {
  address: string;
  network?: "bsc-mainnet" | "bsc-testnet";
  simulateDrained?: boolean;
}): Promise<WalletRescueSnapshot> {
  const network: "bsc-mainnet" | "bsc-testnet" =
    params.network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet";
  const chainId = network === "bsc-mainnet" ? 56 : 97;
  const address = normalizeAddress(params.address);
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
    throw new Error("Invalid EVM wallet address format");
  }

  if (params.simulateDrained) {
    const threats: WalletThreatItem[] = [
      {
        id: "eip7702-sweeper",
        kind: "eip7702",
        title: `EIP-7702 Delegation Sweeper (0xef0100 -> ${SCAM_SWEEPER.slice(0, 6)}...${SCAM_SWEEPER.slice(-4)})`,
        maliciousContract: SCAM_SWEEPER,
        tokenOrTarget: address,
        severity: "CRITICAL",
        revokeActionLabel: "Sponsored Type-4 Clear -> 0x0000...0000",
        revokeCalldata: "Type-4 EIP-7702 Authorization -> 0x0000000000000000000000000000000000000000",
        bscScanUrl: buildBscScanAddressUrl(SCAM_SWEEPER, network),
        revoked: false,
      },
      {
        id: "usdt-approve-max",
        kind: "erc20_approve",
        title: "Unlimited USDT Allowance (MAX_UINT256)",
        maliciousContract: SCAM_SWEEPER,
        tokenOrTarget: BSC_USDT,
        severity: "CRITICAL",
        revokeActionLabel: "approve(spender, 0)",
        revokeCalldata: ERC20_IFACE.encodeFunctionData("approve", [SCAM_SWEEPER, 0n]),
        bscScanUrl: buildBscScanAddressUrl(BSC_USDT, network),
        revoked: false,
      },
      {
        id: "nft-approval-all",
        kind: "nft_approval",
        title: "NFT Collection setApprovalForAll(true)",
        maliciousContract: SCAM_SWEEPER,
        tokenOrTarget: ethers.getAddress("0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D"),
        severity: "HIGH",
        revokeActionLabel: "setApprovalForAll(operator, false)",
        revokeCalldata: NFT_IFACE.encodeFunctionData("setApprovalForAll", [SCAM_SWEEPER, false]),
        bscScanUrl: buildBscScanAddressUrl(SCAM_SWEEPER, network),
        revoked: false,
      },
    ];

    const snap = recomputeSnapshot({
      address,
      network,
      chainId,
      simulated: true,
      status: "INFECTED",
      bytecode: "0xef0100dead00000000000000000000000000000000007702",
      bscScanUrl: buildBscScanAddressUrl(address, network),
      summary: "",
      threats,
      remainingThreats: threats.length,
      revokedCount: 0,
      lastUpdated: new Date().toISOString(),
    });
    rescueSessions.set(sessionKey(address, network), snap);
    return snap;
  }

  // Real live on-chain scan: EIP-7702 bytecode + ERC-20 allowances + NFT setApprovalForAll
  const [scan, liveApprovalThreats] = await Promise.all([
    scanEip7702Delegation({ address, network, useMixnet: true }),
    scanLiveOnChainApprovals(address, network),
  ]);
  const threats: WalletThreatItem[] = [];

  const scanFailed = !scan.ok || scan.status === "ERROR";
  if (scan.hasEip7702Delegation && scan.delegatedTo) {
    threats.push({
      id: "eip7702-live-delegation",
      kind: "eip7702",
      title: `Active EIP-7702 Delegation (${scan.delegatedTo})`,
      maliciousContract: scan.delegatedTo,
      tokenOrTarget: address,
      severity: "CRITICAL",
      revokeActionLabel: "Sponsored Type-4 Clear -> 0x0000...0000",
      revokeCalldata: "Type-4 EIP-7702 Authorization -> 0x0000000000000000000000000000000000000000",
      bscScanUrl: buildBscScanAddressUrl(scan.delegatedTo, network),
      revoked: false,
    });
  }

  for (const t of liveApprovalThreats) {
    threats.push(t);
  }

  const snap = recomputeSnapshot({
    address,
    network,
    chainId,
    simulated: false,
    status: scanFailed ? "ERROR" : threats.length > 0 ? "INFECTED" : "CLEAN",
    scanError: scanFailed ? scan.summary || "RPC eth_getCode scan failed" : undefined,
    bytecode: scanFailed ? "" : scan.bytecode || "0x",
    bscScanUrl: buildBscScanAddressUrl(address, network),
    summary: "",
    threats,
    remainingThreats: threats.length,
    revokedCount: 0,
    lastUpdated: new Date().toISOString(),
  });
  rescueSessions.set(sessionKey(address, network), snap);
  return snap;
}

export async function revokeWalletThreats(params: {
  address: string;
  network?: "bsc-mainnet" | "bsc-testnet";
  threatIds?: string[];
  revokeAll?: boolean;
  txHash?: string;
}): Promise<WalletRescueSnapshot> {
  const network: "bsc-mainnet" | "bsc-testnet" =
    params.network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet";
  const address = normalizeAddress(params.address);
  if (!/^0x[0-9a-fA-F]{40}$/.test(address)) {
    throw new Error("Invalid EVM wallet address format");
  }

  const key = sessionKey(address, network);
  const snap = rescueSessions.get(key);
  if (!snap) {
    throw new Error(
      "No active wallet rescue scan session found for this address. Run inspect first — refusing to fabricate a CLEAN result."
    );
  }

  const hasRemaining = snap.threats.some((t) => !t.revoked);
  if (hasRemaining && !snap.simulated) {
    if (!params.txHash || !/^0x[0-9a-fA-F]{64}$/.test(params.txHash.trim())) {
      throw new Error(
        "Real on-chain revoke requires a confirmed 64-hex transaction hash signed by the victim wallet (or Sponsored Type-4 Relayer). Switch to Simulate Drained Wallet to test without a wallet."
      );
    }

    // Verify real on-chain receipt + live state before marking ANY threat revoked!
    const rpcUrl =
      network === "bsc-mainnet"
        ? process.env.BSC_MAINNET_RPC || "https://bsc-rpc.publicnode.com"
        : process.env.BSC_TESTNET_RPC || "https://bsc-testnet-rpc.publicnode.com";
    const provider = new ethers.JsonRpcProvider(rpcUrl, network === "bsc-mainnet" ? 56 : 97, {
      staticNetwork: true,
    });
    const receipt = await provider.getTransactionReceipt(params.txHash.trim());
    if (!receipt || receipt.status !== 1) {
      throw new Error(
        "On-chain revoke verification failed: transaction receipt not found or reverted (status !== 1)."
      );
    }

    const targetIds = new Set(params.threatIds || []);
    const now = new Date().toISOString();
    let verifiedCount = 0;

    for (const t of snap.threats) {
      if (t.revoked || !(params.revokeAll || targetIds.has(t.id))) continue;

      if (t.kind === "eip7702") {
        const liveCode = (await provider.getCode(address)).toLowerCase();
        if (liveCode.startsWith("0xef0100")) {
          throw new Error(
            "On-chain EIP-7702 delegation is still active (0xef0100 bytecode still present). Revocation not verified."
          );
        }
        snap.bytecode = liveCode;
        t.revoked = true;
        t.revokedAt = now;
        t.revokeTxHash = params.txHash.trim();
        verifiedCount += 1;
      } else if (t.kind === "erc20_approve" || t.kind === "permit2") {
        const token = new ethers.Contract(t.tokenOrTarget, ERC20_IFACE, provider);
        const allowance: bigint = await token.allowance(address, t.maliciousContract);
        if (allowance > 0n) {
          throw new Error(
            `On-chain ERC-20 allowance for ${t.maliciousContract} is still ${allowance.toString()} (expected 0).`
          );
        }
        t.revoked = true;
        t.revokedAt = now;
        t.revokeTxHash = params.txHash.trim();
        verifiedCount += 1;
      } else if (t.kind === "nft_approval") {
        const nft = new ethers.Contract(t.tokenOrTarget, NFT_IFACE, provider);
        const isApproved: boolean = await nft.isApprovedForAll(address, t.maliciousContract);
        if (isApproved) {
          throw new Error(
            `On-chain NFT setApprovalForAll for ${t.maliciousContract} is still true.`
          );
        }
        t.revoked = true;
        t.revokedAt = now;
        t.revokeTxHash = params.txHash.trim();
        verifiedCount += 1;
      }
    }

    if (verifiedCount === 0) {
      throw new Error("No matching active threats were verified cleared by the provided transaction.");
    }

    snap.scanError = undefined;
    return recomputeSnapshot(snap);
  }

  // Simulated sandbox session
  const targetIds = new Set(params.threatIds || []);
  const now = new Date().toISOString();

  for (const t of snap.threats) {
    if (!t.revoked && (params.revokeAll || targetIds.has(t.id))) {
      t.revoked = true;
      t.revokedAt = now;
      t.revokeTxHash =
        params.txHash && /^0x[0-9a-fA-F]{64}$/.test(params.txHash)
          ? params.txHash
          : ethers.keccak256(
              ethers.toUtf8Bytes(`nullcap-revoke:${network}:${address}:${t.id}:${Date.now()}`)
            );
    }
  }

  return recomputeSnapshot(snap);
}
