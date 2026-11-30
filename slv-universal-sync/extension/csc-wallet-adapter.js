(() => {
  "use strict";
  let lastSignature = "", lastSentAt = 0, timer;
  const visible = el => !!el && !!el.getClientRects().length &&
    getComputedStyle(el).visibility !== "hidden" && getComputedStyle(el).display !== "none";

  function parseAmount(text) {
    const cleaned = String(text || "").replace(/\s+/g, " ").trim();
    const patterns = [
      /(?:₹|INR|Rs\.?)\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)/i,
      /(?:^|\s)([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,2})?)(?=\s|$)/,
      /(?:^|\s)([0-9]+(?:\.[0-9]{1,2})?)(?=\s|$)/
    ];
    for (const pattern of patterns) {
      const m = cleaned.match(pattern);
      if (m?.[1]) {
        const n = Number(m[1].replace(/,/g, ""));
        if (Number.isFinite(n) && n >= 0 && n <= 100000000) return n;
      }
    }
    return null;
  }

  function findBalance() {
    const labels = Array.from(document.querySelectorAll("body *"))
      .filter(el => visible(el) && el.children.length <= 2)
      .filter(el => /\bbalance\b/i.test((el.innerText || el.textContent || "").trim()));
    for (const label of labels) {
      let node = label;
      for (let depth = 0; depth < 6 && node; depth++, node = node.parentElement) {
        const text = (node.innerText || "").replace(/\s+/g, " ").trim();
        if (!text || text.length > 320 || !/\bbalance\b/i.test(text)) continue;
        const amount = parseAmount(text);
        if (amount !== null) return {
          amount, label: "CSC Wallet Balance", page_path: location.pathname,
          source_domain: location.hostname, observed_at: new Date().toISOString(),
          capture_method: "visible_balance_tile", confidence: "candidate"
        };
      }
    }
    return null;
  }

  function publish() {
    const snapshot = findBalance();
    if (!snapshot) return;
    const signature = snapshot.amount + "|" + snapshot.page_path, now = Date.now();
    if (signature === lastSignature && now - lastSentAt < 60000) return;
    lastSignature = signature; lastSentAt = now;
    chrome.runtime.sendMessage({ type: "SLV_CSC_WALLET_SNAPSHOT", snapshot }, () => void chrome.runtime.lastError);
  }
  function schedule() { clearTimeout(timer); timer = setTimeout(publish, 1000); }
  const observer = new MutationObserver(schedule);
  if (document.body) observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener("load", schedule, { once: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) schedule(); });
  schedule();
})();