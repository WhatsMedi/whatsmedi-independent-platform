import {
  publicGateEvidence,
  readPublicGateEvidence,
  type PublicEvidenceId,
} from '@/whatsmedi/build-control/gates';

export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!Object.hasOwn(publicGateEvidence, id))
    return new Response('Evidence not found', { status: 404 });
  try {
    return new Response(await readPublicGateEvidence(id as PublicEvidenceId), {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return new Response('Evidence unavailable', { status: 404 });
  }
}
