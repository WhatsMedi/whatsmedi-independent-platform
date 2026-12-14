
(function(){
  function evt(name,action,label){
    try{if(window.va)window.va('event',{name:name,action:String(action||'').slice(0,60),label:String(label||'').slice(0,60)});}catch(e){}
  }
  document.addEventListener('click',function(e){
    var a=e.target.closest('a');if(!a)return;
    var href=a.getAttribute('href')||'',txt=(a.textContent||'').trim().replace(/\s+/g,' ').slice(0,60);
    var group='pharmacy_partner_navigation';
    if(href.indexOf('join-pharmacy.html')>-1||href.indexOf('partner/onboarding')>-1)group='join_network';
    else if(href.indexOf('local-presence')>-1)group='local_presence';
    else if(href.indexOf('pharmacy-ai')>-1)group='pharmacy_ai';
    else if(href.indexOf('pricing')>-1||href==='#plans')group='pricing';
    else if(href.indexOf('support')>-1||href.indexOf('wa.me')>-1)group='support';
    evt('pharmacy_partner_cta',group,txt);
  });
  var seen={};
  if('IntersectionObserver'in window){
    var io=new IntersectionObserver(function(entries){entries.forEach(function(en){if(en.isIntersecting){var id=en.target.id||en.target.dataset.track;if(id&&!seen[id]){seen[id]=1;evt('pharmacy_partner_section','view',id);}}});},{threshold:.35});
    document.querySelectorAll('[data-track]').forEach(function(el){io.observe(el);});
  }
})();
