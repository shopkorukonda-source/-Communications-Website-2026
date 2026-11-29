(() => {
  "use strict";
  if (location.protocol !== "https:" || location.hostname !== "onlineservices.proteantech.in" || !location.pathname.startsWith("/paam/")) return;
  const HOST_ID = "slv-protean-ack-helper";
  let lastShownAck = "";
  let scanQueued = false;
  function readCandidate() {
    const text = (document.body?.innerText || "").replace(/\u00a0/g, " ");
    const lines = text.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const success = /(?:application\s+(?:has\s+been\s+)?submitted|successfully\s+submitted|submission\s+(?:is\s+)?successful|your\s+application\s+(?:was\s+)?submitted|acknowledg(?:e)?ment\s+(?:number|no\.?))/i.test(text);
    if (!success) return null;
    const found = new Set();
    for (let i = 0; i < lines.length; i++) {
      if (!/(?:acknowledg|application\s*(?:no\.?|number)|reference\s*(?:no\.?|number)|token\s*(?:no\.?|number))/i.test(lines[i])) continue;
      const context = [lines[i - 1] || "", lines[i], lines[i + 1] || "", lines[i + 2] || ""].join(" ");
      for (const match of context.matchAll(/\b\d{15}\b/g)) found.add(match[0]);
    }
    if (found.size !== 1) return null;
    return [...found][0];
  }
  function showPopup(ack) {
    if (!ack || ack === lastShownAck || document.getElementById(HOST_ID)) return;
    lastShownAck = ack;
    const host = document.createElement("div");
    host.id = HOST_ID;
    host.style.cssText = "all:initial;position:fixed;z-index:2147483647;right:18px;bottom:18px;";
    const shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = `
      *{box-sizing:border-box}.card{width:300px;padding:14px;border:1px solid #d9dee7;border-radius:13px;background:#fff;color:#172033;box-shadow:0 8px 32px #10182835;font:13px/1.4 Arial,sans-serif}
      .top{display:flex;align-items:center;gap:9px;margin-bottom:9px}.logo{width:30px;height:30px;border-radius:9px;background:#172033;color:#f0d27c;display:grid;place-items:center;font-weight:800;font-size:17px}
      .brand{font-weight:800;font-size:12px;letter-spacing:.04em}.sub{color:#667085;font-size:10px;margin-top:1px}.ok{color:#087a55;font-weight:700;margin:8px 0}
      .ack{font-size:19px;letter-spacing:.08em;font-weight:800;padding:10px;background:#f3f5f8;border-radius:8px;text-align:center;user-select:text}
      .actions{display:flex;gap:8px;margin-top:11px}button{border:0;border-radius:8px;padding:9px 10px;font-weight:700;cursor:pointer;font-size:12px}
      .copy{background:#087a55;color:#fff;flex:1}.close{background:#edf0f4;color:#344054}.note{font-size:10px;color:#667085;margin:9px 0 0}.status{font-size:11px;color:#087a55;min-height:14px;margin-top:7px}`;
    const card = document.createElement("section");
    card.className = "card";
    card.innerHTML = `<div class="top"><div class="logo">S</div><div><div class="brand">SLV COMMUNICATIONS</div><div class="sub">PAN ACKNOWLEDGEMENT DETECTED</div></div></div><div class="ok">✓ Protean submission confirmation detected</div><div class="ack"></div><div class="actions"><button class="copy" type="button">Confirm &amp; Copy ACK</button><button class="close" type="button">Close</button></div><div class="status" role="status"></div><p class="note">Verify this number against the official receipt. No applicant details or login data are collected.</p>`;
    card.querySelector(".ack").textContent = ack;
    card.querySelector(".copy").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(ack); card.querySelector(".status").textContent = "ACK copied. Paste it into SLV when convenient."; }
      catch { card.querySelector(".status").textContent = "Copy blocked. Select the number and copy manually."; }
    });
    card.querySelector(".close").addEventListener("click", () => host.remove());
    shadow.append(style, card);
    document.documentElement.appendChild(host);
  }
  function scan() { scanQueued = false; const ack = readCandidate(); if (ack) showPopup(ack); }
  function queueScan() { if (scanQueued) return; scanQueued = true; setTimeout(scan, 700); }
  queueScan();
  const observer = new MutationObserver(queueScan);
  if (document.body) observer.observe(document.body, { childList: true, subtree: true, characterData: true });
})();