(()=>{'use strict';
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const form=$('#resume-form');let step=0,mode='build',template='classic';
const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function addRepeat(type,data={}){const host=type==='education'?'#education-list':'#experience-list';const card=document.createElement('div');card.className='repeat-card';card.dataset.repeat=type;
const fields=type==='education'?[['qualification','Qualification','e.g. B.Com'],['institution','Institution','College / University'],['year','Passing year','2024'],['result','Result','CGPA / Percentage']]:[['role','Job title','e.g. Relationship Manager'],['company','Company','Company name'],['period','Duration','Jan 2023 – Nov 2024'],['details','Responsibilities','Key responsibilities']];
card.innerHTML='<div class="repeat-top"><span>'+ (type==='education'?'Education entry':'Experience entry')+'</span><button type="button" class="remove-row">Remove</button></div>'+fields.map(([name,label,ph])=>'<label>'+label+(name==='details'?'<textarea rows="3" data-field="'+name+'" maxlength="1200" placeholder="'+ph+'">'+esc(data[name])+'</textarea>':'<input data-field="'+name+'" maxlength="250" placeholder="'+ph+'" value="'+esc(data[name])+'">')+'</label>').join('');
card.querySelector('.remove-row').onclick=()=>{card.remove();updatePreview()};card.addEventListener('input',updatePreview);$(host).append(card);updatePreview()}
function val(name){return form.elements[name]?.value?.trim()||''}
function repeats(type){return $$('.repeat-card[data-repeat="'+type+'"]').map(c=>Object.fromEntries(Array.from(c.querySelectorAll('[data-field]')).map(el=>[el.dataset.field,el.value.trim()]))).filter(o=>Object.values(o).some(Boolean))}
function go(n){step=Math.max(0,Math.min(4,n));$$('.form-step').forEach((p,i)=>p.classList.toggle('active',i===step));$$('.step-tab').forEach((b,i)=>b.classList.toggle('active',i===step));$('#step-count').textContent='Step '+(step+1)+' of 5';$('#prev-step').disabled=step===0;$('#next-step').textContent=step===4?'Review & preview':'Continue →'}
function updateWatermark(){const host=$('#preview-watermark');if(!host)return;const name=val('fullName')||'SLV PREVIEW';const digits=(val('phone')||$('#resume-mobile')?.value||'').replace(/\D/g,'');const masked=digits.length>=4?' • '+digits.slice(0,2)+'******'+digits.slice(-2):'';const stamp=(name+masked+' • SLV PREVIEW').slice(0,100);if(!host.childElementCount){for(let i=0;i<24;i++){const span=document.createElement('span');span.className='watermark-stamp';host.append(span)}}host.querySelectorAll('.watermark-stamp').forEach(span=>{span.textContent=stamp})}
function updatePreview(){updateWatermark();const name=val('fullName')||'Your Name';$('#pv-name').textContent=name;const photo=$('#pv-photo');if(photo&&profilePhotoUrl){photo.src=profilePhotoUrl;photo.hidden=false}else if(photo){photo.removeAttribute('src');photo.hidden=true}$('#pv-headline').textContent=val('headline')||'Professional Title';$('#pv-contact').textContent=[val('location'),val('email'),val('phone'),val('website')].filter(Boolean).join(' · ')||'City · email@example.com · +91 phone';const summary=val('summary')||val('objective');$('#pv-summary').textContent=summary||'Your professional summary will appear here.';$('#pv-summary').classList.toggle('paper-placeholder',!summary);
const edu=repeats('education');$('#pv-education').innerHTML=edu.length?edu.map(x=>'<div class="paper-entry"><b>'+esc(x.qualification||'Qualification')+'</b><small>'+esc([x.institution,x.year,x.result].filter(Boolean).join(' · '))+'</small></div>').join(''):'<p class="paper-placeholder">Add your education details.</p>';
const exp=repeats('experience');$('#pv-experience').innerHTML=exp.length?exp.map(x=>'<div class="paper-entry"><b>'+esc(x.role||'Position')+' · '+esc(x.company)+'</b><small>'+esc(x.period)+'</small><p>'+esc(x.details)+'</p></div>').join(''):'<p class="paper-placeholder">Add your work experience.</p>';
const skills=val('skills');$('#pv-skills').textContent=skills||'Your skills will appear here.';$('#pv-skills').classList.toggle('paper-placeholder',!skills);
const extra=[val('languages')?'Languages: '+val('languages'):'',val('achievements')?'Achievements: '+val('achievements'):'',val('interests')?'Interests: '+val('interests'):''].filter(Boolean).join('\n');$('#pv-extra').textContent=extra;$('#pv-extra-wrap').hidden=!extra;
}
function switchMode(next){mode=next;$$('.choice-card').forEach(b=>b.classList.toggle('active',b.dataset.mode===next));form.hidden=next!=='build';$('#upload-panel').hidden=next!=='upload';}
$$('.choice-card').forEach(b=>b.addEventListener('click',()=>switchMode(b.dataset.mode)));
$$('.step-tab').forEach(b=>b.addEventListener('click',()=>go(Number(b.dataset.step))));
$('#prev-step').onclick=()=>go(step-1);$('#next-step').onclick=()=>{if(step===0&&!val('fullName')){form.elements.fullName.focus();form.elements.fullName.reportValidity?.();return}if(step<4)go(step+1);else{$('#resume-paper').scrollIntoView({behavior:'smooth',block:'center'})}};
$('#add-education').onclick=()=>addRepeat('education');$('#add-experience').onclick=()=>addRepeat('experience');
form.addEventListener('input',updatePreview);form.addEventListener('change',updatePreview);$('#resume-mobile').addEventListener('input',updateWatermark);
const templates=['classic','modern','ats','harvard','executive','minimal','corporate','elegant','compact','creative','professional','timeline','bold','academic','fresher','walnut-sidebar','rose-sidebar','classic-cv','slate-header','motion-two-column','green-fresher','teal-student','photo-profile','mono-executive','clean-summary','blue-fresher','navy-timeline','bordered-indian','sage-sidebar'];
$$('.template-btn').forEach(b=>b.onclick=()=>{template=templates.includes(b.dataset.template)?b.dataset.template:'classic';$$('.template-btn').forEach(x=>x.classList.toggle('active',x===b));$('#resume-paper').className='paper template-'+template});
$('#generate-ai').onclick=async()=>{
 const status=$('#ai-status'),button=$('#generate-ai');
 if(!$('#ai-consent').checked){status.textContent='Please provide consent before sending details to Google Gemini.';return}
 const data=collectResume();
 if(!data.personal.fullName||(!data.summary&&!data.objective&&!data.experience.length&&!data.skills)){status.textContent='Add your name and some career, education, experience or skills details first.';return}
 button.disabled=true;status.textContent='Gemini is preparing your resume wording…';
 try{
  const session=await ensureGuestSession();
  await callResumeApi({action:'save',...session,resume_data:data,template,mode});
  const result=await callResumeApi({action:'generate_ai',...session,resume_data:data,consent:true});
  if(!result.resume_data)throw Error('AI did not return a usable resume. Your original details are unchanged.');
  const ai=result.resume_data;
  if(typeof ai.headline==='string'&&ai.headline.trim())form.elements.headline.value=ai.headline.slice(0,120);
  if(typeof ai.summary==='string')form.elements.summary.value=ai.summary.slice(0,1800);
  if(typeof ai.objective==='string')form.elements.objective.value=ai.objective.slice(0,900);
  if(Array.isArray(ai.experience_bullets)){
   const cards=$$('.repeat-card[data-repeat="experience"]');
   ai.experience_bullets.slice(0,cards.length).forEach((bullets,i)=>{if(typeof bullets==='string'&&bullets.trim())cards[i].querySelector('[data-field="details"]').value=bullets.slice(0,1200)});
  }
  updatePreview();$('#ai-state').textContent='AI available';$('#ai-state').classList.add('ai-ready');status.textContent='AI draft ready. Review every line and correct anything inaccurate before payment.';
 }catch(err){status.textContent=err.message||'AI is unavailable. You can continue with your original resume.'}
 finally{button.disabled=false}
};
let profilePhotoUrl='';
$('#profile-photo').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;if(!['image/jpeg','image/png','image/webp'].includes(file.type)){e.target.value='';$('#upload-status').textContent='Choose a JPG, PNG or WebP image.';return}if(file.size>2*1024*1024){e.target.value='';$('#upload-status').textContent='Photo must be 2 MB or smaller.';return}profilePhotoUrl=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=reject;reader.readAsDataURL(file)});$('#profile-photo-thumb').src=profilePhotoUrl;$('#profile-photo-name').textContent=file.name;$('#photo-upload-preview').hidden=false;updatePreview()});
$('#remove-profile-photo').onclick=()=>{profilePhotoUrl='';$('#profile-photo').value='';$('#profile-photo-thumb').removeAttribute('src');$('#photo-upload-preview').hidden=true;updatePreview()};
const supabaseUrl='https://fvjtbefsuzhrjimpmdop.supabase.co';
const supabaseKey='sb_publishable_ntLQ0BhfjcRnkxjt6xmRAQ_tBl5LtGD';
let guestSession=null;
let pendingCheckout=null;
async function callResumeApi(payload){
 const response=await fetch(supabaseUrl+'/functions/v1/slv-resume',{method:'POST',headers:{'Content-Type':'application/json','apikey':supabaseKey},body:JSON.stringify(payload)});
 const result=await response.json().catch(()=>({}));
 if(!response.ok||result.error)throw Error(result.error||'Resume service is temporarily unavailable.');
 return result;
}
function collectResume(){
 return {personal:{fullName:val('fullName'),phone:val('phone'),email:val('email'),location:val('location'),website:val('website'),headline:val('headline')},summary:val('summary'),objective:val('objective'),education:repeats('education'),experience:repeats('experience'),skills:val('skills'),languages:val('languages'),achievements:val('achievements'),interests:val('interests'),fresher:!!form.elements.fresher?.checked};
}
async function ensureGuestSession(){if(guestSession)return guestSession;const created=await callResumeApi({action:'create_session'});guestSession={session_id:created.session_id,access_token:created.access_token};return guestSession}
async function startCheckout(){
 const status=$('#resume-payment-status'),mobile=$('#resume-mobile').value.replace(/\D/g,'');
 if(!val('fullName')){switchMode('build');go(0);form.elements.fullName.focus();status.textContent='Enter your full name before continuing.';return}
 if(!/^[6-9][0-9]{9}$/.test(mobile)){status.textContent='Enter a valid 10-digit Indian mobile number.';$('#resume-mobile').focus();return}
 const buttons=[$('#download-pdf'),$('#preview-print')];buttons.forEach(b=>b.disabled=true);
 try{
  status.textContent='Saving your resume securely…';
  const session=await ensureGuestSession(),data=collectResume();
  await callResumeApi({action:'save',...session,resume_data:data,template,mode});
  status.textContent='Preparing secure payment…';
  let payment=pendingCheckout;
  if(!payment){
   const paymentKey='resume_'+Array.from(crypto.getRandomValues(new Uint8Array(16))).map(b=>b.toString(16).padStart(2,'0')).join('');
   payment=await callResumeApi({action:'create_payment',...session,resume_data:data,template,mode,idempotency_key:paymentKey,customer_mobile:mobile,customer_name:data.personal.fullName,customer_email:data.personal.email});
   pendingCheckout=payment;
  }
  if(!window.Cashfree)throw Error('Payment window could not load. Please refresh and retry.');
  const cashfree=Cashfree({mode:payment.environment==='production'?'production':'sandbox'});
  status.textContent='Complete payment in the secure Cashfree window. If you close it, retry to reopen the same order.';
  await cashfree.checkout({paymentSessionId:payment.payment_session_id,redirectTarget:'_modal'});
  status.textContent='Verifying payment with Cashfree…';
  const verified=await callResumeApi({action:'verify_payment',...session,order_id:payment.order_id});
  if(verified.success&&verified.payment_status==='success'){
   pendingCheckout=null;
   status.textContent='Payment verified. Opening your PDF print dialog…';
   window.print();
  }else{
   if(['failed','expired','cancelled','terminated'].includes(String(verified.payment_status||'').toLowerCase()))pendingCheckout=null;
   throw Error(verified.error||'Payment is not confirmed. The same payment order is retained; do not create another payment.');
  }
 }catch(err){status.textContent=err.message||'Could not complete checkout. Please retry.'}
 finally{buttons.forEach(b=>b.disabled=false)}
}
$('#download-pdf').onclick=startCheckout;$('#preview-print').onclick=startCheckout;
async function extractPdf(file){if(!window.pdfjsLib)throw Error('PDF reader is still loading. Please try again.');pdfjsLib.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';const doc=await pdfjsLib.getDocument({data:await file.arrayBuffer()}).promise;let out=[];for(let i=1;i<=Math.min(doc.numPages,12);i++){const page=await doc.getPage(i),content=await page.getTextContent();out.push(content.items.map(x=>x.str).join(' '))}return out.join('\n')}
$('#resume-file').addEventListener('change',async e=>{const f=e.target.files[0];if(!f)return;const status=$('#upload-status');if(f.size>5*1024*1024){status.textContent='File exceeds 5 MB.';e.target.value='';return}status.textContent='Extracting text locally…';try{let text;if(f.type==='application/pdf'||f.name.toLowerCase().endsWith('.pdf'))text=await extractPdf(f);else{if(!window.mammoth)throw Error('DOCX reader is still loading. Please try again.');const result=await mammoth.extractRawText({arrayBuffer:await f.arrayBuffer()});text=result.value}$('#extracted-text').value=text.slice(0,20000);status.textContent='Text extracted. Review it carefully before continuing.'}catch(err){status.textContent=err.message||'Could not read this file.'}});
$('#use-extracted').onclick=()=>{const text=$('#extracted-text').value.trim();if(!text){$('#upload-status').textContent='No text to use yet.';return}switchMode('build');mode='upload';$('.choice-card').forEach(b=>b.classList.toggle('active',b.dataset.mode==='upload'));go(0);form.elements.summary.value=text.slice(0,1800);updatePreview();$('#upload-status').textContent='Text extracted locally. Add your full name and check each section, then continue to payment.';form.elements.fullName.focus()};
addRepeat('education');addRepeat('experience');go(0);updatePreview();
})();


