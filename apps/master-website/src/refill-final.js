
(function(){
  function evt(name,action,label){
    try{if(window.va)window.va('event',{name:name,action:String(action||'').slice(0,60),label:String(label||'').slice(0,60)});}catch(e){}
  }
  var empty=document.getElementById('historyEmpty'), previous=document.getElementById('previousState');
  var ref='', pharmacy='', date='';
  try{
    ref=localStorage.getItem('wm_refill_previous_request')||'';
    pharmacy=localStorage.getItem('wm_refill_previous_pharmacy')||'';
    date=localStorage.getItem('wm_refill_previous_date')||'';
  }catch(e){}
  if(ref){
    if(empty)empty.hidden=true;
    if(previous)previous.classList.add('active');
    var r=document.getElementById('prevRef'); if(r)r.textContent=ref;
    var p=document.getElementById('prevPharmacy'); if(p)p.textContent=pharmacy||'Previous pharmacy available after secure account connection.';
    var d=document.getElementById('prevDate'); if(d)d.textContent=date||'Date available after secure account connection.';
    evt('refill_state','previous_request_loaded','');
  }else{evt('refill_state','no_history','');}
  document.addEventListener('click',function(e){
    var a=e.target.closest('a');if(!a)return;
    var href=a.getAttribute('href')||'',txt=(a.textContent||'').trim().replace(/\s+/g,' ').slice(0,60);
    var group='refill_navigation';
    if(href.indexOf('my-pharmacy')>-1)group='my_pharmacy';
    else if(href.indexOf('find-pharmacy')>-1)group='browse_pharmacy';
    else if(href.indexOf('smart-match')>-1||href.indexOf('mode=smart-match')>-1)group='smart_match';
    else if(href.indexOf('account/refills')>-1)group='my_refills';
    else if(href.indexOf('pharmacy/order')>-1)group='start_request';
    else if(href.indexOf('support')>-1)group='support';
    evt('refill_cta',group,txt);
  });
  var seen={};
  if('IntersectionObserver'in window){
    var io=new IntersectionObserver(function(entries){entries.forEach(function(en){if(en.isIntersecting){var id=en.target.dataset.track;if(id&&!seen[id]){seen[id]=1;evt('refill_section','view',id);}}});},{threshold:.35});
    document.querySelectorAll('[data-track]').forEach(function(el){io.observe(el);});
  }
})();
