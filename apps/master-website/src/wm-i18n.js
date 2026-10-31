/* WhatsMedi universal public-site language controller.
 *
 * This controller deliberately has one release gate for each locale.  A
 * locale cannot be selected until its catalog has passed the route-wide
 * coverage and terminology review required for that locale.  That prevents a
 * partly translated healthcare, consent, legal, or pharmacy-commerce screen
 * from being shown as a completed Hindi experience.
 */
(() => {
  'use strict';

  const STORAGE_KEY = 'wm-language';
  const catalog = window.WhatsMediI18nCatalog || {
    release: { en: true, hi: false },
    locales: { en: {}, hi: {} },
  };
  const records = [];
  const tracked = new WeakSet();
  const missing = new Map();
  let locale = 'en';
  let scheduled = false;

  const excluded = 'script,style,template,noscript,textarea,code,pre,[data-no-i18n],[contenteditable="true"]';
  const route = () => `${window.location.pathname}${window.location.search}`;
  const canPublish = (candidate) => catalog.release?.[candidate] === true;
  const sourceText = (value) => String(value || '').trim();

  function addMissing(kind, value) {
    const text = sourceText(value);
    if (!text || /[\u0900-\u097f]/.test(text)) return;
    const key = `${route()}|${kind}|${text}`;
    if (!missing.has(key)) missing.set(key, { route: route(), kind, text });
  }

  function translationFor(value) {
    const key = sourceText(value);
    const translated = catalog.locales?.hi?.[key];
    if (!translated) addMissing('text', key);
    return translated || null;
  }

  function collect(scope = document.body) {
    if (!scope) return;
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      const parent = node.parentElement;
      const value = sourceText(node.nodeValue);
      if (tracked.has(node) || !parent || parent.closest(excluded) || !value) return;
      const hindi = translationFor(value);
      records.push({ node, original: node.nodeValue, hindi });
      tracked.add(node);
    });

    scope.querySelectorAll?.('[placeholder],[aria-label],[title]').forEach((element) => {
      if (element.closest(excluded)) return;
      ['placeholder', 'aria-label', 'title'].forEach((attribute) => {
        const original = element.getAttribute(attribute);
        const marker = `wmI18n${attribute.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase())}`;
        if (!original || element.dataset[marker]) return;
        const hindi = translationFor(original);
        records.push({ node: element, attribute, original, hindi });
        element.dataset[marker] = 'true';
      });
    });
  }

  function applyRecords() {
    const hindi = locale === 'hi';
    records.forEach((record) => {
      const value = hindi ? record.hindi : record.original;
      if (!value) return;
      if (record.attribute) {
        const current = record.node.getAttribute(record.attribute);
        if (current === record.original || current === record.hindi) record.node.setAttribute(record.attribute, value);
      } else if (record.node.nodeValue === record.original || record.node.nodeValue === record.hindi) {
        record.node.nodeValue = value;
      }
    });
  }

  function syncControls() {
    document.querySelectorAll('[data-wm-lang]').forEach((button) => {
      const candidate = button.dataset.wmLang;
      const available = canPublish(candidate);
      button.disabled = !available;
      button.setAttribute('aria-pressed', String(candidate === locale));
      if (!available) {
        button.setAttribute('aria-disabled', 'true');
        button.title = candidate === 'hi' ? 'Hindi translation review is in progress.' : 'This language is not available.';
      } else {
        button.removeAttribute('aria-disabled');
        button.removeAttribute('title');
      }
    });
  }

  function announce(message, isAlert = false) {
    const note = document.getElementById('wm-language-status');
    if (!note) return;
    note.hidden = !message;
    note.textContent = message || '';
    note.setAttribute('role', isAlert ? 'alert' : 'status');
    note.lang = locale === 'hi' ? 'hi' : 'en';
  }

  function ensureStatus() {
    if (document.getElementById('wm-language-status')) return;
    const header = document.getElementById('wm-master-header');
    if (!header) return;
    const note = document.createElement('p');
    note.id = 'wm-language-status';
    note.className = 'wm-language-status';
    note.hidden = true;
    note.dataset.noI18n = 'true';
    header.insertAdjacentElement('afterend', note);
  }

  function setLocale(candidate, options = {}) {
    if (!['en', 'hi'].includes(candidate)) return { ok: false, reason: 'unsupported-locale' };
    collect();
    if (!canPublish(candidate)) {
      syncControls();
      announce('Hindi is being independently reviewed and is not published yet. English remains active.', true);
      return { ok: false, reason: 'locale-not-published', missing: missing.size };
    }
    if (candidate === 'hi' && missing.size) {
      syncControls();
      announce('Hindi cannot be shown until its approved translation catalog is complete.', true);
      return { ok: false, reason: 'missing-approved-translations', missing: missing.size };
    }
    locale = candidate;
    document.documentElement.lang = candidate;
    document.documentElement.dataset.language = candidate;
    applyRecords();
    syncControls();
    if (!options.silent) announce('');
    try { window.localStorage.setItem(STORAGE_KEY, candidate); } catch { /* Preference remains in this page. */ }
    window.dispatchEvent(new CustomEvent('wm:localechange', { detail: { locale } }));
    return { ok: true, locale };
  }

  function refresh() {
    scheduled = false;
    collect();
    if (locale === 'hi') applyRecords();
    syncControls();
  }

  function scheduleRefresh() {
    if (scheduled) return;
    scheduled = true;
    queueMicrotask(refresh);
  }

  function install() {
    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored && canPublish(stored)) locale = stored;
    } catch { /* Storage is optional. */ }
    document.documentElement.lang = locale;
    document.documentElement.dataset.language = locale;
    collect();
    ensureStatus();
    syncControls();
    document.addEventListener('click', (event) => {
      const button = event.target.closest?.('[data-wm-lang]');
      if (!button) return;
      event.preventDefault();
      setLocale(button.dataset.wmLang);
    });
    new MutationObserver(scheduleRefresh).observe(document.body, { childList: true, subtree: true });
  }

  window.WhatsMediI18n = {
    getLocale: () => locale,
    setLocale,
    refresh,
    getMissing: () => Array.from(missing.values()),
    coverage: () => ({ route: route(), records: records.length, missing: missing.size, publishable: { ...catalog.release } }),
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', install, { once: true });
  else install();
})();
