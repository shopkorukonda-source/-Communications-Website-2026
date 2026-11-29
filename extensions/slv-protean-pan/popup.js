const $ = (id) => document.getElementById(id);
const SLV_MANAGER_URL = "https://onlineslv.com/shop-manager-v2/";
let scannedTabId = null;
let verifiedProteanPage = false;

function setStatus(message, kind = "") {
  const node = $("status");
  node.textContent = message;
  node.className = "status" + (kind ? " " + kind : "");
}

function isProteanHost(hostname) {
  return hostname === "onlineservices.proteantech.in";
}

async function scanCurrentTab() {
  setStatus("Checking the active tab…");
  $("confirm").disabled = true;
  $("ack").value = "";
  const [tab] = await chrome.tabs.query({active:true,currentWindow:true});
  if (!tab?.id || !tab.url) {
    setStatus("No active browser tab found.", "error");
    return;
  }
  let parsed;
  try { parsed = new URL(tab.url); } catch {
    setStatus("This tab does not have a valid website URL.", "error");
    return;
  }
  if (parsed.protocol !== "https:" || !isProteanHost(parsed.hostname) || !parsed.pathname.startsWith("/paam")) {
    setStatus("Open your Protean PAAM portal (onlineservices.proteantech.in/paam/) before scanning.", "error");
    return;
  }
  try {
    const results = await chrome.scripting.executeScript({
      target:{tabId:tab.id},
      func:() => {
        const bodyText = document.body?.innerText || "";
        const lines = bodyText.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
        const successPattern = /application\s+(has\s+been\s+)?submitted|successfully\s+submitted|submission\s+successful|acknowledg(e)?ment\s+(number|no\.?)/i;
        const successText = lines.find(line => successPattern.test(line)) || "";
        const candidates = [];
        const numberPattern = /\b\d{15}\b/g;
        for (let i=0;i<lines.length;i++) {
          const line = lines[i];
          if (!/acknowledg|application\s*(no|number)|reference\s*(no|number)|token\s*(no|number)/i.test(line)) continue;
          const nearby = [line, lines[i+1] || "", lines[i-1] || ""].join(" ");
          for (const match of nearby.matchAll(numberPattern)) {
            const value = match[0];
            if (!candidates.some(x => x.value === value)) candidates.push({value,context:line.slice(0,140)});
          }
        }
        return {
          title:document.title || "",
          url:location.origin + location.pathname,
          successDetected:Boolean(successText),
          successText:successText.slice(0,180),
          candidates:candidates.slice(0,5)
        };
      }
    });
    const result = results?.[0]?.result;
    if (!result) throw new Error("Protean page could not be read.");
    scannedTabId = tab.id;
    verifiedProteanPage = true;
    if (result.candidates.length === 1) {
      $("ack").value = result.candidates[0].value;
      setStatus(result.successDetected
        ? "Submission confirmation found. Verify the 15-digit ACK, then confirm."
        : "A possible 15-digit ACK was found. Verify it carefully before confirming.", "good");
    } else if (result.candidates.length > 1) {
      setStatus("Multiple reference numbers found. Enter the correct 15-digit acknowledgement number manually.");
    } else {
      setStatus(result.successDetected
        ? "Submission text found, but no clear ACK number. Enter it manually."
        : "No clear submission confirmation or ACK number found. Enter the ACK manually only after verifying the Protean receipt.");
    }
    $("confirm").disabled = false;
  } catch (error) {
    verifiedProteanPage = false;
    setStatus(error.message || "Could not scan this page.", "error");
  }
}

$("scan").addEventListener("click", () => scanCurrentTab().catch(e => setStatus(e.message,"error")));
$("ack").addEventListener("input", () => {
  $("confirm").disabled = !verifiedProteanPage || !$("ack").value.trim();
});
$("confirm").addEventListener("click", async () => {
  const ack = $("ack").value.trim();
  if (!verifiedProteanPage || !scannedTabId || !/^\d{15}$/.test(ack)) {
    setStatus("Enter a valid 15-digit ACK and scan the Protean page first.", "error");
    return;
  }
  try {
    await navigator.clipboard.writeText(ack);
    setStatus("ACK copied. Open SLV Manager and link it to the matching pending PAN application.", "good");
    $("confirm").disabled = true;
  } catch {
    setStatus("Clipboard access failed. Select and copy the ACK manually.", "error");
  }
});
$("openSlv").addEventListener("click", () => {
  chrome.tabs.create({url:SLV_MANAGER_URL});
});
