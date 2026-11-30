"use strict";
const QUEUE_KEY = "slv_capture_queue";

function make(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
}

async function render() {
  const result = await chrome.storage.local.get(QUEUE_KEY);
  const queue = Array.isArray(result[QUEUE_KEY]) ? result[QUEUE_KEY] : [];
  const pending = queue.filter(item => item.review_status === "awaiting_review");
  document.getElementById("count").textContent = String(pending.length);
  const host = document.getElementById("latest");
  host.replaceChildren();

  if (!queue.length) {
    host.append(make("div", "muted", "No CSC transaction candidates detected yet."));
    return;
  }

  queue.slice(0, 30).forEach(item => {
    const row = make("section", "item");
    const head = make("div", "head");
    head.append(make("strong", "", item.source || "CSC"));
    head.append(make("span", "amount", "₹" + Number(item.amount || 0).toLocaleString("en-IN")));
    row.append(head);
    row.append(make("div", "meta", "Reference: " + (item.external_reference || "Not detected")));
    row.append(make("div", "meta", "Detected: " + new Date(item.received_at || item.detected_at).toLocaleString()));
    row.append(make("div", "meta", "Page: " + (item.page_path || "/")));
    row.append(make("div", "status", String(item.review_status || "awaiting_review").replaceAll("_", " ")));

    if (item.review_status === "awaiting_review") {
      const actions = make("div", "actions");
      const verify = make("button", "verify", "I verified in CSC");
      verify.addEventListener("click", () => updateStatus(item.event_fingerprint, "verified_locally"));
      const reject = make("button", "reject", "Reject");
      reject.addEventListener("click", () => updateStatus(item.event_fingerprint, "rejected"));
      actions.append(verify, reject);
      row.append(actions);
    }
    host.append(row);
  });
}

async function updateStatus(fingerprint, status) {
  const result = await chrome.storage.local.get(QUEUE_KEY);
  const queue = Array.isArray(result[QUEUE_KEY]) ? result[QUEUE_KEY] : [];
  const updated = queue.map(item => item.event_fingerprint === fingerprint
    ? { ...item, review_status: status, reviewed_at: new Date().toISOString() }
    : item);
  await chrome.storage.local.set({ [QUEUE_KEY]: updated });
  render();
}

document.getElementById("clear").addEventListener("click", async () => {
  const result = await chrome.storage.local.get(QUEUE_KEY);
  const queue = Array.isArray(result[QUEUE_KEY]) ? result[QUEUE_KEY] : [];
  await chrome.storage.local.set({
    [QUEUE_KEY]: queue.filter(item => item.review_status === "awaiting_review")
  });
  render();
});

render();