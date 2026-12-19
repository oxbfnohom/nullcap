/**
 * NullCap Anti-Drain Firewall — MAIN-World EVM Provider Interceptor
 * Wraps window.ethereum AND EIP-6963 announced wallets (MetaMask, Rabby, OKX, Trust)
 * to inspect sensitive signing/tx calls BEFORE the wallet confirmation popup opens.
 */

(function () {
  const GUARDED_METHODS = new Set([
    "eth_sendTransaction",
    "eth_sign",
    "personal_sign",
    "eth_signTypedData",
    "eth_signTypedData_v3",
    "eth_signTypedData_v4",
    "wallet_sendCalls",
  ]);

  const pending = new Map();
  let seq = 0;

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data || event.data.type !== "NULLCAP_EXT_RES") return;
    const { requestId, verdict } = event.data;
    const resolver = pending.get(requestId);
    if (resolver) {
      pending.delete(requestId);
      resolver(verdict);
    }
  });

  function checkWithNullCap(payload) {
    return new Promise((resolve) => {
      const requestId = `nc-${Date.now()}-${++seq}`;
      const timer = setTimeout(() => {
        pending.delete(requestId);
        resolve({ allowed: true, summary: "Timeout fallback" });
      }, 4500);
      pending.set(requestId, (verdict) => {
        clearTimeout(timer);
        resolve(verdict || { allowed: true });
      });
      window.postMessage({ type: "NULLCAP_EXT_REQ", requestId, payload }, "*");
    });
  }

  function extractPayload(args, chainIdHex) {
    const method = String(args?.method || "");
    const params = Array.isArray(args?.params) ? args.params : [];
    const chainId = chainIdHex ? parseInt(chainIdHex, 16) : 56;
    const base = {
      origin: window.location.origin,
      rpcMethod: method,
      chainId,
    };

    if (method === "eth_sendTransaction" && params[0] && typeof params[0] === "object") {
      const tx = params[0];
      return {
        ...base,
        targetAddress: tx.to || "",
        calldata: tx.data || "0x",
        valueWei: tx.value ? BigInt(tx.value).toString() : "0",
        txType: tx.type !== undefined ? Number(tx.type) : tx.authorizationList ? 4 : 2,
        authorizationList: tx.authorizationList,
      };
    }

    if (method.startsWith("eth_signTypedData") && params.length >= 2) {
      let parsed = params[1];
      if (typeof parsed === "string") {
        try {
          parsed = JSON.parse(parsed);
        } catch {
          parsed = null;
        }
      }
      const spender =
        parsed?.message?.spender ||
        parsed?.message?.details?.spender ||
        parsed?.domain?.verifyingContract ||
        "";
      return {
        ...base,
        targetAddress: spender,
        typedData: parsed,
      };
    }

    if (method === "personal_sign") {
      return {
        ...base,
        targetAddress: typeof params[1] === "string" && params[1].startsWith("0x") ? params[1] : "",
        rawMessage: typeof params[0] === "string" ? params[0] : "",
      };
    }

    return {
      ...base,
      targetAddress: typeof params[0] === "string" && params[0].startsWith("0x") ? params[0] : "",
    };
  }

  function wrapProvider(provider) {
    if (!provider || typeof provider.request !== "function" || provider.__nullcapWrapped) {
      return provider;
    }
    const origRequest = provider.request.bind(provider);
    provider.request = async function (args) {
      const method = args?.method;
      if (method && GUARDED_METHODS.has(method)) {
        const payload = extractPayload(args, provider.chainId);
        const verdict = await checkWithNullCap(payload);
        if (verdict && verdict.allowed === false) {
          const err = new Error(
            `Blocked by NullCap Anti-Drain Firewall (${(verdict.detectedVectors || []).join(", ")}): ${verdict.summary || verdict.decodedAction}`
          );
          err.code = 4001;
          throw err;
        }
      }
      return origRequest(args);
    };
    try {
      Object.defineProperty(provider, "__nullcapWrapped", { value: true, enumerable: false });
    } catch {
      provider.__nullcapWrapped = true;
    }
    return provider;
  }

  // Wrap existing window.ethereum
  if (window.ethereum) wrapProvider(window.ethereum);

  // Intercept EIP-6963 multi-wallet announcements (MetaMask, Rabby, OKX, Trust)
  window.addEventListener("eip6963:announceProvider", (ev) => {
    if (ev?.detail?.provider) wrapProvider(ev.detail.provider);
  });

  // Poll briefly for late-injected window.ethereum
  let checks = 0;
  const iv = setInterval(() => {
    if (window.ethereum) wrapProvider(window.ethereum);
    if (++checks >= 20) clearInterval(iv);
  }, 250);
})();
