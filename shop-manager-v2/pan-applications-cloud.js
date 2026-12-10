import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";

const URL = "https://fvjtbefsuzhrjimpmdop.supabase.co";
const KEY = "sb_publishable_ntLQ0BhfjcRnkxjt6xmRAQ_tBl5LtGD";
const supabase = createClient(URL, KEY);
const $ = (id) => document.getElementById(id);
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const moneyDate = (v) => v ? new Date(v).toLocaleString("en-IN") : "—";
let profile = null, employee = null, rows = [], activeFilter = "all";

async function getAccess() {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) throw new Error("Please sign in again.");
  const { data: p, error } = await supabase.from("profiles").select("role,is_active,display_name").eq("id", user.id).single();
  if (error || !p?.is_active || !["admin","employee"].includes(p.role)) throw new Error("Your account is not authorized to view PAN applications.");
  profile = p;
  employee = null;
  if (p.role === "employee") {
    const { data: e, error: ee } = await supabase.from("employees").select("id,full_name,is_active").eq("profile_id", user.id).eq("is_active", true).maybeSingle();
    if (ee || !e) throw new Error("Employee access is inactive or not linked.");
    employee = e;
    const today = new Date().toLocaleDateString("en-CA", {timeZone:"Asia/Kolkata"});
    const start = new Date(today + "T00:00:00+05:30").toISOString();
    const end = new Date(new Date(start).getTime() + 86400000).toISOString();
    const [shift,lunch] = await Promise.all([
      supabase.from("drawer_sessions").select("id").eq("employee_id",e.id).eq("status","open").gte("opened_at",start).lt("opened_at",end).limit(1).maybeSingle(),
      supabase.from("attendance").select("lunch_start,lunch_end").eq("employee_id",e.id).eq("work_date",today).maybeSingle()
    ]);
    if (shift.error || !shift.data) throw new Error("Please Start Shift at the shop first. PAN application work is locked until your shift is open.");
    if (lunch.error || (lunch.data?.lunch_start && !lunch.data?.lunch_end)) throw new Error("Lunch break is active. End Lunch before accessing PAN applications.");
  }
}

async function loadRows() {
  const { data, error } = await supabase.from("pan_customer_requests")
    .select("id,reference_no,request_type,applicant_type,applicant_name,first_name,middle_name,last_name,date_of_birth,gender,father_name,mother_name,mobile,email,address_line,house_number,street,village,mandal,district,city,state,country,pincode,pan_number,correction_fields,status,payment_status,acknowledgement_number,is_minor,documents,created_at,updated_at")
    .order("created_at", {ascending:false}).limit(250);
  if (error) throw error;
  rows = data || [];
  renderRows();
}

function badge(status) {
  const map = {submitted:"Submitted",processing:"Processing",completed:"Completed",rejected:"Rejected"};
  return '<span class="pan-cloud-status pan-cloud-'+esc(status)+'">'+(map[status]||esc(status||"Unknown"))+'</span>';
}
function renderRows() {
  const q = ($("pan-cloud-search")?.value || "").trim().toLowerCase();
  const type = $("pan-cloud-type")?.value || "all";
  const status = $("pan-cloud-status-filter")?.value || "all";
  const filtered = rows.filter(r =>
    (type==="all" || r.request_type===type) &&
    (status==="all" || r.status===status) &&
    (!q || [r.reference_no,r.applicant_name,r.mobile,r.pan_number,r.acknowledgement_number].some(v=>String(v||"").toLowerCase().includes(q)))
  );
  const host = $("pan-cloud-rows");
  if (!host) return;
  $("pan-cloud-count").textContent = filtered.length + " application(s)";
  host.innerHTML = filtered.length ? filtered.map(r => `
    <article class="pan-cloud-row">
      <div class="pan-cloud-main">
        <strong>${esc(r.applicant_name)}</strong>
        <small>${esc(r.reference_no)} · ${r.request_type==="correction"?"PAN Correction":r.request_type==="reprint"?"PAN Reprint":"New PAN"} · ${esc(r.mobile)}</small>
        <small>Received: ${esc(moneyDate(r.created_at))} · Payment: ${esc(r.payment_status||"unpaid")}</small>
      </div>
      <div class="pan-cloud-meta">${badge(r.status)}<small>${r.acknowledgement_number?"ACK: "+esc(r.acknowledgement_number):"Official ACK not linked"}</small></div>
      <div class="pan-cloud-actions"><button type="button" data-pan-cloud-open="${r.id}">View / Load</button></div>
    </article>`).join("") : '<div class="empty-state">No PAN applications match these filters.</div>';
  host.querySelectorAll("[data-pan-cloud-open]").forEach(b => b.addEventListener("click", () => openDetails(b.dataset.panCloudOpen)));
}

