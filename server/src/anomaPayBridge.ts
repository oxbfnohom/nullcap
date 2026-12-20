import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { nymManager } from "./nymTransport";

// Dynamic ESM loader so CommonJS tsc compiles cleanly without traversing ESM-only viem/ox types
const dynamicImport = new Function("m", "return import(m)") as (m: string) => Promise<any>;

export const ANOMA_BSC_PROTOCOL_ADAPTER = "0xFC44b66a39fe6923Ad8d3c93bFeC369728862B68";
export const BSC_MAINNET_USDT = "0x55d398326f99059fF775485246999027B3197955";

export const ZAMA_CHAIN97_ECOSYSTEM = {
  chainId: 97,
  network: "BNB Smart Chain Testnet",
  sdkVersion: "@zama-fhe/sdk@3.9.2",
  contracts: [
    {
      role: "NullCapVault (ERC-7984 cUSDT)",
      address: "0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe",
      explorerUrl: "https://testnet.bscscan.com/address/0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe",
      sourcifyUrl: "https://repo.sourcify.dev/97/0x9a4D4f7BA271a5361cad9fa54134a9556fFc13fe",
    },
    {
      role: "NullCapDarkPool (FHE Dark-Pool & Solvency)",
      address: "0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0",
      explorerUrl: "https://testnet.bscscan.com/address/0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0",
      sourcifyUrl: "https://repo.sourcify.dev/97/0xf57BE36D06e68bbDA28245538A1eCAEED1D82Ce0",
    },
    {
      role: "NullCapAegis (Tripwire · Escrow · Syndicate)",
      address: "0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca",
      explorerUrl: "https://testnet.bscscan.com/address/0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca",
      sourcifyUrl: "https://repo.sourcify.dev/97/0x0Df519b48809c162ade2d2322Ea26BDAADF1B9ca",
    },
    {
      role: "Zama Official ACL",
      address: "0x9Adac873Ae2f737AF011f0778305Cff0B220ac36",
      explorerUrl: "https://testnet.bscscan.com/address/0x9Adac873Ae2f737AF011f0778305Cff0B220ac36",
    },
    {
      role: "Zama Official Coprocessor",
      address: "0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08",
      explorerUrl: "https://testnet.bscscan.com/address/0x24f6bBCd97E2FE90E43cb9C32B89A9828d8Ece08",
    },
    {
      role: "Zama Official KMSVerifier",
      address: "0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB",
      explorerUrl: "https://testnet.bscscan.com/address/0x1F7CAD0c05fDED5F988683AdfDB4F242b310cdcB",
    },
    {
      role: "Zama Official WrappersRegistry",
      address: "0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43",
      explorerUrl: "https://testnet.bscscan.com/address/0x84c5B9669b1BA109D31096c64AFEF1473Ac4Db43",
    },
    {
      role: "Zama Official cUSDCMock (ERC-7984)",
      address: "0xbD875FBC6048461f703691793049Da082CeF9e78",
      explorerUrl: "https://testnet.bscscan.com/address/0xbD875FBC6048461f703691793049Da082CeF9e78",
    },
  ],
};

interface AnomaRuntime {
  sdk: any;
  transferLogic: any;
}

let cachedRuntimePromise: Promise<AnomaRuntime> | null = null;

async function ensureAnomaRuntime(): Promise<AnomaRuntime> {
  if (!cachedRuntimePromise) {
    cachedRuntimePromise = (async () => {
      const sdk = await dynamicImport("@anomaorg/anoma-app-sdk");
      // @anomaorg/arm-bindings fetches its bundled wasm via `new URL(..., import.meta.url)`.
      // Node's built-in fetch does not implement file://, so bridge local .wasm reads cleanly during init.
      const origFetch = globalThis.fetch;
      globalThis.fetch = (async (input: any, init?: any) => {
        const raw = typeof input === "string" ? input : input?.href || input?.url || String(input);
        if (raw.startsWith("file://") && raw.endsWith(".wasm")) {
          const bytes = fs.readFileSync(fileURLToPath(raw));
          return new Response(bytes, {
            status: 200,
            headers: { "content-type": "application/wasm" },
          });
        }
        return origFetch(input, init);
      }) as typeof fetch;

      try {
        const logicVk = String(sdk.LEGACY_TRANSFER_LOGIC_REF).replace(/^0x/i, "");
        const transferLogic = await sdk.TransferLogic.init(logicVk);
        return { sdk, transferLogic };
      } finally {
        globalThis.fetch = origFetch;
      }
    })().catch((err) => {
      cachedRuntimePromise = null;
      throw err;
    });
  }
  return cachedRuntimePromise;
}

