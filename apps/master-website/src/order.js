(()=>{
const API='https://whatsmedi-wacrm.vercel.app/api/v1/whatsmedi/pharmacy/requests';
const steps=[...document.querySelectorAll('.wizard-step')];
const next=[...document.querySelectorAll('.next')];
const back=[...document.querySelectorAll('.back')];
const label=document.getElementById('stepLabel');
const bar=document.getElementById('progressBar');
let current=1;

const el=id=>document.getElementById(id);
const esc=s=>String(s||'').replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}[c]));

const show=n=>{
  current=Math.max(1,Math.min(5,n));
  steps.forEach(s=>s.classList.toggle('active',Number(s.dataset.step)===current));
  if(label) label.textContent=current<5?'Step '+current+' of 5':'Request received';
  if(bar) bar.style.width=(current*20)+'%';
  window.scrollTo({top:0,behavior:'smooth'});
};

const reqType=()=>document.querySelector('input[name=requestType]:checked')?.value||'Prescription';
const isMedicine=()=>reqType().toLowerCase().includes('medicine');

const getDocs=()=>{
  try{
    const x=JSON.parse(sessionStorage.getItem('wm_prescription_document_ids')||'[]');
    return Array.isArray(x)?x:[];
  }catch(e){return [];}
};

const clientId=()=>{
  let id='';
  try{id=sessionStorage.getItem('wm_client_request_id')||'';}catch(e){}
  if(!id){
    id='web-'+(crypto.randomUUID?crypto.randomUUID():Date.now()+'-'+Math.random().toString(16).slice(2));
    try{sessionStorage.setItem('wm_client_request_id',id);}catch(e){}
  }
  return id;
};

try{
  if(el('mobile')) el('mobile').value=sessionStorage.getItem('wm_request_mobile')||el('mobile').value||'';
  if(el('locality')) el('locality').value=sessionStorage.getItem('wm_request_location_text')||el('locality').value||'';
}catch(e){}

function syncType(){
  const med=isMedicine();
  if(el('medicineBox')) el('medicineBox').classList.toggle('hidden',!med);
  if(el('prescriptionBox')) el('prescriptionBox').classList.toggle('hidden',med);
}
document.querySelectorAll('input[name=requestType]').forEach(r=>r.addEventListener('change',syncType));
syncType();

next.forEach(btn=>btn.addEventListener('click',async()=>{
  if(current>=5)return;

  if(current===1){
    const m=(el('mobile')?.value||'').trim();
    if(!/^\d{10}$/.test(m)){
      alert('Enter a valid 10-digit mobile number.');
      return;
    }
    try{sessionStorage.setItem('wm_request_mobile',m);}catch(e){}
  }

  if(current===2){
    const locality=(el('locality')?.value||'').trim();
    if(!locality){
      alert('Enter your delivery locality.');
      return;
    }
    try{sessionStorage.setItem('wm_request_location_text',locality);}catch(e){}
  }

  if(current===3){
    const medicines=(el('medicines')?.value||'').trim();
    const docs=getDocs();

    if(isMedicine()&&!medicines){
      alert('Enter at least one medicine or item.');
      return;
    }

    if(!isMedicine()&&!docs.length){
      alert('Please upload your prescription first.');
      return;
    }

    if(el('reviewBox')){
      el('reviewBox').innerHTML=
        '<div class="review-row"><span>Mobile</span><b>+91 '+esc(el('mobile')?.value)+'</b></div>'+
        '<div class="review-row"><span>Delivery locality</span><b>'+esc(el('locality')?.value)+'</b></div>'+
        '<div class="review-row"><span>Request type</span><b>'+esc(reqType())+'</b></div>'+
        (isMedicine()
          ? '<div class="review-row"><span>Items</span><b>'+esc(medicines).replace(/\n/g,'<br>')+'</b></div>'
          : '<div class="review-row"><span>Prescription</span><b>'+docs.length+' secure file'+(docs.length===1?'':'s')+' uploaded</b></div>');
    }
  }

  if(current===4){
    if(!el('consent')?.checked){
      alert('Please confirm the review and fulfilment consent.');
      return;
    }

    const oldText=btn.textContent;
    btn.disabled=true;
    btn.textContent='Submitting request…';

    try{
      const docs=getDocs();

      const payload={
        name:(el('name')?.value||'').trim(),
        mobile:(el('mobile')?.value||'').trim(),
        location:(el('locality')?.value||'').trim(),
        medicineList:isMedicine()?(el('medicines')?.value||'').trim():'',
        prescriptionDocumentIds:isMedicine()?[]:docs,
        uploadSessionId:!isMedicine()?(sessionStorage.getItem('wm_rx_upload_session')||''):'',
        uploadToken:!isMedicine()?(sessionStorage.getItem('wm_rx_upload_token')||''):'',
        requestType:isMedicine()?'medicine_list':'prescription',
        consent:true,
        source:'whatsmedi-home-public-review',
        clientRequestId:clientId()
      };

      const response=await fetch(API,{
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body:JSON.stringify(payload)
      });

      const result=await response.json().catch(()=>({}));

      if(!response.ok||result.ok!==true){
        throw new Error(result.error||'request_failed');
      }

      if(el('demoId')){
        el('demoId').textContent=result.requestId||'Request received';
      }

      try{
        sessionStorage.setItem('wm_request_id',result.requestId||'');
        sessionStorage.removeItem('wm_client_request_id');
        sessionStorage.removeItem('wm_prescription_document_ids');
        sessionStorage.removeItem('wm_rx_upload_session');
        sessionStorage.removeItem('wm_rx_upload_token');
        sessionStorage.removeItem('wm_rx_upload_expires_at');
      }catch(e){}

      show(5);
      return;
    }catch(error){
      console.error(error);
      alert('We could not submit your request. Please try again.');
      btn.disabled=false;
      btn.textContent=oldText;
      return;
    }
  }

  show(current+1);
}));

back.forEach(btn=>btn.addEventListener('click',()=>{
  if(current>1)show(current-1);
}));

const qs=new URLSearchParams(location.search);
if(qs.get('rx')==='1'){
  const mobile=(el('mobile')?.value||'').trim();
  const locality=(el('locality')?.value||'').trim();
  show(mobile&&locality?3:1);
}else{
  show(1);
}
})();