function renderShell() {
  const host = $("other-view");
  host.innerHTML = `
    <div class="admin-module-head">
      <div><div class="eyebrow">SHARED CLOUD APPLICATIONS</div><h2>PAN Applications</h2><p>Applications submitted on OnlineSLV are shared across Admin and Employee logins.</p></div>
      <button type="button" class="secondary-btn" id="pan-cloud-refresh">↻ Refresh</button>
    </div>
    <div class="pan-cloud-notice">Customer applications are read from the existing secure PAN request records. Employee accounts can view and print; only Admin can update status and official acknowledgement.</div>
    <div class="pan-cloud-toolbar">
      <input id="pan-cloud-search" class="search-input" type="search" placeholder="Search name / mobile / reference / PAN">
      <select id="pan-cloud-type" class="search-input"><option value="all">All types</option><option value="new_pan">New PAN – Form 93</option><option value="correction">Correction – CR-01</option><option value="reprint">Reprint</option></select>
      <select id="pan-cloud-status-filter" class="search-input"><option value="all">All statuses</option><option value="submitted">Submitted</option><option value="processing">Processing</option><option value="completed">Completed</option><option value="rejected">Rejected</option></select>
    </div>
    <div class="pan-cloud-summary"><strong id="pan-cloud-count">Loading…</strong><span>${profile?.role==="admin"?"Admin access":"Employee access"}</span></div>
    <div id="pan-cloud-rows"><div class="loading-card">Loading PAN applications…</div></div>
    <div id="pan-cloud-detail"></div>`;
  ["pan-cloud-search","pan-cloud-type","pan-cloud-status-filter"].forEach(id => $(id).addEventListener(id==="pan-cloud-search"?"input":"change",renderRows));
  $("pan-cloud-refresh").addEventListener("click", async () => {
    $("pan-cloud-refresh").disabled = true;
    try { await loadRows(); } catch(e) { showError(e.message); }
    finally { $("pan-cloud-refresh").disabled = false; }
  });
}

function showError(message) {
  const host = $("other-view");
  if (host) host.innerHTML = '<div class="empty-panel"><h2>PAN Applications</h2><p>'+esc(message)+'</p><button class="secondary-btn" id="pan-cloud-retry">Retry</button></div>';
  $("pan-cloud-retry")?.addEventListener("click", openPanView);
}

