(function () {
  'use strict';
  var records = [], tracked = new WeakSet(), chosen = 'en', scheduled = false, bodyCollected = false;
  var dictionary = window.WhatsMediHindi || {};
  var pilot = document.body.dataset.designPilot === 'true' && document.body.dataset.englishBody !== 'true';
  try { chosen = localStorage.getItem('wm-language') === 'hi' ? 'hi' : 'en'; } catch { /* Storage may be unavailable. */ }
  function collect() {
    var scopes = pilot && !bodyCollected ? [document.body] : [document.getElementById('wmfix-site-nav'), document.getElementById('wm-footer2026')];
    bodyCollected = true;
    scopes.filter(Boolean).forEach(function (scope) {
      var walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        var node = walker.currentNode, parent = node.parentElement;
        if (tracked.has(node) || !parent || parent.closest('script,style,textarea,code,pre,[data-no-i18n],#wm-language,.wm-route-notice,.safety-note,.promise-note,.ai-law,.trust-grid,.ownership,[for=consent],[aria-live],#status,#resultsPanel,#requestId,#success,.legal-note,.safety,.clinical-warning') || parent.isContentEditable) continue;
        var text = node.nodeValue.trim();
        if (dictionary[text]) { records.push({node: node, original: node.nodeValue, hindi: node.nodeValue.replace(text, dictionary[text])}); tracked.add(node); }
        else if (text && !/[\u0900-\u097f]/.test(text)) parent.setAttribute('lang','en');
      }
      scope.querySelectorAll('[placeholder],[aria-label]').forEach(function (el) {
        if (el.closest('[data-no-i18n],#wm-language')) return;
        ['placeholder', 'aria-label'].forEach(function (attribute) {
          var key = attribute.replace(/-([a-z])/g,function (_, letter) { return letter.toUpperCase(); }) + 'Record';
          if (el.dataset[key]) return;
          var value = el.getAttribute(attribute);
          if (dictionary[value]) { records.push({node: el, attribute: attribute, original: value, hindi: dictionary[value]}); el.dataset[key] = 'true'; }
        });
      });
    });
  }
  function apply() {
    scheduled = false;
    var hindi = chosen === 'hi';
    records.forEach(function (r) {
      var value = hindi ? r.hindi : r.original;
      var element = r.attribute ? r.node : r.node.parentElement;
      if (element) element.lang = hindi && /[\u0900-\u097f]/.test(value) ? 'hi' : 'en';
      if (r.attribute) { var current = r.node.getAttribute(r.attribute); if ((current === r.original || current === r.hindi) && current !== value) r.node.setAttribute(r.attribute, value); }
      else if ((r.node.nodeValue === r.original || r.node.nodeValue === r.hindi) && r.node.nodeValue !== value) r.node.nodeValue = value;
    });
    document.documentElement.lang = hindi && pilot ? 'hi' : 'en';
    document.documentElement.dataset.language = chosen;
    document.querySelectorAll('.wm-route-notice,.safety-note,.promise-note,.ai-law,.trust-grid,.ownership,[for=consent],[aria-live],#status,#resultsPanel,#requestId,#success,.legal-note,.safety,.clinical-warning').forEach(function (el) { el.lang = 'en'; });
    document.querySelectorAll('#wm-language button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.locale === chosen)); });
    var note = document.getElementById('wm-language-status');
    var message = hindi ? (pilot ? 'हिन्दी UI आंशिक रूप से उपलब्ध है। सुरक्षा और कानूनी सामग्री तथा अभी अनूदित न हुई सामग्री अंग्रेज़ी में है।' : 'इस पेज का हिन्दी अनुवाद समीक्षा के लिए लंबित है। पेज की मूल सामग्री अंग्रेज़ी में है।') : 'Approved visual rollout preview: Hindi UI is partial; safety and legal content remains in English.';
    if (note && note.textContent !== message) note.textContent = message;
    if (note) note.lang = chosen;
  }
  function install() {
    var root = document.getElementById('wmfix-site-nav');
    if (!root) return;
    if (!document.getElementById('wm-language')) {
      var bar = document.createElement('div'); bar.id = 'wm-language'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Language / भाषा');
      ['en', 'hi'].forEach(function (locale) {
        var button = document.createElement('button'); button.type = 'button'; button.dataset.locale = locale; button.lang = locale; button.textContent = locale === 'en' ? 'English' : 'हिन्दी';
        button.addEventListener('click', function () { chosen = locale; try { localStorage.setItem('wm-language', locale); } catch { /* Keep in-page switching. */ } apply(); }); bar.appendChild(button);
      }); var actions = root.querySelector('.wmfix-actions'); (actions || root).appendChild(bar);
      var note = document.createElement('p'); note.id = 'wm-language-status'; note.className = 'wm-language-status'; note.setAttribute('role', 'status'); note.dataset.noI18n = 'true'; note.hidden = true; root.insertAdjacentElement('afterend', note);
    }
    collect();
    if (!scheduled) { scheduled = true; queueMicrotask(apply); }
  }
  new MutationObserver(install).observe(document.body, {childList: true, subtree: true});
  install();
  window.WhatsMediI18n = {getLocale: function () { return chosen; }, coverage: function () { return records.length; }};
})();
