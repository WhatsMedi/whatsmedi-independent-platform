/* WhatsMedi bilingual catalog release contract.
 * Hindi entries originate in i18n-dictionary.js.  They remain review-draft
 * material until every route has approved coverage and release.hi is changed
 * by the bilingual acceptance process.
 */
window.WhatsMediI18nCatalog = {
  version: '2026-10-16',
  release: {
    en: true,
    hi: false,
  },
  locales: {
    en: {},
    hi: window.WhatsMediHindi || {},
  },
  reviewDomains: {
    clinical: 'Independent clinical terminology review required.',
    legal: 'Independent legal-language review required.',
    consent: 'Independent consent-language review required.',
    safety: 'Independent safety-language review required.',
    regulatedCommerce: 'Independent pharmacy-commerce review required.',
  },
};
