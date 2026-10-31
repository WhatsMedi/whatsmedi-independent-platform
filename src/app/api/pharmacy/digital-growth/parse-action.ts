import { badRequest } from '@/lib/api/v1/respond';
import { DIGITAL_GROWTH_ACTIONS, type DigitalGrowthAction } from '@/whatsmedi/pharmacy/digital-growth-service';

export function parseDigitalGrowthAction(body: unknown): { action: DigitalGrowthAction; settings?: unknown; reason?: string } {
  if (typeof body !== 'object' || body === null) throw badRequest('Digital-growth request required');
  const input = body as Record<string, unknown>;
  if (typeof input.action !== 'string' || !DIGITAL_GROWTH_ACTIONS.includes(input.action as DigitalGrowthAction)) {
    throw badRequest('Unsupported digital-growth action');
  }
  return { action: input.action as DigitalGrowthAction, settings: input.settings, reason: typeof input.reason === 'string' ? input.reason : undefined };
}
