"use strict";

const QUEUE_KEY = "slv_capture_queue";
const MAX_QUEUE = 300;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type !== "SLV_CAPTURE_CANDIDATE" || !message.event) return false;
  if (sender.tab?.url && !sender.tab.url.startsWith("https://digitalseva.csc.gov.in/")) return false;

  (async () => {
    const current = await chrome.storage.local.get(QUEUE_KEY);
    const queue = Array.isArray(current[QUEUE_KEY]) ? current[QUEUE_KEY] : [];
    const event = {
      ...message.event,
      device_id: "pc1",
      device_type: "pc_extension",
      tab_id: sender.tab?.id ?? null,
      review_status: "awaiting_review",
      received_at: new Date().toISOString()
    };

    const duplicate = queue.some(item =>
      item.event_fingerprint === event.event_fingerprint &&
      item.source === event.source &&
      item.amount === event.amount &&
      item.external_reference === event.external_reference
    );

    if (!duplicate) {
      queue.unshift(event);
      await chrome.storage.local.set({ [QUEUE_KEY]: queue.slice(0, MAX_QUEUE) });
    }
    sendResponse({ ok: true, duplicate, queued: !duplicate });
  })().catch(error => sendResponse({ ok: false, error: String(error) }));
  return true;
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get(QUEUE_KEY).then(result => {
    if (!Array.isArray(result[QUEUE_KEY])) chrome.storage.local.set({ [QUEUE_KEY]: [] });
  });
});