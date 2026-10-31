/* One public website header; independent of live messaging and provider activation. */
(function () {
  'use strict';
  function render() {
    if (document.getElementById('wm-public-header')) return;
    var groups = [
      ['For You', [['Healthcare support','/for-you'],['Health Check','/health-check'],['Family care','/family'],['Seekers','/seekers']]],
      ['All Providers', [['ProviderVerse','/providers'],['Provider resources','/provider-resources'],['Prepare setup','/partner/onboarding']]],
      ['MediMitra', [['WAHealthPreneur','/medimitra'],['Partnership enquiry','/contact?topic=medimitra']]],
      ['Developers', [['Developer ecosystem','/developers'],['Integration enquiry','/contact?topic=developers']]],
      ['Solutions', [['All solutions','/solutions'],['How it works','/how-it-works'],['Safety','/safety'],['Help centre','/faq']]],
    ];
    var header = document.createElement('header');
    header.id = 'wm-public-header'; header.className = 'wm-public-header';
    header.innerHTML = '<a class="wm-public-brand" href="/" aria-label="WhatsMedi home"><img src="/brand/whatsmedi-header-light-800x200.png" width="210" height="53" alt="WhatsMedi — Healthcare on WhatsApp."></a><nav class="wm-public-navigation" aria-label="Primary navigation">'+groups.map(function(g){return '<details><summary>'+g[0]+'</summary><div class="wm-public-menu">'+g[1].map(function(a){return '<a href="'+a[1]+'">'+a[0]+'</a>';}).join('')+'</div></details>';}).join('')+'</nav><a class="wm-public-contact" href="/contact">Contact WhatsMedi</a>';
    var existing = document.querySelector('body > header');
    if (existing) existing.replaceWith(header); else document.body.prepend(header);
    document.querySelectorAll('body > .topline, body > .top, body > .wm-public-supportbar').forEach(function(n){n.hidden=true;});
    var path=location.pathname.replace(/\.html$/,'').replace(/\/$/,'')||'/';
    header.querySelectorAll('a[href]').forEach(function(a){if(a.getAttribute('href')===path)a.setAttribute('aria-current','page');});
    header.addEventListener('toggle',function(event){if(event.target.open)header.querySelectorAll('details[open]').forEach(function(d){if(d!==event.target)d.open=false;});},true);
    document.addEventListener('click',function(event){if(!header.contains(event.target))header.querySelectorAll('details[open]').forEach(function(d){d.open=false;});});
    header.addEventListener('keydown',function(event){if(event.key==='Escape'){header.querySelectorAll('details[open]').forEach(function(d){d.open=false;d.querySelector('summary').focus();});}});
    if(!window.__wmFooterV2&&!document.querySelector('script[src="/site-shell.js"]')){var script=document.createElement('script');script.src='/site-shell.js';document.body.appendChild(script);}
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',render,{once:true});else render();
})();
