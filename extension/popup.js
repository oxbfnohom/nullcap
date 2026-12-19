async function loadPopup() {
  const data = await chrome.storage.local.get([
    "enabled",
    "apiBase",
    "blockedCount",
    "allowedCount",
    "recentEvents",
  ]);
  const enabled = data.enabled !== false;
  const toggleBtn = document.getElementById("toggleBtn");
  toggleBtn.textContent = enabled ? "GUARD ON" : "PAUSED";
  toggleBtn.classList.toggle("off", !enabled);

  document.getElementById("blockedCount").textContent = String(data.blockedCount || 0);
  document.getElementById("allowedCount").textContent = String(data.allowedCount || 0);
  document.getElementById("apiBaseInput").value = data.apiBase || "http://localhost:4020";

  const list = document.getElementById("eventsList");
  const events = Array.isArray(data.recentEvents) ? data.recentEvents : [];
  if (events.length === 0) {
    list.textContent = "Listening on window.ethereum & EIP-6963 wallets…";
  } else {
    list.innerHTML = events
      .map(
        (e) => `
      <div class="ev-row">
        <strong>${e.allowed ? "✅ SAFE" : "🛑 BLOCKED"}</strong> · ${e.method}<br/>
        <span>${e.decodedAction}</span>
      </div>`
      )
      .join("");
  }
}

document.getElementById("toggleBtn").addEventListener("click", async () => {
  const cur = await chrome.storage.local.get(["enabled"]);
  await chrome.storage.local.set({ enabled: cur.enabled === false });
  await loadPopup();
});

document.getElementById("saveApiBtn").addEventListener("click", async () => {
  const val = document.getElementById("apiBaseInput").value.trim() || "http://localhost:4020";
  await chrome.storage.local.set({ apiBase: val });
  document.getElementById("saveApiBtn").textContent = "Saved ✓";
  setTimeout(() => (document.getElementById("saveApiBtn").textContent = "Save URL"), 1200);
});

loadPopup();