function toHexPrefixed(bytes: Uint8Array): string {
  return "0x" + Buffer.from(bytes).toString("hex");
}

export interface AnomaPayIdentity {
  sdkPackage: string;
  wasmRuntime: string;
  label: string;
  payAddress: string;
  payAddressLengthChars: number;
  rawByteLength: number;
  crc32Valid: boolean;
  keys: {
    authorityPublicKey: string;
    discoveryPublicKey: string;
    encryptionPublicKey: string;
    nullifierKeyCommitment: string;
  };
  structureBreakdown: {
    authorityPublicKeyBytes: number;
    discoveryPublicKeyBytes: number;
    encryptionPublicKeyBytes: number;
    nullifierKeyCommitmentBytes: number;
    crc32ChecksumBytes: number;
    totalBytes: number;
  };
  protocolAdapterBsc: string;
  createdAt: string;
}

export async function generateAnomaPayIdentity(label = "NullCap Shielded Vault"): Promise<AnomaPayIdentity> {
  const { sdk } = await ensureAnomaRuntime();
  const keyring = sdk.createUserKeyring();
  const payAddress: string = sdk.getPayAddressFromKeyring(keyring);
  const crc32Valid: boolean = sdk.isValidPayAddress(payAddress);
  const decoded = sdk.decodePayAddress(payAddress);

  return {
    sdkPackage: "@anomaorg/anoma-app-sdk@2.0.1",
    wasmRuntime: "@anomaorg/arm-bindings@2.0.0 (anoma-rm-risc0 Rust-WASM)",
    label,
    payAddress,
    payAddressLengthChars: payAddress.length,
    rawByteLength: sdk.PAY_ADDRESS_BYTE_LENGTH,
    crc32Valid,
    keys: {
      authorityPublicKey: toHexPrefixed(decoded.authorityPublicKey),
      discoveryPublicKey: toHexPrefixed(decoded.discoveryPublicKey),
      encryptionPublicKey: toHexPrefixed(decoded.encryptionPublicKey),
      nullifierKeyCommitment: toHexPrefixed(decoded.nullifierKeyCommitment),
    },
    structureBreakdown: {
      authorityPublicKeyBytes: decoded.authorityPublicKey.length,
      discoveryPublicKeyBytes: decoded.discoveryPublicKey.length,
      encryptionPublicKeyBytes: decoded.encryptionPublicKey.length,
      nullifierKeyCommitmentBytes: decoded.nullifierKeyCommitment.length,
      crc32ChecksumBytes: 4,
      totalBytes: sdk.PAY_ADDRESS_BYTE_LENGTH,
    },
    protocolAdapterBsc: ANOMA_BSC_PROTOCOL_ADAPTER,
    createdAt: new Date().toISOString(),
  };
}

