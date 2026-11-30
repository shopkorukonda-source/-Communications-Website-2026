"use strict";
const QUEUE_KEY = "slv_capture_queue";
const WALLET_KEY = "slv_csc_wallet_snapshot";\nconst LOW_BALANCE_THRESHOLD = 5000;
function make(tag, cls, value) {
  const node=document.createElement(tag);
  if(cls) node.className=cls;
  if(value!==undefined) node.textContent=value;
  return node;
}
async function render() {
  const data=await chrome.storage.local.get([QUEUE_KEY,WALLET_KEY]);
  const queue=Array.isArray(data[QUEUE_KEY])?data[QUEUE_KEY]:[];
  const wallet=data[WALLET_KEY]||null;
  const lowAlert=document.getElementById("low-alert");\n  lowAlert.hidden=!(wallet && Number(wallet.amount)<LOW_BALANCE_THRESHOLD);\n  const pending=queue.filter(x=>x.review_status==="awaiting_review");
  document.getElementById("count").textContent=String(pending.length);
  const wh=document.getElementById("wallet"); wh.replaceChildren();
  if(wallet) {
    const card=make("section","wallet-card");
    card.append(make("div","wallet-title","CSC WALLET BALANCE · OBSERVED"));
    card.append(make("div","wallet-amount","₹"+Number(wallet.amount).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})));
    const d=wallet.delta_from_previous;
    card.append(make("div","meta",d===null?"First balance observation":(d>=0?"Change: +₹":"Change: -₹")+Math.abs(d).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2})));
    card.append(make("div","meta","Last observed: "+new Date(wallet.observed_at).toLocaleString()));
    card.append(make("div","meta","Page: "+wallet.page_path));
    wh.append(card);
  } else wh.append(make("div","wallet-empty","Balance not detected yet. Open the CSC Wallet dashboard in Chrome and wait a few seconds."));
  const host=document.getElementById("latest"); host.replaceChildren();
  if(!queue.length) { host.append(make("div","muted","No CSC transaction candidates detected yet.")); return; }
  queue.slice(0,30).forEach(item=>{
    const row=make("section","item"), head=make("div","head");
    head.append(make("strong","",item.source||"CSC"));
    head.append(make("span","amount","₹"+Number(item.amount||0).toLocaleString("en-IN")));
    row.append(head,make("div","meta","Reference: "+(item.external_reference||"Not detected")),
      make("div","meta","Detected: "+new Date(item.received_at||item.detected_at).toLocaleString()),
      make("div","meta","Page: "+(item.page_path||"/")),
      make("div","status",String(item.review_status||"awaiting_review").replaceAll("_"," ")));
    if(item.review_status==="awaiting_review") {
      const actions=make("div","actions"), yes=make("button","verify","I verified in CSC"), no=make("button","reject","Reject");
      yes.addEventListener("click",()=>updateStatus(item.event_fingerprint,"verified_locally"));
      no.addEventListener("click",()=>updateStatus(item.event_fingerprint,"rejected"));
      actions.append(yes,no); row.append(actions);
    }
    host.append(row);
  });
}
async function updateStatus(fp,status) {
  const data=await chrome.storage.local.get(QUEUE_KEY), q=Array.isArray(data[QUEUE_KEY])?data[QUEUE_KEY]:[];
  await chrome.storage.local.set({[QUEUE_KEY]:q.map(x=>x.event_fingerprint===fp?{...x,review_status:status,reviewed_at:new Date().toISOString()}:x)});
  render();
}
document.getElementById("clear").addEventListener("click",async()=>{
  const data=await chrome.storage.local.get(QUEUE_KEY),q=Array.isArray(data[QUEUE_KEY])?data[QUEUE_KEY]:[];
  await chrome.storage.local.set({[QUEUE_KEY]:q.filter(x=>x.review_status==="awaiting_review")});
  render();
});
render();