/* WM_LOCAL_ONLY_SWITCH_V1 */
(()=>{

// Public pages never call a request or prescription API directly. Any
// authenticated medicine request starts inside WACRM, where account, consent,
// provider authority and document access are established server-side.
const REQUEST_API = null;
const RX_API = null;


const $ = id =>
document.getElementById(id);


const form =
$('requestForm');

const medicineBlock =
$('medicineBlock');

const prescriptionBlock =
$('prescriptionBlock');

const submitBtn =
$('submitBtn');

const status =
$('status');

// The recovered form remains visible for continuity, but this public page is
// only a gateway. Do not require or retain information before sign-in.
form.noValidate = true;

// The public site never forwards medicine lists, prescription files, phone
// numbers or location to a different origin. It only sends the user to the
// existing WACRM authentication boundary; the authenticated WACRM page then
// resolves account, consent and pharmacy authority on the server.
function secureRequestHandoff(){
 const resolve=window.WhatsMediResolveWacrmOrigin;
 const origin=typeof resolve==='function'
   ? resolve(window.WhatsMediRuntimeConfig,location.origin)
   : (location.origin==='http://localhost:3010'||location.origin==='http://127.0.0.1:3010'
      ? 'http://localhost:3111'
      : null);
 if(!origin)return '';
 const url=new URL('/login',origin);
 url.searchParams.set('next','/pharmacy/request');
 url.searchParams.set('source','public');
 return url.toString();
}

submitBtn.textContent='Continue to Secure Request';

form.addEventListener(
'submit',
event=>{
 event.preventDefault();
 event.stopImmediatePropagation();
 const handoff=secureRequestHandoff();
 if(!handoff){
  setError('Secure pharmacy requests are unavailable in this environment. No information was sent.');
  return;
 }
 status.className='';
 status.textContent='Opening secure sign-in. Your request details and files have not been sent from this page.';
 location.assign(handoff);
},
true
);


function currentType(){

 return document
   .querySelector('input[name=type]:checked')
   .value;
}


function syncMode(){

 const rx =
   currentType() === 'prescription';

 medicineBlock
   .classList
   .toggle('hidden',rx);

 prescriptionBlock
   .classList
   .toggle('hidden',!rx);

 status.textContent='';
}


document
.querySelectorAll('input[name=type]')
.forEach(r=>
 r.addEventListener(
   'change',
   syncMode
 )
);


const params =
new URLSearchParams(location.search);


if(
 params.get('mode') ===
 'prescription'
){

 const r =
 document.querySelector(
   'input[value=prescription]'
 );

 if(r) r.checked=true;
}


syncMode();


function setError(message){

 status.className='error';
 status.textContent=message;
}


// The old direct upload and submission implementation was intentionally removed.
// Public requests begin only after normal WACRM authentication.


})();
