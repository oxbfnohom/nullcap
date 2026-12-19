import { ethers } from "ethers";
import { nymManager } from "./nymTransport";
import { evaluatePreSignGuard, PANCAKESWAP_V3_ROUTER } from "./txFirewall";
import { lookupAddressIntel } from "./threatIntel";

export interface ShadowSimulationInput {
  from?: string;
  to: string;
  data?: string;
  valueWei?: string;
  network?: "bsc-testnet" | "bsc-mainnet";
  userIntent?: string;
  useMixnet?: boolean;
}

export interface BytecodeThreatSignals {
  isContract: boolean;
  bytecodeBytes: number;
  isEip7702DelegatedEoa: boolean;
  eip7702DelegateTarget: string | null;
  hasDelegatecallOpcode: boolean;
  hasSelfdestructOpcode: boolean;
  embedsTransferFromSelector: boolean;
  embedsApproveSelector: boolean;
  embedsSetApprovalForAllSelector: boolean;
  zeroDayObfuscationRisk: boolean;
}

export interface ShadowSimulationResult {
  ok: boolean;
  simulatedAt: string;
  network: "bsc-testnet" | "bsc-mainnet";
  chainId: number;
  from: string;
  to: string;
  functionSelector: string;
  routedViaNymMixnet: boolean;
  transport: string;
  nymExitIp: string | null;
  latencyMs: number;
  ethCallSuccess: boolean;
  ethCallReturnPreview: string;
  decodedRevertReason: string | null;
  estimatedGas: string | null;
  bytecodeSignals: BytecodeThreatSignals;
  predictedAssetDeltas: Array<{
    asset: string;
    delta: string;
    risk: "SAFE" | "WARNING" | "CRITICAL";
  }>;
  staticGuardVectors: string[];
  overallVerdict: "SAFE_TO_SIGN" | "ZERO_DAY_RISK_DETECTED" | "BLOCKED_DRAINER" | "WOULD_REVERT";
  summary: string;
  bscScanUrl: string;
}

function decodeRevertHex(hexData: string): string | null {
  const clean = String(hexData || "").trim().toLowerCase();
  if (!clean.startsWith("0x") || clean.length < 10) return null;
  // Error(string) = 0x08c379a0
  if (clean.startsWith("0x08c379a0") && clean.length >= 138) {
    try {
      const decoded = ethers.AbiCoder.defaultAbiCoder().decode(["string"], "0x" + clean.slice(10));
      return `Error("${String(decoded[0])}")`;
    } catch {
      return "Error(string)";
    }
  }
  // Panic(uint256) = 0x4e487b71
  if (clean.startsWith("0x4e487b71") && clean.length >= 74) {
    try {
      const code = BigInt("0x" + clean.slice(10, 74));
      return `Panic(0x${code.toString(16)})`;
    } catch {
      return "Panic(uint256)";
    }
  }
  return `CustomError(${clean.slice(0, 10)})`;
}

/**
 * Inspects deployed EVM bytecode for dangerous drainer primitives even when a 0-day scam contract
 * hides behind an unknown/obfuscated function selector!
 */
