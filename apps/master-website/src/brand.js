(function(){
 'use strict';
 function image(src,alt,width,height){var img=document.createElement('img');img.src=src;img.alt=alt;img.width=width;img.height=height;img.decoding='async';return img;}
 function install(){
  var brand=document.querySelector('#wmfix-site-nav .wmfix-brand');
  if(brand&&!brand.dataset.officialBrand){
   brand.dataset.officialBrand='true';brand.replaceChildren();
   var navLogo=image('/brand/whatsmedi-header-light-800x200.png','WhatsMedi™ — Healthcare on WhatsApp.',800,200);navLogo.sizes='220px';navLogo.className='wm-official-logo';navLogo.fetchPriority='high';brand.append(navLogo);
   var tagline=document.createElement('span');tagline.className='wm-official-tagline';tagline.textContent='Healthcare on WhatsApp.';brand.append(tagline);
  }
  if(brand){var current=document.documentElement.dataset.theme==='dark'?'dark':'light',compact=innerWidth<=530,key=current+(compact?'-compact':'-primary'),logo=brand.querySelector('.wm-official-logo');if(logo.dataset.theme!==key){logo.dataset.theme=key;logo.className='wm-official-logo wm-logo-'+current+(compact?' wm-logo-compact':'');var prefix='/brand/whatsmedi-header-'+(compact?'compact-':'')+current+'-';logo.src=prefix+(compact?'800x140':'800x200')+'.png';logo.srcset=prefix+(compact?'800x140':'800x200')+'.png 800w, '+prefix+(compact?'1600x280':'1600x400')+'.png 1600w';logo.width=800;logo.height=compact?140:200;brand.querySelector('.wm-official-tagline').classList.toggle('wm-tagline-visible',compact);}}
  var footer=document.querySelector('#wm-footer2026 .wf-logo');
  if(footer&&!footer.dataset.officialBrand){footer.dataset.officialBrand='true';var img=image('/brand/whatsmedi-header-dark-800x200.png','WhatsMedi™ — Healthcare on WhatsApp.',800,200);img.srcset='/brand/whatsmedi-header-dark-800x200.png 800w, /brand/whatsmedi-header-dark-1600x400.png 1600w';img.sizes='265px';img.loading='lazy';img.className='wm-official-footer';footer.replaceChildren(img);}
  document.querySelectorAll('main .bridge-mark,main .saathi-icon,main .sim-logo').forEach(function(mark){if(mark.dataset.officialBrand||mark.textContent.trim()!=='∞')return;mark.dataset.officialBrand='true';var small=mark.classList.contains('sim-logo');var img=image('/brand/'+(small?'favicon-64x64.png':'whatsmedi-symbol-square-transparent-512.png'),'WhatsMedi™ infinity symbol',small?32:64,small?32:64);img.loading='lazy';img.className='wm-official-symbol';mark.replaceChildren(img);});
 }
 window.addEventListener('resize',install);
 new MutationObserver(install).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['data-theme']});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
})();
