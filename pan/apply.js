import {createClient} from "https://esm.sh/@supabase/supabase-js@2.57.0";
import {FaceLandmarker,FilesetResolver} from "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14";
const db=createClient("https://fvjtbefsuzhrjimpmdop.supabase.co","sb_publishable_ntLQ0BhfjcRnkxjt6xmRAQ_tBl5LtGD");
const $=id=>document.getElementById(id),form=$("pan-customer-form"),msg=$("pan-form-message"),btn=$("pan-submit-btn");
const selected={},faceState={valid:false,checking:false};let detector=null;
const slots=["applicant_photo","applicant_signature","dob_proof","aadhaar_front","aadhaar_back","guardian_signature","supporting_doc_1","supporting_doc_2","supporting_doc_3"];
const maxBytes=8*1024*1024;
function ageIsMinor(dob){if(!dob)return false;const d=new Date(dob+"T00:00:00"),now=new Date();const cut=new Date(now.getFullYear()-18,now.getMonth(),now.getDate());return d>cut;}
function updateMinor(){const minor=ageIsMinor($("pan-dob").value);$("pan-guardian-section").hidden=!minor;$("guardian-signature-card").hidden=!minor;$("dob-proof-card").hidden=minor;$("dob_proof").required=!minor;$("signature-title").textContent=minor?"Applicant signature (optional)":"Applicant signature *";$("applicant_signature").required=!minor;$("guardian_signature").required=minor;for(const n of ["guardian_name","guardian_relationship","guardian_mobile"])form.elements[n].required=minor;}
$("pan-dob").max=new Date().toISOString().slice(0,10);$("pan-dob").addEventListener("change",updateMinor);
async function getDetector(){if(detector)return detector;const vision=await FilesetResolver.forVisionTasks("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm");detector=await FaceLandmarker.createFromOptions(vision,{baseOptions:{modelAssetPath:"https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task",delegate:"CPU"},runningMode:"IMAGE",numFaces:2,outputFaceBlendshapes:false,outputFacialTransformationMatrixes:true});return detector;}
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
  if(blurScore<45)return {ok:false,reason:"Photo is blurred or out of focus. Upload a sharp, high-clarity photo."};
  return {ok:true,reason:"Photo clarity, lighting and resolution are acceptable."};
}
async function checkPhoto(file){const status=$("pan-face-status"),preview=$("applicant_photo_preview");faceState.valid=false;if(!file){status.textContent="Face check pending";status.className="pan-face-status";return}if(file.size>5*1024*1024){status.textContent="Photo must be 5 MB or less.";status.className="pan-face-status bad";return}status.textContent="Checking face… please wait";status.className="pan-face-status";faceState.checking=true;try{const img=new Image(),url=URL.createObjectURL(file);await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=reject;img.src=url});const landmarker=await getDetector(),result=landmarker.detect(img),check=faceCheck(result.faceLandmarks,img.naturalWidth,img.naturalHeight),quality=check.ok?photoQualityCheck(img,result.faceLandmarks):{ok:false};URL.revokeObjectURL(url);if(check.ok&&!quality.ok){status.textContent="✕ "+quality.reason;status.className="pan-face-status bad";$("applicant_photo").value="";$("applicant_photo_state").textContent="Rejected — photo clarity is insufficient";return}if(check.ok){faceState.valid=true;preview.src=URL.createObjectURL(file);preview.style.display="block";status.textContent="✓ "+check.reason;status.className="pan-face-status ok"}else{status.textContent="✕ "+check.reason;status.className="pan-face-status bad";$("applicant_photo").value="";$("applicant_photo_state").textContent="Rejected — please choose another photo";}}catch(e){console.error(e);status.textContent="Face check could not run. Check internet and choose the photo again.";status.className="pan-face-status bad";$("applicant_photo").value="";$("applicant_photo_state").textContent="Face check failed";}finally{faceState.checking=false;}}
for(const slot of slots){const input=$(slot);if(!input)continue;input.addEventListener("change",async()=>{const file=input.files?.[0];selected[slot]=file||null;$(slot+"_state").textContent=file?file.name+" · "+(file.size/1024/1024).toFixed(2)+" MB":"Not selected";if(file&&file.size>maxBytes){msg.textContent="Each file must be 8 MB or smaller.";input.value="";selected[slot]=null;$(slot+"_state").textContent="File too large";return}if(file&&slot==="applicant_photo")await checkPhoto(file);});}
function uploadMetadata(){return slots.filter(s=>selected[s]).map(s=>({slot:s,type:selected[s].type,size:selected[s].size}));}
async function uploadOne(info,upload){const file=selected[info.slot];const {data,error}=await db.storage.from("pan-private-documents").uploadToSignedUrl(upload.path,upload.token,file,{contentType:file.type,upsert:false});if(error)throw new Error("Upload failed for "+info.slot+": "+error.message);return {slot:info.slot,path:upload.path};}
form.addEventListener("submit",async e=>{e.preventDefault();msg.textContent="";if(!form.reportValidity())return;if(faceState.checking||!faceState.valid){msg.textContent="Please upload a straight, front-facing applicant photo and pass the face check.";return}const minor=ageIsMinor($("pan-dob").value);if(minor&&!selected.guardian_signature){msg.textContent="Please upload parent / guardian signature for a minor applicant.";return}if(!minor&&!selected.applicant_signature){msg.textContent="Please upload applicant signature.";return}if(!minor&&!selected.dob_proof){msg.textContent="Please upload date of birth proof for an adult applicant.";return}if(!selected.aadhaar_front||!selected.aadhaar_back){msg.textContent="Please upload both Aadhaar front and back.";return}const formData=new FormData(form),payload=Object.fromEntries(formData.entries());if(!payload.consent){msg.textContent="Please confirm the declaration.";return}delete payload.consent;payload.is_minor=minor;for(const k of ["notes","father_name","mother_name","guardian_email","guardian_address"])payload[k]=String(payload[k]||"").trim()||null;payload.mobile=String(payload.mobile).replace(/\D/g,"");payload.applicant_name=String(payload.applicant_name).trim();if(minor)payload.guardian_mobile=String(payload.guardian_mobile).replace(/\D/g,"");const meta=uploadMetadata();btn.disabled=true;btn.textContent="PREPARING SECURE UPLOAD…";try{const {data:prep,error:prepError}=await db.functions.invoke("pan-intake",{body:{action:"prepare",payload,files:meta}});if(prepError||!prep?.uploads)throw new Error(prep?.error||prepError?.message||"Could not start secure upload.");const uploaded=[];for(const info of meta){const target=prep.uploads.find(x=>x.slot===info.slot);if(!target)throw new Error("Secure upload token missing for "+info.slot);btn.textContent="UPLOADING "+(uploaded.length+1)+"/"+meta.length+"…";uploaded.push(await uploadOne(info,target));}btn.textContent="FINALISING APPLICATION…";const {data:done,error:finishError}=await db.functions.invoke("pan-intake",{body:{action:"finalize",id:prep.id,files:uploaded}});if(finishError||!done?.success)throw new Error(done?.error||finishError?.message||"Could not confirm document uploads.");form.hidden=true;$("pan-success").hidden=false;$("pan-reference").textContent=done.reference_no||prep.reference_no||"SLV PAN REQUEST";}catch(err){console.error(err);msg.textContent=err.message||"Submission failed. Please retry or contact SLV.";btn.disabled=false;btn.innerHTML='SUBMIT PAN REQUEST <span>→</span>';}});
