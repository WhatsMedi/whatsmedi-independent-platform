import { getBuildGates, summarizeGates } from '@/whatsmedi/build-control/gates';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const gates = await getBuildGates();
  return Response.json(
    { gates, summary: summarizeGates(gates), checkedAt: gates[0].checkedAt },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
