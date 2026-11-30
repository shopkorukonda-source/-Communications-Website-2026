(() => {
  "use strict";
  let lastSignature = "", lastSentAt = 0, timer;
  const visible = el => !!el && !!el.getClientRects().length &&
    getComputedStyle(el).visibility !== "hidden" && getComputedStyle(el).display !== "none";

  function parseAmounts(text) {
    const cleaned = String(text || "").replace(/\s+/g, " ").trim();
    const matches = [];
    const re = /(?:₹\s*)?([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/g;
    let m;
    while ((m = re.exec(cleaned)) !== null) {
      const value = Number(m[1].replace(/,/g, ""));
      if (Number.isFinite(value) && value >= 0 && value <= 100000000) matches.push(value);
    }
    return matches;
  }

  function normalizedText(el) {
    return (el?.innerText || el?.textContent || "").replace(/\s+/g, " ").trim();
  }

  function findBalance() {
    // Find the exact visible BALANCE caption first; do not scan the whole dashboard.
    const labels = Array.from(document.querySelectorAll("body *"))
      .filter(el => visible(el) && el.children.length <= 2)
      .filter(el => /^balance$/i.test(normalizedText(el)));

    const candidates = [];
    for (const label of labels) {
      let node = label;
      for (let depth = 0; depth < 5 && node; depth++, node = node.parentElement) {
        if (!visible(node)) continue;
        const text = normalizedText(node);
        if (!text || text.length > 180 || !/\bbalance\b/i.test(text)) continue;

        // Exclude other dashboard tiles and numbers such as Allocated / Recovery / TDS.
        if (/\b(allocated|recovery|tentative|tds|operators)\b/i.test(text)) continue;

        const amounts = parseAmounts(text);
        if (amounts.length) {
          const amount = amounts[0];
          candidates.push({ amount, textLength: text.length, depth, node });
        }
      }
    }
    candidates.sort((a,b) => a.textLength - b.textLength || a.depth - b.depth);
    const best = candidates[0];
    if (!best) return null;

    return {
      amount: best.amount,
      label: "CSC Wallet Balance",
      page_path: location.pathname,
      source_domain: location.hostname,
      observed_at: new Date().toISOString(),
      capture_method: "visible_balance_tile",
      confidence: "candidate"
    };
  }

  function publish() {
    if (location.hostname !== "digitalseva.csc.gov.in" || !location.pathname.startsWith("/wallet/")) return;
    const snapshot = findBalance();
    if (!snapshot) return;
    const signature = snapshot.amount + "|" + snapshot.page_path;
    const now = Date.now();
    if (signature === lastSignature && now - lastSentAt < 60000) return;
    lastSignature = signature;
    lastSentAt = now;
    chrome.runtime.sendMessage({ type: "SLV_CSC_WALLET_SNAPSHOT", snapshot }, () => void chrome.runtime.lastError);
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(publish, 1200);
  }

  const observer = new MutationObserver(schedule);
  if (document.body) observer.observe(document.body, { childList: true, subtree: true, characterData: true });
  window.addEventListener("load", schedule, { once: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) schedule(); });
  schedule();
})();