
(function(){
  function evt(name,action,label){
    try{if(window.va)window.va('event',{name:name,action:String(action||'').slice(0,60),label:String(label||'').slice(0,60)});}catch(e){}
  }
  document.addEventListener('click',function(e){
    var a=e.target.closest('a');if(!a)return;
    var href=a.getAttribute('href')||'',txt=(a.textContent||'').trim().replace(/\s+/g,' ').slice(0,60);
    var group='safety_navigation';
    if(href.indexOf('compliance')>-1)group='compliance';
    else if(href.indexOf('privacy')>-1)group='privacy';
    else if(href.indexOf('terms')>-1)group='terms';
    else if(href.indexOf('support')>-1||href.indexOf('wa.me')>-1)group='support';
    else if(href.indexOf('/pharmacy')===0)group='pharmacy';
    evt('safety_cta',group,txt);
  });
  var seen={};
  if('IntersectionObserver'in window){
    var io=new IntersectionObserver(function(entries){entries.forEach(function(en){if(en.isIntersecting){var id=en.target.dataset.track;if(id&&!seen[id]){seen[id]=1;evt('safety_section','view',id);}}});},{threshold:.35});
    document.querySelectorAll('[data-track]').forEach(function(el){io.observe(el);});
  }
})();
