
(function(){
  function evt(name,action,label){
    try{if(window.va)window.va('event',{name:name,action:String(action||'').slice(0,60),label:String(label||'').slice(0,60)});}catch(e){}
  }
  document.addEventListener('click',function(e){
    var a=e.target.closest('a');if(!a)return;
    var href=a.getAttribute('href')||'',txt=(a.textContent||'').trim().replace(/\s+/g,' ').slice(0,60);
    var group='how_it_works_navigation';
    if(href.indexOf('wa.me')>-1)group='health_help';
    else if(href.indexOf('/pharmacy')===0 && href.indexOf('partners')===-1)group='pharmacy_action';
    else if(href.indexOf('find-pharmacy')>-1)group='pharmacy_discovery';
    else if(href.indexOf('partner/onboarding')>-1)group='pharmacy_join';
    else if(href.indexOf('my-pharmacy')>-1)group='my_pharmacy';
    evt('how_it_works_cta',group,txt);
  });
  var seen={};
  if('IntersectionObserver'in window){
    var io=new IntersectionObserver(function(entries){entries.forEach(function(en){if(en.isIntersecting){var id=en.target.dataset.track;if(id&&!seen[id]){seen[id]=1;evt('how_it_works_section','view',id);}}});},{threshold:.35});
    document.querySelectorAll('[data-track]').forEach(function(el){io.observe(el);});
  }
})();
