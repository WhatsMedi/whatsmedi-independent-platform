/* Deployment-owned public bridge configuration. Ships fail-closed by default. */
(function configureWhatsMediRuntime(root) {
  'use strict';
  const LOCAL_PAGE_ORIGINS = new Set(['http://127.0.0.1:3010', 'http://localhost:3010']);
  const LOCAL_WACRM_ORIGIN = 'http://localhost:3111';

  function exactOrigin(value) {
    if (typeof value !== 'string' || !value) return null;
    try {
      const url = new URL(value);
      if (url.origin !== value || url.username || url.password || url.pathname !== '/' || url.search || url.hash) return null;
      return url.origin;
    } catch {
      return null;
    }
  }

  function resolveWacrmOrigin(config, pageOrigin) {
    const currentPageOrigin = exactOrigin(pageOrigin);
    if (currentPageOrigin && LOCAL_PAGE_ORIGINS.has(currentPageOrigin)) return LOCAL_WACRM_ORIGIN;
    if (!config || typeof config !== 'object') return null;
    const candidate = exactOrigin(config.wacrmOrigin);
    const allowed = Array.isArray(config.allowedWacrmOrigins) ? config.allowedWacrmOrigins.map(exactOrigin).filter(Boolean) : [];
    // Production uses an exact, reviewed HTTPS allowlist. URL parameters,
    // local storage, and arbitrary browser globals are never redirect inputs.
    if (!candidate || !candidate.startsWith('https://') || !allowed.includes(candidate)) return null;
    return candidate;
  }

  const PROVIDER_DRAFT_LABELS = Object.freeze({
    DOCTOR: ['Practice Name', 'Practice address'],
    CLINIC: ['Clinic Name', 'Clinic address'],
    PHARMACY: ['Pharmacy Name', 'Pharmacy address'],
    DIAGNOSTIC_LAB: ['Laboratory Name', 'Laboratory address'],
    HOSPITAL: ['Hospital Name', 'Hospital address'],
    IMAGING_CENTRE: ['Imaging centre name', 'Imaging centre address'],
    DENTIST: ['Dental practice name', 'Practice address'],
    PHYSIOTHERAPIST: ['Physiotherapy practice name', 'Practice address'],
    HOMECARE_AGENCY: ['Homecare agency name', 'Service address'],
    OPTICAL_PRACTICE: ['Optical practice name', 'Service address'],
    OPTOMETRIST: ['Optometrist name', 'Service address'],
    SPECIALTY_CARE: ['Specialty care name', 'Service address'],
    WELLNESS: ['Wellness name', 'Service address'],
    HOMECARE: ['Homecare service name', 'Service address'],
    NURSING_PROVIDER: ['Nursing provider name', 'Service address'],
    MENTAL_HEALTH_PROFESSIONAL: ['Practice Name', 'Practice address'],
    AMBULANCE_SERVICE: ['Ambulance service name', 'Service address'],
  });

  // This augments the recovered public draft page only. It intentionally does
  // not issue an account, registration, credential, approval, or redirect
  // authority; WACRM revalidates the category after authenticated sign-in.
  function enhanceProviderDraftPage() {
    const document = root.document;
    if (!document || !['/partner/onboarding', '/partner/onboarding.html', '/partner/onboarding/'].includes(root.location?.pathname)) return;

    const category = document.getElementById('providerCategory');
    const form = document.getElementById('form');
    if (!category || !form) return;

    document.title = 'Join WhatsMedi™ — Secure Provider Registration';
    const description = document.querySelector('meta[name="description"]');
    if (description) description.content = 'Save a provider onboarding draft, then continue securely in WhatsMedi WACRM.';
    const setText = (selector, value) => {
      const element = document.querySelector(selector);
      if (element) element.textContent = value;
    };
    setText('.formhead .kicker', 'WHATSMEDI™ PROVIDER ONBOARDING');
    setText('.formhead h1', 'Create Your WhatsMedi Digital Space');
    setText('.formhead .payoff', 'Your identity. Your brand. Your customers.');
    setText('.formhead .sub', 'Save a local draft, then continue to secure registration for your selected healthcare category.');
    setText('.formhead .pilot-boundary', 'Pilot preview boundary: this local page saves draft progress only in this browser. It does not submit credentials, create a live provider, or approve regulated activity. Verified, invite-controlled workspace access and independent review remain required.');
    setText('.links a[href="/pharmacy-partners"]', 'For Providers');
    setText('.navcta a[href="/partner/onboarding"]', 'Join as a Provider');
    setText('.fpanel[data-step="3"] h2', 'Set your location');
    setText('.fpanel[data-step="3"] .intro', 'Tell us where your healthcare service operates and your usual availability.');
    setText('.fpanel[data-step="4"] .intro', 'Choose where people can find or request services after the applicable approval gates pass.');
    setText('.fpanel[data-step="5"] .intro', 'Check your information before saving this local draft.');
    setText('.consent span', 'I confirm that I am authorised to submit these details and agree that WhatsMedi may contact me for verification and onboarding. Any category-specific regulated service remains subject to applicable law, qualified review and WhatsMedi safety controls.');
    setText('#secureRegistration + a + a', 'Back to Provider Information');
    const universalStepLabels = ['Local Draft', 'Provider Details', 'Location', 'Service Area', 'Review', 'Secure Registration'];
    function syncStepLabels() {
      universalStepLabels.forEach((label, index) => {
        const stepLabel = document.querySelectorAll('#steps .step span')[index];
        if (stepLabel && stepLabel.textContent !== label) stepLabel.textContent = label;
      });
    }
    syncStepLabels();
    const steps = document.getElementById('steps');
    if (steps) new MutationObserver(syncStepLabels).observe(steps, { childList: true, subtree: true });

    let providerDraft = document.getElementById('wm-provider-name-draft');
    if (!providerDraft) {
      providerDraft = document.createElement('div');
      providerDraft.id = 'wm-provider-name-draft';
      providerDraft.className = 'field';
      providerDraft.innerHTML = '<label for="wm-provider-name">Provider or organisation name *</label><input id="wm-provider-name" name="providerName" placeholder="Provider or organisation name"><div class="hint">This is a browser-local draft field. Secure registration revalidates it before any private space is provisioned.</div>';
      const pharmacyDetails = document.querySelector('[data-pharmacy-preview]');
      pharmacyDetails?.parentElement?.insertBefore(providerDraft, pharmacyDetails);
    }

    const providerName = document.getElementById('wm-provider-name');
    const providerNameLabel = providerDraft.querySelector('label');
    // This field is inserted after the legacy form restores its saved values.
    // Restore only this UI hint; it is never verification or server authority.
    try {
      const saved = JSON.parse(root.localStorage.getItem('wmData') || '{}');
      if (saved && typeof saved.providerName === 'string') providerName.value = saved.providerName;
    } catch {
      // Storage can be blocked or corrupted. The form remains usable.
    }
    const address = document.querySelector('textarea[name="address"]');
    const radius = document.querySelector('[name="radius"]');
    const delivery = document.querySelector('[name="delivery"]');
    const pickup = document.querySelector('[name="pickup"]');
    const review = document.getElementById('review');

    function updateDraftLabels() {
      const type = category.value;
      const labels = PROVIDER_DRAFT_LABELS[type] || ['Provider or organisation name', 'Service address'];
      const pharmacy = type === 'PHARMACY';
      providerDraft.hidden = pharmacy;
      providerName.disabled = pharmacy;
      providerName.required = !pharmacy;
      providerNameLabel.textContent = `${labels[0]} *`;
      providerName.placeholder = labels[0];
      if (address?.previousElementSibling) address.previousElementSibling.textContent = `${labels[1]} *`;
      if (radius?.previousElementSibling) radius.previousElementSibling.textContent = pharmacy ? 'Home-delivery radius' : 'Service radius';
      if (delivery?.previousElementSibling) delivery.previousElementSibling.textContent = pharmacy ? 'Home delivery' : 'Remote or home service';
      if (pickup?.previousElementSibling) pickup.previousElementSibling.textContent = pharmacy ? 'Store pickup' : 'In-person service';
      setText('#verificationHeading', pharmacy ? 'Pharmacy preview details' : 'Provider preview details');
      setText('#verificationIntro', pharmacy ? 'Provide basic pharmacy and licence information. Activation remains subject to verification.' : `Save a basic ${labels[0].toLowerCase()} draft. Credentials and category-specific requirements continue securely.`);
    }

    function updateReview() {
      if (!review) return;
      const existing = review.querySelector('[data-wm-provider-draft-name]');
      if (existing) existing.remove();
      if (category.value === 'PHARMACY' || !providerName.value) return;
      const labels = PROVIDER_DRAFT_LABELS[category.value] || ['Provider or organisation name'];
      const row = document.createElement('div');
      row.className = 'reviewrow';
      row.dataset.wmProviderDraftName = 'true';
      row.innerHTML = `<span></span><span></span>`;
      row.firstElementChild.textContent = labels[0];
      row.lastElementChild.textContent = providerName.value;
      review.prepend(row);
    }

    root.addEventListener('whatsmedi:provider-draft-rendered', () => {
      updateDraftLabels();
      updateReview();
    });
    category.addEventListener('change', () => root.queueMicrotask(() => {
      updateDraftLabels();
      updateReview();
    }));
    form.addEventListener('click', () => root.queueMicrotask(updateReview), true);
    providerName.addEventListener('input', updateReview);
    updateDraftLabels();
  }

  const deploymentConfig = root.WhatsMediDeploymentConfig;
  const config = deploymentConfig && typeof deploymentConfig === 'object'
    ? deploymentConfig
    : Object.freeze({ version: 1, wacrmOrigin: null, allowedWacrmOrigins: Object.freeze([]) });
  Object.defineProperty(root, 'WhatsMediRuntimeConfig', { value: config, writable: false, configurable: false });
  Object.defineProperty(root, 'WhatsMediResolveWacrmOrigin', { value: resolveWacrmOrigin, writable: false, configurable: false });
  // Compatibility bridge for the existing onboarding page. This is a locked
  // resolver, not a browser-supplied deployment setting.
  Object.defineProperty(root, 'WHATSMEDI_WACRM_ORIGIN', {
    get: () => resolveWacrmOrigin(config, root.location && root.location.origin),
    configurable: false,
  });
  if (root.document) {
    if (root.document.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', enhanceProviderDraftPage, { once: true });
    else enhanceProviderDraftPage();
  }
})(window);

