import { connection } from 'next/server';
import { notFound } from 'next/navigation';
import { DigitalGrowthPartner } from '@/components/pharmacy/digital-growth-partner';
import { PharmacyRequestInbox } from '@/components/pharmacy/pharmacy-request-inbox';
import { SeekerPharmacyRequest } from '@/components/pharmacy/seeker-pharmacy-request';
import { LegacyPharmacyRouteNotice } from '@/components/pharmacy/legacy-pharmacy-route-notice';
import { legacyPharmacyRoute } from '@/whatsmedi/pharmacy/legacy-route-registry';
import { LegacyPharmacyPage } from '@/components/pharmacy/legacy-pharmacy-page';

export default async function PharmacyPartnerPage({ params }: { params: Promise<{ segments?: string[] }> }) {
  await connection();
  const { segments = [] } = await params;
  if (segments.length === 1 && segments[0] === 'request') return <SeekerPharmacyRequest />;
  if (segments.length === 2 && segments[0] === 'partner' && segments[1] === 'requests') return <PharmacyRequestInbox />;
  const legacyPath = `/${['pharmacy', ...segments].join('/')}`.replaceAll('//', '/');
  const legacy = legacyPharmacyRoute(legacyPath);
  const migrated = LegacyPharmacyPage({ path: legacyPath });
  if (migrated) return migrated;
  if (legacy?.classification === 'restricted-workflow') return <LegacyPharmacyRouteNotice path={legacy.legacyPath} />;
  // The private partner workspace remains the default. Requests are a separate authenticated view.
  if (segments.length > 1 || (segments[0] && segments[0] !== 'partner')) notFound();
  return <DigitalGrowthPartner />;
}