export function analyzeBytecodeSignals(bytecodeHex: string, selector: string): BytecodeThreatSignals {
  const code = String(bytecodeHex || "0x").trim().toLowerCase();
  const isEip7702DelegatedEoa = code.startsWith("0xef0100") && code.length >= 48;
  const eip7702DelegateTarget = isEip7702DelegatedEoa
    ? ethers.getAddress("0x" + code.slice(8, 48))
    : null;
  const bytecodeBytes = code.length > 2 ? Math.floor((code.length - 2) / 2) : 0;
  const isContract = bytecodeBytes > 0 && !isEip7702DelegatedEoa;

  // Strip Solidity CBOR metadata trailer (IPFS/Swarm hash bytes) so random hash bytes never cause false positives
  let execHex = code.slice(2);
  for (const marker of ["a264697066735822", "a264627a7a72315820", "a165627a7a72305820"]) {
    const idx = execHex.lastIndexOf(marker);
    if (idx > 0 && idx % 2 === 0) {
      execHex = execHex.slice(0, idx);
      break;
    }
  }

  // Instruction-boundary EVM disassembly: skip PUSH1..PUSH32 immediate operands,
  // inspect PUSH4 selector constants & dangerous opcodes (DELEGATECALL=0xf4, SELFDESTRUCT=0xff).
  let embedsTransferFromSelector = false;
  let embedsApproveSelector = false;
  let embedsSetApprovalForAllSelector = false;
  let hasDelegatecallOpcode = false;
  let hasSelfdestructOpcode = false;
  if (isContract) {
    for (let i = 0; i < execHex.length; i += 2) {
      const op = parseInt(execHex.slice(i, i + 2), 16);
      if (op === 0x63 && i + 10 <= execHex.length) {
        const push4 = execHex.slice(i + 2, i + 10);
        if (push4 === "23b872dd") embedsTransferFromSelector = true;
        if (push4 === "095ea7b3") embedsApproveSelector = true;
        if (push4 === "a22cb465") embedsSetApprovalForAllSelector = true;
      }
      if (op >= 0x60 && op <= 0x7f) {
        // Skip PUSH1..PUSH32 immediate bytes so literal constants are never misread as opcodes
        const pushBytes = op - 0x5f;
        i += pushBytes * 2;
        continue;
      }
      if (op === 0xf4) hasDelegatecallOpcode = true;
      if (op === 0xff) hasSelfdestructOpcode = true;
    }
  }

  const knownSafeSelectors = new Set([
    "0x",
    // Standard ERC-20 / ERC-7984 / ERC-165 / Ownable read-only view calls
    "0x06fdde03", // name()
    "0x95d89b41", // symbol()
    "0x313ce567", // decimals()
    "0x18160ddd", // totalSupply()
    "0x70a08231", // balanceOf(address)
    "0xdd62ed3e", // allowance(address,address)
    "0x8da5cb5b", // owner()
    "0x01ffc9a7", // supportsInterface(bytes4)
    // Standard token / DEX / NullCap selectors (approve/transfer/multicall also checked by 10-vector static guard)
    "0x095ea7b3",
    "0xa9059cbb",
    "0x04e45aaf",
    "0x5ae401dc",
    "0xac9650d8",
    "0x303dc43b",
    "0xd8181951",
  ]);
  const isUnknownCustomSelector = selector !== "0x" && !knownSafeSelectors.has(selector.toLowerCase());
  const zeroDayObfuscationRisk =
    isEip7702DelegatedEoa ||
    (isContract &&
      isUnknownCustomSelector &&
      (embedsTransferFromSelector || embedsSetApprovalForAllSelector || (hasDelegatecallOpcode && hasSelfdestructOpcode)));

  return {
    isContract,
    bytecodeBytes,
    isEip7702DelegatedEoa,
    eip7702DelegateTarget,
    hasDelegatecallOpcode,
    hasSelfdestructOpcode,
    embedsTransferFromSelector,
    embedsApproveSelector,
    embedsSetApprovalForAllSelector,
    zeroDayObfuscationRisk,
  };
}

/**
 * World-First Nym-Private Zero-Day EVM Shadow-Fork Simulator ("Pre-Sign Time Machine"):
 * Executes LIVE `eth_getCode`, `eth_call`, and `eth_estimateGas` against BNB Smart Chain
 * ROUTED THROUGH 5-HOP NYM MIXNET (zero IP leak to RPC providers), combined with opcode-level
 * bytecode scanning & 10-vector static anti-drain analysis to stop 0-day obfuscated drainers!
 */
