(function(){
 'use strict';
 var config=window.WhatsMediNavigationConfig||{routes:{},preview:[]};
 function path(value){return value.replace(/\.html$/,'').replace(/\/$/,'')||'/';}
 function classify(a){var u=new URL(a.href,location.href),p=path(u.pathname);if(u.origin!==location.origin)return 'EXTERNAL';if(a.classList.contains('wmfix-trial'))return 'D';if(config.routes[p])return config.routes[p];if(p.startsWith('/account/')||p.startsWith('/admin/')||p.startsWith('/partner/dashboard'))return 'F';return 'E';}
 function install(){
  var root=document.getElementById('wmfix-site-nav');if(!root)return;
  if(document.body.dataset.previewProviders)document.querySelectorAll('.store-side button').forEach(function(button){button.disabled=true;button.title='Live storefront serviceability is unavailable; use the verified directory.';});
  document.querySelectorAll('a[href]').forEach(function(a){var type=classify(a);a.dataset.destinationClass=type;var u=new URL(a.href,location.href);if(u.origin===location.origin){if(u.pathname.endsWith('.html')){u.pathname=path(u.pathname);a.href=u.pathname+u.search+u.hash;}if(path(u.pathname)===path(location.pathname))a.setAttribute('aria-current','page');}
   if(type==='D'){a.setAttribute('aria-disabled','true');a.title=a.classList.contains('wmfix-trial')?'Trial enrolment is unavailable; the offer awaits owner approval.':'Medication Routine reminders are not connected; no reminder will be scheduled.';}else if(a.getAttribute('aria-disabled')==='true'&&a.title.indexOf('Pharmacy Release 1')>=0){a.removeAttribute('aria-disabled');a.removeAttribute('title');}
  });
  if(!root.dataset.candidateReady){root.dataset.candidateReady='true';root.addEventListener('keydown',function(event){if(event.key!=='Escape')return;var item=event.target.closest('.wmfix-item');if(!item)return;event.preventDefault();event.stopImmediatePropagation();var button=item.querySelector('.wmfix-trigger');item.dataset.open='false';button.setAttribute('aria-expanded','false');if(document.activeElement!==button){item.addEventListener('focusin',function(e){e.stopImmediatePropagation();},{once:true,capture:true});button.focus();}},{capture:true});}
 }
 document.addEventListener('click',function(event){var a=event.target.closest('a');if(!a||!a.classList.contains('wmfix-trial'))return;event.preventDefault();event.stopImmediatePropagation();var status=a.parentElement.querySelector('[data-capability-status]');if(!status){status=document.createElement('p');status.dataset.capabilityStatus='trial';status.className='wm-capability-status';status.setAttribute('role','status');a.insertAdjacentElement('afterend',status);}status.textContent='The 14 Days Trial offer awaits owner approval. No enrolment, entitlement or pharmacy activation has started.';},true);
 new MutationObserver(install).observe(document.documentElement,{childList:true,subtree:true});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
 window.WhatsMediNavigation={classify:classify};
})();
