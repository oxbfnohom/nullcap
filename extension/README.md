# NullCap Anti-Drain Firewall — Chrome / Brave / Edge Extension (Manifest V3)

Protects human MetaMask / Rabby / OKX / Trust Wallet users in real time on **every Web3 website** by intercepting `window.ethereum.request` & EIP-6963 wallets **before the confirmation popup opens**.

## 3-Step Local Install (Load Unpacked)
1. Open `chrome://extensions` (or `brave://extensions` / `edge://extensions`).
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and select this `extension/` folder.

## What It Blocks Pre-Sign (Zero False Positives)
- EIP-7702 `Type-4` / `chainId=0` / `0xef0100` wallet sweepers
- Blind `eth_sign` phishing signatures
- Unlimited ERC-20 `approve` / `increaseAllowance` to unverified spenders
- NFT `setApprovalForAll(operator, true)` collection drains
- Gasless Permit2 unlimited approvals & Seaport `\$0` steals
- Legitimate PancakeSwap V3 swaps and revokes pass straight through!

*(Works online against NullCap's live 10-Vector Guard API at `http://localhost:4020` or your deployed backend URL, AND includes a built-in deterministic offline fallback so protection never turns off.)*
