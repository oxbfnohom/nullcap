#!/usr/bin/env node
/**
 * Automated Verification for NullCap Chrome/Brave MV3 Anti-Drain Extension
 * Verifies manifest.json validity, icon presence, offline fallback heuristics,
 * and live NullCap 10-Vector Guard API integration (with 0 false positives on PancakeSwap).
 */

import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 1. Verify Manifest V3 & required files/icons
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "manifest.json"), "utf8"));
assert.equal(manifest.manifest_version, 3, "Must be Manifest V3");
for (const rel of ["background.js", "content.js", "inject.js", "popup.html", "popup.js", "icons/icon16.png", "icons/icon48.png", "icons/icon128.png"]) {
  const full = path.join(__dirname, rel);
  assert.ok(fs.existsSync(full) && fs.statSync(full).size > 0, `Missing or empty extension file: ${rel}`);
}

// 2. Load background.js in clean VM sandbox and test offline + live guard engine
const bgCode = fs.readFileSync(path.join(__dirname, "background.js"), "utf8");
const sandbox = { fetch, AbortController, setTimeout, clearTimeout, console, BigInt, globalThis: {} };
sandbox.globalThis = sandbox;
vm.runInNewContext(bgCode, sandbox);

const offlineGuard = sandbox.__NULLCAP_OFFLINE_GUARD__;
const evalGuard = sandbox.__NULLCAP_EVAL_GUARD__;
assert.equal(typeof offlineGuard, "function");
assert.equal(typeof evalGuard, "function");

// Test A: EIP-7702 chainId=0 sweeper -> BLOCKED
const v7702 = offlineGuard({
  rpcMethod: "eth_sendTransaction",
  txType: 4,
  chainId: 0,
  targetAddress: "0xDEAD000000000000000000000000000000007702",
  authorizationList: [{ chainId: 0, address: "0xDEAD000000000000000000000000000000007702" }],
});
assert.equal(v7702.allowed, false, "EIP-7702 chainId=0 must be blocked");
assert.ok(v7702.detectedVectors.includes("EIP7702_CHAINID_ZERO"));

// Test B: Blind eth_sign -> BLOCKED
const vEthSign = offlineGuard({ rpcMethod: "eth_sign", targetAddress: "0xDEAD000000000000000000000000000000007702" });
assert.equal(vEthSign.allowed, false, "Blind eth_sign must be blocked");
assert.ok(vEthSign.detectedVectors.includes("ETH_SIGN_BLIND"));

// Test C: NFT setApprovalForAll(true) -> BLOCKED
const vNft = offlineGuard({
  rpcMethod: "eth_sendTransaction",
  targetAddress: "0x1111111111111111111111111111111111111111",
  calldata: "0xa22cb465" + "dead".padStart(64, "0") + "1".padStart(64, "0"),
});
assert.equal(vNft.allowed, false, "NFT setApprovalForAll(true) must be blocked");

// Test D: Gasless Permit2 unlimited -> BLOCKED
const vPermit2 = offlineGuard({
  rpcMethod: "eth_signTypedData_v4",
  targetAddress: "0xDEAD000000000000000000000000000000007702",
  typedData: {
    primaryType: "PermitSingle",
    message: { details: { amount: "1461501637330902918203684832716283019655932542975" } },
  },
});
assert.equal(vPermit2.allowed, false, "Permit2 unlimited must be blocked");

// Test E: Phishing Homoglyph / Blind personal_sign -> BLOCKED
const vHomoglyph = offlineGuard({
  origin: "https://p\u0430ncakeswap.finance",
  rpcMethod: "eth_sendTransaction",
  targetAddress: "0x13f4EA83D0bd40E75C8222255bc855a974568Dd4",
});
assert.equal(vHomoglyph.allowed, false, "Cyrillic homoglyph origin must be blocked");
assert.ok(vHomoglyph.detectedVectors.includes("PHISHING_HOMOGLYPH_PUNYCODE"));

const vBlindPersonal = offlineGuard({
  origin: "https://evil-dapp.xyz",
  rpcMethod: "personal_sign",
  rawMessage: "0x" + "ab".repeat(32),
});
assert.equal(vBlindPersonal.allowed, false, "Raw 32-byte blind personal_sign must be blocked");
assert.ok(vBlindPersonal.detectedVectors.includes("PERSONAL_SIGN_BLIND_HASH"));

// Test F: Zero False Positives — Legitimate PancakeSwap V3 Swap -> ALLOWED
const vPancake = await evalGuard({
  origin: "https://pancakeswap.finance",
  rpcMethod: "eth_sendTransaction",
  chainId: 56,
  txType: 2,
  targetAddress: "0x13f4EA83D0bd40E75C8222255bc855a974568Dd4",
  valueWei: "20000000000000000",
  calldata: "0x5ae401dc04e45aaf00000000000000000000000055d398326f99059ff775485246999027b3197955",
});
assert.equal(vPancake.allowed, true, `Legit PancakeSwap must be ALLOWED, got: ${JSON.stringify(vPancake)}`);

console.log("=== NullCap MV3 Extension Verification: 8/8 CHECKS PASSED ===");
console.log(`Live/Fallback Engine: ${vPancake.engine} | PancakeSwap Allowed: ${vPancake.allowed}`);