async function openDetails(id) {
  const record = rows.find(r => r.id===id);
  if (!record) return;
  const host = $("pan-cloud-detail");
  host.innerHTML = '<div class="admin-editor"><p>Loading application details and secure documents…</p></div>';
  const { data: full, error } = await supabase.from("pan_customer_requests").select("*").eq("id",id).single();
  if (error) { host.innerHTML='<div class="admin-editor">Unable to load details: '+esc(error.message)+'</div>'; return; }
  const docs = full.documents && typeof full.documents==="object" ? full.documents : {};
  const docLinks = [];
  for (const [slot,path] of Object.entries(docs)) {
    if (typeof path!=="string" || !path.startsWith(full.id+"/")) continue;
    const {data,error:signError}=await supabase.storage.from("pan-private-documents").createSignedUrl(path,300);
    if (!signError && data?.signedUrl) docLinks.push('<a href="'+esc(data.signedUrl)+'" target="_blank" rel="noopener">'+esc(slot.replaceAll("_"," "))+' ↗</a>');
  }
  const address=[full.house_number,full.street,full.village,full.mandal,full.district,full.city,full.state,full.pincode,full.country].filter(Boolean).join(", ");
  const corrections=Array.isArray(full.correction_fields)?full.correction_fields.join(", "):"";
  host.innerHTML = `
    <section class="admin-editor pan-cloud-detail-card">
      <div class="admin-editor-head"><div><div class="eyebrow">APPLICATION DETAILS</div><h3>${esc(full.applicant_name)}</h3><p>${esc(full.reference_no)} · ${full.request_type==="correction"?"PAN Correction (CR-01)":full.request_type==="reprint"?"PAN Reprint":"New PAN (Form 93)"}</p></div><button type="button" class="text-btn" id="pan-cloud-close">Close</button></div>
      <div class="pan-cloud-detail-grid">
        <div><small>Mobile</small><strong>${esc(full.mobile)}</strong></div><div><small>Email</small><strong>${esc(full.email)}</strong></div>
        <div><small>Date of birth</small><strong>${esc(full.date_of_birth||"—")}</strong></div><div><small>Gender</small><strong>${esc(full.gender||"—")}</strong></div>
        <div><small>Father</small><strong>${esc(full.father_name||"—")}</strong></div><div><small>Mother</small><strong>${esc(full.mother_name||"—")}</strong></div>
        <div><small>Existing PAN</small><strong>${esc(full.pan_number||"—")}</strong></div><div><small>Correction fields</small><strong>${esc(corrections||"—")}</strong></div>
        <div class="pan-cloud-address"><small>Address</small><strong>${esc(address||full.address_line||"—")}</strong></div>
        <div><small>Payment</small><strong>${esc(full.payment_status||"unpaid")}</strong></div>
        <div><small>Official acknowledgement</small><strong>${esc(full.acknowledgement_number||"Not linked")}</strong></div>
      </div>
      <div class="pan-cloud-docs"><strong>Applicant documents</strong>${docLinks.length?docLinks.join(""):'<span>No documents uploaded.</span>'}</div>
      <div class="pan-cloud-actions pan-cloud-form-actions">
        <button type="button" id="pan-cloud-print-summary">Print application details</button>
        <button type="button" id="pan-cloud-open-template">${full.request_type==="correction"?"Open official CR-01 template":"Open official Form 93 template"}</button>
      </div>
      ${profile?.role==="admin"?`
      <form id="pan-cloud-update" class="pan-cloud-update">
        <label>Application status<select id="pan-cloud-new-status"><option value="submitted">Submitted</option><option value="processing">Processing</option><option value="completed">Completed</option><option value="rejected">Rejected</option></select></label>
        <label>Official acknowledgement number<input id="pan-cloud-ack" maxlength="60" value="${esc(full.acknowledgement_number||"")}" placeholder="Enter only after official submission"></label>
        <button class="primary-btn" type="submit" id="pan-cloud-save">Save Admin Update</button><span id="pan-cloud-update-message" role="status"></span>
      </form>`:''}
    </section>`;
  $("pan-cloud-close").onclick=()=>host.innerHTML="";
  if(profile?.role==="admin"){
    $("pan-cloud-new-status").value=full.status||"submitted";
    $("pan-cloud-update").onsubmit=async e=>{
      e.preventDefault();const btn=$("pan-cloud-save"),msg=$("pan-cloud-update-message");btn.disabled=true;msg.textContent="Saving…";
      const {error:updateError}=await supabase.from("pan_customer_requests").update({status:$("pan-cloud-new-status").value,acknowledgement_number:$("pan-cloud-ack").value.trim()||null,updated_at:new Date().toISOString()}).eq("id",full.id);
      btn.disabled=false;
      if(updateError){msg.textContent=updateError.message;return;}
      msg.textContent="Saved.";await loadRows();
    };
  }
  $("pan-cloud-print-summary").onclick=()=>printSummary(full);
  $("pan-cloud-open-template").onclick=()=>openOfficialTemplate(full.request_type);
  host.scrollIntoView({behavior:"smooth",block:"start"});
}

