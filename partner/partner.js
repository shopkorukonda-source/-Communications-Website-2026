import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.0";
const SUPABASE_URL = "https://fvjtbefsuzhrjimpmdop.supabase.co";
const SUPABASE_KEY = "sb_publishable_ntLQ0BhfjcRnkxjt6xmRAQ_tBl5LtGD";
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);
const $ = id => document.getElementById(id);
let pendingRegistration = null;
let partner = null;
let cashfreeInstance = null;
let idleLogoutTimer = null;
const IDLE_LOGOUT_MS = 10 * 60 * 1000;

function message(target, text, ok=false){const el=$(target);el.textContent=text;el.classList.toggle("success",ok);}
function digits(v){return String(v||"").replace(/\D/g,"").slice(-10);}
function phone(v){return "+91"+digits(v);}
function showMode(mode){
  ["loginForm","signupForm","otpForm"].forEach(id=>$(id).classList.toggle("hidden",id!==mode+"Form"));
  $("loginTab").classList.toggle("active",mode==="login");
  $("signupTab").classList.toggle("active",mode==="signup");
  $("loginTab").classList.toggle("hidden",mode==="otp");
  $("signupTab").classList.toggle("hidden",mode==="otp");
  message("authMessage","");
}
function setBusy(form,busy){const b=form.querySelector('button[type="submit"]');if(b){b.disabled=busy;b.dataset.oldText ||= b.textContent;b.textContent=busy?"Please wait…":b.dataset.oldText;}}
function clearIdleLogout(){if(idleLogoutTimer){clearTimeout(idleLogoutTimer);idleLogoutTimer=null;}}
function scheduleIdleLogout(){
  clearIdleLogout();
  if($("dashboardView").classList.contains("hidden")) return;
  idleLogoutTimer=setTimeout(async()=>{
    clearIdleLogout();
    await supabase.auth.signOut();
    partner=null;
    showAuth();
    showMode("login");
    message("authMessage","You were logged out after 10 minutes of inactivity.");
  },IDLE_LOGOUT_MS);
}
function showDashboard(){ $("authView").classList.add("hidden");$("dashboardView").classList.remove("hidden");scheduleIdleLogout();}
function showAuth(){clearIdleLogout();$("dashboardView").classList.add("hidden");$("authView").classList.remove("hidden");}
["pointerdown","keydown","touchstart","scroll","mousemove"].forEach(type=>document.addEventListener(type,()=>{
  if(!$("dashboardView").classList.contains("hidden")) scheduleIdleLogout();
},{passive:true}));