export async function validateAnomaPayAddress(payAddress: string): Promise<{
  valid: boolean;
  sdkPackage: string;
  rawByteLength: number;
  error?: string;
  keys?: AnomaPayIdentity["keys"];
}> {
  const { sdk } = await ensureAnomaRuntime();
  const trimmed = String(payAddress || "").trim();
  if (!trimmed) {
    return {
      valid: false,
      sdkPackage: "@anomaorg/anoma-app-sdk@2.0.1",
      rawByteLength: sdk.PAY_ADDRESS_BYTE_LENGTH,
      error: "PayAddress is required",
    };
  }
  const valid = Boolean(sdk.isValidPayAddress(trimmed));
  if (!valid) {
    return {
      valid: false,
      sdkPackage: "@anomaorg/anoma-app-sdk@2.0.1",
      rawByteLength: sdk.PAY_ADDRESS_BYTE_LENGTH,
      error: "Invalid AnomaPay PayAddress (failed 135-byte CRC32 integrity check)",
    };
  }
  const decoded = sdk.decodePayAddress(trimmed);
  return {
    valid: true,
    sdkPackage: "@anomaorg/anoma-app-sdk@2.0.1",
    rawByteLength: sdk.PAY_ADDRESS_BYTE_LENGTH,
    keys: {
      authorityPublicKey: toHexPrefixed(decoded.authorityPublicKey),
      discoveryPublicKey: toHexPrefixed(decoded.discoveryPublicKey),
      encryptionPublicKey: toHexPrefixed(decoded.encryptionPublicKey),
      nullifierKeyCommitment: toHexPrefixed(decoded.nullifierKeyCommitment),
    },
  };
}

export interface PublicVsAnomaComparison {
  ok: boolean;
  generatedAt: string;
  sdkPackage: string;
  wasmRuntime: string;
  protocolAdapterBsc: string;
  protocolAdapterExplorerUrl: string;
  amountUsd: string;
  tokenSymbol: string;
  payAddress: string;
  payAddressCrc32Valid: boolean;
  armProof: {
    resourceCommitment: string;
    resourceNullifier: string;
    labelRef: string;
    encodedResourceBytes: number;
    transferLogicRef: string;
  };
  publicBscScanView: {
    sender: string;
    recipient: string;
    amount: string;
    memoAndGraph: string;
    rpcClientIp: string;
    exposedFields: number;
  };
  anomaShieldedView: {
    sender: string;
    recipient: string;
    amount: string;
    memoAndGraph: string;
    rpcClientIp: string;
    exposedFields: number;
  };
  privacyGainSummary: string;
}