function printSummary(r) {
  const address=[r.house_number,r.street,r.village,r.mandal,r.district,r.city,r.state,r.pincode,r.country].filter(Boolean).join(", ");
  const w=window.open("","_blank");
  if(!w){alert("Allow pop-ups to print this application.");return;}
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>SLV PAN Application ${esc(r.reference_no)}</title><style>body{font:14px Arial,sans-serif;margin:28px;color:#111}h1{font-size:20px;text-align:center}h2{font-size:16px;border-bottom:1px solid #333;padding-bottom:6px}table{width:100%;border-collapse:collapse}td{padding:8px;border:1px solid #bbb;vertical-align:top}td:first-child{width:30%;font-weight:bold}.note{margin-top:20px;font-size:11px;color:#555}@page{size:A4;margin:14mm}</style></head><body><h1>SLV COMMUNICATIONS</h1><h2>PAN APPLICATION DETAILS — INTERNAL STAFF COPY</h2><table>
  <tr><td>Temporary Reference</td><td>${esc(r.reference_no)}</td></tr><tr><td>Application Type</td><td>${r.request_type==="correction"?"PAN Correction – CR-01":r.request_type==="reprint"?"PAN Reprint":"New PAN – Form 93"}</td></tr>
  <tr><td>Applicant Name</td><td>${esc(r.applicant_name)}</td></tr><tr><td>Date of Birth</td><td>${esc(r.date_of_birth||"")}</td></tr><tr><td>Gender</td><td>${esc(r.gender||"")}</td></tr>
  <tr><td>Mobile</td><td>${esc(r.mobile)}</td></tr><tr><td>Email</td><td>${esc(r.email||"")}</td></tr><tr><td>Father</td><td>${esc(r.father_name||"")}</td></tr><tr><td>Mother</td><td>${esc(r.mother_name||"")}</td></tr>
  <tr><td>Existing PAN</td><td>${esc(r.pan_number||"")}</td></tr><tr><td>Requested corrections</td><td>${esc(Array.isArray(r.correction_fields)?r.correction_fields.join(", "):"")}</td></tr><tr><td>Address</td><td>${esc(address||r.address_line||"")}</td></tr>
  <tr><td>Status</td><td>${esc(r.status||"submitted")}</td></tr><tr><td>Payment</td><td>${esc(r.payment_status||"unpaid")}</td></tr><tr><td>Official ACK</td><td>${esc(r.acknowledgement_number||"Not linked")}</td></tr>
  </table><p class="note">Internal staff copy only. This is not an official PAN acknowledgement or the official Form 93 / CR-01.</p><script>window.onload=()=>window.print()<\/script></body></html>`);
  w.document.close();
}

function openOfficialTemplate(type) {
  const slug = type==="correction" ? "pan-cr01-template" : "form93-template";
  const w=window.open(URL+"/functions/v1/"+slug,"_blank","noopener");
  if(!w) alert("Allow pop-ups to open the official PAN form.");
}

async function openPanView() {
  try {
    await getAccess();
    $("overview-view").classList.add("hidden");
    $("other-view").classList.remove("hidden");
    document.querySelectorAll(".nav-item").forEach(x=>x.classList.toggle("active",x.dataset.view==="panforms"));
    $("page-title").textContent="PAN Applications";
    renderShell();
    await loadRows();
  } catch(e) { showError(e.message||"Unable to open PAN applications."); }
}

// Capture the PAN menu click before the legacy localStorage-only screen handles it.
document.addEventListener("click", (event) => {
  const button = event.target.closest('.nav-item[data-view="panforms"]');
  if (!button) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  openPanView();
}, true);
