import {createClient} from "https://esm.sh/@supabase/supabase-js@2.57.0";
import {FaceLandmarker,PoseLandmarker,FilesetResolver} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const db=createClient("https://fvjtbefsuzhrjimpmdop.supabase.co","sb_publishable_ntLQ0BhfjcRnkxjt6xmRAQ_tBl5LtGD");
let slvRejectDialog=null;
function showRejectPopup(message){
 const text=String(message||"Document rejected. Please check and try again.");
 if(!slvRejectDialog){
  const overlay=document.createElement("div");
  overlay.id="slv-reject-dialog";
  overlay.style.cssText="position:fixed;inset:0;z-index:2147483001;background:rgba(15,23,42,.58);display:none;align-items:center;justify-content:center;padding:20px;";
  const card=document.createElement("div");
  card.style.cssText="width:min(100%,520px);background:#fff;border-radius:20px;padding:24px;box-shadow:0 18px 60px rgba(0,0,0,.28);font:16px Arial,sans-serif;color:#24364b;";
  const heading=document.createElement("div");heading.textContent="Please check";heading.style.cssText="font-size:20px;font-weight:700;margin-bottom:14px;";
  const body=document.createElement("p");body.id="slv-reject-dialog-message";body.style.cssText="font-size:16px;line-height:1.5;margin:0 0 22px;white-space:pre-line;";
  const ok=document.createElement("button");ok.type="button";ok.textContent="OK";ok.style.cssText="display:block;margin-left:auto;min-width:88px;padding:12px 20px;border:0;border-radius:10px;background:#0758b8;color:#fff;font-size:16px;font-weight:700;";
  ok.addEventListener("click",event=>{event.preventDefault();event.stopPropagation();overlay.style.display="none";});
  overlay.addEventListener("click",event=>{if(event.target===overlay)overlay.style.display="none";});
  card.append(heading,body,ok);overlay.append(card);document.body.append(overlay);slvRejectDialog=overlay;
 }
 slvRejectDialog.querySelector("#slv-reject-dialog-message").textContent=text;
 slvRejectDialog.style.display="flex";
}
let dobProcessingActive=false,dobOcrProgressHandler=null;
const $=id=>document.getElementById(id),form=$("pan-customer-form"),msg=$("pan-form-message"),btn=$("pan-submit-btn");
const panVerifyConsentRow=$("pan-aadhaar-verify-consent-row"),panVerifyConsent=$("pan-aadhaar-verify-consent"),requestTypeField=$("request_type");
function syncPanVerifyConsentVisibility(){
 const isNewPan=String(requestTypeField?.value||"new_pan")==="new_pan";
 if(panVerifyConsentRow)panVerifyConsentRow.style.display=isNewPan?"block":"none";
 if(!isNewPan&&panVerifyConsent)panVerifyConsent.checked=false;
}
syncPanVerifyConsentVisibility();
requestTypeField?.addEventListener("change",syncPanVerifyConsentVisibility);

function setProcessing(show,title="Please wait",detail="Your request is being processed securely.",percent=null,result="processing"){
 const isDobStage=/DOB|date of birth|applicant details|matched|mismatch/i.test(String(title||""));
 if(dobProcessingActive&&!isDobStage)return;
 const overlay=$("slv-process-overlay");
 if(!overlay)return;
 $("slv-process-title").textContent=title;
 $("slv-process-detail").textContent=detail;
 const value=Number.isFinite(Number(percent))?Math.max(0,Math.min(100,Number(percent))):null;
 const pct=$("slv-process-percent"),bar=$("slv-process-progress"),mark=$("slv-process-result");
 if(pct)pct.textContent=value===null?"In progress":Math.round(value)+"%";
 if(bar)bar.style.width=value===null?"38%":value+"%";
 const ring=$("slv-process-ring"),ringPct=$("slv-process-ring-percent");
 if(ring)ring.style.setProperty("--slv-progress",(value===null?8:value)+"%");
 if(ringPct)ringPct.textContent=value===null?"…":Math.round(value)+"%";
 overlay.classList.toggle("result-success",result==="success");
 overlay.classList.toggle("result-mismatch",result==="mismatch");
 if(mark){mark.textContent=result==="success"?"✓":result==="mismatch"?"×":"";mark.setAttribute("aria-hidden",result==="processing"?"true":"false");}
 overlay.classList.toggle("active",!!show);
 overlay.style.setProperty("display",show?"flex":"none","important");
 if(show){
  overlay.style.setProperty("position","fixed","important");
  overlay.style.setProperty("inset","0","important");
  overlay.style.setProperty("z-index","2147483000","important");
  overlay.style.setProperty("visibility","visible","important");
 }
 overlay.setAttribute("aria-hidden",show?"false":"true");
}
const selected={},faceState={valid:false,checking:false};let detector=null,poseDetector=null,finalizedRequestId="",finalizedServiceCode="",photoCropper=null,cropSourceUrl="",activeCropSlot="applicant_photo",pendingPanPayment=null;
const slots=["applicant_photo","applicant_signature","dob_proof","aadhaar_front","aadhaar_back","guardian_signature","supporting_doc_1","supporting_doc_2","supporting_doc_3"];
const maxBytes=8*1024*1024;
const aadhaarNumberInput=$("entered_aadhaar_number");
if(aadhaarNumberInput){
 const formatAadhaarNumber=()=>{
  const digits=aadhaarNumberInput.value.replace(/\D/g,"").slice(0,12);
  const formatted=digits.match(/.{1,4}/g)?.join(" ")||"";
  if(aadhaarNumberInput.value!==formatted)aadhaarNumberInput.value=formatted;
  const help=$("aadhaar-number-help");
  if(help)help.textContent=digits.length+" / 12 digits entered";
  documentChecks.aadhaar_front.valid=false;
  aadhaarFrontNumber=null;
  if($("aadhaar_front_state")?.textContent.startsWith("✓"))$("aadhaar_front_state").textContent="Aadhaar number changed — upload the document again to verify";
  if($("aadhaar_back_state")?.textContent.startsWith("✓")){$("aadhaar_back_state").textContent="Aadhaar number changed — verify again";documentChecks.aadhaar_back.valid=false;}
 };
 aadhaarNumberInput.addEventListener("input",formatAadhaarNumber);
 aadhaarNumberInput.addEventListener("paste",()=>requestAnimationFrame(formatAadhaarNumber));
}
// Register file selection handling immediately, before optional page setup.
// This ensures the filename/status UI still updates if a later enhancement fails.
document.addEventListener("change",async event=>{
 const input=event.target;
 const slot=input?.id;
 if(!slots.includes(slot)||input.type!=="file")return;
 const file=input.files?.[0]||null;
 selected[slot]=file;
 const state=$(slot+"_state");
 if(state)state.textContent=file?file.name+" · "+(file.size/1024/1024).toFixed(2)+" MB":"Not selected";
 if(!file)return;
 if(file.size>maxBytes){
  msg.textContent="Each file must be 8 MB or smaller.";
  input.value="";selected[slot]=null;
  if(state)state.textContent="File too large";
  showRejectPopup(msg.textContent);return;
 }
 try{
  if(slot==="applicant_photo"||slot==="applicant_signature"||slot==="guardian_signature"){
   if(slot==="applicant_photo")faceState.valid=false;
   openPhotoCropper(file,slot);return;
  }
  if(slot==="dob_proof")await verifyDobProof(file);
  if(slot==="aadhaar_front"||slot==="aadhaar_back")await verifyAadhaarClarity(file,slot);
 }catch(error){
  console.error("Document selection handler failed:",error);
  if(state)state.textContent="Could not process file — please select again";
  showRejectPopup(error?.message||"Could not process the selected file. Please try again.");
 }
},true);
function moveTrailingInitialToMiddle(){}
function buildAadhaarName(){
 moveTrailingInitialToMiddle();
 const first=$("pan_first_name").value.trim(),middle=$("pan_middle_name").value.trim(),last=$("pan_last_name").value.trim();
 const full=[last,first,middle].filter(Boolean).join(" ").replace(/\s+/g," ").trim();
 $("applicant_name").value=full;
 return full;
}
function hasOnlyLettersAndSpaces(value){return /^[A-Za-z\s]*$/.test(String(value||""));}
function hasValidNameWords(value){
 const words=String(value||"").trim().split(/\s+/u).filter(Boolean);
 return hasOnlyLettersAndSpaces(value)&&words.length>0&&words.every(word=>word.length>=3);
}
function resetAadhaarNameCheck(){
 const input=$("aadhaar_front");
 if(input?.files?.length){
  input.value="";selected.aadhaar_front=null;documentChecks.aadhaar_front.valid=false;
  documentChecks.aadhaar_front.checking=false;aadhaarFrontNumber=null;
  $("aadhaar_front_state").textContent="Name changed — upload Aadhaar again";
  if($("aadhaar_back")){$("aadhaar_back").value="";selected.aadhaar_back=null;documentChecks.aadhaar_back.valid=false;$("aadhaar_back_state").textContent="Not required yet";}
  aadhaarNeedsBack=true;$("aadhaar_back_card").hidden=true;$("aadhaar_back").required=false;
 }
}
for(const id of ["pan_first_name","pan_middle_name","pan_last_name"]){
 const field=$(id);
 function validateNameField(showMessage){
  let error="";
  if(!hasOnlyLettersAndSpaces(field.value))error="Only English letters and spaces are allowed.";
  else if(id!=="pan_middle_name"&&(!field.value.trim()||!hasValidNameWords(field.value)))error=(id==="pan_first_name"?"First Name":"Last Name")+" is required; every word must contain at least 3 letters.";
  field.setCustomValidity(error);
  if(error&&showMessage)field.reportValidity();
  return !error;
 }
 field.addEventListener("input",()=>{
  const previous=$("applicant_name").value;
  const next=buildAadhaarName();
  if(previous!==next)resetAadhaarNameCheck();
  validateNameField(false);
 });
 field.addEventListener("blur",()=>{validateNameField(false);});
}

