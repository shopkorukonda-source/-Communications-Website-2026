(() => {
  "use strict";

  const AMOUNT_PATTERNS = [
    /(?:₹|INR|Rs\.?\s?)\s*([0-9,]+(?:\.[0-9]{1,2})?)/i,
    /(?:amount|paid|received|total)\s*[:\-]?\s*(?:₹|INR|Rs\.?\s?)?\s*([0-9,]+(?:\.[0-9]{1,2})?)/i
  ];
  const REF_PATTERNS = [
    /(?:transaction\s*(?:id|ref(?:erence)?|no\.?|number)|utr|rrn|reference\s*(?:id|no\.?))\s*[:#\-]?\s*([A-Z0-9][A-Z0-9\-]{5,})/i
  ];
  const recentlySent = new Map();

  function visibleText() {
    return (document.body?.innerText || "").slice(0, 50000);
  }

  function parseAmount(text) {
    for (const pattern of AMOUNT_PATTERNS) {
      const match = text.match(pattern);
      if (match?.[1]) {
        const amount = Number(match[1].replace(/,/g, ""));
        if (Number.isFinite(amount) && amount > 0 && amount <= 10000000) return amount;
      }
    }
    return null;
  }

  function parseReference(text) {
    for (const pattern of REF_PATTERNS) {
      const match = text.match(pattern);
      if (match?.[1]) return match[1].slice(0, 80);
    }
    return null;
  }

  function detectStatus(text) {
    const normalized = text.toLowerCase();
    if (/payment\s+successful|transaction\s+successful|successfully\s+paid|payment\s+received|paid\s+successfully/.test(normalized)) return "success_candidate";
    if (/payment\s+failed|transaction\s+failed|failed\s+to\s+pay|payment\s+declined/.test(normalized)) return "failed_candidate";
    if (/payment\s+pending|transaction\s+pending|processing\s+payment|awaiting\s+confirmation/.test(normalized)) return "pending_candidate";
    return null;
  }

  function fingerprint(value) {
    let hash = 2166136261;
    for (let i = 0; i < value.length; i++) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(16);
  }

  function capture(source) {
    const text = visibleText();
    const status = detectStatus(text);
    const amount = parseAmount(text);
    if (!status || !amount) return;

    const reference = parseReference(text);
    const safePage = new URL(location.href);
    const timeBucket = Math.floor(Date.now() / 120000);
    const event = {
      source,
      source_domain: safePage.hostname,
      page_path: safePage.pathname,
      amount,
      currency: "INR",
      external_reference: reference,
      detected_status: status,
      detected_at: new Date().toISOString(),
      event_fingerprint: fingerprint([
        source, safePage.hostname, safePage.pathname, amount,
        reference || "", status, reference ? "" : timeBucket
      ].join("|"))
    };

    const lastSent = recentlySent.get(event.event_fingerprint) || 0;
    if (Date.now() - lastSent < 30000) return;
    recentlySent.set(event.event_fingerprint, Date.now());

    chrome.runtime.sendMessage(
      { type: "SLV_CAPTURE_CANDIDATE", event },
      () => { void chrome.runtime.lastError; }
    );
  }

  window.SLVTransactionCapture = { capture };
})();