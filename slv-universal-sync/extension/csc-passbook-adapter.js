(() => {
  "use strict";
  const DOMAIN = "digitalseva.csc.gov.in";
  const clean = value => String(value || "").replace(/\s+/g, " ").trim();
  const visible = el => !!(el && el.getClientRects && el.getClientRects().length &&
    getComputedStyle(el).visibility !== "hidden" && getComputedStyle(el).display !== "none");
  const amountAfterCurrency = /₹\s*([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*(?:Cr|Dr)?\b/i;
  const amountBeforeCr = /([0-9][0-9,]*(?:\.[0-9]{1,2})?)\s*Cr\b/i;
  const idPattern = /\b[0-9]{12,24}\b/;
  const sent = new Set();

  function candidates() {
    const nodes = Array.from(document.querySelectorAll("tr,[role=row],li,.list-group-item,.card,.panel,div"));
    return nodes.filter(el => {
      if (!visible(el)) return false;
      const t = clean(el.innerText || el.textContent);
      return t.length >= 15 && t.length <= 500 &&
        (/\bTOPUP\b/i.test(t) || /\bREFUND\b/i.test(t) || /\bCr\b/.test(t));
    }).filter(el => !Array.from(el.children || []).some(child => {
      const ct = clean(child.innerText || child.textContent);
      return ct.length >= 15 && ct.length < clean(el.innerText || el.textContent).length &&
        (/\bTOPUP\b/i.test(ct) || /\bREFUND\b/i.test(ct) || /\bCr\b/.test(ct));
    }));
  }

  function parseAmount(text) {
    const match = text.match(amountAfterCurrency) || text.match(amountBeforeCr);
    if (!match) return null;
    const value = Number(match[1].replace(/,/g, ""));
    return Number.isFinite(value) && value > 0 && value <= 10000000 ? value : null;
  }

  function parseEntry(el, page) {
    const text = clean(el.innerText || el.textContent);
    const amount = parseAmount(text);
    if (!amount) return null;
    const reference = (text.match(idPattern) || [])[0] || null;
    const isRefundPage = page.startsWith("/passbook/refunds");
    const isLedgerPage = page.startsWith("/passbook/ledger");
    const isTopup = /\bTOPUP\b/i.test(text);
    const isRefund = isRefundPage || /\bREFUND\b/i.test(text);
    const isCredit = /\bCr\b/.test(text) || !!el.querySelector('[class*="success"],[class*="credit"],[class*="green"]');
    if (isRefund) return {kind:"refund", amount, reference};
    if (!isLedgerPage || !isCredit || !isTopup) return null;
    return {kind:"topup", amount, reference};
  }

  async function scan() {
    if (location.hostname !== DOMAIN) return;
    const page = location.pathname;
    if (!page.startsWith("/passbook/ledger") && !page.startsWith("/passbook/refunds")) return;
    const entries = candidates().map(el => parseEntry(el, page)).filter(Boolean);
    if (page.startsWith("/passbook/refunds")) {
      const refs = entries.filter(x => x.reference).map(x => x.reference);
      if (refs.length) chrome.runtime.sendMessage({type:"SLV_CSC_REFUND_REFERENCES",references:refs},()=>void chrome.runtime.lastError);
      return;
    }
    const storageKey = "slv_csc_refund_references";
    const stored = await chrome.storage.local.get(storageKey);
    const refundRefs = new Set(Array.isArray(stored[storageKey]) ? stored[storageKey] : []);
    for (const entry of entries.filter(x => x.kind === "topup")) {
      const excluded = !!(entry.reference && refundRefs.has(entry.reference));
      const identity = [entry.reference || "no-ref", entry.amount, "TOPUP"].join("|");
      if (sent.has(identity)) continue;
      sent.add(identity);
      let hash = 2166136261;
      for (const ch of identity) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619);
      chrome.runtime.sendMessage({type:"SLV_CAPTURE_CANDIDATE",event:{
        source:"csc_wallet_ledger_topup",
        source_domain:DOMAIN,
        page_path:page,
        amount:entry.amount,
        currency:"INR",
        external_reference:entry.reference,
        detected_status:excluded ? "refund_excluded" : "topup_candidate",
        review_status:excluded ? "excluded_refund" : "awaiting_review",
        exclusion_reason:excluded ? "Reference also appears on CSC Refunds page" : null,
        detected_at:new Date().toISOString(),
        event_fingerprint:"csc-topup-"+(hash>>>0).toString(16)
      }},()=>void chrome.runtime.lastError);
    }
  }

  let timer;
  const schedule = () => { clearTimeout(timer); timer = setTimeout(() => scan().catch(()=>{}), 900); };
  if (document.body) new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,characterData:true});
  window.addEventListener("load",schedule,{once:true});
  schedule();
  setInterval(schedule,10000);
})();