function ageIsMinor(dob){if(!dob)return false;const d=new Date(dob+"T00:00:00"),now=new Date();const cut=new Date(now.getFullYear()-18,now.getMonth(),now.getDate());return d>cut;}
function updateMinor(){const minor=ageIsMinor($("pan-dob").value);$("pan-guardian-section").hidden=!minor;$("guardian-signature-card").hidden=!minor;$("dob-proof-card").hidden=false;$("dob_proof").required=!minor;$("dob-proof-type").required=!minor;$("signature-title").textContent=minor?"Applicant signature (optional)":"Applicant signature *";$("applicant_signature").required=!minor;$("guardian_signature").required=minor;for(const n of ["guardian_name","guardian_relationship","guardian_mobile"])form.elements[n].required=minor;}
$("pan-dob").max=new Date().toISOString().slice(0,10);
const dobDisplay=$("pan-dob-display");
function formatDobDisplay(raw){
 const digits=String(raw||"").replace(/\D/g,"").slice(0,8);
 if(digits.length<=2)return digits;
 if(digits.length<=4)return digits.slice(0,2)+"/"+digits.slice(2);
 return digits.slice(0,2)+"/"+digits.slice(2,4)+"/"+digits.slice(4);
}
function syncDobDisplay(){
 const raw=String(dobDisplay.value||"");
 const caret=dobDisplay.selectionStart??raw.length;
 const digitsBeforeCaret=raw.slice(0,caret).replace(/\D/g,"").length;
 const digits=raw.replace(/\D/g,"").slice(0,8);
 const formatted=formatDobDisplay(digits);
 if(dobDisplay.value!==formatted){
  dobDisplay.value=formatted;
  const slashCount=(digitsBeforeCaret>=2?1:0)+(digitsBeforeCaret>=4?1:0);
  const newCaret=Math.min(formatted.length,digitsBeforeCaret+slashCount);
  try{dobDisplay.setSelectionRange(newCaret,newCaret);}catch{}
 }
 $("pan-dob").value="";
 dobDisplay.setCustomValidity("");
 if(digits.length!==8)return;
 const day=Number(digits.slice(0,2)),month=Number(digits.slice(2,4)),year=Number(digits.slice(4,8));
 const d=new Date(year,month-1,day);
 const valid=year>=1900&&d.getFullYear()===year&&d.getMonth()===month-1&&d.getDate()===day;
 if(!valid){dobDisplay.setCustomValidity("Enter a valid date in DD/MM/YYYY format.");return;}
 const iso=year+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0");
 if(iso>$("pan-dob").max){dobDisplay.setCustomValidity("Date of birth cannot be in the future.");return;}
 $("pan-dob").value=iso;
 $("pan-dob").dispatchEvent(new Event("change",{bubbles:true}));
}
dobDisplay.addEventListener("input",syncDobDisplay);
dobDisplay.addEventListener("change",syncDobDisplay);
dobDisplay.addEventListener("blur",syncDobDisplay);
dobDisplay.addEventListener("paste",()=>requestAnimationFrame(syncDobDisplay));
dobDisplay.addEventListener("beforeinput",event=>{if(event.inputType==="insertText"&&event.data&&!/^[0-9]+$/.test(event.data))event.preventDefault();});
// Capture input at document level as a fallback for mobile keyboards and pasted values.
document.addEventListener("input",event=>{
 if(event.target!==dobDisplay)return;
 const raw=dobDisplay.value,caret=dobDisplay.selectionStart??raw.length;
 const count=raw.slice(0,caret).replace(/\D/g,"").length;
 const digits=raw.replace(/\D/g,"").slice(0,8);
 const formatted=formatDobDisplay(digits);
 if(dobDisplay.value!==formatted){
  dobDisplay.value=formatted;
  const slashCount=(count>=2?1:0)+(count>=4?1:0);
  try{dobDisplay.setSelectionRange(Math.min(formatted.length,count+slashCount),Math.min(formatted.length,count+slashCount));}catch{}
 }
 syncDobDisplay();
},true);
dobDisplay.addEventListener("blur",()=>{syncDobDisplay();moveTrailingInitialToMiddle();buildAadhaarName();});
$("pan-dob").addEventListener("change",()=>{updateMinor();if(selected.dob_proof)verifyDobProof(selected.dob_proof);});
updateMinor();
async function getDetector(){if(detector)return detector;const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");detector=await FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",delegate:"CPU"},runningMode:"IMAGE",numFaces:2,outputFaceBlendshapes:false,outputFacialTransformationMatrixes:true});return detector;}
async function getPoseDetector(){
 if(poseDetector)return poseDetector;
 const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");
 poseDetector=await PoseLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task",delegate:"CPU"},runningMode:"IMAGE",numPoses:1});
 return poseDetector;
}
function headShouldersCheck(img,faceResult,poseResult){
 if(img.naturalHeight/img.naturalWidth<1.15)return {ok:false,reason:"Use a portrait-oriented passport photo, not a landscape or full-body photo."};
 const face=faceResult?.[0];if(!face?.length)return {ok:false,reason:"Face framing could not be checked. Upload a passport-style head-and-shoulders photo."};
 const top=Math.min(...face.map(p=>p.y)),bottom=Math.max(...face.map(p=>p.y)),left=Math.min(...face.map(p=>p.x)),right=Math.max(...face.map(p=>p.x));
 const faceH=bottom-top,faceW=right-left,centerY=(top+bottom)/2;
 if(top<.015||top>.22||faceH<.28||faceH>.62||faceW<.18||faceW>.62||centerY<.22||centerY>.58)
  return {ok:false,reason:"Photo must show the head clearly with shoulders and upper chest, passport-photo framing. Avoid distant or full-body photos."};
 const pose=poseResult?.[0];if(!pose||pose.length<25)return {ok:false,reason:"Both shoulders are not clearly visible. Upload a head-and-shoulders photo."};
 const ls=pose[11],rs=pose[12],lh=pose[23],rh=pose[24];
 const visible=p=>p&&Number(p.visibility??1)>.5&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
 if(!visible(ls)||!visible(rs))return {ok:false,reason:"Both shoulders must be visible. Upload a passport-style head-and-shoulders photo."};
 const shoulderY=(ls.y+rs.y)/2,shoulderWidth=Math.abs(ls.x-rs.x);
 if(shoulderY<.42||shoulderY>.86||shoulderWidth<.35||shoulderWidth>.95)
  return {ok:false,reason:"Frame the photo from the head to the shoulders and upper chest. Keep both shoulders visible."};
 if(centerY>shoulderY-.10)return {ok:false,reason:"Keep the full head above the shoulders in the photo."};
 const hipsVisible=visible(lh)&&visible(rh)&&((lh.y+rh.y)/2)<.96;
 if(hipsVisible)return {ok:false,reason:"Photo shows too much body. Upload a closer head-and-shoulders passport-style photo, not a half-body or full-body photo."};
 return {ok:true,reason:"Passport-style head-and-shoulders framing detected."};
}
function faceCheck(input,w,h){
  let faces=Array.isArray(input)?input:[];
  // MediaPipe normally returns an array of faces, each containing landmark points.
  // Also accept a single face's flat landmark array for compatibility.
  if(faces.length && faces[0] && !Array.isArray(faces[0]) && typeof faces[0].x==="number") faces=[faces];
  if(faces.length!==1) return {ok:false,reason:faces.length===0?"No face detected. Use a clear, front-facing photo with the full face visible.":"More than one face detected. Exactly one face must be visible."};
  const p=faces[0];
  if(!p || p.length<264) return {ok:false,reason:"Face landmarks are incomplete. Please choose another clear photo."};
  const left=p[33],right=p[263],nose=p[1],chin=p[152];
  if(!left||!right||!nose||!chin) return {ok:false,reason:"Could not locate facial landmarks. Please choose another photo."};
  const eyeMidY=(left.y+right.y)/2,eyeDist=Math.hypot(right.x-left.x,right.y-left.y);
  const yaw=Math.abs(nose.x-(left.x+right.x)/2)/Math.max(eyeDist,.001);
  const roll=Math.abs(left.y-right.y)/Math.max(eyeDist,.001);
  const pitch=(nose.y-eyeMidY)/Math.max(chin.y-eyeMidY,.001);
  const xs=p.map(x=>x.x),ys=p.map(x=>x.y),fw=Math.max(...xs)-Math.min(...xs),fh=Math.max(...ys)-Math.min(...ys);
  if(fw*w<80||fh*h<80)return {ok:false,reason:"Move closer so the face is clearly visible."};
  if(yaw>.22)return {ok:false,reason:"Face is turned sideways. Look straight at the camera."};
  if(roll>.14)return {ok:false,reason:"Keep your head straight; do not tilt it."};
  if(pitch<.25||pitch>.68)return {ok:false,reason:"Keep your head level and look directly at the camera."};
  return {ok:true,reason:"One front-facing, straight face detected."};
}
function photoQualityCheck(img,input){
  const faces=Array.isArray(input)?input:[];
  const points=faces.length&&faces[0]&&typeof faces[0].x==="number"?faces:faces[0];
  if(!points||!points.length)return {ok:false,reason:"Could not assess photo clarity. Please choose another photo."};
  if(img.naturalWidth<250||img.naturalHeight<250)return {ok:false,reason:"Photo resolution is too low. Upload a larger, clear photo (at least 250 × 250 pixels)."};
  const xs=points.map(p=>p.x*img.naturalWidth),ys=points.map(p=>p.y*img.naturalHeight);
  const x0=Math.max(0,Math.min(...xs)),x1=Math.min(img.naturalWidth,Math.max(...xs));
  const y0=Math.max(0,Math.min(...ys)),y1=Math.min(img.naturalHeight,Math.max(...ys));
  const fw=x1-x0,fh=y1-y0;
  if(fw<100||fh<100)return {ok:false,reason:"Face is too small or unclear. Upload a closer photo."};
  const padX=fw*.10,padY=fh*.10,cx=Math.max(0,x0-padX),cy=Math.max(0,y0-padY);
  const cw=Math.min(img.naturalWidth-cx,fw+padX*2),ch=Math.min(img.naturalHeight-cy,fh+padY*2);
  const scale=Math.min(1,256/Math.max(cw,ch)),canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(cw*scale));canvas.height=Math.max(1,Math.round(ch*scale));
  const ctx=canvas.getContext("2d",{willReadFrequently:true});
  ctx.drawImage(img,cx,cy,cw,ch,0,0,canvas.width,canvas.height);
  const data=ctx.getImageData(0,0,canvas.width,canvas.height).data,w=canvas.width,h=canvas.height;
  const gray=new Float32Array(w*h);let sum=0,sum2=0;
  for(let i=0,j=0;i<data.length;i+=4,j++){
    const v=.299*data[i]+.587*data[i+1]+.114*data[i+2];gray[j]=v;sum+=v;sum2+=v*v;
  }
  const count=gray.length,mean=sum/count,contrast=Math.sqrt(Math.max(0,sum2/count-mean*mean));
  if(mean<42)return {ok:false,reason:"Photo is too dark. Upload a well-lit photo where the face is clearly visible."};
  if(mean>224)return {ok:false,reason:"Photo is overexposed. Reduce the brightness and upload a clear photo."};
  if(contrast<17)return {ok:false,reason:"Face details are not clear enough. Upload a sharper photo with better lighting."};
  let lapSum=0,lapSum2=0,n=0;
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x,v=4*gray[i]-gray[i-1]-gray[i+1]-gray[i-w]-gray[i+w];
    lapSum+=v;lapSum2+=v*v;n++;
  }
  const blurScore=n?lapSum2/n-(lapSum/n)**2:0;
  if(blurScore<10)return {ok:false,reason:"Photo is too blurred to identify facial details. Please upload a clearer photo."};
  return {ok:true,reason:"Photo clarity, lighting and resolution are acceptable."};
}

