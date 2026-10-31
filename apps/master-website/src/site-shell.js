/* WhatsMedi Footer V2 - 10 Oct 2026 */
(function(){
'use strict';
if(window.__wmFooterV2)return;window.__wmFooterV2=true;
var menu=[["For You", [["Healthcare support", "/for-you"], ["Health Check", "/health-check"], ["Family Health", "/family"], ["Help Centre", "/faq"]]], ["All Providers", [["ProviderVerse", "/providers"], ["Provider Resources", "/provider-resources"], ["Pharmacies", "/providers/pharmacies"], ["Provider setup", "/partner/onboarding"]]], ["MediMitra", [["WAHealthPreneur", "/medimitra"], ["Programme enquiries", "/contact?topic=medimitra"]]], ["Developers", [["Developer ecosystem", "/developers"], ["Integrations", "/contact?topic=developers"], ["Solutions", "/solutions"]]], ["Trust & Company", [["About", "/about"], ["How it works", "/how-it-works"], ["Safety", "/safety"], ["Support", "/support"], ["Contact", "/contact"]]]];
var legal=[['About','/about'],['Safety','/safety'],['Compliance','/compliance'],['Privacy','/privacy'],['Terms','/terms'],['Refund & Cancellation','/refund-cancellation'],['Shipping & Delivery','/shipping-delivery'],['Cookie Policy','/cookie-policy'],['Grievance','/grievance'],['Accessibility','/accessibility'],['Account Deletion','/account-deletion']];
var products=[['Provider OS','/solution-detail?solution=provider-os'],['WACRM & CareDesk','/solution-detail?solution=wacrm'],['MedCareGPT','/solution-detail?solution=medcaregpt'],['CareNetwork','/solution-detail?solution=carenetwork'],['Health Orbit','/solution-detail?solution=health-orbit']];
var social=[
['Facebook','https://www.facebook.com/whatsmedi','f'],
['Instagram','https://www.instagram.com/whats.medi/','◎'],
['LinkedIn','https://www.linkedin.com/company/whatsmedi/','in'],
['WhatsApp Support','https://wa.me/917060112112','WA'],
['Share WhatsMedi on X','https://twitter.com/intent/tweet?text=WhatsMedi%20%E2%80%94%20Healthcare%20on%20WhatsApp&url=https%3A%2F%2Fwhatsmedi-home-public-review.vercel.app%2F','𝕏']
];
var note='WhatsMedi is the digital relationship and orchestration layer connecting people with independent healthcare providers. Service availability depends on verified providers and approved capabilities. Clinical decisions remain with qualified professionals. Each service requires its applicable consent, professional review and completion evidence.';
var css=[
'#wm-footer2026{--muted:#b8c7ca;--line:rgba(255,255,255,.16);background:#071319!important;color:#fff!important;width:100%!important;max-width:100%!important;margin:0!important;clear:both!important;position:relative!important;font-family:Arial,Helvetica,sans-serif!important}',
'#wm-footer2026 *{box-sizing:border-box!important}',
'#wm-footer2026 .wf-wrap{width:min(1240px,calc(100% - 52px));margin:0 auto;padding:56px 0 28px}',
'#wm-footer2026 .wf-grid{display:grid;grid-template-columns:minmax(205px,1.5fr) repeat(5,minmax(110px,1fr));gap:26px;align-items:start}',
'#wm-footer2026 .wf-brand,#wm-footer2026 .wf-col{min-width:0}',
'#wm-footer2026 .wf-logo{display:flex;gap:12px;align-items:center;margin-bottom:20px}',
'#wm-footer2026 .wf-logo img{width:220px;height:auto;object-fit:contain;flex:none}',
'#wm-footer2026 .wf-logo strong{display:block;font-size:20px;line-height:1.2;font-weight:800;color:#fff!important;-webkit-text-fill-color:#fff!important}',
'#wm-footer2026 .wf-logo small{font-size:11px;color:#a4f5ba!important;-webkit-text-fill-color:#a4f5ba!important;display:block;margin-top:4px}',
'#wm-footer2026 .wf-desc{max-width:265px;font-size:13px;line-height:1.7;margin:0 0 21px;color:var(--muted)!important;-webkit-text-fill-color:var(--muted)!important}',
'#wm-footer2026 .wf-brandline{font-size:11px;font-weight:800;letter-spacing:.08em;margin:-8px 0 18px;color:#a4f5ba!important;-webkit-text-fill-color:#a4f5ba!important}',
'#wm-footer2026 .wf-helphead{font-size:12px;font-weight:800;margin:0 0 8px;color:#fff!important}',
'#wm-footer2026 .wf-phone{font-size:18px;font-weight:800;line-height:1.45;text-decoration:none;display:block;color:#67ec9b!important;-webkit-text-fill-color:#67ec9b!important}',
'#wm-footer2026 .wf-detail{display:block;margin-top:10px;font-size:12px;text-decoration:none;line-height:1.5;color:var(--muted)!important;-webkit-text-fill-color:var(--muted)!important}',
'#wm-footer2026 .wf-h{font-size:14px;line-height:1.45;font-weight:800;margin:3px 0 18px;color:#fff!important;-webkit-text-fill-color:#fff!important}',
'#wm-footer2026 .wf-ul{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:12px}',
'#wm-footer2026 .wf-link{font-size:12.5px;line-height:1.5;display:inline-block;text-decoration:none;overflow-wrap:anywhere;color:var(--muted)!important;-webkit-text-fill-color:var(--muted)!important}',
'#wm-footer2026 .wf-link:hover,#wm-footer2026 .wf-link:focus-visible{color:#85f6ad!important;-webkit-text-fill-color:#85f6ad!important;text-decoration:underline;text-underline-offset:3px}',
'#wm-footer2026 a:focus-visible{outline:2px solid #b6ffd1;outline-offset:4px;border-radius:5px}',
'#wm-footer2026 .wf-products{display:flex;gap:13px 23px;flex-wrap:wrap;align-items:center;border-top:1px solid var(--line);border-bottom:1px solid var(--line);margin-top:45px;padding:25px 0}',
'#wm-footer2026 .wf-products b{font-size:12px;color:#fff!important;margin-right:5px}',
'#wm-footer2026 .wf-connection{display:grid;grid-template-columns:1fr 1fr;gap:35px;padding:34px 0;border-bottom:1px solid var(--line)}',
'#wm-footer2026 .wf-title{font-size:18px;line-height:1.35;font-weight:800;margin:0 0 9px;color:#fff!important;-webkit-text-fill-color:#fff!important}',
'#wm-footer2026 .wf-copy{font-size:12px;line-height:1.7;margin:0 0 19px;color:var(--muted)!important;-webkit-text-fill-color:var(--muted)!important}',
'#wm-footer2026 .wf-icons{display:flex;flex-wrap:wrap;gap:10px;align-items:center}',
'#wm-footer2026 .wf-icon{width:46px;height:46px;border:1px solid #49605d;border-radius:12px;background:#182c2e;color:#fff!important;-webkit-text-fill-color:#fff!important;display:inline-flex;align-items:center;justify-content:center;font-size:20px;font-weight:800;text-decoration:none}',
'#wm-footer2026 .wf-icon:hover,#wm-footer2026 .wf-icon:focus-visible{background:#24523e;border-color:#86edae}',
'#wm-footer2026 .wf-icon[data-social="LinkedIn"]{font-size:17px}',
'#wm-footer2026 .wf-icon[data-social="WhatsApp Support"]{font-size:13px}',
'#wm-footer2026 .wf-socialnote{font-size:11px;line-height:1.7;color:var(--muted)!important;margin:14px 0 0}',
'#wm-footer2026 .wf-actions{display:flex;gap:10px;flex-wrap:wrap}',
'#wm-footer2026 .wf-btn{min-height:45px;display:inline-flex;align-items:center;justify-content:center;line-height:1.4;padding:12px 18px;text-decoration:none;border-radius:99px;font-size:12px;font-weight:800;background:#25d366;color:#061e12!important;-webkit-text-fill-color:#061e12!important}',
'#wm-footer2026 .wf-btn.alt{background:transparent;border:1px solid #88a49b;color:#fff!important;-webkit-text-fill-color:#fff!important}',
'#wm-footer2026 .wf-pills{display:flex;flex-wrap:wrap;gap:8px;margin-top:16px}',
'#wm-footer2026 .wf-pills span{display:inline-flex;background:#142b25;border:1px solid #315848;color:#ccead8!important;-webkit-text-fill-color:#ccead8!important;border-radius:40px;font-size:11px;padding:8px 11px;line-height:1.25}',
'#wm-footer2026 .wf-policies{display:flex;flex-wrap:wrap;gap:13px 20px;padding:26px 0;border-bottom:1px solid var(--line)}',
'#wm-footer2026 .wf-disclosure{font-size:11px;line-height:1.85;color:var(--muted)!important;-webkit-text-fill-color:var(--muted)!important;max-width:1120px;margin:22px 0}',
'#wm-footer2026 .wf-bottom{display:flex;gap:14px;justify-content:space-between;align-items:center;flex-wrap:wrap;font-size:11px;color:var(--muted)!important;-webkit-text-fill-color:var(--muted)!important}',
'#wm-footer2026 .wf-bottom span{color:var(--muted)!important;-webkit-text-fill-color:var(--muted)!important}',
'@media(max-width:1120px){#wm-footer2026 .wf-grid{grid-template-columns:minmax(215px,1.4fr) repeat(3,minmax(0,1fr));gap:28px 21px}#wm-footer2026 .wf-brand{grid-row:span 2}}',
'@media(max-width:720px){#wm-footer2026 .wf-wrap{width:calc(100% - 36px);padding:36px 0 24px}#wm-footer2026 .wf-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:30px 18px}#wm-footer2026 .wf-brand{grid-column:1/-1;grid-row:auto}#wm-footer2026 .wf-h{margin:0 0 14px}#wm-footer2026 .wf-link{font-size:13px}#wm-footer2026 .wf-products{margin-top:32px;gap:12px 18px}#wm-footer2026 .wf-products b{width:100%}#wm-footer2026 .wf-connection{grid-template-columns:1fr;gap:29px;padding:28px 0}#wm-footer2026 .wf-actions{width:100%}#wm-footer2026 .wf-btn{flex:1;min-width:125px}#wm-footer2026 .wf-policies{gap:13px 17px}}'
].join('\n');
function link(p){return '<a class="wf-link" href="'+p[1]+'">'+p[0]+'</a>';}
function channel(p){return '<a class="wf-icon" data-social="'+p[0]+'" href="'+p[1]+'" target="_blank" rel="noopener noreferrer" title="'+p[0]+'" aria-label="'+p[0]+'">'+p[2]+'</a>';}
function content(){
var columns=menu.map(function(g){return '<section class="wf-col" aria-label="'+g[0]+'"><h2 class="wf-h">'+g[0]+'</h2><ul class="wf-ul">'+g[1].map(function(p){return '<li>'+link(p)+'</li>';}).join('')+'</ul></section>';}).join('');
return '<div class="wf-wrap"><div class="wf-grid"><section class="wf-brand"><div class="wf-logo"><img src="/brand/whatsmedi-header-dark-800x200.png" alt="WhatsMedi — Healthcare on WhatsApp."></div><p class="wf-brandline">PEOPLE • HEALTHIER • TOGETHER</p>'+
'<p class="wf-desc">Understand. Act. Fulfil. Remember. Refill. Return.</p><p class="wf-helphead">WhatsApp Support</p><a class="wf-phone" href="https://wa.me/917060112112">+91 70 60 112 112</a><a class="wf-detail" href="/contact">General enquiries →</a><small class="wf-detail">Availability depends on verified local providers and enabled services</small></section>'+columns+'</div>'+
'<nav class="wf-products" aria-label="WhatsMedi solutions"><b>WhatsMedi Solutions</b>'+products.map(link).join('')+'</nav>'+
'<section class="wf-connection"><div><h2 class="wf-title">Stay connected with WhatsMedi™</h2><p class="wf-copy">Follow our social channels, contact us on WhatsApp, or share WhatsMedi with someone who needs healthcare support.</p><div class="wf-icons">'+social.map(channel).join('')+'</div><p class="wf-socialnote">Facebook · Instagram · LinkedIn · WhatsApp support · Share on X</p></div>'+
'<div><h2 class="wf-title">Your expertise. Your identity. Your services.</h2><p class="wf-copy">WhatsMedi ProviderVerse™ connects healthcare providers with category-specific setup and operating resources. Sensitive and regulated work continues through approved secure workflows.</p><div class="wf-actions"><a class="wf-btn" href="/providers">Explore All Providers</a><a class="wf-btn alt" href="/provider-resources">Provider Resources</a></div><div class="wf-pills"><span>Professional control</span><span>Secure web requests</span><span>Privacy &amp; consent</span></div></div></section>'+
'<nav class="wf-policies" aria-label="Policies and trust resources">'+legal.map(link).join('')+'</nav><p class="wf-disclosure">'+note+'</p><div class="wf-bottom"><span>© '+new Date().getFullYear()+' WhatsMedi™. All rights reserved.</span><span>Healthcare on WhatsApp. · India</span></div></div>';
}
var rendering=false,queued=false;
function render(){
if(rendering||!document.body)return;rendering=true;
try{
Array.from(document.querySelectorAll('footer,[role="contentinfo"],.wm-mega-footer,.wm-site-footer,.site-footer,#site-footer,.footer')).filter(function(x){return x.id!=='wm-footer2026'&&!x.closest('#wm-footer2026')&&!x.closest('template,dialog')&&x.querySelectorAll('a').length>=2;}).forEach(function(x){x.remove();});
var node=document.getElementById('wm-footer2026');
if(!node){node=document.createElement('footer');node.id='wm-footer2026';node.setAttribute('role','contentinfo');node.innerHTML=content();document.body.appendChild(node);}
else if(node!==document.body.lastElementChild)document.body.appendChild(node);
}finally{rendering=false;}
}
function queue(){if(rendering||queued)return;queued=true;requestAnimationFrame(function(){queued=false;render()});}
function install(){
if(!document.getElementById('wm-footer2026-style')){var st=document.createElement('style');st.id='wm-footer2026-style';st.textContent=css;document.head.appendChild(st);}
queue();setTimeout(queue,160);setTimeout(queue,1000);
new MutationObserver(function(rs){if(rs.some(function(r){return Array.from(r.addedNodes).some(function(n){return n.nodeType===1&&(n.tagName==='FOOTER'||n.matches?.('.wm-mega-footer,.site-footer')||n.querySelector?.('footer,.wm-mega-footer,.site-footer'))})}))queue()}).observe(document.body,{childList:true});
window.addEventListener('pageshow',queue);
}
function init(){install();}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();

