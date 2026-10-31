
(()=>{
 const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
 const path=location.pathname.replace(/\.html$/,'')||'/';
 const privatePath=/^\/(admin|partner|account)(\/|$)|^\/pharmacy\/(request|quote|checkout|payment)(\/|$)/.test(path);
 $$('a[href]').forEach(a=>{const h=a.getAttribute('href');if(!h||h.startsWith('http')||h.startsWith('mailto:')||h.startsWith('tel:')||h.startsWith('#'))return;if(h.endsWith('.html'))a.setAttribute('href',h.slice(0,-5))});
 $$('button').forEach(b=>{if(!b.getAttribute('type'))b.setAttribute('type','button')});
 $$('a[href^="https://wa.me/"]').forEach(a=>a.setAttribute('rel','noopener'));
 const canonical='https://whatsmedi-home-public-review.vercel.app'+(path==='/'?'/':path);
 let c=$('link[rel="canonical"]');if(!c){c=document.createElement('link');c.rel='canonical';document.head.appendChild(c)}c.href=canonical;
 const desc=$('meta[name="description"]')?.content||'WhatsMedi™ — Healthcare on WhatsApp.';
 [['og:title',document.title],['og:description',desc],['og:type','website'],['og:url',canonical],['twitter:card','summary_large_image']].forEach(([k,v])=>{let m=$('meta[property="'+k+'"],meta[name="'+k+'"]');if(!m){m=document.createElement('meta');if(k.startsWith('og:'))m.setAttribute('property',k);else m.setAttribute('name',k);document.head.appendChild(m)}m.content=v});
 if(privatePath){let m=$('meta[name="robots"]');if(!m){m=document.createElement('meta');m.name='robots';document.head.appendChild(m)}m.content='noindex,nofollow,noarchive'}
 const nav=$('header.nav nav');if(nav&&!nav.querySelector('a[href="/find-pharmacy"]')&&nav.querySelector('a[href="/pharmacy"]')){const x=document.createElement('a');x.href='/find-pharmacy';x.textContent='Find a Pharmacy';nav.querySelector('a[href="/pharmacy"]').after(x)}
 const side=$('.partner-sidebar,.app-sidebar,.sidebar');if(side&&path.startsWith('/partner')&&!side.querySelector('a[href="/partner/digital-pharmacy"]')){[['/partner/digital-pharmacy','Digital Pharmacy'],['/partner/workspace','WhatsMedi One™'],['/partner/ai-workforce','AI Workforce'],['/partner/network','Pharmacy Network™'],['/partner/value-ledger','Value Ledger™']].forEach(([h,t])=>{const a=document.createElement('a');a.href=h;a.textContent=t;side.appendChild(a)})}
 const faq=$('[data-faq-search]');if(faq){faq.addEventListener('input',()=>{const v=faq.value.toLowerCase().trim();$$('[data-faq-item]').forEach(i=>i.hidden=v&&!i.textContent.toLowerCase().includes(v))})}
 const directory=$('[data-directory-search]');if(directory){directory.addEventListener('input',()=>{const v=directory.value.toLowerCase().trim();$$('[data-pharmacy-card]').forEach(i=>i.hidden=v&&!i.textContent.toLowerCase().includes(v))})}
 if(!window.__wmEnhanceLoader){window.__wmEnhanceLoader=true;const s=document.createElement('script');s.src='/site-enhance.js';s.async=false;document.body.appendChild(s)}
})();
