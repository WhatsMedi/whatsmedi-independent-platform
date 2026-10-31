
(function(){
  function evt(name,action,label){
    try{if(window.va)window.va('event',{name:name,action:String(action||'').slice(0,60),label:String(label||'').slice(0,60)});}catch(e){}
  }
  var params=new URLSearchParams(location.search);
  var source=params.get('source')||'';
  var context=document.getElementById('sourceContext');
  if(context&&source){
    var map={refill:'Refill request',mypharmacy:'My Pharmacy™',marketplace:'Marketplace',find:'Find a Pharmacy'};
    context.textContent=map[source]||'Medicine request';
    context.hidden=false;
  }
  var saved='';
  try{saved=localStorage.getItem('wm_my_pharmacy_name')||'';}catch(e){}
  var savedEl=document.getElementById('savedPharmacy');
  if(saved&&savedEl){savedEl.textContent='Saved pharmacy: '+saved; savedEl.classList.add('active');}
  var locInput=document.getElementById('locationText');
  try{var prior=sessionStorage.getItem('wm_request_location_text')||'';if(prior&&locInput)locInput.value=prior;}catch(e){}
  var saveLoc=document.getElementById('saveLocation');
  if(saveLoc)saveLoc.addEventListener('click',function(){
    var v=(locInput&&locInput.value||'').trim();
    if(!v){document.getElementById('locationStatus').textContent='Enter your area or PIN first.';return;}
    try{sessionStorage.setItem('wm_request_location_text',v);}catch(e){}
    document.getElementById('locationStatus').textContent='Location saved for this browser session. Serviceability still requires a live pharmacy check.';
    evt('medicine_request_action','location_text_saved',v);
  });
  var geo=document.getElementById('useLocation');
  if(geo)geo.addEventListener('click',function(){
    if(!navigator.geolocation){document.getElementById('locationStatus').textContent='Location is not available in this browser. Enter area or PIN instead.';return;}
    document.getElementById('locationStatus').textContent='Requesting browser location…';
    navigator.geolocation.getCurrentPosition(function(pos){
      try{sessionStorage.setItem('wm_request_lat',String(pos.coords.latitude));sessionStorage.setItem('wm_request_lng',String(pos.coords.longitude));}catch(e){}
      document.getElementById('locationStatus').textContent='Location captured for this browser session. Exact coordinates are not placed in the page URL.';
      evt('medicine_request_action','browser_location_captured','');
    },function(){
      document.getElementById('locationStatus').textContent='Location permission was not available. Enter area or PIN instead.';
      evt('medicine_request_error','browser_location_unavailable','');
    },{enableHighAccuracy:false,timeout:8000,maximumAge:300000});
  });
  document.addEventListener('click',function(e){
    var a=e.target.closest('a');if(!a)return;
    var href=a.getAttribute('href')||'',txt=(a.textContent||'').trim().replace(/\s+/g,' ').slice(0,60);
    var group='medicine_request_navigation';
    if(href.indexOf('/pharmacy/upload')>-1)group='upload_prescription';
    else if(href.indexOf('/pharmacy/medicine-list')>-1)group='medicine_list';
    else if(href.indexOf('/refill')>-1)group='refill';
    else if(href.indexOf('/my-pharmacy')>-1)group='my_pharmacy';
    else if(href.indexOf('/find-pharmacy')>-1)group='browse_pharmacy';
    else if(href.indexOf('smart-match')>-1||href.indexOf('mode=smart-match')>-1)group='smart_match';
    else if(href.indexOf('/pharmacy/track')>-1)group='track_request';
    evt('medicine_request_cta',group,txt);
  });
  var seen={};
  if('IntersectionObserver'in window){
    var io=new IntersectionObserver(function(entries){entries.forEach(function(en){if(en.isIntersecting){var id=en.target.dataset.track;if(id&&!seen[id]){seen[id]=1;evt('medicine_request_section','view',id);}}});},{threshold:.35});
    document.querySelectorAll('[data-track]').forEach(function(el){io.observe(el);});
  }
})();
