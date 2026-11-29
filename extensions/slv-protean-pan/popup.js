const $ = (id) => document.getElementById(id);
let scannedTabId = null;
let verifiedProteanPage = false;
function setStatus(message, kind = "") { const node = $("status"); node.textContent = message; node.className = "status" + (kind ? " " + kind : ""); }
async function scanCurrentTab() {
  setStatus("Checking the active tab…"); $("confirm").disabled = true; $("ack").value = "";
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  if (!tab?.id || !tab.url) return setStatus("No active browser tab found.", "error");
  let parsed; try { parsed = new URL(tab.url); } catch { return setStatus("Invalid website URL.", "error"); }
  if (parsed.protocol !== "https:" || parsed.hostname !== "onlineservices.proteantech.in" || !parsed.pathname.startsWith("/paam/")) return setStatus("Open the Protean PAAM portal before scanning.", "error");
  try {
    const results = await chrome.scripting.executeScript({target:{tabId:tab.id},func:() => {
      const lines = (document.body?.innerText || "").split(/\r?\n/).map(x => x.trim()).filter(Boolean);
      const success = /application\s+(?:has\s+been\s+)?submitted|successfully\s+submitted|submission\s+(?:is\s+)?successful|acknowledg(?:e)?ment\s+(?:number|no\.?)/i.test(lines.join(" "));
      const values = new Set();
      for (let i=0;i<lines.length;i++) { if (!/acknowledg|application\s*(?:no\.?|number)|reference\s*(?:no\.?|number)|token\s*(?:no\.?|number)/i.test(lines[i])) continue; for (const m of [lines[i-1]||"",lines[i],lines[i+1]||"",lines[i+2]||""].join(" ").matchAll(/\b\d{15}\b/g)) values.add(m[0]); }
      return {success,candidates:[...values]};
    }});
    const result = results?.[0]?.result; if (!result) throw new Error("Could not read Protean page.");
    scannedTabId = tab.id; verifiedProteanPage = true;
    if (result.success && result.candidates.length === 1) { $("ack").value = result.candidates[0]; setStatus("Submission and one ACK candidate detected. Verify before copying.", "good"); }
    else setStatus("No unambiguous submitted ACK found. The automatic in-page popup may not support this receipt layout.");
    $("confirm").disabled = !$("ack").value;
  } catch (error) { verifiedProteanPage = false; setStatus(error.message || "Could not scan this page.", "error"); }
}
$("scan").addEventListener("click", () => scanCurrentTab().catch(e => setStatus(e.message,"error")));
$("ack").addEventListener("input", () => { $("confirm").disabled = !verifiedProteanPage || !/^\d{15}$/.test($("ack").value.trim()); });
$("confirm").addEventListener("click", async () => {
  const ack = $("ack").value.trim();
  if (!verifiedProteanPage || !scannedTabId || !/^\d{15}$/.test(ack)) return setStatus("Scan the Protean page and verify a 15-digit ACK first.", "error");
  try { await navigator.clipboard.writeText(ack); setStatus("ACK copied. SLV website was not opened.", "good"); $("confirm").disabled = true; }
  catch { setStatus("Clipboard access failed. Select and copy the ACK manually.", "error"); }
});