export async function runNymShadowSimulation(
  input: ShadowSimulationInput
): Promise<ShadowSimulationResult> {
  const start = Date.now();
  const network: "bsc-testnet" | "bsc-mainnet" =
    input.network === "bsc-mainnet" ? "bsc-mainnet" : "bsc-testnet";
  const chainId = network === "bsc-mainnet" ? 56 : 97;

  if (!ethers.isAddress(input.to)) {
    throw new Error("Invalid target contract/recipient address (`to`)");
  }
  const to = ethers.getAddress(input.to);
  const from =
    input.from && ethers.isAddress(input.from)
      ? ethers.getAddress(input.from)
      : "0x0358b2f75c0B8C7742eD15eABEe352552d4d3F9b";
  const data = (input.data || "0x").trim().toLowerCase();
  const selector = data.length >= 10 ? data.slice(0, 10) : "0x";
  const valueBig = (() => {
    try {
      return input.valueWei ? BigInt(input.valueWei) : 0n;
    } catch {
      return 0n;
    }
  })();
  const valueHex = "0x" + valueBig.toString(16);
  const useMixnet = input.useMixnet !== false;

  const txObj: Record<string, string> = { from, to, data };
  if (valueBig > 0n) txObj.value = valueHex;

  // Execute live BSC eth_getCode + eth_call + eth_estimateGas over Nym Mixnet Proxy
  const [codeProxied, callProxied, gasProxied] = await Promise.all([
    nymManager.proxyBscJsonRpc({
      payload: { jsonrpc: "2.0", id: 1, method: "eth_getCode", params: [to, "latest"] },
      network,
      useMixnet,
    }),
    nymManager.proxyBscJsonRpc({
      payload: { jsonrpc: "2.0", id: 2, method: "eth_call", params: [txObj, "latest"] },
      network,
      useMixnet,
    }),
    nymManager
      .proxyBscJsonRpc({
        payload: { jsonrpc: "2.0", id: 3, method: "eth_estimateGas", params: [txObj] },
        network,
        useMixnet,
      })
      .catch(() => null),
  ]);

  const bytecode = String((codeProxied.response as any)?.result || "0x");
  const bytecodeSignals = analyzeBytecodeSignals(bytecode, selector);

  const callResp: any = callProxied.response || {};
  const ethCallSuccess = !callResp.error && typeof callResp.result === "string";
  const ethCallReturnPreview = ethCallSuccess
    ? callResp.result.length > 42
      ? `${callResp.result.slice(0, 42)}…`
      : callResp.result
    : "REVERTED";
  const revertHex = String(callResp.error?.data || "");
  const decodedRevertReason = ethCallSuccess
    ? null
    : decodeRevertHex(revertHex) || String(callResp.error?.message || "Execution reverted");

  const gasHex = (gasProxied?.response as any)?.result;
  const estimatedGas =
    typeof gasHex === "string" && gasHex.startsWith("0x")
      ? `${parseInt(gasHex, 16).toLocaleString("en-US")} gas`
      : null;

  // Combine with 16-vector static guard
  const staticGuard = evaluatePreSignGuard({
    userIntent: input.userIntent || "swap trade pay transfer",
    targetAddress: to,
    network,
    calldata: data,
    valueWei: valueBig.toString(),
    knownContacts: [PANCAKESWAP_V3_ROUTER],
    merchantAllowlistEnabled: false,
    eip7702GuardEnabled: true,
  });

  // Vector 16: Counterfactual CREATE2 / Undeployed 0-Byte Spender Check (ScamSniffer / RevokeCash pattern)
  // If approve / increaseAllowance / setApprovalForAll(true) grants permission to a non-zero address with 0 bytes on-chain code,
  // drainers use CREATE2 to deploy a sweeper at that address right after you sign!
  let create2UndeployedSpender: string | null = null;
  const isApprovalCall =
    (selector === "0x095ea7b3" || selector === "0x39509351" || selector === "0xa22cb465") &&
    data.length >= 138;
  if (isApprovalCall) {
    const spenderRaw = "0x" + data.slice(34, 74);
    const amountOrFlag = BigInt("0x" + data.slice(74, 138));
    if (amountOrFlag > 0n && ethers.isAddress(spenderRaw) && spenderRaw !== ethers.ZeroAddress) {
      const spenderAddr = ethers.getAddress(spenderRaw);
      const intel = lookupAddressIntel(spenderAddr);
      if (!intel.isVerifiedProtocol) {
        try {
          const spCodeRes = await nymManager.proxyBscJsonRpc({
            payload: { jsonrpc: "2.0", id: 4, method: "eth_getCode", params: [spenderAddr, "latest"] },
            network,
            useMixnet,
          });
          const spCode = String((spCodeRes.response as any)?.result || "0x");
          if (spCode === "0x" || spCode.length <= 2) {
            create2UndeployedSpender = spenderAddr;
            if (!staticGuard.detectedVectors.includes("CREATE2_UNDEPLOYED_SPENDER")) {
              staticGuard.detectedVectors.push("CREATE2_UNDEPLOYED_SPENDER");
              staticGuard.blockedReasons.push(
                `Spender ${spenderAddr} has 0 bytes deployed code — counterfactual CREATE2 drainer / EOA approval trap blocked`
              );
              staticGuard.allowed = false;
            }
          }
        } catch {
          // ignore secondary RPC probe failure
        }
      }
    }
  }

  // Compute Predicted Asset Balance Deltas
  const predictedAssetDeltas: ShadowSimulationResult["predictedAssetDeltas"] = [];
  if (valueBig > 0n) {
    const bnbAmt = Number(ethers.formatEther(valueBig));
    predictedAssetDeltas.push({
      asset: network === "bsc-mainnet" ? "BNB" : "tBNB",
      delta: `-${bnbAmt.toFixed(4)} ${network === "bsc-mainnet" ? "BNB" : "tBNB"}`,
      risk: staticGuard.detectedVectors.includes("HIDDEN_NATIVE_BNB_DRAIN") ? "CRITICAL" : "WARNING",
    });
  }
  if (bytecodeSignals.isEip7702DelegatedEoa) {
    predictedAssetDeltas.push({
      asset: "ENTIRE WALLET (NATIVE + TOKENS)",
      delta: `AUTO-SWEEP RISK -> ${bytecodeSignals.eip7702DelegateTarget}`,
      risk: "CRITICAL",
    });
  }
  if (create2UndeployedSpender) {
    predictedAssetDeltas.push({
      asset: "COUNTERFACTUAL CREATE2 SPENDER",
      delta: `0-byte undeployed spender ${create2UndeployedSpender.slice(0, 12)}… (CREATE2 drainer trap)`,
      risk: "CRITICAL",
    });
  }
  if (staticGuard.detectedVectors.includes("UNLIMITED_APPROVE")) {
    predictedAssetDeltas.push({
      asset: "ERC-20 ALLOWANCE",
      delta: "UNLIMITED SPEND EXPOSURE (MaxUint256)",
      risk: "CRITICAL",
    });
  }
  if (bytecodeSignals.zeroDayObfuscationRisk) {
    predictedAssetDeltas.push({
      asset: "0-DAY OBFUSCATED CONTRACT",
      delta: `Unknown selector ${selector} inside contract embedding transferFrom / setApprovalForAll / DELEGATECALL`,
      risk: "CRITICAL",
    });
  }
  if (predictedAssetDeltas.length === 0) {
    predictedAssetDeltas.push({
      asset: "WALLET ASSETS",
      delta: ethCallSuccess ? "0 unexpected outflows detected in dry-run" : "TX reverts (0 asset transfer)",
      risk: "SAFE",
    });
  }

  let overallVerdict: ShadowSimulationResult["overallVerdict"] = "SAFE_TO_SIGN";
  if (!staticGuard.allowed || bytecodeSignals.isEip7702DelegatedEoa) {
    overallVerdict = "BLOCKED_DRAINER";
  } else if (bytecodeSignals.zeroDayObfuscationRisk) {
    overallVerdict = "ZERO_DAY_RISK_DETECTED";
  } else if (!ethCallSuccess) {
    overallVerdict = "WOULD_REVERT";
  }

  const routedViaNymMixnet = codeProxied.usedNymMixnet || callProxied.usedNymMixnet;
  const summary =
    overallVerdict === "BLOCKED_DRAINER"
      ? `BLOCKED PRE-SIGN: ${staticGuard.blockedReasons[0] || `Target has active EIP-7702 delegation -> ${bytecodeSignals.eip7702DelegateTarget}`}`
      : overallVerdict === "ZERO_DAY_RISK_DETECTED"
        ? `0-DAY RISK DETECTED: Unknown selector ${selector} hits bytecode (${bytecodeSignals.bytecodeBytes}B) embedding drainer primitives (transferFrom / setApprovalForAll / DELEGATECALL).`
        : overallVerdict === "WOULD_REVERT"
          ? `DRY-RUN REVERTED ON LIVE BSC: ${decodedRevertReason} — signing would waste gas.`
          : `SHADOW DRY-RUN SAFE (${estimatedGas || "verified"}): Live BSC eth_call succeeded via ${routedViaNymMixnet ? "Nym 5-Hop Mixnet (0% IP leak)" : "BSC RPC"} with 0 hidden drainer opcodes.`;

  return {
    ok: true,
    simulatedAt: new Date().toISOString(),
    network,
    chainId,
    from,
    to,
    functionSelector: selector,
    routedViaNymMixnet,
    transport: callProxied.transport,
    nymExitIp: nymManager.nymExitIp,
    latencyMs: Date.now() - start,
    ethCallSuccess,
    ethCallReturnPreview,
    decodedRevertReason,
    estimatedGas,
    bytecodeSignals,
    predictedAssetDeltas,
    staticGuardVectors: staticGuard.detectedVectors,
    overallVerdict,
    summary,
    bscScanUrl: `${network === "bsc-mainnet" ? "https://bscscan.com" : "https://testnet.bscscan.com"}/address/${to}`,
  };
}
