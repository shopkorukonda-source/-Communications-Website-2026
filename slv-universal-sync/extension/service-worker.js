"use strict";
const QUEUE_KEY = "slv_capture_queue";
const WALLET_KEY = "slv_csc_wallet_snapshot";
const HISTORY_KEY = "slv_csc_wallet_history";
const LOW_ALERT_KEY = "slv_low_balance_alert_active";
const LOW_BALANCE_THRESHOLD = 5000;
const MAX_QUEUE = 300;

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.tab?.url && !sender.tab.url.startsWith("https://digitalseva.csc.gov.in/")) return false;
  if (message?.type === "SLV_CSC_REFUND_REFERENCES" && Array.isArray(message.references)) {
    (async () => {
      const REFUND_KEY = "slv_csc_refund_references";
      const old = await chrome.storage.local.get([REFUND_KEY, QUEUE_KEY]);
      const refs = new Set(Array.isArray(old[REFUND_KEY]) ? old[REFUND_KEY] : []);
      for (const ref of message.references) if (typeof ref === "string" && ref.length >= 6) refs.add(ref);
      const queue = Array.isArray(old[QUEUE_KEY]) ? old[QUEUE_KEY] : [];
      const updated = queue.map(item => item.external_reference && refs.has(item.external_reference)
        ? {...item, review_status:"excluded_refund", exclusion_reason:"Reference appears in CSC Refunds page"}
        : item);
      await chrome.storage.local.set({[REFUND_KEY]:Array.from(refs).slice(-1000),[QUEUE_KEY]:updated});
      sendResponse({ok:true,refund_references:refs.size});
    })().catch(error => sendResponse({ok:false,error:String(error)}));
    return true;
  }
  if (message?.type === "SLV_CSC_WALLET_SNAPSHOT" && message.snapshot) {
    (async () => {
      const old = await chrome.storage.local.get([WALLET_KEY, HISTORY_KEY, LOW_ALERT_KEY]);
      const previous = old[WALLET_KEY] || null;
      const next = {...message.snapshot, device_id:"pc1", device_type:"pc_extension",
        delta_from_previous: previous && Number.isFinite(previous.amount)
          ? Number((message.snapshot.amount - previous.amount).toFixed(2)) : null,
        review_status:"observation_only", received_at:new Date().toISOString()};
      const history = Array.isArray(old[HISTORY_KEY]) ? old[HISTORY_KEY] : [];
      const changed = !previous || previous.amount !== next.amount || previous.page_path !== next.page_path;
      if (changed) {
        history.unshift(next);
        await chrome.storage.local.set({[WALLET_KEY]:next,[HISTORY_KEY]:history.slice(0,50)});
      } else {
        await chrome.storage.local.set({[WALLET_KEY]:{...previous,observed_at:next.observed_at,received_at:next.received_at}});
      }

      const isLow = Number.isFinite(Number(next.amount)) && Number(next.amount) < LOW_BALANCE_THRESHOLD;
      const alertActive = old[LOW_ALERT_KEY] === true;
      if (isLow && !alertActive) {
        await chrome.storage.local.set({[LOW_ALERT_KEY]:true});
        chrome.notifications.create("slv-csc-low-balance", {
          type:"basic",
          title:"SLV Alert: CSC Wallet Balance Low",
          message:"CSC wallet balance is ₹" + Number(next.amount).toLocaleString("en-IN") +
            ". Balance is below ₹5,000. Please recharge the CSC wallet.",
          priority:2,
          requireInteraction:true
        });
      } else if (!isLow && alertActive) {
        await chrome.storage.local.set({[LOW_ALERT_KEY]:false});
      }
      sendResponse({ok:true,changed,low_balance:isLow,threshold:LOW_BALANCE_THRESHOLD});
    })().catch(error => sendResponse({ok:false,error:String(error)}));
    return true;
  }
  if (message?.type !== "SLV_CAPTURE_CANDIDATE" || !message.event) return false;
  (async () => {
    const current = await chrome.storage.local.get(QUEUE_KEY);
    const queue = Array.isArray(current[QUEUE_KEY]) ? current[QUEUE_KEY] : [];
    const event = {...message.event,device_id:"pc1",device_type:"pc_extension",
      tab_id:sender.tab?.id ?? null,review_status:message.event.review_status || "awaiting_review",received_at:new Date().toISOString()};
    const duplicate = queue.some(item => item.event_fingerprint === event.event_fingerprint &&
      item.source === event.source && item.amount === event.amount &&
      item.external_reference === event.external_reference);
    if (!duplicate) { queue.unshift(event); await chrome.storage.local.set({[QUEUE_KEY]:queue.slice(0,MAX_QUEUE)}); }
    sendResponse({ok:true,duplicate,queued:!duplicate});
  })().catch(error => sendResponse({ok:false,error:String(error)}));
  return true;
});
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get([QUEUE_KEY,HISTORY_KEY,LOW_ALERT_KEY]).then(result => {
    const defaults = {};
    if (!Array.isArray(result[QUEUE_KEY])) defaults[QUEUE_KEY] = [];
    if (!Array.isArray(result[HISTORY_KEY])) defaults[HISTORY_KEY] = [];
    if (typeof result[LOW_ALERT_KEY] !== "boolean") defaults[LOW_ALERT_KEY] = false;
    if (Object.keys(defaults).length) chrome.storage.local.set(defaults);
  });
});