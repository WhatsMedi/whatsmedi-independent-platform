import type { Metadata } from 'next';
import { EarlyAccessForm } from '../early-access/early-access-form';
import { earlyAccessNoticePath, isEarlyAccessConfigured } from '@/whatsmedi/early-access/availability';

export const metadata: Metadata = { title: 'Join WhatsMedi Pharmacy Network™', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

/** Dedicated entry point only. Existing early-access policy remains authoritative.
 * No registration storage, pharmacy activation or public listing bypass.
 */
export default function JoinPharmacyPage() {
  return <EarlyAccessForm audience="provider_organization" pharmacyInterest enabled={isEarlyAccessConfigured(process.env)} noticePath={earlyAccessNoticePath(process.env)} />;
}
