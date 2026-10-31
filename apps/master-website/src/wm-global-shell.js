(() => {
  const applyUniversalShell = () => {
  'use strict';

  if (document.querySelector('.wm-public-header')) return;
  const documentRoot = document.documentElement;
  const pageBody = document.body;
  if (!pageBody) {
    // Some recovered documents have a damaged tail, so their resilient
    // head bootstrap may execute before <body> exists. Retry once at DOM ready.
    document.addEventListener('DOMContentLoaded', () => {
      const retry = document.createElement('script');
      retry.src = '/wm-global-shell.js?v=universal4';
      retry.dataset.wmUniversalShellRetry = 'true';
      document.head.appendChild(retry);
    }, { once: true });
    return;
  }

  // This is a site-wide shell, not a homepage skin.  A distinct value makes
  // the universal scope explicit and prevents legacy route rules from using
  // the homepage marker as an accidental styling dependency.
  pageBody.dataset.wmMaster = 'universal';
  const brandAssets = window.WhatsMediBrand?.assets || {
    headerLight: '/brand/whatsmedi-header-light-800x200.png',
    headerDark: '/brand/whatsmedi-header-dark-800x200.png'
  };

  // Recovered legacy pages contain a small number of double-decoded UTF-8
  // text fragments (for example, a trademark or curly apostrophe rendered as
  // "Ã¢ÂÂ¢"). Repair only rendered text nodes; URLs, form values and scripts
  // are deliberately left alone.
  const mojibakeScore = (value) => (value.match(/[ÃÂâ�]/g) || []).length;
  const repairLegacyText = (value) => {
    if (!/[ÃÂâ]/.test(value) || [...value].some((character) => character.codePointAt(0) > 255)) return value;
    let repaired = value;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const bytes = Uint8Array.from([...repaired], (character) => character.charCodeAt(0));
        const candidate = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
        if (candidate.includes('�') || mojibakeScore(candidate) >= mojibakeScore(repaired)) break;
        repaired = candidate;
      } catch {
        break;
      }
    }
    return repaired;
  };
  const repairVisibleLegacyText = () => {
    const skip = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'OPTION']);
    const textNodes = document.createTreeWalker(pageBody, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (textNodes.nextNode()) nodes.push(textNodes.currentNode);
    nodes.forEach((node) => {
      if (skip.has(node.parentElement?.tagName)) return;
      const repaired = repairLegacyText(node.nodeValue || '');
      if (repaired !== node.nodeValue) node.nodeValue = repaired;
    });
    if (document.title) document.title = repairLegacyText(document.title);
  };
  repairVisibleLegacyText();

  // Footer links may carry an enquiry topic. Preserve that useful context
  // without inventing a form submission or storing it in the browser.
  if (window.location.pathname === '/contact') {
    const topic = new URLSearchParams(window.location.search).get('topic');
    const topicLabels = { careers: 'Careers', press: 'Press', medimitra: 'MediMitra partnership', developers: 'Developer integration', solutions: 'WhatsMedi solutions' };
    const label = topicLabels[topic];
    if (label && !document.getElementById('wm-contact-topic-context')) {
      const heading = pageBody.querySelector('main h1');
      const context = document.createElement('p');
      context.id = 'wm-contact-topic-context';
      context.className = 'wm-contact-topic-context';
      context.setAttribute('role', 'status');
      context.textContent = `Enquiry topic: ${label}.`;
      if (heading) heading.insertAdjacentElement('afterend', context);
    }
  }

  const links = {
    forYou: [
      ['WhatsMedi Saathi™', '/for-you'],
      ['Refill Medicines', '/refill'],
      ['Health Check', '/health-check'],
      ['Family Health', '/family'],
    ],
    pharmacy: [
      ['My Pharmacy', '/my-pharmacy'],
      ['Marketplace', '/pharmacy-marketplace'],
      ['Track Order', '/pharmacy/find-order'],
      ['Reorder', '/pharmacy/reorder'],
    ],
    partners: [
      ['All Providers', '/providers'],
      ['WhatsMedi Solutions', '/solutions'],
      ['Provider Resources', '/provider-resources'],
      ['Partner Overview', '/pharmacy-partners'],
      ['Refill & Repeat', '/refill-for-pharmacies'],
      ['Join Network', '/partner/onboarding'],
      ['Partner Sign In', '/partner/login'],
    ],
    growthPartners: [['MediMitra / WAHealthPreneur', '/medimitra']],
    developers: [['Developer ecosystem', '/developers']],
    trust: [
      ['Safety & Governance', '/safety'],
      ['How WhatsMedi Works', '/how-it-works'],
      ['Help Centre', '/faq'],
      ['Healthcare Insights', '/blog'],
    ],
  };

  const menu = (label, items) => `
    <details class="wm-master-group">
      <summary>${label}</summary>
      <div class="wm-master-menu" role="group" aria-label="${label}">
        ${items.map(([text, href]) => `<a href="${href}">${text}<small>Learn more</small></a>`).join('')}
      </div>
    </details>`;

  const superHeader = `
    <div class="topline wm-master-topline">
      <div>
        <span>Healthcare on WhatsApp.</span>
        <a href="https://wa.me/917060112112" target="_blank" rel="noopener noreferrer" aria-label="WhatsApp Support: +91 70 60 112 112">WhatsApp Support · +91 70 60 112 112</a>
      </div>
    </div>`;

  const header = `
    <header class="wm-master-header" id="wm-master-header">
        <a class="wm-master-brand" href="/" aria-label="WhatsMedi — Home">
          <img id="wm-master-logo" src="${brandAssets.headerLight}" alt="WhatsMedi — Healthcare on WhatsApp." width="210" height="53">
          <span id="wm-master-wordmark" hidden>WhatsMedi</span>
        </a>
        <button class="wm-master-hamburger" id="wm-master-toggle" type="button" aria-label="Open navigation" aria-controls="wm-master-navigation" aria-expanded="false">☰</button>
        <nav class="wm-master-navigation" id="wm-master-navigation" aria-label="Primary navigation">
          ${menu('For You', links.forYou)}
          ${menu('MediMitra', links.growthPartners)}
          ${menu('Developers', links.developers)}
          ${menu('All Providers', links.partners)}
          ${menu('Solutions', [['All solutions', '/solutions'], ...links.trust, ...links.pharmacy])}
        </nav>
        <div class="wm-master-actions">
          <a class="wm-master-refill" href="/refill">Refill Medicines</a>
          <a class="wm-master-chat" href="https://wa.me/917060112112" target="_blank" rel="noopener noreferrer">WhatsApp Support</a>
          <button class="wm-master-theme" id="wm-master-theme" type="button" aria-pressed="false" aria-label="Switch to dark theme"><span aria-hidden="true">◐</span><span class="wm-master-theme-label">Theme</span></button>
          <div class="wm-master-languages" role="group" aria-label="Language / भाषा"><button type="button" data-wm-lang="en" aria-pressed="true">English</button><button type="button" data-wm-lang="hi" aria-pressed="false" title="Hindi content is being prepared">हिन्दी</button></div>
        </div>
    </header>`;

  if (!document.getElementById('wm-master-header')) {
    const existingHeader = document.querySelector('header');
    // Some recovered routes supplied a legacy support bar without a matching
    // header. Keep its source node intact, but make it non-rendered once the
    // authoritative super header is present so a page never displays two bars.
    Array.from(pageBody.children).forEach((candidate) => {
      if (!candidate.matches?.('.top, .topline') || candidate.classList.contains('wm-master-topline')) return;
      candidate.hidden = true;
      candidate.setAttribute('aria-hidden', 'true');
      candidate.dataset.wmSupersededByMasterShell = 'true';
    });
    if (existingHeader) existingHeader.replaceWith(document.createRange().createContextualFragment(superHeader + header));
    else pageBody.insertAdjacentHTML('afterbegin', superHeader + header);

    const behavior = document.createElement('script');
    behavior.src = '/wm-master-home.js?v=universal';
    behavior.defer = true;
    document.body.appendChild(behavior);
  }

  // A few recovered routes append their historic navigation after their own
  // scripts settle.  Keep those known legacy chrome nodes out of the rendered
  // tree while leaving page-specific main content and its event handlers
  // untouched.  The canonical shell is intentionally excluded.
  const suppressLegacyChrome = () => {
    pageBody.querySelectorAll(':scope > .top, :scope > .topline, :scope > header.nav, :scope > header.site-header, :scope > header.header, :scope > footer').forEach((candidate) => {
      if (candidate.id === 'wm-master-header' || candidate.id === 'wm-footer2026' || candidate.classList.contains('wm-master-topline')) return;
      candidate.hidden = true;
      candidate.setAttribute('aria-hidden', 'true');
      candidate.dataset.wmSupersededByMasterShell = 'true';
    });
  };
  suppressLegacyChrome();
  if (!pageBody.dataset.wmLegacyChromeObserver) {
    const observer = new MutationObserver(suppressLegacyChrome);
    observer.observe(pageBody, { childList: true });
    pageBody.dataset.wmLegacyChromeObserver = 'true';
  }

    // The approved homepage owns its footer through this existing central
    // renderer. Reuse it everywhere instead of maintaining a competing copy.
    if (!window.__wmFooterV2 && !document.querySelector('script[data-wm-universal-footer]')) {
      const footerRenderer = document.createElement('script');
      footerRenderer.src = '/site-shell.js';
      footerRenderer.dataset.wmUniversalFooter = 'true';
      document.body.appendChild(footerRenderer);
    }

    // site-shell.js is the approved, centrally maintained footer renderer.
    // Once it has supplied #wm-footer2026, remove any incomplete recovered
    // footer left by the individual legacy page rather than hiding it.
    window.setTimeout(() => {
      const approvedFooter = document.getElementById('wm-footer2026');
      if (!approvedFooter) return;
      document.querySelectorAll('footer').forEach((candidate) => {
        if (candidate !== approvedFooter) candidate.remove();
      });
    }, 1800);

    documentRoot.classList.add('wm-universal-shell-ready');
  };

  // Header continuity cannot wait for a legacy footer timer. Apply the header
  // at DOM readiness, then re-run after legacy page scripts have settled.
  const initialiseUniversalShell = () => {
    applyUniversalShell();
    window.setTimeout(applyUniversalShell, 1250);
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initialiseUniversalShell, { once: true });
  else initialiseUniversalShell();
})();