async function partnerAction(payload){
  const {data,error}=await supabase.functions.invoke("partner-portal",{body:payload});
  if(error){
    let detail=data?.error;
    if(!detail && error.context instanceof Response){
      try{const body=await error.context.clone().json();detail=body?.error||body?.message;}catch{}
    }
    if(!detail && error.message?.includes("non-2xx")) detail="Signup request was rejected by Supabase. Please try Login if this mobile number was registered earlier, or contact SLV support.";
    throw new Error(detail || error.message || "Partner request failed.");
  }
  if(data?.error) throw new Error(data.error);
  return data;
}
async function loadPartner(){
  const {data:{user}}=await supabase.auth.getUser();
  if(!user) return false;
  const {data:row,error}=await supabase.from("partner_accounts")
    .select("user_id,full_name,mobile,village,is_active,must_change_password").eq("user_id",user.id).maybeSingle();
  if(error||!row||!row.is_active) return false;
  partner=row;
  $("partnerName").textContent=row.full_name;
  $("partnerVillage").textContent=row.village+" · "+row.mobile;
  showDashboard();
  $("walletArea").classList.remove("hidden");
  await loadWallet();
  return true;
}
async function loadWallet(){
  const {data:wallet,error}=await supabase.from("partner_wallets").select("id,balance").eq("partner_user_id",partner.user_id).maybeSingle();
  if(error||!wallet){message("dashboardMessage","Wallet details could not be loaded. Refresh or contact support.");return;}
  $("walletBalance").textContent=Number(wallet.balance||0).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
  const {data:rows,error:ledgerError}=await supabase.from("partner_wallet_transactions")
    .select("entry_type,direction,amount,balance_after,description,created_at")
    .eq("partner_user_id",partner.user_id).order("created_at",{ascending:false}).limit(30);
  if(ledgerError){$("historyList").innerHTML='<p class="muted">Transaction history is temporarily unavailable.</p>';return;}
  $("historyList").innerHTML=rows?.length?rows.map(r=>{
    const date=new Date(r.created_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"});
    const sign=r.direction==="credit"?"+":"−";
    return '<div class="history-row"><div><b>'+escapeHtml(r.description)+'</b><small>'+date+' · Balance ₹'+Number(r.balance_after).toFixed(2)+'</small></div><div class="history-amount">'+sign+'₹'+Number(r.amount).toFixed(2)+'</div></div>';
  }).join(""):'<p class="muted">No wallet transactions yet. Your first recharge will appear here.</p>';
}
function escapeHtml(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

$("loginTab").addEventListener("click",()=>showMode("login"));
$("signupTab").addEventListener("click",()=>showMode("signup"));
$("goSignup").addEventListener("click",()=>showMode("signup"));
$("goLogin").addEventListener("click",()=>showMode("login"));
$("backSignup").addEventListener("click",()=>showMode("signup"));
$("signupMobile").addEventListener("input",e=>{
  const n=digits(e.target.value);e.target.value=n;
  $("userIdPreview").value=n;
  $("passwordPreview").value=n;
});
$("loginMobile").addEventListener("input",e=>e.target.value=digits(e.target.value));

$("signupForm").addEventListener("submit",async e=>{
  e.preventDefault();
  const form=e.currentTarget;setBusy(form,true);message("authMessage","");
  const full_name=$("fullName").value.trim(),mobile=digits($("signupMobile").value),village=$("village").value.trim();
  if(!/^[6-9][0-9]{9}$/.test(mobile)){message("authMessage","Enter a valid 10-digit Indian mobile number.");setBusy(form,false);return;}
  if(full_name.length<2||village.length<2){message("authMessage","Enter your full name and village.");setBusy(form,false);return;}
  try{
    await partnerAction({action:"public_partner_signup",full_name,mobile,village});
    const loginEmail="partner-"+mobile+"@login.onlineslv.com";
    const {error}=await supabase.auth.signInWithPassword({email:loginEmail,password:mobile});
    if(error) throw new Error("Account created, but automatic login failed. Please login using your mobile number as the initial password.");
    const loaded=await loadPartner();
    if(!loaded) throw new Error("Account created but partner profile could not be loaded. Please login again.");
    message("dashboardMessage","Partner account created successfully. Change your initial password for security.",true);
    form.reset();$("userIdPreview").value="";$("passwordPreview").value="";
  }catch(err){
    const detail=err.message||"Partner registration failed.";
    message("authMessage",/phone number already registered|phone_exists|already been registered/i.test(detail)
      ?"This mobile number is already registered in SLV login. Please use Login. If you have not set a password, contact SLV support to recover access."
      :detail);
  }
  finally{setBusy(form,false);}
});
$("otpForm").addEventListener("submit",async e=>{
  e.preventDefault();if(!pendingRegistration){message("authMessage","Registration details expired. Please start again.");showMode("signup");return;}
  setBusy(e.currentTarget,true);
  const {data,error}=await supabase.auth.verifyOtp({phone:phone(pendingRegistration.mobile),token:$("otpCode").value.trim(),type:"sms"});
  if(error){message("authMessage",error.message);setBusy(e.currentTarget,false);return;}
  try{
    await partnerAction({action:"register_profile",...pendingRegistration});
    await loadPartner();
    message("dashboardMessage","Partner account created successfully.",true);
  }catch(err){message("authMessage",err.message);showMode("otp");}
  setBusy(e.currentTarget,false);
});
$("loginForm").addEventListener("submit",async e=>{
  e.preventDefault();setBusy(e.currentTarget,true);message("authMessage","");
  const mobile=digits($("loginMobile").value);
  try{
    const prepared=await partnerAction({action:"public_partner_login_prepare",mobile});
    const loginEmail=prepared.login_email||("partner-"+mobile+"@login.onlineslv.com");
    const {error}=await supabase.auth.signInWithPassword({email:loginEmail,password:$("loginPassword").value});
    if(error) throw error;
  }catch(error){
    message("authMessage",error.message||"Login failed. Check mobile number and password.");
    setBusy(e.currentTarget,false);return;
  }
  const loaded=await loadPartner();
  if(!loaded){await supabase.auth.signOut();showAuth();message("authMessage","Partner account not found or inactive. Complete Sign Up or contact SLV support.");}
  setBusy(e.currentTarget,false);
});
const passwordForm=$("passwordForm");
if(passwordForm) passwordForm.addEventListener("submit",async e=>{
  e.preventDefault();const p=$("newPassword").value;
  if(p.length<8){message("dashboardMessage","New password must contain at least 8 characters.");return;}
  if(p!==$("confirmPassword").value){message("dashboardMessage","Passwords do not match.");return;}
  setBusy(e.currentTarget,true);
  const {error}=await supabase.auth.updateUser({password:p});
  if(error){message("dashboardMessage",error.message);setBusy(e.currentTarget,false);return;}
  try{await partnerAction({action:"complete_password_reset",password:p});partner.must_change_password=false;$("passwordCard").classList.add("hidden");$("walletArea").classList.remove("hidden");await loadWallet();message("dashboardMessage","Password updated successfully.",true);}
  catch(err){message("dashboardMessage",err.message);}
  setBusy(e.currentTarget,false);
});
$("logoutBtn").addEventListener("click",async()=>{clearIdleLogout();await supabase.auth.signOut();partner=null;showAuth();showMode("login");});
$("refreshHistory").addEventListener("click",loadWallet);
function openPartnerService(panelId){
  document.querySelectorAll(".service-panel").forEach(panel=>panel.classList.add("hidden"));
  document.querySelector(".service-launcher")?.classList.add("hidden");
  const panel=$(panelId);if(panel){panel.classList.remove("hidden");panel.scrollIntoView({behavior:"smooth",block:"start"});}
}
document.querySelectorAll(".service-launch-btn").forEach(button=>button.addEventListener("click",()=>openPartnerService(button.dataset.service)));
document.querySelectorAll(".service-back").forEach(button=>button.addEventListener("click",()=>{
  document.querySelectorAll(".service-panel").forEach(panel=>panel.classList.add("hidden"));
  document.querySelector(".service-launcher")?.classList.remove("hidden");
  document.querySelector(".service-launcher")?.scrollIntoView({behavior:"smooth",block:"center"});
}));
document.querySelectorAll("[data-amount]").forEach(b=>b.addEventListener("click",()=>{$("rechargeAmount").value=b.dataset.amount;}));

async function loadLlrApplications(){
  const {data:rows,error}=await supabase.from("partner_llr_applications").select("id,application_number,date_of_birth,status,admin_remarks,result_storage_path,wallet_debit,created_at").eq("partner_user_id",partner.user_id).order("created_at",{ascending:false}).limit(100);
  if(error){$("llrHistory").textContent="LLR history unavailable: "+error.message;return;}
  $("llrHistory").innerHTML=rows?.length?rows.map(r=>{
    const date=new Date(r.created_at).toLocaleString("en-IN",{dateStyle:"medium",timeStyle:"short"});
    return '<div class="history-row"><div><b>'+escapeHtml(r.application_number)+'</b><small>'+date+' · ₹'+Number(r.wallet_debit).toFixed(2)+'</small><small>Status: '+escapeHtml(String(r.status).toUpperCase())+'</small>'+(r.admin_remarks?'<small>Admin: '+escapeHtml(r.admin_remarks)+'</small>':'')+'</div><div>'+(r.status==="success"&&r.result_storage_path?'<button type="button" class="secondary-btn llrPdf" data-path="'+escapeHtml(r.result_storage_path)+'">Download PDF</button>':'')+'</div></div>';
  }).join(""):'<p class="muted">No LLR applications submitted.</p>';
}
$("llrForm").addEventListener("submit",async e=>{
  e.preventDefault();setBusy(e.currentTarget,true);message("dashboardMessage","");
  const application_number=$("llrNumber").value.trim(),date_of_birth=$("llrDob").value,password=$("llrPassword").value;
  try{
    const {data,error}=await supabase.rpc("submit_partner_llr_application",{p_application_number:application_number,p_date_of_birth:date_of_birth,p_application_password:password});
    if(error)throw error;
    $("llrPassword").value="";$("llrNumber").value="";$("llrDob").value="";
    message("dashboardMessage","LLR application submitted. ₹350 debited from wallet.",true);
    await loadWallet();await loadLlrApplications();
  }catch(err){message("dashboardMessage",err.message||"LLR submission failed.");}
  setBusy(e.currentTarget,false);
});
$("refreshLlr").addEventListener("click",loadLlrApplications);
$("llrHistory").addEventListener("click",async e=>{
  const b=e.target.closest(".llrPdf");if(!b)return;
  const {data,error}=await supabase.storage.from("partner-llr-results").createSignedUrl(b.dataset.path,60);
  if(error){message("dashboardMessage",error.message);return;}
  window.open(data.signedUrl,"_blank","noopener");
});

function showRechargeState(kind,title,detail){
  const el=$("rechargeState");if(!el)return;
  const icon=kind==="processing"?'<span class="recharge-spinner"></span>':kind==="complete"?'<span class="recharge-check">✓</span>':kind==="pending"?'<span class="recharge-pending-icon">…</span>':'<span class="recharge-error-icon">×</span>';
  el.className="recharge-state recharge-state-"+kind;
  el.innerHTML='<span class="recharge-state-icon">'+icon+'</span><span class="recharge-state-copy"><b>'+escapeHtml(title)+'</b><small>'+escapeHtml(detail)+'</small></span>';
}
$("rechargeForm").addEventListener("submit",async e=>{
  e.preventDefault();const form=e.currentTarget;setBusy(form,true);showRechargeState("processing","Creating secure payment","Please wait while we prepare your Cashfree checkout…");
  try{
    const amount=Number($("rechargeAmount").value);
    const result=await partnerAction({action:"create_order",amount});
    if(!result.payment_session_id) throw new Error("Cashfree did not return a payment session.");
    showRechargeState("processing","Opening payment gateway","Complete your payment securely. Wallet credit happens only after confirmation.");
    if(!cashfreeInstance) cashfreeInstance=window.Cashfree({mode:result.environment==="production"?"production":"sandbox"});
    await cashfreeInstance.checkout({paymentSessionId:result.payment_session_id,redirectTarget:"_self"});
  }catch(err){showRechargeState("rejected","Recharge could not be started",err.message||"Please try again.");}
  setBusy(form,false);
});
function documentMessage(text,ok=false){message("documentServiceMessage",text,ok);}
function showDocumentState(kind,text){
  const el=$("documentServiceMessage");
  const safe=escapeHtml(text);
  const icons={
    processing:'<span class="doc-state-spinner"></span>',
    complete:'<span class="doc-state-check">✓</span>',
    insufficient:'<span class="doc-state-wallet">₹</span>',
    rejected:'<span class="doc-state-cross">×</span>'
  };
  el.className="doc-state doc-state-"+kind;
  el.innerHTML='<span class="doc-state-icon">'+(icons[kind]||icons.rejected)+'</span><span class="doc-state-copy"><b>'+({processing:"Processing your request",complete:"Completed successfully",insufficient:"Insufficient wallet balance",rejected:"Request rejected"}[kind]||"Request failed")+'</b><small>'+safe+'</small></span>';
}
function documentFailureState(err){
  const detail=String(err?.message||"Document request failed.");
  if(/insufficient.*(wallet|balance)|wallet.*(insufficient|balance)/i.test(detail)){
    showDocumentState("insufficient",detail+" Please recharge your wallet and try again.");
  }else{
    showDocumentState("rejected",detail+" No additional charge was made unless a debit was already confirmed.");
  }
}
async function downloadPartnerDocument(orderId,payload,filename){
  const {data,error}=await supabase.functions.invoke("dlrc-fulfillment",{body:{action:"fulfill",order_id:orderId,...payload}});
  if(error) throw new Error(error.message||"Document fulfillment failed.");
  if(!(data instanceof Blob)) throw new Error(data?.error||"Provider did not return a PDF file.");
  if(data.size<100||data.type&&!data.type.includes("pdf")) throw new Error("Provider response is not a valid PDF.");
  const url=URL.createObjectURL(data),a=document.createElement("a");
  a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  await supabase.functions.invoke("dlrc-fulfillment",{body:{action:"confirm_download",order_id:orderId}});
}
$("partnerRcForm").addEventListener("submit",async e=>{
  e.preventDefault();const form=e.currentTarget;setBusy(form,true);showDocumentState("processing","Checking RC details and validating the provider PDF. Please wait…");
  try{
    const rcno=$("partnerRcNumber").value.trim().toUpperCase().replace(/[\\s-]/g,"");
    const cardtype=$("partnerRcCardType").value,chiptype=$("partnerRcChipType").value,server=$("partnerRcServer").value;
    if(!$("partnerRcConsent").checked) throw new Error("Authorization consent is required.");
    const {data:pf,error:pfError}=await supabase.functions.invoke("slv-rto-preflight",{body:{action:"preflight_rc",rcno,cardtype,chiptype,server,document_consent:true}});
    if(pfError) throw new Error(pf?.error||pfError.message||"RC verification failed.");
    if(!pf?.success||!pf.preflight_id) throw new Error(pf?.error||"Valid RC PDF was not returned. No wallet debit was made.");
    const {data:order,error:orderError}=await supabase.rpc("partner_create_document_order",{
      p_service_code:"rc_download",p_amount:50,p_document_payload:{rcno,cardtype,chiptype,server},p_preflight_id:pf.preflight_id
    });
    if(orderError) throw orderError;
    showDocumentState("processing","RC verified. ₹50 debited. Preparing your PDF…");
    await downloadPartnerDocument(order.order_id,{rcno,cardtype,chiptype,server},"RC-Card.pdf");
    await loadWallet();showDocumentState("complete","RC PDF downloaded. ₹50 deducted from your wallet.");
    form.reset();
  }catch(err){documentFailureState(err);}
  finally{setBusy(form,false);}
});
$("partnerDlForm").addEventListener("submit",async e=>{
  e.preventDefault();const form=e.currentTarget;setBusy(form,true);showDocumentState("processing","Checking DL details and preparing your document request…");
  try{
    const dlno=$("partnerDlNumber").value.trim().toUpperCase().replace(/\\s/g,""),dob=$("partnerDlDob").value.trim();
    if(!$("partnerDlConsent").checked) throw new Error("Authorization consent is required.");
    if(!/^[A-Z0-9]{8,20}$/.test(dlno)||!/^\\d{2}-\\d{2}-\\d{4}$/.test(dob)) throw new Error("Enter a valid DL number and DOB in DD-MM-YYYY format.");
    const {data:order,error:orderError}=await supabase.rpc("partner_create_document_order",{
      p_service_code:"dl_download",p_amount:50,p_document_payload:{dlno,dob},p_preflight_id:null
    });
    if(orderError) throw orderError;
    showDocumentState("processing","₹50 debited. Requesting your Driving Licence PDF…");
    await downloadPartnerDocument(order.order_id,{dlno,dob},"Driving-Licence.pdf");
    await loadWallet();showDocumentState("complete","Driving Licence PDF downloaded. ₹50 deducted from your wallet.");
    form.reset();
  }catch(err){documentFailureState(err);}
  finally{setBusy(form,false);}
});

async function verifyReturnedPayment(){
  const orderId=new URLSearchParams(location.search).get("order_id");
  if(!orderId||!/^slvpartner_[a-f0-9]{32}$/.test(orderId))return;
  history.replaceState({},document.title,location.pathname);
  try{
    const result=await partnerAction({action:"verify_payment",order_id:orderId});
    if(result.status==="success"){showRechargeState("complete","Recharge successful","Payment verified. Your wallet has been credited.");await loadWallet();}
    else if(result.status==="pending")showRechargeState("pending","Payment confirmation pending","Cashfree has not confirmed the payment yet. Refresh wallet activity shortly.");
    else showRechargeState("rejected","Payment not completed","No wallet credit was made. You can try again.");
  }catch(err){showRechargeState("rejected","Recharge verification failed",err.message||"Please refresh and check wallet activity.");}
}
(async()=>{
  const ok=await loadPartner();
  if(ok) await verifyReturnedPayment();
  else showAuth();
})();