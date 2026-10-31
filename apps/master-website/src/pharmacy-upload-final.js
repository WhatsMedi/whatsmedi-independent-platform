(function(){
const API='https://whatsmedi-wacrm.vercel.app/api/v1/whatsmedi/pharmacy/prescriptions';
let files=[];

const el=id=>document.getElementById(id);
const input=el('rxInput');
const camera=el('rxCamera');
const list=el('fileList');
const zone=el('dropZone');
const allowed=['image/jpeg','image/png','application/pdf'];
const MAX=6*1024*1024;

function evt(name,action,label){
  try{
    if(window.va)window.va('event',{
      name:name,
      action:String(action||'').slice(0,60),
      label:String(label||'').slice(0,60)
    });
  }catch(e){}
}

function humanSize(n){
  if(n<1024)return n+' B';
  if(n<1048576)return (n/1024).toFixed(1)+' KB';
  return (n/1048576).toFixed(1)+' MB';
}

function render(){
  if(list){
    list.innerHTML='';
    files.forEach(function(f,i){
      const card=document.createElement('div');
      card.className='file-card';

      const thumb=document.createElement('div');
      thumb.className='file-thumb';

      if(f.type.indexOf('image/')===0){
        const img=document.createElement('img');
        const url=URL.createObjectURL(f);
        img.src=url;
        img.alt='Prescription preview';
        img.onload=()=>URL.revokeObjectURL(url);
        thumb.appendChild(img);
      }else{
        thumb.textContent='PDF';
      }

      const meta=document.createElement('div');
      meta.className='file-meta';

      const b=document.createElement('b');
      b.textContent=f.name;

      const s=document.createElement('small');
      s.textContent=humanSize(f.size);

      meta.appendChild(b);
      meta.appendChild(s);

      const rm=document.createElement('button');
      rm.type='button';
      rm.className='file-remove';
      rm.setAttribute('aria-label','Remove '+f.name);
      rm.textContent='×';
      rm.addEventListener('click',()=>{
        files.splice(i,1);
        render();
      });

      card.appendChild(thumb);
      card.appendChild(meta);
      card.appendChild(rm);
      list.appendChild(card);
    });
  }

  if(el('fileCount')){
    el('fileCount').textContent=files.length?files.length+' file'+(files.length===1?'':'s')+' selected':'No file selected';
  }

  if(el('reviewFile')){
    el('reviewFile').textContent=files.length?files.length+' selected':'Not selected';
  }

  updateSubmit();
}

function addFiles(incoming){
  [...incoming].forEach(f=>{
    if(!allowed.includes(f.type)){
      if(el('uploadStatus'))el('uploadStatus').textContent='Unsupported file type: '+f.name+'. Use JPG, JPEG, PNG or PDF.';
      return;
    }
    if(f.size>MAX){
      if(el('uploadStatus'))el('uploadStatus').textContent=f.name+' is larger than 6 MB.';
      return;
    }
    files.push(f);
    evt('rx_upload_action','file_selected',f.type);
  });
  render();
}

if(input)input.addEventListener('change',()=>addFiles(input.files||[]));
if(camera)camera.addEventListener('change',()=>addFiles(camera.files||[]));

if(zone){
  zone.addEventListener('dragover',e=>{e.preventDefault();});
  zone.addEventListener('drop',e=>{
    e.preventDefault();
    addFiles(e.dataTransfer.files||[]);
  });
}

const locInput=el('locationText');
try{
  const prior=sessionStorage.getItem('wm_request_location_text')||'';
  if(prior&&locInput)locInput.value=prior;
}catch(e){}

if(el('saveLocation')){
  el('saveLocation').addEventListener('click',()=>{
    const v=(locInput?.value||'').trim();
    if(!v){
      if(el('locationStatus'))el('locationStatus').textContent='Enter your area or PIN first.';
      return;
    }
    try{sessionStorage.setItem('wm_request_location_text',v);}catch(e){}
    if(el('locationStatus'))el('locationStatus').textContent='Location saved.';
  });
}

if(el('useLocation')){
  el('useLocation').addEventListener('click',()=>{
    if(!navigator.geolocation){
      if(el('locationStatus'))el('locationStatus').textContent='Location is not available in this browser. Enter your area or PIN instead.';
      return;
    }
    if(el('locationStatus'))el('locationStatus').textContent='Requesting browser location…';

    navigator.geolocation.getCurrentPosition(pos=>{
      try{
        sessionStorage.setItem('wm_request_lat',String(pos.coords.latitude));
        sessionStorage.setItem('wm_request_lng',String(pos.coords.longitude));
      }catch(e){}
      if(el('locationStatus'))el('locationStatus').textContent='Location captured. Please confirm your area or PIN.';
    },()=>{
      if(el('locationStatus'))el('locationStatus').textContent='Location permission was not available. Enter your area or PIN instead.';
    },{enableHighAccuracy:false,timeout:8000,maximumAge:300000});
  });
}

const consents=[...document.querySelectorAll('.rx-consent')];

function consentOK(){
  return consents.length===0||consents.every(c=>c.checked);
}

const submitBtn=
  el('submission')||
  el('submitRx')||
  document.querySelector('[data-submit-prescription]');

function updateSubmit(){
  if(el('consentStatus')){
    el('consentStatus').textContent=consentOK()?'Consent selections complete for this preview.':'Review and select all required consent statements before submission.';
  }
  if(submitBtn)submitBtn.disabled=!(files.length&&consentOK());
}

consents.forEach(c=>c.addEventListener('change',updateSubmit));

if(submitBtn){
  submitBtn.addEventListener('click',async e=>{
    e.preventDefault();

    const location=(locInput?.value||'').trim();

    if(!files.length){
      alert('Select a prescription file first.');
      return;
    }
    if(!location){
      alert('Enter your area or PIN.');
      return;
    }
    if(!consentOK()){
      alert('Please complete the required consent selections.');
      return;
    }

    try{
      sessionStorage.setItem('wm_request_location_text',location);
    }catch(e){}

    let session=''; let token=''; let expiresAt=0;
    try{
      session=sessionStorage.getItem('wm_rx_upload_session')||'';
      token=sessionStorage.getItem('wm_rx_upload_token')||'';
      expiresAt=Number(sessionStorage.getItem('wm_rx_upload_expires_at')||'0');
    }catch(e){}
    if(!session || !token || expiresAt<=Date.now()+120000){
      const sessionResponse=await fetch(API.replace(/\/prescriptions$/, '/upload-sessions'),{method:'POST'});
      const data=await sessionResponse.json().catch(()=>({}));
      if(!sessionResponse.ok||data.ok!==true||!data.uploadToken){
        if(el('uploadStatus'))el('uploadStatus').textContent='Secure upload session is unavailable. Please try again.';
        return;
      }
      session=data.uploadSessionId;token=data.uploadToken;expiresAt=data.expiresAt;
      try{
        sessionStorage.setItem('wm_rx_upload_session',session);
        sessionStorage.setItem('wm_rx_upload_token',token);
        sessionStorage.setItem('wm_rx_upload_expires_at',String(expiresAt));
        sessionStorage.removeItem('wm_prescription_document_ids');
      }catch(e){}
    }

    const original=submitBtn.textContent;
    submitBtn.disabled=true;
    submitBtn.textContent='Uploading securely…';

    try{
      const ids=[];

      for(const file of files){
        const fd=new FormData();
        fd.append('uploadSessionId',session);
        fd.append('uploadToken',token);
        fd.append('file',file,file.name);

        const response=await fetch(API,{
          method:'POST',
          body:fd
        });

        const result=await response.json().catch(()=>({}));

        if(!response.ok||result.ok!==true||!result.documentId){
          throw new Error(result.error||'upload_failed');
        }

        ids.push(result.documentId);
      }

      sessionStorage.setItem('wm_prescription_document_ids',JSON.stringify(ids));

      if(el('uploadStatus')){
        el('uploadStatus').textContent='Prescription uploaded securely. Returning to your medicine request…';
      }

      evt('rx_upload_action','secure_upload_complete',String(ids.length));

      setTimeout(()=>{
        window.location.href='/pharmacy/order/?source=upload-prescription&rx=1';
      },500);

    }catch(error){
      console.error(error);
      if(el('uploadStatus')){
        el('uploadStatus').textContent='Upload could not be completed. Please try again.';
      }
      submitBtn.disabled=false;
      submitBtn.textContent=original;
    }
  });
}

render();
})();