
(function(){
  function evt(name,action,label){
    try{if(window.va) window.va('event',{name:name,action:String(action||'').slice(0,60),label:String(label||'').slice(0,60)});}catch(e){}
  }
  document.addEventListener('click',function(e){
    var a=e.target.closest('a'); if(!a)return;
    var href=a.getAttribute('href')||'', txt=(a.textContent||'').trim().replace(/\s+/g,' ').slice(0,60);
    var group='pharmacy_navigation';
    if(href.indexOf('upload')>-1)group='rx_upload';
    else if(href.indexOf('medicine-list')>-1)group='medicine_list';
    else if(href.indexOf('find-pharmacy')>-1)group='pharmacy_discovery';
    else if(href.indexOf('my-pharmacy')>-1)group='my_pharmacy';
    else if(href.indexOf('refill')>-1)group='refill';
    else if(href.indexOf('marketplace')>-1)group='smart_match';
    else if(href.indexOf('quote')>-1)group='quote';
    else if(href.indexOf('checkout')>-1)group='checkout';
    else if(href.indexOf('track')>-1)group='tracking';
    else if(href.indexOf('support')>-1)group='support';
    evt('pharmacy_cta',group,txt);
  });
  var form=document.getElementById('phSearch'), input=document.getElementById('phPlace'), status=document.getElementById('phLocationStatus');
  if(form)form.addEventListener('submit',function(e){e.preventDefault();var q=(input.value||'').trim();evt('pharmacy_search','typed_location',q?'with_query':'empty');location.href='/find-pharmacy'+(q?'?q='+encodeURIComponent(q):'');});
  var loc=document.getElementById('phUseLocation');
  if(loc)loc.addEventListener('click',function(){
    evt('pharmacy_search','browser_location','requested');
    if(status)status.textContent='Location is used only after you choose “Use My Location”.';
    if(!navigator.geolocation){location.href='/find-pharmacy';return;}
    loc.disabled=true;loc.textContent='Locating…';
    navigator.geolocation.getCurrentPosition(function(p){
      try{sessionStorage.setItem('wm_ph_lat',String(p.coords.latitude));sessionStorage.setItem('wm_ph_lng',String(p.coords.longitude));}catch(e){}
      location.href='/find-pharmacy?source=pharmacy&location=browser';
    },function(){
      loc.disabled=false;loc.textContent='Use My Location';
      if(status)status.textContent='We could not read your location. Enter your area, landmark or PIN instead.';
    },{enableHighAccuracy:false,timeout:8000,maximumAge:300000});
  });
})();
