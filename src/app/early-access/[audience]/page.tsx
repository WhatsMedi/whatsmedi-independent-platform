import { notFound } from 'next/navigation';
import { EARLY_ACCESS_AUDIENCES, type EarlyAccessAudience } from '@/whatsmedi/early-access/contract';
import { EarlyAccessForm } from '../early-access-form';
import { earlyAccessNoticePath, isEarlyAccessConfigured } from '@/whatsmedi/early-access/availability';
export default async function EarlyAccessAudiencePage({ params }: { params: Promise<{ audience: string }> }) {
 const { audience } = await params; if (!EARLY_ACCESS_AUDIENCES.includes(audience as EarlyAccessAudience)) notFound(); return <EarlyAccessForm audience={audience as EarlyAccessAudience} enabled={isEarlyAccessConfigured(process.env)} noticePath={earlyAccessNoticePath(process.env)} />;
}
