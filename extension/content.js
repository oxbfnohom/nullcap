/**
 * NullCap Anti-Drain Firewall — ISOLATED Content Script Bridge
 * Relays intercepted EVM provider calls from MAIN-world inject.js to background.js
 * and displays an immediate Neo-Brutalist Block Overlay when a drainer is stopped!
 */

(function () {
  function showBlockToast(verdict, target) {
    try {
      const existing = document.getElementById("nullcap-firewall-toast");
      if (existing) existing.remove();

      const el = document.createElement("div");
      el.id = "nullcap-firewall-toast";
      el.style.cssText = [
        "position:fixed",
        "top:16px",
        "right:16px",
        "z-index:2147483647",
        "max-width:390px",
        "background:#ff7ba9",
        "color:#111111",
        "border:3px solid #111111",
        "border-radius:14px",
        "box-shadow:6px 6px 0 #111111",
        "padding:14px 16px",
        "font-family:system-ui,-apple-system,sans-serif",
        "font-size:13px",
        "line-height:1.4",
      ].join(";");

      const vectors = (verdict.detectedVectors || []).join(", ") || "SUSPICIOUS_SIGN";
      const safeTarget = target ? `${target.slice(0, 10)}…${target.slice(-4)}` : "Unknown";
      el.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
          <strong style="font-size:14px;letter-spacing:0.03em;">🛑 NULLCAP BLOCKED WALLET DRAINER</strong>
          <button id="nullcap-toast-close" style="background:#fff4d6;border:2px solid #111;border-radius:999px;padding:2px 8px;font-weight:800;cursor:pointer;">✕</button>
        </div>
        <div style="font-weight:700;margin-bottom:4px;">${verdict.decodedAction || "Malicious Signature Blocked"}</div>
        <div style="font-family:monospace;font-size:11px;background:#fff4d6;border:2px solid #111;border-radius:8px;padding:6px 8px;margin-bottom:8px;word-break:break-all;">
          Vectors: <strong>${vectors}</strong><br/>
          Target: ${safeTarget} · <strong>$0 LOST (Stopped Before MetaMask)</strong>
        </div>
        ${
          verdict.bscScanUrl
            ? `<a href="${verdict.bscScanUrl}" target="_blank" rel="noreferrer" style="color:#111;font-weight:800;text-decoration:underline;">Inspect Target on BscScan ↗</a>`
            : ""
        }
      `;
      (document.body || document.documentElement).appendChild(el);
      const closeBtn = document.getElementById("nullcap-toast-close");
      if (closeBtn) closeBtn.addEventListener("click", () => el.remove());
      setTimeout(() => {
        if (el.isConnected) el.remove();
      }, 12000);
    } catch {
      // ignore DOM edge cases
    }
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || !event.data || event.data.type !== "NULLCAP_EXT_REQ") return;
    const { requestId, payload } = event.data;
    chrome.runtime.sendMessage({ type: "NULLCAP_GUARD_EVAL", payload }, (res) => {
      const verdict = res?.verdict || { allowed: true };
      if (!verdict.allowed) {
        showBlockToast(verdict, payload?.targetAddress);
      }
      window.postMessage(
        {
          type: "NULLCAP_EXT_RES",
          requestId,
          verdict,
        },
        "*"
      );
    });
  });
})();
