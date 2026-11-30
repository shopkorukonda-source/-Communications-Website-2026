"use strict";
const QUEUE_KEY = "slv_capture_queue";
async function render() {
  const result = await chrome.storage.local.get(QUEUE_KEY);
  const queue = Array.isArray(result[QUEUE_KEY]) ? result[QUEUE_KEY] : [];
  document.getElementById("count").textContent = String(queue.length);
  const host = document.getElementById("latest");
  host.replaceChildren();
  queue.slice(0, 8).forEach(item => {
    const row = document.createElement("div");
    row.className = "item";
    const title = document.createElement("strong");
    title.textContent = item.source || "Unknown source";
    const detail = document.createElement("div");
    detail.textContent = "₹" + item.amount + " · " + item.detected_status + (item.external_reference ? " · " + item.external_reference : "");
    const time = document.createElement("div");
    time.className = "muted";
    time.textContent = new Date(item.received_at).toLocaleString();
    row.append(title, detail, time);
    host.append(row);
  });
}
document.getElementById("clear").addEventListener("click", async () => {
  await chrome.storage.local.set({ [QUEUE_KEY]: [] });
  render();
});
render();