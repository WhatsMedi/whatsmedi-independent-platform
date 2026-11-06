export type PharmacyPageContract = {
  path: string
  audience: 'public' | 'seeker' | 'provider'
  family: 'public' | 'discovery' | 'request' | 'requests' | 'prescription' | 'prescriptions' | 'quote' | 'quotes' | 'checkout' | 'payment' | 'orders' | 'tracking' | 'refill' | 'refills' | 'partner' | 'onboarding' | 'operations' | 'fulfilment' | 'delivery' | 'exceptions' | 'customers' | 'crm' | 'analytics' | 'value' | 'ai' | 'growth' | 'trust'
  title: string
  purpose: string
  auth: 'none' | 'seeker' | 'provider'
  implementation: 'live' | 'readback' | 'action' | 'empty-state' | 'future' | 'redirect'
  dataSources: string[]
  actions: string[]
  emptyState: string
  errorState: string
}

const page = (path: string, audience: PharmacyPageContract['audience'], family: PharmacyPageContract['family'], title: string, auth: PharmacyPageContract['auth'], implementation: PharmacyPageContract['implementation'] = 'empty-state'): PharmacyPageContract => ({
  path, audience, family, title, purpose: `${title} Pharmacy workflow surface`, auth, implementation,
  dataSources: ['canonical pharmacy services'], actions: [],
  emptyState: 'No verified Pharmacy state is available yet.', errorState: 'Unable to load the authorised Pharmacy state.',
})

export const PHARMACY_PAGE_REGISTRY: readonly PharmacyPageContract[] = [
  page('/providers/pharmacies', 'public', 'public', 'Pharmacies', 'none', 'live'),
  ...([
    ['for-you', 'For you'], ['find', 'Find a Pharmacy'], ['marketplace', 'Pharmacy marketplace'],
    ['smart-match', 'Smart Match'], ['my-pharmacy', 'My Pharmacy'], ['refill', 'Refill'], ['track', 'Track a request'],
    ['partners', 'Pharmacy Partners'], ['join', 'Join the Pharmacy Network'], ['pharmacy-os', 'Pharmacy OS'],
    ['refill-repeat', 'Refill repeat'], ['growth', 'Pharmacy growth'], ['value', 'Pharmacy value'],
    ['how-it-works', 'How it works'], ['trust', 'Trust'], ['safety', 'Safety'], ['compliance', 'Compliance'],
    ['privacy', 'Privacy'], ['terms', 'Terms'], ['contact', 'Contact'], ['support', 'Support'],
  ] as const).map(([segment, title]) => page(`/providers/pharmacies/${segment}`, 'public', segment === 'join' ? 'onboarding' : segment === 'partners' || segment === 'pharmacy-os' ? 'partner' : segment === 'trust' || segment === 'safety' || segment === 'compliance' ? 'trust' : segment === 'value' ? 'value' : 'discovery', title, 'none', segment === 'support' || segment === 'contact' ? 'readback' : 'empty-state')),
  page('/pharmacy', 'seeker', 'public', 'My Pharmacy', 'seeker', 'readback'),
  ...([
    ['find', 'Find a Pharmacy'], ['marketplace', 'Pharmacy marketplace'], ['smart-match', 'Smart Match'], ['my', 'My Pharmacy'],
    ['prescription', 'Prescription'], ['prescription/upload', 'Upload prescription'], ['prescription/review', 'Prescription review'],
    ['medicine-list', 'Medicine list'], ['medicine-list/add', 'Add medicine'], ['medicine-list/review', 'Review medicine list'],
    ['quote/[requestId]/expired', 'Expired quote'], ['find-order', 'Find an order'], ['refills', 'Refills'], ['orders/[orderId]/complete', 'Complete order'],
    ['orders/[orderId]/outcome', 'Order outcome'], ['support', 'Pharmacy support'],
  ] as const).map(([segment, title]) => page(`/pharmacy/${segment}`, 'seeker', segment.startsWith('prescription') ? 'prescription' : segment.startsWith('medicine') ? 'prescription' : segment.startsWith('orders') ? 'orders' : segment === 'quote/[requestId]/expired' ? 'quote' : segment === 'support' ? 'trust' : 'discovery', title, 'seeker', 'empty-state')),
  page('/pharmacy/request', 'seeker', 'request', 'Request medicines', 'seeker', 'live'),
  page('/pharmacy/request/[requestId]', 'seeker', 'request', 'Request status', 'seeker', 'readback'),
  page('/pharmacy/request/[requestId]/clarification', 'seeker', 'request', 'Request clarification', 'seeker', 'action'),
  page('/pharmacy/quote/[requestId]', 'seeker', 'quote', 'Pharmacy quote', 'seeker', 'readback'),
  page('/pharmacy/quote/[requestId]/accept', 'seeker', 'quote', 'Accept quote', 'seeker', 'action'),
  page('/pharmacy/checkout/[requestId]', 'seeker', 'checkout', 'Checkout', 'seeker', 'future'),
  page('/pharmacy/orders', 'seeker', 'orders', 'Orders', 'seeker', 'readback'),
  page('/pharmacy/orders/[orderId]', 'seeker', 'orders', 'Order details', 'seeker', 'readback'),
  page('/pharmacy/orders/[orderId]/track', 'seeker', 'delivery', 'Track order', 'seeker', 'readback'),
  page('/pharmacy/refill', 'seeker', 'refill', 'Refill request', 'seeker', 'action'),
  page('/pharmacy/reorder/[orderId]', 'seeker', 'refill', 'Reorder', 'seeker', 'future'),
  page('/provider/pharmacy', 'provider', 'operations', 'Pharmacy OS', 'provider', 'readback'),
  ...([
    ['dashboard', 'Dashboard'], ['requests', 'Requests'], ['requests/[requestId]', 'Request details'], ['prescriptions', 'Prescription desk'],
    ['quotes', 'Quote desk'], ['orders', 'Orders'], ['fulfilment', 'Fulfilment'], ['delivery', 'Delivery'], ['exceptions', 'Exceptions'],
    ['customers', 'Customers'], ['customers/[customerId]', 'Customer details'], ['refills', 'Refills'], ['payments', 'Payments'],
    ['settlements', 'Settlements'], ['refunds', 'Refunds'], ['analytics', 'Analytics'], ['value', 'Value'], ['ai', 'Pharmacy AI'],
    ['growth', 'Growth'], ['reputation', 'Reputation'], ['qr', 'QR'], ['storefront', 'Storefront'], ['profile', 'Profile'],
    ['staff', 'Staff'], ['roles', 'Roles'], ['settings', 'Settings'], ['support', 'Support'],
  ] as const).map(([segment, title]) => page(`/provider/pharmacy/${segment}`, 'provider', segment.startsWith('requests') ? 'requests' : segment.startsWith('prescriptions') ? 'prescriptions' : segment.startsWith('quotes') ? 'quotes' : segment.startsWith('orders') ? 'orders' : segment.startsWith('fulfilment') ? 'fulfilment' : segment.startsWith('delivery') ? 'delivery' : segment.startsWith('exceptions') ? 'exceptions' : segment.startsWith('customers') ? 'customers' : segment.startsWith('refills') ? 'refills' : segment.startsWith('analytics') ? 'analytics' : segment === 'value' ? 'value' : segment === 'ai' ? 'ai' : segment === 'growth' ? 'growth' : 'operations', title, 'provider', segment === 'requests' ? 'live' : 'empty-state')),
]

export function pharmacyPage(path: string) { return PHARMACY_PAGE_REGISTRY.find((entry) => entry.path === path) }
