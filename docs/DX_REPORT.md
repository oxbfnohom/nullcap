# NullCap — Developer Experience (DX) Feedback Report

Real integration findings observed while building **NullCap** on **BNB Smart Chain Testnet (`chainId: 97`)**, **Zama FHEVM**, **Nym Mixnet**, and **x402 v2 / B402**.

---

## 1. Zama FHEVM on BNB Smart Chain Testnet (`chainId: 97`)

### Finding 1.1 — Split Between `0.14.9` BSC Configs and `@fhevm/hardhat-plugin@0.4.2` Validation
- **Observed Behavior:** `@fhevm/solidity@0.14.9` (`next` tag) ships `ZamaBscConfig` and BSC Testnet (`97`) / BSC Mainnet (`56`) coprocessor addresses inside `ZamaConfig.sol`. However, the stable `@fhevm/hardhat-plugin@0.4.2` checks a strict expected hash of `node_modules/@fhevm/solidity/config/ZamaConfig.sol` and throws `Error in plugin @fhevm/hardhat-plugin: Unexpected ZamaConfig.sol file` unless `@fhevm/solidity@0.11.1` (and `@zama-fhe/relayer-sdk@0.4.1`) are installed.
- **Root Cause:** The Hardhat mock plugin pins the exact `ZamaConfig.sol` artifact from `0.11.1`, while BSC addresses arrived in `0.14.9`.
- **Workaround Implemented:** Keep `@fhevm/solidity@0.11.1` + `@zama-fhe/relayer-sdk@0.4.1` for Hardhat FHEVM test compatibility, and isolate BSC chain routing in a standalone `contracts/contracts/ZamaBscConfig.sol` that calls `FHE.setCoprocessor(...)` with Zama's verified BSC Testnet (`97`) / Mainnet (`56`) coprocessor addresses while delegating `31337` to `ZamaConfig.getEthereumCoprocessorConfig()`.
- **Recommendation for Zama / BNB Chain:** Publish a stable `@fhevm/hardhat-plugin` release aligned with `@fhevm/solidity@0.14.9+` and document the BSC Testnet (`97`) preset directly in the main Hardhat starter template.

### Finding 1.2 — Solidity `Stack too deep` on Multi-Predicate FHE Firewalls
- **Observed Behavior:** Combining `FHE.le`, `FHE.sub`, `FHE.and`, `FHE.select`, and role-scoped `FHE.allow` calls inside a single internal settlement function triggers `CompilerError: Stack too deep` under default `solc` settings.
- **Resolution:** Enabling `viaIR: true` with `optimizer: { enabled: true, runs: 200 }` and `evmVersion: "cancun"` in `contracts/hardhat.config.ts` resolves stack pressure cleanly.

---

## 2. Nym Mixnet (`@nymproject/mix-fetch` smolmix WASM) + BSC RPC

### Finding 2.1 — Exit IPR Firewalls Block Port `:8545` on Default BSC Testnet RPCs
- **Observed Behavior:** Routing JSON-RPC `eth_blockNumber` to `https://data-seed-prebsc-1-s1.bnbchain.org:8545` through live Nym Exit IPRs frequently stalls at the TCP connect stage because many Exit IPR operators restrict outbound ports outside `80`/`443`.
- **Resolution:** Switching the default BSC Testnet RPC to `https://bsc-testnet-rpc.publicnode.com` (standard HTTPS port `443`) allows reliable `ethers.JsonRpcProvider` calls over Nym's `mixGetUrl` transport.
- **Recommendation:** BNB Chain docs and starter kits targeting privacy-preserving RPCs (Nym/Tor) should prominently list port-`443` BSC Testnet RPC endpoints alongside `:8545` seeds.

### Finding 2.2 — `smolmix` WASM Eliminates Native Binary Friction on Windows, Needs Non-Blocking Warmup
- **Observed Behavior:** Running `nym-socks5-client` natively on Windows requires building from Rust or managing separate sidecar binaries, whereas `@nymproject/mix-fetch` (`@nymproject/mix-tunnel@0.3.7`) runs `smolmix_wasm_bg.wasm` directly in Node 22+. Initial topology discovery + gateway registration + IPR handshake takes ~45–60s; pinning a single `preferredIpr` can fail if that IPR mismatches the connected gateway, while omitting `preferredIpr` lets `smolmix` auto-discover 600+ IPRs reliably.
- **Resolution:** Boot `setupMixTunnel()` asynchronously on server startup without blocking Express port binding, expose live tunnel state at `/gateway/nym-status`, and fall back gracefully during the initial warmup window.

---

## 3. BSC Testnet Onboarding Friction

### Finding 3.1 — Mainnet Balance Gate on Official BNB Testnet Faucet
- **Observed Behavior:** The official BNB Chain testnet faucet requires `0.002 BNB` on BSC Mainnet, blocking brand-new hackathon wallets from deploying FHEVM contracts.
- **Recommendation:** Highlight zero-mainnet-balance alternatives (HackQuest Faucet, Thirdweb BSC Testnet Faucet) and provide a zero-wallet `/judge` verification mode so judges can test the complete x402 + FHEVM + Nym flow immediately.

---

## 4. Official AnomaPay SDK (`@anomaorg/anoma-app-sdk@2.0.1`) in Node.js

### Finding 4.1 — `@anomaorg/arm-bindings` WASM Init Uses Browser `fetch(file://...)`
- **Observed Behavior:** Calling `TransferLogic.init(...)` inside Node.js 22/24 invokes `initArmBindings()` → `__wbg_init({ module_or_path: new URL("../../generated/web/wasm-bindgen/index_bg.wasm", import.meta.url) })`. Because Node.js's built-in `undici` `fetch()` does not implement `file://` URLs, server-side / AI-agent / MCP backends hit `TypeError: fetch failed (not implemented... yet...)`.
- **Workaround Implemented:** In `server/src/anomaPayBridge.ts`, temporarily bridge `file://*.wasm` reads via `fs.readFileSync(fileURLToPath(...))` during one-time `TransferLogic.init()` (restoring `globalThis.fetch` in `finally`), enabling full server-side Rust-WASM ARM `Resource` commitment & `NullifierKey` derivation in <5ms.
- **Recommendation for AnomaPay:** Support passing raw `Uint8Array` `wasmBytes` directly into `initArmBindings(wasmBytes)` or auto-detect Node.js via `fs.readFileSync` inside `@anomaorg/arm-bindings` so backend/MCP integrations work out of the box.
