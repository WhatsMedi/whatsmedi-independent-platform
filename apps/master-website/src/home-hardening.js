
(function(){
  function safeEvent(name, action, location){
    try{
      if(window.va) window.va('event',{name:name,action:String(action||'').slice(0,60),location:String(location||'home').slice(0,40)});
    }catch(e){}
  }

  var toggle=document.getElementById('mobileToggle');
  var drawer=document.getElementById('mobileDrawer');
  if(toggle&&drawer){
    toggle.addEventListener('click',function(){
      var open=drawer.classList.toggle('open');
      toggle.setAttribute('aria-expanded',open?'true':'false');
      toggle.setAttribute('aria-label',open?'Close navigation':'Open navigation');
      toggle.textContent=open?'×':'☰';
      safeEvent('home_nav','mobile_menu',open?'open':'close');
    });
    drawer.querySelectorAll('a').forEach(function(a){
      a.addEventListener('click',function(){drawer.classList.remove('open');toggle.setAttribute('aria-expanded','false');toggle.textContent='☰';});
    });
  }

  document.addEventListener('click',function(e){
    var a=e.target.closest('a');
    if(!a) return;
    var href=a.getAttribute('href')||'';
    var label=(a.textContent||'link').trim().replace(/\s+/g,' ').slice(0,55);
    var group='navigation';
    if(href.indexOf('wa.me')>-1) group='whatsapp';
    else if(href.indexOf('partner/onboarding')>-1) group='pharmacy_onboarding';
    else if(href.indexOf('pharmacy-marketplace')>-1) group='marketplace';
    else if(href.indexOf('find-pharmacy')>-1) group='pharmacy_discovery';
    else if(href.indexOf('pharmacy/order')>-1) group='medicine_request';
    else if(href.indexOf('pharmacy/upload')>-1) group='rx_upload';
    else if(href.indexOf('medicine-list')>-1) group='medicine_list';
    else if(href.indexOf('/refill')>-1) group='refill';
    else if(href.indexOf('my-pharmacy')>-1) group='my_pharmacy';
    else if(href.indexOf('pharmacy-ai')>-1) group='pharmacy_ai';
    else if(href.indexOf('local-presence')>-1) group='local_presence';
    safeEvent('home_cta',group,label);
  });

  var form=document.getElementById('pharmacySearch');
  if(form) form.addEventListener('submit',function(){safeEvent('pharmacy_search','typed_location','home_search');});

  var loc=document.getElementById('useLocation');
  var status=document.getElementById('locationStatus');
  if(loc){
    loc.addEventListener('click',function(){
      safeEvent('pharmacy_search','browser_location','home_search');
      if(status) status.textContent='Location is used only after you choose “Use My Location”.';
    },true);
  }

  // Give assistive technology useful state changes.
  window.addEventListener('pageshow',function(){ if(status) status.textContent=''; });
})();
