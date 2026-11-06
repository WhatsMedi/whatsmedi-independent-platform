import { connection } from 'next/server'
import { notFound } from 'next/navigation'
import { requireAuthorizedProvider } from '@/whatsmedi/provider-experience/page-auth'
import { pharmacyPage } from '@/whatsmedi/pharmacy/page-registry'
import { PharmacyPageHeader, PharmacyPageShell, PharmacyStateBadge } from '@/components/pharmacy/pharmacy-page-primitives'

export default async function ProviderPharmacyPage({ params }: { params: Promise<{ segments?: string[] }> }) {
  await connection()
  await requireAuthorizedProvider()
  const { segments = [] } = await params
  const path = `/provider/pharmacy${segments.length ? `/${segments.join('/')}` : ''}`
  const contract = pharmacyPage(path)
  if (!contract || contract.audience !== 'provider') notFound()
  return <PharmacyPageShell><PharmacyPageHeader eyebrow="Pharmacy OS" title={contract.title} purpose={contract.purpose} /><PharmacyStateBadge state={contract.implementation} /><p className="mt-4 max-w-2xl text-sm leading-6 text-slate-600">{contract.emptyState}</p><p className="mt-6 text-xs text-slate-500">Provider-scoped readback only. No operational state is fabricated.</p></PharmacyPageShell>
}
