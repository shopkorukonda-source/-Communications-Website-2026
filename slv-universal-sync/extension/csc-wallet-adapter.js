(() => {
  "use strict";
  let lastSignature = "", lastSentAt = 0, timer;
  const visible = el => {
    if (!el || !el.getClientRects || !el.getClientRects().length) return false;
    const style = getComputedStyle(el);
    return style.visibility !== "hidden" && style.display !== "none" &&
      Number(style.opacity || 1) > 0;
  };
  const clean = value => String(value || "").replace(/\s+/g, " ").trim();
  function parseAmounts(text) {
    const matches = [];
    const re = /(?:₹|Rs\.?\s*)?\s*([0-9]{1,3}(?:,[0-9]{3})+(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/gi;
    let match;
    while ((match = re.exec(clean(text))) !== null) {
      const value = Number(match[1].replace(/,/g, ""));
      if (Number.isFinite(value) && value >= 0 && value <= 100000000) matches.push(value);
    }
    return matches;
  }
  function textOf(el) {
    return clean(el?.innerText || el?.textContent || "");
  }
  function findBalance() {
    // CSC Summary renders the amount and the BALANCE caption as separate
    // elements inside one coloured tile. Search the caption, then inspect
    // its nearest compact card and sibling content.
    const all = Array.from(document.querySelectorAll("body *")).filter(visible);
    const labels = all.filter(el => {
      const t = textOf(el);
      return /^(?:wallet\s*)?balance$/i.test(t) ||
        (/\bbalance\b/i.test(t) && t.length <= 35 && el.children.length <= 1);
    });
    const candidates = [];
    for (const label of labels) {
      let node = label;
      for (let depth = 0; depth < 7 && node; depth++, node = node.parentElement) {
        if (!visible(node)) continue;
        const ownText = textOf(node);
        if (!ownText || ownText.length > 260 || !/\bbalance\b/i.test(ownText)) continue;
        if (/\b(allocated|recovery|tentative|tds|operators)\b/i.test(ownText)) continue;
        const nearby = [node, ...Array.from(node.children || []), node.previousElementSibling, node.nextElementSibling].filter(Boolean);
        const amounts = nearby.flatMap(part => parseAmounts(textOf(part)));
        if (!amounts.length) continue;
        // Prefer the smallest container that contains the balance caption
        // and the amount; larger dashboard rows may contain other tile values.
        candidates.push({ amount: amounts[0], textLength: ownText.length, depth });
      }
    }
    candidates.sort((a, b) => a.textLength - b.textLength || a.depth - b.depth);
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
    if (location.hostname !== "digitalseva.csc.gov.in" ||
        !location.pathname.startsWith("/wallet/")) return;
    const snapshot = findBalance();
    if (!snapshot) return;
    const signature = snapshot.amount + "|" + snapshot.page_path;
    const now = Date.now();
    if (signature === lastSignature && now - lastSentAt < 60000) return;
    lastSignature = signature;
    lastSentAt = now;
    chrome.runtime.sendMessage({ type: "SLV_CSC_WALLET_SNAPSHOT", snapshot },
      () => void chrome.runtime.lastError);
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(publish, 1200);
  }
  const observer = new MutationObserver(schedule);
  if (document.body) observer.observe(document.body,
    { childList: true, subtree: true, characterData: true, attributes: true });
  window.addEventListener("load", schedule, { once: true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) schedule(); });
  schedule();
  // Re-check periodically because the CSC dashboard may update the tile
  // without replacing the observed DOM node.
  setInterval(schedule, 15000);
})();