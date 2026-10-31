(function(){
 'use strict';
 var dark=[11,31,66],light=[245,248,255],queued=false;
 function color(value){var numbers=value.match(/[\d.]+/g);if(!numbers||numbers.length<3)return [0,0,0,0];return numbers.slice(0,4).map(Number).concat(numbers.length===3?[1]:[]);}
 function luminance(rgb){return rgb.slice(0,3).map(function(v){v/=255;return v<=.04045?v/12.92:Math.pow((v+.055)/1.055,2.4);}).reduce(function(sum,v,i){return sum+v*[.2126,.7152,.0722][i];},0);}
 function images(value){var parts=[],depth=0,start=0;for(var i=0;i<value.length;i++){if(value[i]==='(')depth++;if(value[i]===')')depth--;if(value[i]===','&&depth===0){parts.push(value.slice(start,i));start=i+1;}}parts.push(value.slice(start));return parts;}
 function background(node){var layers=[],unknown=false,opacity=1;
  for(var n=node;n;n=n.parentElement){var s=getComputedStyle(n);opacity*=Number(s.opacity);var c=color(s.backgroundColor);layers.push({solid:c,image:s.backgroundImage});if(c[3]===1)break;}
  var lo=[255,255,255],hi=[255,255,255];
  function blend(colors){var oldLo=lo,oldHi=hi;lo=oldLo.map(function(v,i){return Math.min.apply(null,colors.map(function(c){return c[i]*c[3]+v*(1-c[3]);}));});hi=oldHi.map(function(v,i){return Math.max.apply(null,colors.map(function(c){return c[i]*c[3]+v*(1-c[3]);}));});}
  layers.reverse().forEach(function(layer){blend([layer.solid]);if(layer.image==='none')return;images(layer.image).reverse().forEach(function(image){if(!/gradient\(/.test(image)||/url\(/.test(image)){unknown=true;return;}var colors=(image.match(/rgba?\([^)]*\)/g)||[]).map(color);if(!colors.length){unknown=true;return;}blend(colors);});});return {rgb:lo,lo:lo,hi:hi,unknown:unknown,opacity:opacity};
 }
 function scope(selector){return document.querySelectorAll(selector||'#wmfix-topbar *,#wmfix-site-nav *,#wm-footer2026 *,main *,[role="dialog"],[role="dialog"] *,[role="alert"],[role="alert"] *,[role="status"],[role="status"] *,.toast,.toast *,.modal,.modal *');}
 function directText(n){return Array.from(n.childNodes).some(function(c){return c.nodeType===3&&c.textContent.trim();})||/^(INPUT|SELECT|TEXTAREA)$/.test(n.tagName);}
 function visible(n){var s=getComputedStyle(n),r=n.getBoundingClientRect();return r.width>0&&r.height>0&&s.display!=='none'&&s.visibility!=='hidden'&&s.opacity!=='0';}
 function paint(c,bg,opacity){var alpha=(c[3]===undefined?1:c[3])*opacity;return c.slice(0,3).map(function(v,i){return v*alpha+bg[i]*(1-alpha);});}
 function contrast(c,bg){var fgLo=luminance(paint(c,bg.lo,bg.opacity)),fgHi=luminance(paint(c,bg.hi,bg.opacity)),bgLo=luminance(bg.lo),bgHi=luminance(bg.hi);if(fgHi<bgLo)return (bgLo+.05)/(fgHi+.05);if(fgLo>bgHi)return (fgLo+.05)/(bgHi+.05);return 1;}
 function repair(){queued=false;
  scope().forEach(function(n){n.classList.remove('wm-readable-dark','wm-readable-light');});
  scope().forEach(function(n){if(!directText(n)||!visible(n)||/^(SCRIPT|STYLE|SVG|OPTION)$/.test(n.tagName))return;var bg=background(n),s=getComputedStyle(n),fg=color(s.webkitTextFillColor||s.color);if(bg.unknown||contrast(fg,bg)>=4.5)return;var d=contrast(dark.concat(1),bg),l=contrast(light.concat(1),bg);if(Math.max(d,l)>=4.5){n.classList.add(d>=l?'wm-readable-dark':'wm-readable-light');var ink=d>=l?'#0B1F42':'#F5F8FF';n.style.setProperty('color',ink,'important');n.style.setProperty('-webkit-text-fill-color',ink,'important');}else{n.style.setProperty('background-color','#F5F8FF','important');n.style.setProperty('background-image','none','important');n.style.setProperty('color','#0B1F42','important');n.style.setProperty('-webkit-text-fill-color','#0B1F42','important');}});
 }
 function queue(){if(!queued){queued=true;requestAnimationFrame(repair);}}
 function audit(selector){var rows=[];scope(selector).forEach(function(n){if(!directText(n)||!visible(n)||/^(SCRIPT|STYLE|SVG|OPTION)$/.test(n.tagName))return;var s=getComputedStyle(n),bg=background(n),fg=color(s.webkitTextFillColor||s.color),r=contrast(fg,bg);rows.push({tag:n.tagName,class:n.className,text:(n.textContent||n.getAttribute('placeholder')||'').trim().slice(0,100),ratio:Number(r.toFixed(3)),verdict:bg.unknown?'UNVERIFIED':r>=4.5?'PASS':'FAIL',reason:bg.unknown?'Image or unsupported background needs rendered assessment':null});if(/^(INPUT|TEXTAREA)$/.test(n.tagName)&&n.getAttribute('placeholder')){var p=getComputedStyle(n,'::placeholder'),pr=contrast(color(p.color),bg);rows.push({tag:n.tagName,class:n.className,text:'PLACEHOLDER '+n.getAttribute('placeholder'),ratio:Number(pr.toFixed(3)),verdict:bg.unknown?'UNVERIFIED':pr>=4.5?'PASS':'FAIL',reason:bg.unknown?'Unsupported background':null});}});return rows;}
 window.WhatsMediVisualQuality={audit:audit,repair:repair};
 new MutationObserver(queue).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['data-theme','hidden','aria-expanded','aria-invalid','disabled']});
 document.addEventListener('input',queue);document.addEventListener('change',queue);document.addEventListener('click',queue);window.addEventListener('resize',queue);
 document.addEventListener('focusin',queue);document.addEventListener('focusout',queue);document.addEventListener('pointerover',queue);document.addEventListener('pointerout',queue);
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',queue,{once:true});else queue();
})();
