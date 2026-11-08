import { IA_DESTINATIONS } from './canonical-ia';

/** Public navigation directory; never grants access or search-engine publication. */
export const SITE_MAP_GROUPS = [
  { id: 'products', title: 'Products & intelligence', sections: ['Products', 'products'] },
  { id: 'seekers', title: 'For seekers & families', sections: ['Seekers', 'seekers'] },
  { id: 'providers', title: 'For healthcare providers', sections: ['Providers', 'providers'] },
  { id: 'solutions', title: 'Healthcare solutions', sections: ['solutions', 'Solutions'] },
  { id: 'developers', title: 'AI platform & developers', sections: ['ai-platform', 'AI Platform'] },
  { id: 'learning', title: 'Resources, research & learning', sections: ['resources', 'Resources'] },
  { id: 'trust', title: 'Trust, safety & privacy', sections: ['trust', 'Trust'] },
  { id: 'company', title: 'Company & partners', sections: ['company', 'Partners', 'Company'] },
  { id: 'support', title: 'Support & plans', sections: ['Support'] },
] as const;

export function publicSiteMap() {
  const seen = new Set<string>();
  return SITE_MAP_GROUPS.map(group => ({ ...group, links: IA_DESTINATIONS.filter(item => {
    if (item.boundary !== 'public-information' || item.implementation !== 'existing-source' ||
      !(group.sections as readonly string[]).includes(item.section) || seen.has(item.href)) return false;
    seen.add(item.href);
    return true;
  }) })).filter(group => group.links.length > 0);
}

export const WORKSPACE_ENTRIES = [
  { label: 'Ask WhatsMedi', href: '/whatsmedi-ai', note: 'Synthetic conversation preview; live healthcare AI is not connected.' },
  { label: 'Your health & care', href: '/login?next=%2Fwhatsmedi-ai%3Fview%3DToday', note: 'Sign-in and personal permissions required.' },
  { label: 'WhatsMedi One', href: '/login?next=%2Fprovider', note: 'Provider membership, verification and capability permissions apply.' },
  { label: 'Create an account', href: '/signup', note: 'Account creation does not grant clinical or provider authority.' },
] as const;
