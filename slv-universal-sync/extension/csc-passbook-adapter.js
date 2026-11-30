(() => {
  "use strict";
  const DOMAIN = "digitalseva.csc.gov.in";
  const clean = value => String(value || "").replace(/\\s+/g, " ").trim();
  const visible = el => !!(el && el.getClientRects && el.getClientRects().length &&
    getComputedStyle(el).visibility !== "hidden" && getComputedStyle(el).display !== "none");
  const refPattern = /\\b(?:TXN|REF|UTR|RRN)?[- ]?[A-Z0-9]{8,}\\b/i;
  const amountPattern = /(?:₹|Rs\\.?\\s*)?([0-9]{1,3}(?:,[0-9]{3})*(?:\\.[0-9]{1,2})?)/;
  const sent = new Set();
  function rowCandidates() {
    const nodes = Array.from(document.querySelectorAll("tr,[role=row],li,.list-group-item,.card,.panel,div"));
    return nodes.filter(el => {
      if (!visible(el)) return false;
      const t = clean(el.innerText || el.textContent);
      return t.length >= 12 && t.length <= 500 && amountPattern.test(t) &&
        (refPattern.test(t) || /\\b(?:credit|debit|success|refund|recharge)\\b/i.test(t));
    }).filter(el => !Array.from(el.children || []).some(child =>
      clean(child.innerText || child.textContent).length >= 12 &&
      clean(child.innerText || child.textContent).length < clean(el.innerText || el.textContent).length));
  }
  function parseRow(el) {
    const text = clean(el.innerText || el.textContent);
    const amt = text.match(amountPattern);
    if (!amt) return null;
    const amount = Number(amt[1].replace(/,/g, ""));
    if (!Number.isFinite(amount) || amount <= 0) return null;
    const ref = (text.match(refPattern) || [])[0] || null;
    const isRefundPage = location.pathname === "/passbook/refunds" || location.pathname.startsWith("/passbook/refunds/");
    const isLedgerPage = location.pathname === "/passbook/ledger" || location.pathname.startsWith("/passbook/ledger/");
    const isCredit = /(?:^|\\s)\\+\\s*(?:₹|Rs)?|\\bcredit\\b/i.test(text) ||
      !!el.querySelector('[class*="success"],[class*="credit"],[class*="green"]');
    if (isRefundPage) return {kind:"refund", reference:ref};
    if (!isLedgerPage || !isCredit) return null;
    return {kind:"credit", amount, reference:ref, text:text.slice(0,220)};
  }
  function scan() {
    if (location.hostname !== DOMAIN) return;
    const rows = rowCandidates().map(parseRow).filter(Boolean);
    const refunds = rows.filter(x => x.kind === "refund" && x.reference).map(x => x.reference);
    if (location.pathname.startsWith("/passbook/refunds")) {
      if (refunds.length) chrome.runtime.sendMessage({type:"SLV_CSC_REFUND_REFERENCES",references:refunds},()=>void chrome.runtime.lastError);
      return;
    }
    if (!location.pathname.startsWith("/passbook/ledger")) return;
    const key = "slv_csc_refund_references";
    chrome.storage.local.get(key).then(data => {
      const knownRefunds = new Set(Array.isArray(data[key]) ? data[key] : []);
      for (const item of rows.filter(x => x.kind === "credit")) {
        const excluded = item.reference && knownRefunds.has(item.reference);
        const fingerprint = [item.reference || "",item.amount,location.pathname].join("|");
        if (sent.has(fingerprint)) continue;
        sent.add(fingerprint);
        const hash = fingerprint.split("").reduce((h,c)=>Math.imul(h ^ c.charCodeAt(0),16777619)>>>0,2166136261).toString(16);
        chrome.runtime.sendMessage({type:"SLV_CAPTURE_CANDIDATE",event:{
          source:"csc_wallet_ledger_credit",
          source_domain:DOMAIN,
          page_path:location.pathname,
          amount:item.amount,
          currency:"INR",
          external_reference:item.reference,
          detected_status:excluded?"refund_excluded":"credit_recharge_candidate",
          review_status:excluded?"excluded_refund":"awaiting_review",
          exclusion_reason:excluded?"Reference also appears on CSC Refunds page":null,
          detected_at:new Date().toISOString(),
          event_fingerprint:"csc-ledger-"+hash
        }},()=>void chrome.runtime.lastError);
      }
    }).catch(()=>{});
  }
  let timer;
  const schedule=()=>{clearTimeout(timer);timer=setTimeout(scan,1000);};
  if(document.body)new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,characterData:true});
  window.addEventListener("load",schedule,{once:true});
  schedule();
  setInterval(schedule,10000);
})();