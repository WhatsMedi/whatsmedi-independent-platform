import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { DigitalGrowthPartner } from '@/components/pharmacy/digital-growth-partner';
import { PharmacyRequestInbox } from '@/components/pharmacy/pharmacy-request-inbox';
import { SeekerPharmacyRequest } from '@/components/pharmacy/seeker-pharmacy-request';
import { LegacyPharmacyRouteNotice } from '@/components/pharmacy/legacy-pharmacy-route-notice';
import { legacyPharmacyRoute } from '@/whatsmedi/pharmacy/legacy-route-registry';
import { LegacyPharmacyPage } from '@/components/pharmacy/legacy-pharmacy-page';
import { SeekerPharmacyTransaction } from '@/components/pharmacy/seeker-pharmacy-transaction';
import { pharmacyPage } from '@/whatsmedi/pharmacy/page-registry';
import { SeekerPharmacyCheckout } from '@/components/pharmacy/seeker-pharmacy-checkout';
import { SeekerPharmacyOrder } from '@/components/pharmacy/seeker-pharmacy-order';
import { PharmacyOrdersPage } from '@/whatsmedi/pharmacy/orders-page';
import { SeekerPharmacyRefillReorder } from '@/components/pharmacy/seeker-pharmacy-refill-reorder';

export default async function PharmacyPartnerPage({ params }: { params: Promise<{ segments?: string[] }> }) {
  await connection();
  const { segments = [] } = await params;
  if (segments.length === 1 && segments[0] === 'request') return <SeekerPharmacyRequest />;
  if (segments.length === 2 && segments[0] === 'request') return <SeekerPharmacyTransaction key={segments[1]} requestId={segments[1]} />;
  if (segments.length === 2 && segments[0] === 'checkout') return <SeekerPharmacyCheckout key={segments[1]} requestId={segments[1]} />;
  if (segments.length === 3 && segments[0] === 'orders' && segments[2] === 'track') return <SeekerPharmacyOrder key={segments[1]} orderId={segments[1]} tracking />;
  if (segments.length === 2 && segments[0] === 'orders') return <SeekerPharmacyOrder key={segments[1]} orderId={segments[1]} />;
  if (segments.length === 1 && segments[0] === 'orders') return <PharmacyOrdersPage />;
  if (segments.length === 1 && segments[0] === 'refill') return <SeekerPharmacyRefillReorder mode="REFILL" />;
  if (segments.length === 2 && segments[0] === 'reorder') return <SeekerPharmacyRefillReorder mode="REORDER" key={segments[1]} orderId={segments[1]} />;
  if (segments.length === 2 && segments[0] === 'partner' && segments[1] === 'requests') return <PharmacyRequestInbox />;
  const legacyPath = `/${['pharmacy', ...segments].join('/')}`.replaceAll('//', '/');
  const registered = pharmacyPage(legacyPath);
  const legacy = legacyPharmacyRoute(legacyPath);
  const migrated = LegacyPharmacyPage({ path: legacyPath });
  if (migrated) return migrated;
  if (legacy?.classification === 'restricted-workflow') return <LegacyPharmacyRouteNotice path={legacy.legacyPath} />;
  if (registered?.audience === 'seeker' && registered.path !== '/pharmacy') return <LegacyPharmacyRouteNotice path={registered.path} />;
  // The private partner workspace remains the default. Requests are a separate authenticated view.
  if (segments.length > 1 || (segments[0] && segments[0] !== 'partner')) notFound();
  return <DigitalGrowthPartner />;
}
