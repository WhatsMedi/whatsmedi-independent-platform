(function(){
 'use strict';
 var palette={blue:[0,91,255],green:[0,176,80],cyan:[0,212,255],navy:[11,31,66],ice:[245,248,255]},original=new WeakMap(),queued=false,lastTheme='';
 function rgb(value){var m=value.match(/[\d.]+/g);return m&&m.length>=3?m.map(Number):null;}
 function mapped(value){var c=rgb(value);if(!c||c[3]===0)return value;var r=c[0],g=c[1],b=c[2],max=Math.max(r,g,b),min=Math.min(r,g,b),chosen;
  if(Object.values(palette).some(function(p){return p.every(function(v,i){return v===c[i];});}))return value;
  if(max<120)chosen=palette.navy;
  else if(max-min<45||min>155)chosen=(r*.2126+g*.7152+b*.0722)>145?palette.ice:palette.navy;
  else if(g>r*1.2&&g>b*.9)chosen=palette.green;
  else if(b>r*1.2&&g>r*1.2&&g>160)chosen=palette.cyan;
  else if(b>r*1.2)chosen=palette.blue;
  else chosen=palette.navy;
  return 'rgba('+chosen.join(',')+','+(c[3]===undefined?1:c[3])+')';
 }
 function set(n,prop,value){if(!original.has(n))original.set(n,{});var saved=original.get(n);if(!(prop in saved))saved[prop]=[n.style.getPropertyValue(prop),n.style.getPropertyPriority(prop)];if(n.style.getPropertyValue(prop)!==value||n.style.getPropertyPriority(prop)!=='important')n.style.setProperty(prop,value,'important');}
 function apply(){queued=false;var theme=document.documentElement.dataset.theme||'light',changed=theme!==lastTheme,applyPalette=theme!=='dark'&&!document.body.matches('[data-wm-master="home"]');lastTheme=theme;
  var nodes=document.querySelectorAll('body,body *:not(svg):not(svg *):not(img):not(script):not(style):not(link):not(meta)');
  if(changed)nodes.forEach(function(n){var saved=original.get(n);if(saved)Object.keys(saved).forEach(function(p){n.style.setProperty(p,saved[p][0],saved[p][1]);});});
  nodes.forEach(function(n){set(n,'transition-property','transform, box-shadow');var s=getComputedStyle(n),weight=Number(s.fontWeight);set(n,'font-family',document.documentElement.dataset.language==='hi'?'Noto Sans Devanagari, Inter, Arial, sans-serif':'Inter, Arial, sans-serif');set(n,'font-weight',String(weight<450?400:weight<550?500:weight<650?600:700));
   if(applyPalette)['background-color','border-top-color','border-right-color','border-bottom-color','border-left-color','color','-webkit-text-fill-color'].forEach(function(p){set(n,p,mapped(s.getPropertyValue(p)));});
   if(/^(INPUT|TEXTAREA)$/.test(n.tagName)){var bg=rgb(getComputedStyle(n).backgroundColor);if(bg&&bg[3]!==0)set(n,'--wm-placeholder',(bg[0]*.2126+bg[1]*.7152+bg[2]*.0722)>145?'#0B1F42':'#F5F8FF');}
   if(applyPalette&&s.backgroundImage!=='none'&&!/url\(/.test(s.backgroundImage))set(n,'background-image',s.backgroundImage.replace(/rgba?\([^)]*\)/g,mapped));
   if(applyPalette&&s.boxShadow!=='none')set(n,'box-shadow',s.boxShadow.replace(/rgba?\([^)]*\)/g,mapped));
   if(applyPalette&&s.textShadow!=='none')set(n,'text-shadow',s.textShadow.replace(/rgba?\([^)]*\)/g,mapped));
  });
  if(window.WhatsMediVisualQuality)window.WhatsMediVisualQuality.repair();
 }
 function queue(){if(!queued){queued=true;requestAnimationFrame(apply);}}
 window.WhatsMediBrandV1={apply:apply,palette:palette};
 new MutationObserver(queue).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['data-theme','hidden','aria-expanded','aria-invalid','disabled']});
 ['input','change','click','focusin','focusout','pointerover','pointerout'].forEach(function(type){document.addEventListener(type,queue);});window.addEventListener('resize',queue);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',queue,{once:true});else queue();
})();