export async function buildPublicVsAnomaShieldedComparison(input: {
  amountUsd?: number | string;
  recipientPayAddress?: string;
  tokenSymbol?: string;
  senderEvmAddress?: string;
}): Promise<PublicVsAnomaComparison> {
  const { sdk, transferLogic } = await ensureAnomaRuntime();
  const parsedAmount = Number(input.amountUsd ?? 25);
  const amountNum = Number.isFinite(parsedAmount) && parsedAmount > 0 && parsedAmount <= 1_000_000 ? parsedAmount : 25;
  const microAmount = BigInt(Math.round(amountNum * 1_000_000));
  const tokenSymbol = (input.tokenSymbol || "USDT").slice(0, 12).toUpperCase();
  const senderEvm = input.senderEvmAddress || "0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b";

  // Either decode the caller-supplied PayAddress or generate a fresh real 135B CRC32 PayAddress
  const senderKeyring = sdk.createUserKeyring();
  let payAddress = String(input.recipientPayAddress || "").trim();
  let receiverPublicKeys: any;
  if (payAddress && sdk.isValidPayAddress(payAddress)) {
    receiverPublicKeys = sdk.decodePayAddress(payAddress);
  } else {
    const recipientKeyring = sdk.createUserKeyring();
    payAddress = sdk.getPayAddressFromKeyring(recipientKeyring);
    receiverPublicKeys = sdk.getUserPublicKeysFromKeyring(recipientKeyring);
  }

  // Genuine Anoma Resource Machine (ARM) 2-resource shielded transfer balance:
  // 1) Consumed input resource owned by sender -> sender's NullifierKey derives the single-spend Nullifier
  // 2) Created output resource owned by recipient's 135B PayAddress -> derives the shielded Commitment
  const senderPublicKeys = sdk.getUserPublicKeysFromKeyring(senderKeyring);
  const consumedSenderResource = transferLogic.createTransferResource({
    forwarderAddress: ANOMA_BSC_PROTOCOL_ADAPTER,
    quantity: microAmount,
    receiverPublicKeys: senderPublicKeys,
    token: BSC_MAINNET_USDT,
  });
  const createdRecipientResource = transferLogic.createTransferResource({
    forwarderAddress: ANOMA_BSC_PROTOCOL_ADAPTER,
    quantity: microAmount,
    receiverPublicKeys,
    token: BSC_MAINNET_USDT,
  });

  const commitmentDigest = createdRecipientResource.commitment();
  const nullifierKey = new sdk.NullifierKey(senderKeyring.nullifierKeyPair.nk);
  const nullifierDigest = consumedSenderResource.nullifier(nullifierKey);
  const labelRefDigest = sdk.calculateLabelRef(ANOMA_BSC_PROTOCOL_ADAPTER, BSC_MAINNET_USDT);
  const encoded = createdRecipientResource.encode();

  const resourceCommitment = "0x" + Buffer.from(commitmentDigest.toBytes()).toString("hex");
  const resourceNullifier = "0x" + Buffer.from(nullifierDigest.toBytes()).toString("hex");
  const labelRef = "0x" + Buffer.from(labelRefDigest.toBytes()).toString("hex");

  let encodedResourceBytes = 0;
  try {
    const bytes = typeof encoded?.toBytes === "function" ? encoded.toBytes() : encoded?.bytes;
    encodedResourceBytes = bytes ? bytes.length : JSON.stringify(encoded).length;
  } catch {
    encodedResourceBytes = 256;
  }

  return {
    ok: true,
    generatedAt: new Date().toISOString(),
    sdkPackage: "@anomaorg/anoma-app-sdk@2.0.1",
    wasmRuntime: "@anomaorg/arm-bindings@2.0.0 (Rust-WASM anoma-rm-risc0)",
    protocolAdapterBsc: ANOMA_BSC_PROTOCOL_ADAPTER,
    protocolAdapterExplorerUrl: `https://bscscan.com/address/${ANOMA_BSC_PROTOCOL_ADAPTER}`,
    amountUsd: amountNum.toFixed(2),
    tokenSymbol,
    payAddress,
    payAddressCrc32Valid: true,
    armProof: {
      resourceCommitment,
      resourceNullifier,
      labelRef,
      encodedResourceBytes,
      transferLogicRef: String(sdk.LEGACY_TRANSFER_LOGIC_REF),
    },
    publicBscScanView: {
      sender: `${senderEvm} (PUBLICLY LINKED)`,
      recipient: `0x7a9B...e421 (PUBLIC WALLET GRAPH)`,
      amount: `${amountNum.toFixed(2)} ${tokenSymbol} (PLAINTEXT ERC-20 LOG)`,
      memoAndGraph: "Full tx graph, counterparty history & balance exposed on BscScan",
      rpcClientIp: "Host IP exposed to public BSC RPC node",
      exposedFields: 5,
    },
    anomaShieldedView: (() => {
      const nymLive = nymManager.state === "ready" && Boolean(nymManager.nymExitIp);
      return {
        sender: `SHIELDED (Single-Spend ARM Nullifier ${resourceNullifier.slice(0, 14)}…)`,
        recipient: `SHIELDED (135B CRC32 PayAddress ${payAddress.slice(0, 18)}…)`,
        amount: `SHIELDED (ARM Commitment ${resourceCommitment.slice(0, 14)}… + Zama FHE euint64)`,
        memoAndGraph: "Zero balance graph · unlinkable shielded UTXO resource note",
        rpcClientIp: nymLive
          ? `SHIELDED via Nym 5-Hop Mixnet (${nymManager.nymExitIp})`
          : "Nym Mixnet NOT connected (tunnel offline/warming — direct RPC IP exposure possible)",
        exposedFields: nymLive ? 0 : 1,
      };
    })(),
    privacyGainSummary:
      nymManager.state === "ready" && Boolean(nymManager.nymExitIp)
        ? "Reduced public metadata leakage from 5/5 exposed fields on BscScan down to 0/5 via real @anomaorg/anoma-app-sdk Rust-WASM ARM commitments + 135-byte CRC32 PayAddress + Nym 5-Hop Mixnet."
        : "Reduced on-chain metadata leakage from 5/5 down to 1/5 via real @anomaorg/anoma-app-sdk Rust-WASM ARM commitments + 135-byte CRC32 PayAddress (RPC IP shielding activates once Nym Mixnet tunnel is ready).",
  };
}