const documentChecks={dob_proof:{valid:false,checking:false},aadhaar_front:{valid:false,checking:false},aadhaar_back:{valid:false,checking:false}};
let aadhaarFrontNumber=null,aadhaarNeedsBack=true;
let ocrWorkerPromise=null,pdfjsPromise=null;
async function getOcrWorker(){
 if(!ocrWorkerPromise){
  ocrWorkerPromise=import("https://esm.sh/tesseract.js@5.1.1")
   .then(async m=>m.createWorker("eng+tel",1,{
    logger:message=>{if(typeof dobOcrProgressHandler==="function")dobOcrProgressHandler(message);},
    errorHandler:error=>{if(typeof dobOcrProgressHandler==="function")dobOcrProgressHandler({status:"OCR engine error",progress:0,error});}
   }))
   .catch(error=>{ocrWorkerPromise=null;throw new Error("DOB reading engine could not start. Check internet connection and try again. "+(error?.message||""));});
 }
 return ocrWorkerPromise;
}
async function getPdfJs(){
 if(!pdfjsPromise)pdfjsPromise=import("https://esm.sh/pdfjs-dist@4.10.38/legacy/build/pdf.mjs").then(m=>{m.GlobalWorkerOptions.workerSrc="https://cdnjs.cloudflare.com/ajax/libs/pdf.js/4.10.38/pdf.worker.min.mjs";return m;});
 return pdfjsPromise;
}
async function filePagesForCheck(file,maxPages=3){
 if(file.type==="application/pdf"){
  const pdfjs=await getPdfJs(),pdf=await pdfjs.getDocument({data:await file.arrayBuffer()}).promise,pages=[];
  for(let n=1;n<=Math.min(pdf.numPages,maxPages);n++){
   const page=await pdf.getPage(n),viewport=page.getViewport({scale:1.5}),canvas=document.createElement("canvas");
   canvas.width=Math.round(viewport.width);canvas.height=Math.round(viewport.height);
   await page.render({canvasContext:canvas.getContext("2d"),viewport}).promise;
   pages.push(canvas);
  }
  return pages;
 }
 const img=new Image(),url=URL.createObjectURL(file);
 try{await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url;});const canvas=document.createElement("canvas");canvas.width=img.naturalWidth;canvas.height=img.naturalHeight;canvas.getContext("2d").drawImage(img,0,0);return [canvas];}
 finally{URL.revokeObjectURL(url);}
}
function enhanceDobProofForOcr(source){
 // Keep OCR canvases mobile-friendly: large phone photos previously expanded
 // to 25 MP and could exhaust browser memory before Tesseract started.
 const longest=Math.max(source.width,source.height),scale=Math.min(1.5,2600/Math.max(1,longest));
 const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(source.width*scale));canvas.height=Math.max(1,Math.round(source.height*scale));
 const ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw new Error("Could not prepare the DOB proof image. Please upload a JPG, PNG or PDF.");
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";ctx.drawImage(source,0,0,canvas.width,canvas.height);
 const image=ctx.getImageData(0,0,canvas.width,canvas.height),d=image.data;
 for(let i=0;i<d.length;i+=4){const gray=.299*d[i]+.587*d[i+1]+.114*d[i+2];const value=Math.max(0,Math.min(255,(gray-118)*1.28+128));d[i]=d[i+1]=d[i+2]=value;}
 ctx.putImageData(image,0,0);return canvas;
}
function createDobOcrVariants(source){
 const longest=Math.max(source.width,source.height),scale=Math.min(1,2600/Math.max(1,longest));
 const original=document.createElement("canvas");
 original.width=Math.max(1,Math.round(source.width*scale));original.height=Math.max(1,Math.round(source.height*scale));
 const originalCtx=original.getContext("2d",{willReadFrequently:true});
 originalCtx.imageSmoothingEnabled=true;originalCtx.imageSmoothingQuality="high";originalCtx.drawImage(source,0,0,original.width,original.height);
 const enhanced=enhanceDobProofForOcr(source),threshold=document.createElement("canvas");
 threshold.width=original.width;threshold.height=original.height;
 const ctx=threshold.getContext("2d",{willReadFrequently:true});ctx.drawImage(original,0,0);
 const image=ctx.getImageData(0,0,threshold.width,threshold.height),data=image.data,histogram=new Array(256).fill(0);
 for(let i=0;i<data.length;i+=4){const gray=Math.max(0,Math.min(255,Math.round(.299*data[i]+.587*data[i+1]+.114*data[i+2])));data[i]=data[i+1]=data[i+2]=gray;histogram[gray]++;}
 const total=threshold.width*threshold.height;let sum=0;for(let i=0;i<256;i++)sum+=i*histogram[i];
 let sumBackground=0,weightBackground=0,bestVariance=-1,cutoff=128;
 for(let i=0;i<256;i++){weightBackground+=histogram[i];if(!weightBackground)continue;const weightForeground=total-weightBackground;if(!weightForeground)break;sumBackground+=i*histogram[i];const meanBackground=sumBackground/weightBackground,meanForeground=(sum-sumBackground)/weightForeground,variance=weightBackground*weightForeground*(meanBackground-meanForeground)**2;if(variance>bestVariance){bestVariance=variance;cutoff=i;}}
 for(let i=0;i<data.length;i+=4){const value=data[i]>=cutoff?255:0;data[i]=data[i+1]=data[i+2]=value;}
 ctx.putImageData(image,0,0);
 const rotated=document.createElement("canvas");rotated.width=original.height;rotated.height=original.width;
 const rotatedCtx=rotated.getContext("2d");rotatedCtx.translate(rotated.width/2,rotated.height/2);rotatedCtx.rotate(Math.PI/2);rotatedCtx.drawImage(original,-original.width/2,-original.height/2);
 return [original,enhanced,threshold,rotated];
}
function assessDocumentCanvas(canvas){
 const w=canvas.width,h=canvas.height;
 if(Math.min(w,h)<160||w*h<70000)return {ok:false,reason:"Aadhaar image is too small to read. Upload a larger image or take the photo closer, keeping the full card visible."};
 const scale=Math.min(1,700/Math.max(w,h)),cw=Math.max(1,Math.round(w*scale)),ch=Math.max(1,Math.round(h*scale)),sample=document.createElement("canvas");
 sample.width=cw;sample.height=ch;const ctx=sample.getContext("2d",{willReadFrequently:true});ctx.drawImage(canvas,0,0,cw,ch);
 const d=ctx.getImageData(0,0,cw,ch).data,g=new Float32Array(cw*ch);let sum=0,sum2=0;
 for(let i=0,j=0;i<d.length;i+=4,j++){const v=.299*d[i]+.587*d[i+1]+.114*d[i+2];g[j]=v;sum+=v;sum2+=v*v;}
 const mean=sum/g.length,contrast=Math.sqrt(Math.max(0,sum2/g.length-mean*mean));
 if(mean<35)return {ok:false,reason:"Document is too dark. Upload a well-lit, readable Aadhaar image."};
 if(mean>238)return {ok:false,reason:"Document is overexposed. Upload a readable image without glare."};
 if(contrast<20)return {ok:false,reason:"Document text is not clear enough. Upload a sharper scan or photo."};
 let total=0,total2=0,n=0;
 for(let y=1;y<ch-1;y++)for(let x=1;x<cw-1;x++){const i=y*cw+x,v=4*g[i]-g[i-1]-g[i+1]-g[i-cw]-g[i+cw];total+=v;total2+=v*v;n++;}
 const blur=n?total2/n-(total/n)**2:0;
 if(blur<24)return {ok:false,reason:"Document appears blurred. Retake the Aadhaar photo in focus."};
 return {ok:true,reason:"Document clarity looks acceptable."};
}
function normalizePersonName(value){
 return String(value||"").normalize("NFKC").toUpperCase().replace(/[^A-Z\s]/g," ").replace(/\b(SHRI|SMT|KUMARI|MR|MRS|MS|S\/O|D\/O|W\/O|C\/O)\b/g," ").replace(/\s+/g," ").trim();
}
function nameCandidates(rawText){
 const lines=String(rawText||"").split(/\r?\n/).map(x=>x.replace(/[^A-Za-z .'-]/g," ").replace(/\s+/g," ").trim()).filter(Boolean);
 const bad=/\b(aadhaar|government|india|unique|identification|authority|date|birth|dob|year|male|female|address|father|mother|husband|wife|son|daughter|care|uidai|enrolment|enrollment|number|mobile|phone|email|signature|income|tax|department|permanent|account|proof|certificate|issued|board|school|university|marks|memo|serial|no)\b/i;
 return lines.map(x=>normalizePersonName(x)).filter(x=>x.length>=5&&x.split(" ").length>=2&&!bad.test(x));
}
function nameTokenNear(a,b){
 if(a===b)return true;
 if(Math.min(a.length,b.length)<5||Math.abs(a.length-b.length)>1)return false;
 let i=0,j=0,edits=0;
 while(i<a.length&&j<b.length){
  if(a[i]===b[j]){i++;j++;continue;}
  if(++edits>1)return false;
  if(a.length===b.length){i++;j++;}
  else if(a.length>b.length)i++;
  else j++;
 }
 if(i<a.length||j<b.length)edits++;
 return edits<=1;
}
function nameSimilarity(a,b){
 const x=normalizePersonName(a).split(" ").filter(Boolean),y=normalizePersonName(b).split(" ").filter(Boolean);
 if(!x.length||!y.length)return 0;
 const matched=x.filter(t=>y.some(v=>nameTokenNear(t,v))).length;
 return matched/Math.max(x.length,y.length);
}
function bestNameMatch(rawText,expected){
 return nameCandidates(rawText).map(name=>({name,score:nameSimilarity(name,expected)})).sort((a,b)=>b.score-a.score)[0]||{name:"",score:0};
}
function dateCandidates(text){
 const raw=String(text||"").replace(/\\\\n/g,"\n"),lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),found=[];
 const parse=m=>{let y,mo,d;if(/^\d{4}[.\/-]\d{1,2}[.\/-]\d{1,2}$/.test(m)){[y,mo,d]=m.split(/[.\/-]/).map(Number);}else{[d,mo,y]=m.split(/[.\/-]/).map(Number);if(y<100)y+=y>=50?1900:2000;}if(y<1900||y>new Date().getFullYear()||mo<1||mo>12||d<1||d>31)return null;const dt=new Date(Date.UTC(y,mo-1,d));if(dt.getUTCFullYear()!==y||dt.getUTCMonth()!==mo-1||dt.getUTCDate()!==d)return null;return `${y}-${String(mo).padStart(2,"0")}-${String(d).padStart(2,"0")}`;};
 const rx=/\b(?:\d{1,2}[.\/-]\d{1,2}[.\/-]\d{2,4}|\d{4}[.\/-]\d{1,2}[.\/-]\d{1,2})\b/g;
 const label=/\b(?:d\s*\.?\s*o\s*\.?\s*b\s*\.?|date\s+of\s+birth|birth\s+date|date\s+born|born\s+on|birth)\b|పుట్టిన\s*తేదీ|జనన\s*తేదీ|జన్మ\s*తేదీ|పుట్టిన\s*సంవత్సరం|జనన\s*సంవత్సరం/i;
 // Support English and Telugu DOB labels, including labels separated from the value in certificate tables.
 const labelIndexes=[...raw.matchAll(/date\s+of\s+birth|birth\s+date|d\s*\.?\s*o\s*\.?\s*b\s*\.?|పుట్టిన\s*తేదీ|జనన\s*తేదీ|జన్మ\s*తేదీ|పుట్టిన\s*సంవత్సరం|జనన\s*సంవత్సరం/gi)].map(m=>m.index);
 for(const m of raw.matchAll(rx)){
  const iso=parse(m[0]);if(!iso)continue;
  const nearLabel=labelIndexes.some(index=>Math.abs(index-m.index)<1200);
  const lineIndex=lines.findIndex(line=>line.includes(m[0]));
  if(nearLabel||(lineIndex>=0&&(label.test(lines[lineIndex])||label.test(lines[lineIndex-1]||"")||label.test(lines[lineIndex+1]||""))))found.push(iso);
 }
 return [...new Set(found)];
}
function allNumericDateCandidates(text){
 const raw=String(text||"").replace(/[०-९]/g,ch=>String("०१२३४५६७८९".indexOf(ch))).replace(/[০-৯]/g,ch=>String("০১২৩৪৫৬৭৮৯".indexOf(ch)));
 const found=[];
 const rx=/(?:\b(\d{1,2})[.\/-](\d{1,2})[.\/-](\d{4})\b|\b(\d{4})[.\/-](\d{1,2})[.\/-](\d{1,2})\b)/g;
 for(const m of raw.matchAll(rx)){
  const d=Number(m[1]||m[6]),mo=Number(m[2]||m[5]),y=Number(m[3]||m[4]);
  if(y<1900||y>new Date().getFullYear()||mo<1||mo>12||d<1||d>31)continue;
  const dt=new Date(Date.UTC(y,mo-1,d));
  if(dt.getUTCFullYear()===y&&dt.getUTCMonth()===mo-1&&dt.getUTCDate()===d)found.push(`${y}-${String(mo).padStart(2,"0")}-${String(d).padStart(2,"0")}`);
 }
 return [...new Set(found)];
}
function dobDatesWrittenInWords(text){
 const compact=String(text||"").toUpperCase().replace(/[^A-Z]/g,"");
 const months={JANUARY:1,JAN:1,FEBRUARY:2,FEB:2,MARCH:3,MAR:3,APRIL:4,APR:4,MAY:5,JUNE:6,JUN:6,JULY:7,JUL:7,AUGUST:8,AUG:8,SEPTEMBER:9,SEP:9,SEPT:9,OCTOBER:10,OCT:10,NOVEMBER:11,NOV:11,DECEMBER:12,DEC:12};
 const nums={ZERO:0,ONE:1,TWO:2,THREE:3,FOUR:4,FIVE:5,SIX:6,SEVEN:7,EIGHT:8,NINE:9};
 const found=[];
 for(const [monthName,month] of Object.entries(months)){
  const at=compact.indexOf(monthName);if(at<0)continue;
  const before=compact.slice(Math.max(0,at-18),at),after=compact.slice(at+monthName.length,at+monthName.length+28);
  const dayTokens=Object.keys(nums).sort((a,b)=>b.length-a.length);
  let day=null,dayText="";
  for(const token of dayTokens)if(before.endsWith(token)){day=nums[token];dayText=token;break;}
  if(day===null){for(const [token,value] of Object.entries(nums))if(before.endsWith(token)){day=value;dayText=token;break;}}
  let yearDigits="",rest=after;
  for(let n=0;n<4;n++){const token=dayTokens.find(t=>rest.startsWith(t));if(!token)break;yearDigits+=nums[token];rest=rest.slice(token.length);}
  if(day!==null&&yearDigits.length===4){const year=Number(yearDigits),dt=new Date(Date.UTC(year,month-1,day));if(year>=1900&&year<=new Date().getFullYear()&&dt.getUTCFullYear()===year&&dt.getUTCMonth()===month-1&&dt.getUTCDate()===day)found.push(`${year}-${String(month).padStart(2,"0")}-${String(day).padStart(2,"0")}`);}
 }
 return [...new Set(found)];
}
function dobYearCandidates(text){
 const raw=String(text||""),lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean),years=[],label=/\b(?:d\s*\.?\s*o\s*\.?\s*b\s*\.?|date\s+of\s+birth|birth\s+date|year\s+of\s+birth|birth\s+year|born)\b|పుట్టిన\s*తేదీ|జనన\s*తేదీ|జన్మ\s*తేదీ|పుట్టిన\s*సంవత్సరం|జనన\s*సంవత్సరం/i;
 const labelIndexes=[...raw.matchAll(/date\s+of\s+birth|birth\s+date|d\s*\.?\s*o\s*\.?\s*b\s*\.?|పుట్టిన\s*తేదీ|జనన\s*తేదీ|జన్మ\s*తేదీ|పుట్టిన\s*సంవత్సరం|జనన\s*సంవత్సరం/gi)].map(m=>m.index);
 for(const m of raw.matchAll(/\b(?:19|20)\d{2}\b/g))if(labelIndexes.some(index=>Math.abs(index-m.index)<1200))years.push(Number(m[0]));
 for(let i=0;i<lines.length;i++)if(label.test(lines[i])||label.test(lines[i-1]||""))for(const m of lines[i].matchAll(/\b(?:19|20)\d{2}\b/g))years.push(Number(m[0]));
 return [...new Set(years)];
}
function ageCandidates(text){
 const lines=String(text||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean),ages=[];
 const ageLabel=/\bage\b|\byears?\s+old\b|వయస్సు|వయసు/i;
 for(let i=0;i<lines.length;i++){
  if(ageLabel.test(lines[i])||ageLabel.test(lines[i-1]||"")){
   for(const m of lines[i].matchAll(/\b(?:[1-9]|[1-9][0-9]|1[01][0-9]|120)\b/g)){
    const n=Number(m[0]);if(n>=1&&n<=120)ages.push(n);
   }
  }
 }
 return [...new Set(ages)];
}
function editDistance(a,b){const row=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){let prev=row[0];row[0]=i;for(let k=1;k<=b.length;k++){const tmp=row[k];row[k]=Math.min(row[k]+1,row[k-1]+1,prev+(a[i-1]===b[k-1]?0:1));prev=tmp;}}return row[b.length];}
function dobNameSimilarity(a,b){
 const x=normalizePersonName(a).split(" ").filter(Boolean),y=normalizePersonName(b).split(" ").filter(Boolean);
 if(!x.length||!y.length)return 0;
 const similarity=(p,q)=>1-editDistance(p,q)/Math.max(p.length,q.length);
 function coverage(source,target){
  const used=new Set();let matchedSource=0,matchedTarget=0;
  const ordered=[...source].sort((p,q)=>q.length-p.length);
  for(const token of ordered){
   let best=null,bestScore=0;
   const available=target.map((v,i)=>({v,i})).filter(v=>!used.has(v.i));
   const candidates=[];
   for(const v of available)candidates.push({ids:[v.i],value:v.v});
   for(let i=0;i<available.length;i++)for(let j=i+1;j<available.length;j++)candidates.push({ids:[available[i].i,available[j].i],value:available[i].v+available[j].v});
   for(let i=0;i<available.length;i++)for(let j=i+1;j<available.length;j++)for(let k=j+1;k<available.length;k++)candidates.push({ids:[available[i].i,available[j].i,available[k].i],value:available[i].v+available[j].v+available[k].v});
   for(const candidate of candidates){const score=similarity(token,candidate.value);if(score>bestScore){bestScore=score;best=candidate;}}
   if(best&&bestScore>=0.78){best.ids.forEach(id=>used.add(id));matchedSource+=token.length;matchedTarget+=best.value.length;}
  }
  const sourceTotal=source.join("").length,targetTotal=target.join("").length;
  return (matchedSource/Math.max(1,sourceTotal)+matchedTarget/Math.max(1,targetTotal))/2;
 }
 return Math.max(coverage(x,y),coverage(y,x));
}
async function verifyDobProof(file){
 const state=documentChecks.dob_proof,status=$("dob_proof_state"),expected=$("pan-dob").value,expectedName=buildAadhaarName(),docType=$("dob-proof-type").value;state.valid=false;state.checking=true;
 dobProcessingActive=true;dobOcrProgressHandler=null;
 const dobCheckStartedAt=Date.now();let ocrDobSummary="DOB not detected";
 setProcessing(true,"Checking date of birth proof","Starting the document reader…",2);
 try{
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  if(!docType)throw new Error("Select the DOB proof document type.");
  if(!expected)throw new Error("Enter the applicant's date of birth before uploading DOB proof.");
  if(!expectedName)throw new Error("Enter the applicant name before uploading DOB proof.");
  setProcessing(true,"Checking date of birth proof","Preparing document pages…",5);
  const pages=await filePagesForCheck(file,5);
  if(!pages.length)throw new Error("No readable page found in the DOB proof. Upload the document again.");
  const texts=[];
  dobOcrProgressHandler=message=>{
   const p=typeof message.progress==="number"?Math.max(0,Math.min(1,message.progress)):0;
   const label=message.status||"Loading OCR engine";
   const percent=5+Math.round(p*12);
   status.textContent="Starting DOB reader… "+Math.round(p*100)+"%";
   setProcessing(true,"Checking date of birth proof",label+" · "+Math.round(p*100)+"%",percent);
  };
  setProcessing(true,"Checking date of birth proof","Loading English and Telugu reading engine…",5);
  const worker=await getOcrWorker();
  setProcessing(true,"Checking date of birth proof","Reading applicant details and DOB from the document…",18);
  for(let i=0;i<pages.length;i++){
   const pageStart=18+(i/pages.length)*68;
   status.textContent=`Reading DOB proof… page ${i+1}/${pages.length} (0%)`;
   setProcessing(true,"Checking date of birth proof",`Reading page ${i+1} of ${pages.length}… 0%`,Math.round(pageStart));
   const variants=createDobOcrVariants(pages[i]),pageTexts=[];
   for(let variantIndex=0;variantIndex<variants.length;variantIndex++){
    dobOcrProgressHandler=message=>{
     const pageProgress=typeof message.progress==="number"?Math.max(0,Math.min(1,message.progress)):0;
     const overall=pageStart+(pageProgress/pages.length)*68,percent=Math.min(86,Math.round(overall));
     const label=message.status==="recognizing text"?"Recognizing text":message.status==="loading tesseract core"?"Loading OCR engine":message.status||"Reading document";
     status.textContent=`Reading DOB proof… page ${i+1}/${pages.length} · scan ${variantIndex+1}/${variants.length} (${Math.round(pageProgress*100)}%)`;
     setProcessing(true,"Checking date of birth proof",`Page ${i+1}/${pages.length} · scan ${variantIndex+1}/${variants.length} · ${label} · ${Math.round(pageProgress*100)}%`,percent);
    };
    const result=await worker.recognize(variants[variantIndex]),recognized=String(result.data.text||"");pageTexts.push(recognized);
    const combinedSoFar=pageTexts.join("\n"),nameMatch=bestNameMatch(combinedSoFar,expectedName);
    const hasDobSignal=dateCandidates(combinedSoFar).length>0||allNumericDateCandidates(combinedSoFar).length>0||dobYearCandidates(combinedSoFar).length>0||ageCandidates(combinedSoFar).length>0;
    if(variantIndex===1&&nameMatch.score>=0.70&&hasDobSignal)break;
   }
   texts.push(pageTexts.join("\n"));
  }
  dobOcrProgressHandler=null;
  setProcessing(true,"Matching applicant details","Comparing the document name and date of birth…",90);
  const combinedText=texts.join("\n"),upper=combinedText.toUpperCase();
  if(/\bAADHAAR\b|\bUIDAI\b|UNIQUE IDENTIFICATION AUTHORITY OF INDIA/.test(upper))throw new Error("Aadhaar is not accepted as Date of Birth proof. Upload another accepted DOB document.");
  if(/HALL\s*TICKET|HALL\s*PASS|ADMIT\s*CARD|EXAMINATION\s+HALL\s+TICKET|SSC.{0,30}(?:HALL|ADMIT)|(?:HALL|ADMIT).{0,30}SSC/.test(upper))throw new Error("SSC hall tickets are not accepted as Date of Birth proof.");
  const names=nameCandidates(combinedText).map(name=>({name,score:dobNameSimilarity(name,expectedName)})).sort((a,b)=>b.score-a.score);
  if(!names.length||names[0].score<0.70)throw new Error("Applicant name not matched. Upload a clear DOB proof showing the applicant name. Minor spelling differences are allowed.");
  const labelledDates=[...new Set([...dateCandidates(combinedText),...dobDatesWrittenInWords(combinedText)])],allDates=allNumericDateCandidates(combinedText),years=dobYearCandidates(combinedText),ages=ageCandidates(combinedText),expectedYear=Number(expected.slice(0,4));
  const expectedDateFound=allDates.includes(expected)||labelledDates.includes(expected);
  const displayDates=[...new Set([...labelledDates,...allDates])];
  ocrDobSummary=displayDates.length?displayDates.map(value=>value.split("-").reverse().join("/")).join(", "):years.length?"Year: "+years.join(", "):ages.length?"Age: "+ages.join(", "):"DOB not detected";
  if(expectedDateFound){
   // Exact full DOB found anywhere: unrelated dates elsewhere on the certificate do not cause rejection.
  }else if(labelledDates.length){
   throw new Error(`DOB MISMATCH — document shows ${labelledDates.map(value=>value.split("-").reverse().join("/")).join(", ")}, but application DOB is ${expected.split("-").reverse().join("/")}. Full date of birth must match exactly.`);
  }else if(years.length){
   if(!years.includes(expectedYear))throw new Error(`DOB YEAR MISMATCH — document year ${years.join(", ")} does not match application year ${expectedYear}.`);
  }else if(ages.length){
   // If only age is printed, accept based on the already-verified applicant name.
  }else{
   throw new Error("Applicant-entered DOB was not found. The proof must show the matching full DOB, birth year, or age.");
  }
  const dobReadElapsed=Date.now()-dobCheckStartedAt;
  if(dobReadElapsed<1800)await new Promise(resolve=>setTimeout(resolve,1800-dobReadElapsed));
  setProcessing(true,"MATCHED","Applicant name and DOB details matched successfully.",100,"success");
  await new Promise(resolve=>setTimeout(resolve,1900));
  state.valid=true;status.textContent="✓ OCR read: "+ocrDobSummary+" · Entered DOB: "+expected.split("-").reverse().join("/")+" · MATCH";
 }catch(e){
  dobOcrProgressHandler=null;
  status.textContent="✕ OCR read: "+ocrDobSummary+" · Entered DOB: "+(expected?expected.split("-").reverse().join("/"):"Not entered")+" · MISMATCH";
  setProcessing(true,"MISMATCH","OCR read: "+ocrDobSummary+" | Customer entered: "+(expected?expected.split("-").reverse().join("/"):"Not entered")+". "+e.message,100,"mismatch");
  await new Promise(resolve=>setTimeout(resolve,1900));
  showRejectPopup(e.message);
  const input=$("dob_proof");input.value="";selected.dob_proof=null;state.valid=false;
 }finally{
  state.checking=false;dobOcrProgressHandler=null;dobProcessingActive=false;setProcessing(false);
 }
}
function extractAadhaarNumber(text){
 // Read the printed 12-digit Aadhaar number from OCR. Prefer digits adjacent
 // to an Aadhaar label and never mistake a VID (Virtual ID) for Aadhaar.
 const raw=String(text||"").replace(/[|]/g," ");
 const valid=d=>d.length===12&&!/^(\d)\1{11}$/.test(d);
 const collect=source=>{
  const found=new Set();
  const patterns=[/\b(\d{4})[\s-]*(\d{4})[\s-]*(\d{4})\b/g,/\b(\d{12})\b/g];
  for(const pattern of patterns){
   for(const match of source.matchAll(pattern)){
    const digits=(match[1]&&match[2]&&match[3])?match[1]+match[2]+match[3]:match[1];
    if(valid(digits))found.add(digits);
   }
  }
  return found;
 };
 const labelled=new Set();
 const cue=/(?:your\s*)?aadhaar\s*(?:no\.?|number|num(?:ber)?\.?)?/ig;
 for(const match of raw.matchAll(cue)){
  const after=raw.slice(match.index+match[0].length,match.index+match[0].length+180);
  if(/^\s*(?:vid|virtual\s+id)\b/i.test(after))continue;
  for(const value of collect(after))labelled.add(value);
 }
 if(labelled.size===1)return [...labelled][0];
 if(labelled.size>1)return null;
 const lines=raw.split(/\r?\n/);
 const unlabelled=new Set();
 for(let i=0;i<lines.length;i++){
  const segment=lines.slice(i,i+3).join(" ");
  if(/\b(?:vid|virtual\s+id)\b/i.test(segment))continue;
  for(const value of collect(segment))unlabelled.add(value);
 }
 return unlabelled.size===1?[...unlabelled][0]:null;
}
function prepareAadhaarOcrCanvas(source){
 // Upscale small mobile scans and improve contrast before OCR. Keep dimensions
 // bounded to avoid excessive memory use on phones.
 const longest=Math.max(source.width,source.height),scale=Math.min(2,3000/Math.max(1,longest));
 const canvas=document.createElement("canvas");
 canvas.width=Math.max(1,Math.round(source.width*scale));
 canvas.height=Math.max(1,Math.round(source.height*scale));
 const ctx=canvas.getContext("2d",{willReadFrequently:true});
 if(!ctx)throw new Error("Could not prepare Aadhaar image for reading. Upload a JPG, PNG or PDF.");
 ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality="high";
 ctx.drawImage(source,0,0,canvas.width,canvas.height);
 const image=ctx.getImageData(0,0,canvas.width,canvas.height),data=image.data;
 let min=255,max=0;
 for(let i=0;i<data.length;i+=4){
  const gray=.299*data[i]+.587*data[i+1]+.114*data[i+2];
  if(gray<min)min=gray;if(gray>max)max=gray;
 }
 const range=Math.max(1,max-min);
 for(let i=0;i<data.length;i+=4){
  const gray=.299*data[i]+.587*data[i+1]+.114*data[i+2];
  const value=Math.max(0,Math.min(255,((gray-min)/range)*255));
  data[i]=data[i+1]=data[i+2]=value;
 }
 ctx.putImageData(image,0,0);
 return canvas;
}
function normalizeAddressPart(value){
 // Preserve word boundaries so each village word can be compared with OCR words.
 return String(value||"").normalize("NFKC").toLowerCase()
  .replace(/[^a-z0-9]+/g," ").replace(/\s+/g," ").trim();
}
function addressWordNear(a,b){
 if(a===b)return true;
 if(Math.min(a.length,b.length)<5||Math.abs(a.length-b.length)>1)return false;
 let i=0,j=0,edits=0;
 while(i<a.length&&j<b.length){
  if(a[i]===b[j]){i++;j++;continue;}
  if(++edits>1)return false;
  if(a.length===b.length){i++;j++;}else if(a.length>b.length)i++;else j++;
 }
 if(i<a.length||j<b.length)edits++;
 return edits<=1;
}
function matchAadhaarAddress(detected){
 const cityField=form.elements.namedItem("city"),pinField=form.elements.namedItem("pincode");
 const city=String(cityField?.value||"").trim(),pin=String(pinField?.value||"").split("").filter(ch=>ch>="0"&&ch<="9").join("");
 if(!detected?.pincode)throw new Error("Aadhaar address PIN code could not be read. Upload a clearer Aadhaar image.");
 if(!city||!pin)throw new Error("Enter Village / City and PIN code before uploading Aadhaar.");
 if(pin!==detected.pincode)throw new Error("PIN CODE MISMATCH — the PIN code entered in the form does not match the Aadhaar address.");
 const village=normalizeAddressPart(city),address=normalizeAddressPart(detected.address);
 const villageWords=village.split(" ").filter(Boolean),addressWords=address.split(" ").filter(Boolean);
 const fuzzyVillageMatch=villageWords.length>0&&addressWords.some((_,index)=>villageWords.every((word,offset)=>addressWordNear(word,addressWords[index+offset]||"")));
 if(village.length<3||!fuzzyVillageMatch)throw new Error("VILLAGE / CITY MISMATCH — the name must closely match the Aadhaar address. Only one small spelling difference in a word of 5 or more letters is allowed.");
 const status=$("aadhaar_address_status");
 if(status)status.textContent="✓ Aadhaar Village / City and PIN code matched.";
 return true;
}
function detectAadhaarAddress(rawText){
 const lines=String(rawText||"").split(/\r?\n/).map(x=>x.replace(/\s+/g," ").trim()).filter(Boolean);
 const pinMatch=String(rawText||"").match(/\b[1-9][0-9]{5}\b/g);
 const pincode=pinMatch?.[pinMatch.length-1]||"";
 if(!pincode)return null;
 const pinLine=lines.findIndex(line=>line.includes(pincode));
 if(pinLine<0)return null;
 const addressCue=/\b(address|s\s*\/?\s*o|w\s*\/?\s*o|d\s*\/?\s*o|c\s*\/?\s*o|h\.?\s*no|house|village|street|road|mandal|district|colony|nagar|post)\b/i;
 let start=Math.max(0,pinLine-7);
 for(let i=pinLine;i>=Math.max(0,pinLine-7);i--){if(addressCue.test(lines[i])){start=i;break;}}
 const chosen=lines.slice(start,pinLine+1).filter(line=>!/^\d{4}\s*\d{4}\s*\d{4}$/.test(line)&&!/unique identification|government of india|aadhaar|www\./i.test(line));
 let address=chosen.join(", ").replace(/^address\s*[:：-]?\s*/i,"").trim();
 if(address.length<12)return null;
 const stateNames=["Andhra Pradesh","Telangana","Karnataka","Tamil Nadu","Kerala","Maharashtra","Odisha","Chhattisgarh","Madhya Pradesh","Uttar Pradesh","Bihar","West Bengal","Jharkhand","Rajasthan","Gujarat","Goa","Punjab","Haryana","Himachal Pradesh","Uttarakhand","Assam","Arunachal Pradesh","Manipur","Meghalaya","Mizoram","Nagaland","Tripura","Sikkim","Delhi","Jammu and Kashmir","Ladakh"];
 const foundState=stateNames.find(name=>new RegExp(name.replace(/\s+/g,"\\s+"),"i").test(address));
 return {address,pincode,state:foundState||""};
}
async function verifyAadhaarClarity(file,slot){
 const state=documentChecks[slot],status=$(slot+"_state");state.valid=false;state.checking=true;
 dobOcrProgressHandler=null;
 setProcessing(true,"Verifying Aadhaar","Preparing the Aadhaar image…",5);
 status.textContent="Aadhaar verification starting… 5%";
 try{
  const pages=await filePagesForCheck(file,1);
  if(!pages.length)throw new Error("No readable Aadhaar image found. Upload the document again.");
  const quality=assessDocumentCanvas(pages[0]);
  if(!quality.ok)throw new Error(quality.reason);
  setProcessing(true,"Verifying Aadhaar","Loading English and Telugu document reader…",18);
  status.textContent="Loading Aadhaar reader… 18%";
  dobOcrProgressHandler=message=>{
   const p=typeof message.progress==="number"?Math.max(0,Math.min(1,message.progress)):0;
   const percent=18+Math.round(p*12);
   status.textContent="Loading Aadhaar reader… "+Math.round(p*100)+"%";
   setProcessing(true,"Verifying Aadhaar",(message.status||"Loading OCR engine")+" · "+Math.round(p*100)+"%",percent);
  };
  const worker=await getOcrWorker();
  setProcessing(true,"Verifying Aadhaar","Reading the original image…",35);
  status.textContent="Reading Aadhaar text… 35%";
  const originalOcr=await worker.recognize(pages[0]);
  setProcessing(true,"Verifying Aadhaar","Enhancing image and checking Aadhaar details…",60);
  status.textContent="Checking Aadhaar number and name… 60%";
  const enhancedCanvas=prepareAadhaarOcrCanvas(pages[0]);
  const enhancedOcr=await worker.recognize(enhancedCanvas);
  const text=[String(originalOcr.data.text||""),String(enhancedOcr.data.text||"")].join("\n");
  dobOcrProgressHandler=null;
  setProcessing(true,"Verifying Aadhaar","Matching applicant name and address…",78);
  status.textContent="Matching name, Aadhaar number, Village and PIN… 78%";
  const number=extractAadhaarNumber(text);
  if(slot==="aadhaar_front"){
   buildAadhaarName();const expectedName=$("applicant_name").value.trim();
   const first=$("pan_first_name").value.trim(),last=$("pan_last_name").value.trim();
   if(!hasValidNameWords(first)||!hasValidNameWords(last))throw new Error("Every word in First Name and Last Name must contain at least 3 letters.");
   if(!expectedName)throw new Error("Enter First Name and Last Name. Every word must contain at least 3 letters.");
   const aadhaarName=bestNameMatch(text,expectedName);
   if(!aadhaarName.name||aadhaarName.score<0.70)throw new Error("AADHAAR NAME NOT CLEAR / NOT MATCHED — The name printed on Aadhaar must match the “Name as per Aadhaar” field. Minor spelling differences are allowed. Please upload a clearer, straight and well-lit Aadhaar image if the name cannot be read.");
  }
  const detectedAddress=detectAadhaarAddress(text);
  if(slot==="aadhaar_front"){
   matchAadhaarAddress(detectedAddress);
   if(detectedAddress){
    const addressField=form.elements.namedItem("address_line");
    const stateField=form.elements.namedItem("state");
    if(addressField&&!addressField.value.trim())addressField.value=detectedAddress.address;
    if(stateField&&detectedAddress.state&&(!stateField.value.trim()||stateField.value==="Andhra Pradesh"))stateField.value=detectedAddress.state;
   }
  }
  if(!number)throw new Error("The 12-digit Aadhaar number could not be read clearly. Upload a sharper, straight image showing all digits.");
  if(slot==="aadhaar_front"){
   const enteredNumber=String($("entered_aadhaar_number")?.value||"").replace(/\D/g,"");
   if(enteredNumber.length!==12)throw new Error("Enter the applicant's 12-digit Aadhaar number in the form before uploading the document.");
   if(number!==enteredNumber)throw new Error("AADHAAR NUMBER MISMATCH — the number on the uploaded Aadhaar does not match the number entered in the form.");
   aadhaarFrontNumber=number;
   documentChecks.aadhaar_back.valid=false;
   selected.aadhaar_back=null;$("aadhaar_back").value="";
   $("aadhaar_back_state").textContent="Not required yet";
   const hasAddressCue=/\b(address|s\/o|w\/o|d\/o|c\/o|house|village|street|district|mandal|road)\b/i.test(text)&&/\b[1-9][0-9]{5}\b/.test(text);
   aadhaarNeedsBack=!hasAddressCue;
   $("aadhaar_back_card").hidden=!aadhaarNeedsBack;
   $("aadhaar_back").required=aadhaarNeedsBack;
   setProcessing(true,"AADHAAR VERIFIED","Name, number, Village and PIN code matched.",100,"success");
   await new Promise(resolve=>setTimeout(resolve,900));
   state.valid=true;
   status.textContent=aadhaarNeedsBack?"✓ Aadhaar name, number, Village and PIN matched. Please upload the back side too.":"✓ Aadhaar name, number, Village and PIN matched. Back side is not required.";
  }else{
   if(!aadhaarFrontNumber)throw new Error("Upload and verify the Aadhaar front side first.");
   if(number!==aadhaarFrontNumber)throw new Error("Aadhaar number mismatch. Front and back sides must show the same Aadhaar number.");
   setProcessing(true,"AADHAAR VERIFIED","Aadhaar number matches the front side.",100,"success");
   await new Promise(resolve=>setTimeout(resolve,900));
   state.valid=true;status.textContent="✓ Aadhaar number matches the front side · clarity OK";
  }
 }catch(e){
  dobOcrProgressHandler=null;
  status.textContent="✕ Aadhaar verification failed — "+e.message;
  setProcessing(true,"AADHAAR NOT VERIFIED",e.message,100,"mismatch");
  await new Promise(resolve=>setTimeout(resolve,900));
  showRejectPopup(e.message);$(slot).value="";selected[slot]=null;state.valid=false;
 }finally{dobOcrProgressHandler=null;state.checking=false;setProcessing(false);}
}
async function checkPhoto(file){
 const status=$("pan-face-status"),preview=$("applicant_photo_preview"),input=$("applicant_photo");
 faceState.valid=false;
 if(!file){status.textContent="Face check pending";status.className="pan-face-status";return;}
 if(file.size>5*1024*1024){status.textContent="Photo must be 5 MB or less.";status.className="pan-face-status bad";return;}
 faceState.checking=true;
 setProcessing(true,"Checking applicant photo","Detecting the face and checking photo clarity.");
 status.textContent="Preparing photo…";
 status.className="pan-face-status checking";
 $("applicant_photo_state").textContent="Checking cropped photo…";
 let url="";
 try{
  const img=new Image();
  url=URL.createObjectURL(file);
  await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url;});
  if(img.naturalWidth<250||img.naturalHeight<250)throw new Error("Photo resolution is too low. Upload a clear image of at least 250 × 250 pixels.");
  if(img.naturalHeight/img.naturalWidth<1.10)throw new Error("Use a portrait photo. Keep the full head and both shoulders inside the crop frame.");
  status.textContent="Scanning face…";
  // Reuse the browser model after its first load; no separate pose model is run.
  const landmarker=await getDetector();
  const result=landmarker.detect(img);
  const check=faceCheck(result.faceLandmarks,img.naturalWidth,img.naturalHeight);
  if(!check.ok)throw new Error(check.reason);
  status.textContent="Checking photo clarity…";
  const quality=photoQualityCheck(img,result.faceLandmarks);
  if(!quality.ok)throw new Error(quality.reason);
  faceState.valid=true;
  selected.applicant_photo=file;
  preview.src=URL.createObjectURL(file);
  preview.style.display="block";
  status.textContent="✓ Photo accepted — one clear, front-facing face detected.";
  status.className="pan-face-status ok";
  $("applicant_photo_state").textContent="✓ Cropped photo verified · "+(file.size/1024/1024).toFixed(2)+" MB";
 }catch(e){
  console.error("Applicant photo validation:",e);
  status.textContent="✕ "+(e.message||"Photo validation failed. Please adjust the crop and try again.");showRejectPopup(e.message||"Photo validation failed. Please adjust the crop and try again.");
  status.className="pan-face-status bad";
  $("applicant_photo_state").textContent="Photo needs adjustment";
  faceState.valid=false;
 }finally{
  if(url)URL.revokeObjectURL(url);
  faceState.checking=false;
  setProcessing(false);
 }
}
function makeSignatureBackgroundWhite(source){
 const w=source.width,h=source.height;
 const output=document.createElement("canvas");output.width=w;output.height=h;
 const srcCtx=source.getContext("2d",{willReadFrequently:true});
 const original=srcCtx.getImageData(0,0,w,h);
 const bgCanvas=document.createElement("canvas");bgCanvas.width=w;bgCanvas.height=h;
 const bgCtx=bgCanvas.getContext("2d",{willReadFrequently:true});
 bgCtx.filter="blur(18px)";bgCtx.drawImage(source,0,0,w,h);bgCtx.filter="none";
 const background=bgCtx.getImageData(0,0,w,h).data;
 const out=output.getContext("2d",{willReadFrequently:true}),result=out.createImageData(w,h);
 for(let i=0;i<original.data.length;i+=4){
  const r=original.data[i],g=original.data[i+1],b=original.data[i+2];
  const br=.299*r+.587*g+.114*b;
  const bgr=.299*background[i]+.587*background[i+1]+.114*background[i+2];
  const contrast=bgr-br;
  // Remove paper tone/shadows; retain only strokes darker than their local paper background.
  const darkness=Math.max(0,Math.min(255,(contrast-12)*5.2));
  const value=255-darkness;
  result.data[i]=value;result.data[i+1]=value;result.data[i+2]=value;result.data[i+3]=255;
 }
 out.putImageData(result,0,0);
 return output;
}
function validateSignatureCanvas(canvas){
 const ctx=canvas.getContext("2d",{willReadFrequently:true}),w=canvas.width,h=canvas.height;
 if(!w||!h)return {ok:false,reason:"Signature image is empty. Upload a clear handwritten signature."};
 const data=ctx.getImageData(0,0,w,h).data,brightness=new Uint8Array(w*h);
 let sum=0;
 for(let p=0,i=0;i<data.length;i+=4,p++){
  const value=Math.round(.299*data[i]+.587*data[i+1]+.114*data[i+2]);
  brightness[p]=value;sum+=value;
 }
 // Estimate the paper/background brightness instead of treating every grey
 // paper shadow as ink. This works better for phone photos with uneven light.
 const sorted=Array.from(brightness).sort((a,b)=>a-b);
 const background=sorted[Math.floor(sorted.length*.85)]||sum/brightness.length;
 const threshold=Math.max(25,Math.min(220,background-32));
 let ink=0;
 for(let i=0;i<brightness.length;i++)if(brightness[i]<threshold)ink++;
 const ratio=ink/brightness.length;
 if(ratio<0.001)return {ok:false,reason:"No clear signature detected. Please include the complete handwritten signature in the crop."};
 // Do not reject a crop just because the photographed paper/background is dark.
 // The crop frame is user-controlled and dark shadows are common in mobile photos.
 return {ok:true};
}
function closePhotoCropper(clearInput=false){
 const modal=$("photo-crop-modal"),slot=activeCropSlot,input=$(slot);
 if(photoCropper){photoCropper.destroy();photoCropper=null;}
 modal.classList.remove("open");
 if(cropSourceUrl){URL.revokeObjectURL(cropSourceUrl);cropSourceUrl="";}
 if(clearInput){
  input.value="";selected[slot]=null;$(slot+"_state").textContent="Not selected";
  if(slot==="applicant_photo"){$("pan-face-status").textContent="Face check pending";$("pan-face-status").className="pan-face-status";$("applicant_photo_preview").style.display="none";faceState.valid=false;}
  else {const preview=$(slot+"_preview");if(preview)preview.style.display="none";}
 }
}
function openPhotoCropper(file,slot="applicant_photo"){
 if(!window.Cropper){msg.textContent="Photo crop tool could not load. Check your internet and try again.";return;}
 activeCropSlot=slot;
 const image=$("photo-crop-image"),modal=$("photo-crop-modal"),isSignature=slot==="applicant_signature"||slot==="guardian_signature";
 $("photo-crop-title").textContent=isSignature?"Crop signature":"Crop applicant photo";
 $("photo-crop-help").textContent=isSignature?"Adjust the frame to include the complete signature. Keep a small margin around the ink and exclude unnecessary background.":"Move the image and resize the frame. Keep the full head, both shoulders and upper chest inside the portrait frame.";
 if(photoCropper){photoCropper.destroy();photoCropper=null;}
 if(cropSourceUrl){URL.revokeObjectURL(cropSourceUrl);cropSourceUrl="";}
 cropSourceUrl=URL.createObjectURL(file);
 image.onload=()=>{
  try{
   photoCropper=new window.Cropper(image,{
    aspectRatio:isSignature?NaN:7/9,viewMode:1,dragMode:"crop",autoCropArea:isSignature?.85:.65,restore:false,
    guides:true,center:true,highlight:false,background:false,
    movable:true,zoomable:true,cropBoxMovable:true,cropBoxResizable:true,
    toggleDragModeOnDblclick:true,rotatable:false,scalable:false,responsive:true,checkOrientation:true
   });
   modal.classList.add("open");
  }catch(error){console.error("Cropper failed:",error);msg.textContent="Could not open the crop tool. Please reload and try again.";}
 };
 image.onerror=()=>{msg.textContent="Could not load this image. Please choose another file.";};
 image.src=cropSourceUrl;
}
$("photo-crop-cancel").addEventListener("click",()=>closePhotoCropper(true));
$("photo-crop-confirm").addEventListener("click",()=>{
 if(!photoCropper)return;
 const slot=activeCropSlot,isSignature=slot==="applicant_signature"||slot==="guardian_signature";
 const confirmButton=$("photo-crop-confirm");
 confirmButton.disabled=true;confirmButton.textContent="Preparing…";
 msg.textContent=isSignature?"Preparing cropped signature…":"Preparing cropped photo…";
 setProcessing(true,"Preparing cropped "+(isSignature?"signature":"photo"),"Please wait while we create and attach your cropped image.");
 const canvas=photoCropper.getCroppedCanvas(isSignature?{maxWidth:1600,maxHeight:1000,imageSmoothingEnabled:true,imageSmoothingQuality:"high",fillColor:"#ffffff"}:{width:700,height:900,imageSmoothingEnabled:true,imageSmoothingQuality:"high",fillColor:"#ffffff"});
 if(!canvas){setProcessing(false);confirmButton.disabled=false;confirmButton.textContent="Use cropped photo";msg.textContent="Could not crop this image. Please adjust the frame and try again.";return;}
 // Signatures are normalized to black ink on a clean white background before validation and upload.
 const finalCanvas=isSignature?makeSignatureBackgroundWhite(canvas):canvas;
 finalCanvas.toBlob(blob=>{
  try{
   if(!blob)throw new Error("Could not prepare the cropped image. Please try again.");
   if(isSignature){const check=validateSignatureCanvas(finalCanvas);if(!check.ok)throw new Error(check.reason);}
   const input=$(slot),original=input.files?.[0];
   const cropped=new File([blob],(original?.name||slot).replace(/\.[^.]+$/,"")+"_cropped.jpg",{type:"image/jpeg",lastModified:Date.now()});
   if(!cropped.size)throw new Error("The cropped image is empty. Please crop again.");
   if(cropped.size>maxBytes)throw new Error("Cropped file exceeds 8 MB. Please crop a smaller area.");
   selected[slot]=cropped;
   try{const transfer=new DataTransfer();transfer.items.add(cropped);input.files=transfer.files;}
   catch(error){console.warn("Native input sync unavailable; selected upload file is retained.",error);}
   $(slot+"_state").textContent=isSignature?"✓ Signature cropped · background cleaned to white · "+(cropped.size/1024).toFixed(0)+" KB":"✓ Cropped photo ready · "+(cropped.size/1024).toFixed(0)+" KB";
   if(isSignature){const preview=$(slot+"_preview");if(preview){if(preview.dataset.objectUrl)URL.revokeObjectURL(preview.dataset.objectUrl);preview.dataset.objectUrl=URL.createObjectURL(cropped);preview.src=preview.dataset.objectUrl;preview.style.display="block";}}
   closePhotoCropper(false);
   if(slot==="applicant_photo")checkPhoto(cropped);
   else msg.textContent="✓ Signature cropped and attached. It will upload when you submit the application.";
  }catch(error){console.error("Crop confirmation failed:",error);msg.textContent=error.message||"Could not prepare the cropped file. Please try again.";showRejectPopup(msg.textContent);}
  finally{setProcessing(false);confirmButton.disabled=false;confirmButton.textContent="Use cropped photo";}
 }, "image/jpeg",.92);
});
// File selection is handled by the early delegated listener above.
function uploadMetadata(){return slots.filter(s=>selected[s]).map(s=>({slot:s,type:selected[s].type,size:selected[s].size}));}
async function uploadOne(info,upload){const file=selected[info.slot];const {data,error}=await db.storage.from("pan-private-documents").uploadToSignedUrl(upload.path,upload.token,file,{contentType:file.type,upsert:false});if(error)throw new Error("Upload failed for "+info.slot+": "+error.message);return {slot:info.slot,path:upload.path};}
async function openPanCashfreeCheckout(action,context){
 const body=action==="resume_payment"
  ?{action,reference_id:context.requestId}
  :{action,reference_id:context.requestId,service_code:context.serviceCode};
 const {data:payment,error}=await db.functions.invoke("cashfree-payments",{body});
 if(error||!payment?.success||!payment.payment_session_id)throw new Error(payment?.error||error?.message||"Cashfree payment session could not be created.");
 if(typeof window.Cashfree!=="function")throw new Error("Cashfree checkout library did not load. Please retry.");
 const cashfree=window.Cashfree({mode:payment.environment==="production"?"production":"sandbox"});
 await cashfree.checkout({paymentSessionId:payment.payment_session_id,redirectTarget:"_self"});
}
form.addEventListener("submit",async e=>{
 e.preventDefault();msg.textContent="";
 function syncStructuredFields(){
 const val=id=>String($(id)?.value||"").trim();
 $("father_name").value=[val("father_first_name"),val("father_middle_name"),val("father_last_name")].filter(Boolean).join(" ");
 $("mother_name").value=[val("mother_first_name"),val("mother_middle_name"),val("mother_last_name")].filter(Boolean).join(" ");
 $("village_db").value=val("village");
 $("address_line").value=[val("house_number"),val("street"),val("village"),val("mandal"),val("district"),val("state"),val("country")].filter(Boolean).join(", ");
}
["house_number","street","village","mandal","district","state","country","father_first_name","father_middle_name","father_last_name","mother_first_name","mother_middle_name","mother_last_name"].forEach(id=>$(id)?.addEventListener("input",syncStructuredFields));

 const firstNameField=$("pan_first_name"),lastNameField=$("pan_last_name"),middleNameField=$("pan_middle_name");
 const firstNameError=!hasOnlyLettersAndSpaces(firstNameField.value)?"First Name: only English letters and spaces are allowed.":!hasValidNameWords(firstNameField.value)?"First Name is required; every word must contain at least 3 letters.":"";
 const lastNameError=!hasOnlyLettersAndSpaces(lastNameField.value)?"Last Name: only English letters and spaces are allowed.":!hasValidNameWords(lastNameField.value)?"Last Name is required; every word must contain at least 3 letters.":"";
 const middleNameError=!hasOnlyLettersAndSpaces(middleNameField.value)?"Middle Name: only English letters and spaces are allowed.":"";
 firstNameField.setCustomValidity(firstNameError);lastNameField.setCustomValidity(lastNameError);middleNameField.setCustomValidity(middleNameError);
 if(firstNameError||lastNameError||middleNameError){msg.textContent=[firstNameError,lastNameError,middleNameError].filter(Boolean).join(" ");showRejectPopup(msg.textContent);(firstNameError?firstNameField:lastNameError?lastNameField:middleNameField).focus();return;}
 if(!form.reportValidity())return;
 const first=$("pan_first_name").value.trim(),last=$("pan_last_name").value.trim();
 moveTrailingInitialToMiddle();
 const normalizedFirst=$("pan_first_name").value.trim(),normalizedLast=$("pan_last_name").value.trim();
 if(!hasValidNameWords(normalizedFirst)||!hasValidNameWords(normalizedLast)||!hasOnlyLettersAndSpaces($("pan_middle_name").value)){msg.textContent="First Name and Last Name are required; every word must contain at least 3 letters. Middle Name is optional and may contain single-letter initials. Use English letters and spaces only.";showRejectPopup(msg.textContent);return;}
 const generatedName=buildAadhaarName();
 if(!generatedName){msg.textContent="Enter First Name and Last Name.";showRejectPopup(msg.textContent);return;}
 if(faceState.checking||!faceState.valid){msg.textContent="Please upload a straight, front-facing applicant photo and pass the face check.";showRejectPopup(msg.textContent);return}
 const minor=ageIsMinor($("pan-dob").value);
 if(minor&&!selected.guardian_signature){msg.textContent="Please upload parent / guardian signature for a minor applicant.";showRejectPopup(msg.textContent);return}
 if(!minor&&!selected.applicant_signature){msg.textContent="Please upload applicant signature.";showRejectPopup(msg.textContent);return}
 if(!minor&&!selected.dob_proof){msg.textContent="Please upload date of birth proof for an adult applicant.";showRejectPopup(msg.textContent);return}
 const enteredAadhaarDigits=String($("entered_aadhaar_number")?.value||"").replace(/\D/g,"");
 if(enteredAadhaarDigits.length!==12){msg.textContent="Enter the complete 12-digit Aadhaar number in 4-4-4 format.";showRejectPopup(msg.textContent);$("entered_aadhaar_number")?.focus();return}
 if(!selected.aadhaar_front){msg.textContent="Please upload Aadhaar.";showRejectPopup(msg.textContent);return}
 if(documentChecks.aadhaar_front.checking||!documentChecks.aadhaar_front.valid){msg.textContent="Please upload a clear Aadhaar document and complete verification.";showRejectPopup(msg.textContent);return}
 if(aadhaarNeedsBack&&(!selected.aadhaar_back||documentChecks.aadhaar_back.checking||!documentChecks.aadhaar_back.valid)){msg.textContent="This looks like a pocket-size Aadhaar card. Please upload the back side and ensure both Aadhaar numbers match.";showRejectPopup(msg.textContent);return}
 if(!minor&&(documentChecks.dob_proof.checking||!documentChecks.dob_proof.valid)){msg.textContent="Upload a DOB proof with a clearly readable full date of birth matching the application DOB.";showRejectPopup(msg.textContent);return}
 syncStructuredFields();
 const formData=new FormData(form),payload=Object.fromEntries(formData.entries());
 payload.first_name=String(payload.pan_first_name||"").trim();payload.middle_name=String(payload.pan_middle_name||"").trim();payload.last_name=String(payload.pan_last_name||"").trim();
 payload.correction_fields=formData.getAll("correction_fields");
 if(payload.request_type==="correction"&&(!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(String(payload.pan_number||"").toUpperCase())||payload.correction_fields.length===0)){msg.textContent="Enter a valid PAN number and select at least one field to correct.";showRejectPopup(msg.textContent);return;}
 if(payload.pan_number)payload.pan_number=String(payload.pan_number).toUpperCase();
 delete payload.entered_aadhaar_number; // Keep Aadhaar number only in memory for matching; do not submit or store it.
 delete payload.pan_first_name;delete payload.pan_middle_name;delete payload.pan_last_name;
 if(!payload.consent){msg.textContent="Please confirm the declaration.";showRejectPopup(msg.textContent);return}
// Existing-PAN and Aadhaar-name verification is mandatory before a NEW PAN request is stored.
const requestType=String(payload.request_type||"");
if(requestType==="new_pan"){
 const verifyConsent=$("pan-aadhaar-verify-consent");
 if(!verifyConsent?.checked){
  msg.textContent="Please provide consent for Aadhaar and existing-PAN verification before continuing.";
  showRejectPopup(msg.textContent);
  $("pan-aadhaar-verify-consent-row")?.scrollIntoView({behavior:"smooth",block:"center"});
  return;
 }
 btn.disabled=true;btn.textContent="VERIFYING AADHAAR…";
 setProcessing(true,"Checking existing PAN","Step 1 of 4 · Checking whether a PAN is already linked to this Aadhaar.",18);
 let verification;
 try{
  const {data,error}=await db.functions.invoke("pan-application-verify",{body:{
   aadhaar_number:enteredAadhaarDigits,
   customer_name:generatedName,
   consent:true
  }});
  if(error){
   let providerError=data;
   try{
    const response=error.context;
    if(response&&typeof response.clone==="function")providerError=await response.clone().json();
   }catch{}
   throw new Error(providerError?.error||providerError?.message||error.message||"PAN verification service could not be reached.");
  }
  verification=data;
 }catch(verifyError){
  setProcessing(false);
  btn.disabled=false;btn.textContent="SUBMIT PAN REQUEST →";
  msg.textContent=verifyError?.message||"PAN verification failed. Please retry.";
  showRejectPopup(msg.textContent);
  return;
 }
 setProcessing(false);
 if(!verification?.success){
  btn.disabled=false;btn.textContent="SUBMIT PAN REQUEST →";
  msg.textContent=verification?.error||"PAN verification could not be completed. Please retry.";
  showRejectPopup(msg.textContent);
  return;
 }
 if(verification.pan_exists===true){
  btn.disabled=false;btn.textContent="SUBMIT PAN REQUEST →";
  msg.textContent=verification.message||"A PAN is already linked to this Aadhaar. A new PAN application cannot continue.";
  showRejectPopup(msg.textContent);
  return;
 }
 if(verification.name_match!==true){
  btn.disabled=false;btn.textContent="SUBMIT PAN REQUEST →";
  msg.textContent="Aadhaar verification did not return a confirmed name match. Please check the applicant name and try again.";
  showRejectPopup(msg.textContent);
  return;
 }
 msg.textContent="✓ Existing PAN check passed and Aadhaar name matched. Continuing with the application…";
}
 delete payload.consent;payload.is_minor=minor;
 for(const k of ["notes","father_name","mother_name","guardian_email","guardian_address"])payload[k]=String(payload[k]||"").trim()||null;
 payload.mobile=String(payload.mobile).replace(/\D/g,"");payload.applicant_name=generatedName;
 if(minor)payload.guardian_mobile=String(payload.guardian_mobile).replace(/\D/g,"");
 const meta=uploadMetadata();let applicationFinalized=false,applicationReference="";btn.disabled=true;btn.textContent="PREPARING SECURE UPLOAD…";
 setProcessing(true,"Preparing secure upload","Step 1 of 4 · Connecting securely and preparing your documents.",5);
 try{
  const {data:prep,error:prepError}=await db.functions.invoke("pan-intake",{body:{action:"prepare",payload,files:meta}});
  if(prepError||!prep?.uploads)throw new Error(prep?.error||prepError?.message||"Could not start secure upload.");
  const uploaded=[];
  for(const info of meta){
   const target=prep.uploads.find(x=>x.slot===info.slot);
   if(!target)throw new Error("Secure upload token missing for "+info.slot);
   const label=info.slot.replaceAll("_"," ");
   btn.textContent="UPLOADING "+(uploaded.length+1)+"/"+meta.length+"…";
   setProcessing(true,"Uploading documents","Step 2 of 4 · "+label+" · File "+(uploaded.length+1)+" of "+meta.length,10+Math.round(((uploaded.length+1)/Math.max(1,meta.length))*65));
   uploaded.push(await uploadOne(info,target));
  }

  const {data:done,error:finalizeError}=await db.functions.invoke("pan-intake",{body:{action:"finalize",id:prep.id,files:uploaded}});
  if(finalizeError||!done?.success)throw new Error(done?.error||finalizeError?.message||"Documents uploaded but final confirmation failed. Please contact SLV with your request details.");
  applicationFinalized=true;applicationReference=done.reference_no||prep.reference_no||"";
  const serviceCode=payload.request_type==="correction"?"pan_correction":payload.request_type==="reprint"?"pan_reprint":"pan_new";
  pendingPanPayment={referenceNo:applicationReference,requestId:prep.id,serviceCode};
  const reference=$("pan-reference"),success=$("pan-success");
  if(reference)reference.textContent=applicationReference||"Temporary reference number will be assigned after successful payment.";
  if(success){success.hidden=false;form.hidden=true;}
  $("pan-payment-heading").textContent="Documents uploaded — complete payment";
  $("pan-payment-message").textContent="Your application is saved. We are opening the secure Cashfree payment page. Your receipt will be generated after payment verification.";
  $("pan-pay-retry").hidden=true;
  msg.textContent="Documents uploaded. Opening secure payment…";
  setProcessing(true,"Opening secure payment","Step 3 of 4 · Creating your Cashfree payment session.",92);
  await openPanCashfreeCheckout("create_order",pendingPanPayment);
  btn.disabled=false;btn.textContent="PAYMENT PAGE OPENED";
 }catch(error){
  console.error("PAN request submission/payment start failed:",error);
  if(applicationFinalized){
   const reference=$("pan-reference"),success=$("pan-success");
   if(reference)reference.textContent=applicationReference||"Temporary reference number will be assigned after successful payment.";
   if(success){success.hidden=false;form.hidden=true;}
   $("pan-payment-heading").textContent="Application saved — payment pending";
   $("pan-payment-message").textContent="Your documents are uploaded, but Cashfree payment has not been confirmed. Use the button below to safely retry the same payment.";
   $("pan-pay-retry").hidden=false;
   msg.textContent=error?.message||"Payment could not be started. Please retry.";
  }else{
   msg.textContent=error?.message||"Unable to submit your request. Please try again.";
   showRejectPopup(msg.textContent);
  }
  setProcessing(false);
  btn.disabled=false;btn.textContent=applicationFinalized?"PAYMENT PENDING":"SUBMIT PAN REQUEST →";
 }
});
$("pan-pay-retry")?.addEventListener("click",async()=>{
 const retry=$("pan-pay-retry");
 if(!pendingPanPayment?.requestId){showRejectPopup("Payment reference is missing. Please contact SLV Communications.");return;}
 retry.disabled=true;retry.textContent="OPENING PAYMENT…";
 try{
  setProcessing(true,"Resuming secure payment","Checking the existing payment order before retrying.",50);
  await openPanCashfreeCheckout("resume_payment",pendingPanPayment);
 }catch(error){
  setProcessing(false);
  showRejectPopup(error?.message||"Could not resume payment. Please contact SLV Communications.");
  retry.disabled=false;retry.textContent="PAY NOW / RETRY PAYMENT →";
 }
});

