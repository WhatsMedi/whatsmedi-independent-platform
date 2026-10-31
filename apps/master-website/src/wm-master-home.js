/* WhatsMedi Master HOME — scoped navigation, verified-logo fallback, partial language control. */
(function(){
  'use strict';
  var root=document.getElementById('wm-master-header');if(!root||root.dataset.wmNavigationReady==='true')return;root.dataset.wmNavigationReady='true';
  var menu=document.getElementById('wm-master-navigation');
  var toggle=document.getElementById('wm-master-toggle');
  var logo=document.getElementById('wm-master-logo');
  var fallback=document.getElementById('wm-master-wordmark');
  var themeButton=document.getElementById('wm-master-theme');
  var brandAssets=(window.WhatsMediBrand&&window.WhatsMediBrand.assets)||{headerLight:'/brand/whatsmedi-header-light-800x200.png',headerDark:'/brand/whatsmedi-header-dark-800x200.png'};
  function preferredTheme(){try{var saved=localStorage.getItem('whatsmedi-theme');if(saved==='dark'||saved==='light')return saved;}catch(e){}return window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}
  function setTheme(theme,persist){var dark=theme==='dark';document.documentElement.dataset.theme=dark?'dark':'light';if(themeButton){themeButton.setAttribute('aria-pressed',String(dark));themeButton.setAttribute('aria-label',dark?'Switch to light theme':'Switch to dark theme');themeButton.title=dark?'Switch to light theme':'Switch to dark theme';}if(logo){logo.src=dark?brandAssets.headerDark:brandAssets.headerLight;}if(persist){try{localStorage.setItem('whatsmedi-theme',dark?'dark':'light');}catch(e){}}}
  setTheme(preferredTheme(),false);
  if(themeButton){themeButton.addEventListener('click',function(){setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark',true);});}
  if(logo){logo.addEventListener('load',function(){if(logo.naturalWidth>0){logo.hidden=false;fallback.hidden=true;}});
    logo.addEventListener('error',function(){logo.hidden=true;fallback.hidden=false;});
    if(logo.complete&&logo.naturalWidth>0){logo.hidden=false;fallback.hidden=true;}
  }
  if(toggle&&menu){toggle.addEventListener('click',function(){var open=menu.classList.toggle('is-open');toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Close navigation':'Open navigation');});}
  function closeDetails(except){root.querySelectorAll('details.wm-master-group[open]').forEach(function(d){if(d!==except){window.clearTimeout(d._wmCloseTimer);d.open=false;}});}
  var finePointer=window.matchMedia&&window.matchMedia('(hover:hover) and (pointer:fine)');
  root.querySelectorAll('details.wm-master-group').forEach(function(d){
    var panel=d.querySelector('.wm-master-menu');
    function cancelClose(){window.clearTimeout(d._wmCloseTimer);d._wmCloseTimer=null;}
    function scheduleClose(){if(!(finePointer&&finePointer.matches))return;cancelClose();d._wmCloseTimer=window.setTimeout(function(){if(!d.matches(':hover')&&!d.matches(':focus-within'))d.open=false;},200);}
    d.addEventListener('toggle',function(){if(d.open)closeDetails(d);});
    d.addEventListener('pointerenter',function(){if(finePointer&&finePointer.matches){cancelClose();d.open=true;closeDetails(d);}});
    d.addEventListener('pointerleave',scheduleClose);
    if(panel){panel.addEventListener('pointerenter',cancelClose);panel.addEventListener('pointerleave',scheduleClose);}
    d.addEventListener('focusin',cancelClose);
    d.addEventListener('focusout',function(){window.setTimeout(function(){if(!d.matches(':focus-within')&&!d.matches(':hover'))scheduleClose();},0);});
  });
  document.addEventListener('click',function(e){if(!root.contains(e.target)){closeDetails();if(menu&&toggle){menu.classList.remove('is-open');toggle.setAttribute('aria-expanded','false');}}});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'){closeDetails();if(menu&&toggle&&menu.classList.contains('is-open')){menu.classList.remove('is-open');toggle.setAttribute('aria-expanded','false');toggle.focus();}}});
  // wm-i18n.js owns locale persistence, translated content and release gating.
  // Keep this navigation module limited to its own visual state; it must never
  // create a second language controller or overwrite document.lang.
  var buttons=root.querySelectorAll('[data-wm-lang]');
  function syncLanguageButtons(){var active=window.WhatsMediI18n&&window.WhatsMediI18n.getLocale?window.WhatsMediI18n.getLocale():'en';buttons.forEach(function(b){b.setAttribute('aria-pressed',String(b.getAttribute('data-wm-lang')===active));});}
  window.addEventListener('wm:localechange',syncLanguageButtons);syncLanguageButtons();
  // The universal shell is rendered on pages with different responsive rules.
  // Measure the real layers instead of relying on a presumed support-bar height.
  var superHeader=document.querySelector('.wm-master-topline');
  function syncHeaderStack(){
    if(!superHeader||!root)return;
    var superHeight=Math.ceil(superHeader.getBoundingClientRect().height);
    var mainHeight=Math.ceil(root.getBoundingClientRect().height);
    if(!superHeight||!mainHeight)return;
    document.documentElement.style.setProperty('--wm-super-header-height',superHeight+'px');
    document.documentElement.style.setProperty('--wm-main-header-height',mainHeight+'px');
    document.documentElement.style.setProperty('--wm-header-stack-height',(superHeight+mainHeight)+'px');
  }
  syncHeaderStack();
  if(window.ResizeObserver){var headerStackObserver=new ResizeObserver(syncHeaderStack);headerStackObserver.observe(superHeader);headerStackObserver.observe(root);}
  window.addEventListener('resize',syncHeaderStack,{passive:true});
  window.addEventListener('pageshow',syncHeaderStack,{passive:true});
})();