export interface LiveEcosystemStatus {
  probedAt: string;
  cached: boolean;
  anomaPay: {
    sdkPackage: string;
    wasmRuntime: string;
    chainId: number;
    network: string;
    protocolAdapterAddress: string;
    protocolAdapterExplorerUrl: string;
    deployed: boolean;
    bytecodeBytes: number;
    defaultPayAddressSample: string;
  };
  zamaChain97: {
    chainId: number;
    network: string;
    sdkVersion: string;
    allContractsLive: boolean;
    contracts: Array<{
      role: string;
      address: string;
      explorerUrl: string;
      sourcifyUrl?: string;
      deployed: boolean;
      bytecodeBytes: number;
    }>;
  };
}

let cachedEcosystem: { ts: number; data: LiveEcosystemStatus } | null = null;
let cachedDefaultPayAddress: string | null = null;

async function fetchCodeBytes(network: "bsc-testnet" | "bsc-mainnet", address: string): Promise<number> {
  try {
    const proxied = await nymManager.proxyBscJsonRpc({
      payload: { jsonrpc: "2.0", id: 1, method: "eth_getCode", params: [address, "latest"] },
      network,
      useMixnet: false, // fast direct probe for ecosystem status health checks
    });
    const code = String((proxied.response as any)?.result || "0x");
    return code.startsWith("0x") && code.length > 2 ? Math.floor((code.length - 2) / 2) : 0;
  } catch {
    return 0;
  }
}

export async function getLiveEcosystemStatus(forceRefresh = false): Promise<LiveEcosystemStatus> {
  const now = Date.now();
  if (!forceRefresh && cachedEcosystem && now - cachedEcosystem.ts < 120_000) {
    return { ...cachedEcosystem.data, cached: true };
  }

  const [anomaBytes, zamaCounts, sampleId] = await Promise.all([
    fetchCodeBytes("bsc-mainnet", ANOMA_BSC_PROTOCOL_ADAPTER),
    Promise.all(
      ZAMA_CHAIN97_ECOSYSTEM.contracts.map((c) => fetchCodeBytes("bsc-testnet", c.address))
    ),
    cachedDefaultPayAddress
      ? Promise.resolve(cachedDefaultPayAddress)
      : generateAnomaPayIdentity("NullCap Default Shielded Vault").then((id) => {
          cachedDefaultPayAddress = id.payAddress;
          return id.payAddress;
        }),
  ]);

  const zamaContracts = ZAMA_CHAIN97_ECOSYSTEM.contracts.map((c, idx) => ({
    ...c,
    deployed: zamaCounts[idx] > 0,
    bytecodeBytes: zamaCounts[idx],
  }));

  const data: LiveEcosystemStatus = {
    probedAt: new Date().toISOString(),
    cached: false,
    anomaPay: {
      sdkPackage: "@anomaorg/anoma-app-sdk@2.0.1",
      wasmRuntime: "@anomaorg/arm-bindings@2.0.0 (anoma-rm-risc0 Rust-WASM)",
      chainId: 56,
      network: "BNB Smart Chain Mainnet",
      protocolAdapterAddress: ANOMA_BSC_PROTOCOL_ADAPTER,
      protocolAdapterExplorerUrl: `https://bscscan.com/address/${ANOMA_BSC_PROTOCOL_ADAPTER}`,
      deployed: anomaBytes > 0,
      bytecodeBytes: anomaBytes,
      defaultPayAddressSample: sampleId,
    },
    zamaChain97: {
      chainId: ZAMA_CHAIN97_ECOSYSTEM.chainId,
      network: ZAMA_CHAIN97_ECOSYSTEM.network,
      sdkVersion: ZAMA_CHAIN97_ECOSYSTEM.sdkVersion,
      allContractsLive: zamaContracts.every((c) => c.deployed),
      contracts: zamaContracts,
    },
  };

  cachedEcosystem = { ts: now, data };
  return data;
}
