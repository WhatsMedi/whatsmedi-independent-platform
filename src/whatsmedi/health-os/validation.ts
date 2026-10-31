import { HealthOSError } from './service';
import type { HealthOSCommand } from './types';
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validatePerson(value: unknown) {
  if (typeof value !== 'string' || !uuid.test(value))
    throw new HealthOSError('Malformed person identifier', '22023');
}
export function validatePurpose(value: unknown) {
  if (value !== 'care_coordination')
    throw new HealthOSError(
      'Longitudinal state requires care-coordination consent',
      '42501'
    );
}
const sources = [
  'self_reported',
  'provider_entered',
  'imported',
  'document_extracted',
  'system_recorded',
  'ai_suggested',
];
const statuses: Record<string, readonly string[]> = {
  condition: ['active', 'resolved', 'inactive', 'suspected'],
  medication: ['active', 'stopped', 'completed', 'planned'],
  allergy: ['active', 'resolved', 'uncertain'],
  document: ['not_processed', 'processing', 'completed', 'failed'],
  encounter: ['planned', 'in_progress', 'completed', 'cancelled'],
  observation: ['unknown', 'normal', 'abnormal', 'high', 'low', 'critical'],
};
const timestamp = (v: unknown) =>
  typeof v === 'string' &&
  /^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(v) &&
  Number.isFinite(Date.parse(v));
export function validateCommand(command: HealthOSCommand) {
  if (!command || typeof command !== 'object')
    throw new HealthOSError('Command required', '22023');
  validatePerson(command.personId);
  validatePurpose(command.purpose);
  const c = command.change;
  if (
    typeof command.ingestKey !== 'string' ||
    command.ingestKey.length < 8 ||
    command.ingestKey.length > 128 ||
    !timestamp(command.timestamp) ||
    !sources.includes(command.source) ||
    typeof command.eventType !== 'string' ||
    !/^[a-z][a-z0-9_.]{0,79}$/.test(command.eventType) ||
    !c ||
    !['create', 'update'].includes(c.kind) ||
    !statuses[c.domain]?.includes(c.status) ||
    (command.correlationId != null &&
      (typeof command.correlationId !== 'string' ||
        command.correlationId.length > 200))
  )
    throw new HealthOSError('Malformed health command', '22023');
  if (c.kind === 'update') validatePerson(c.entityId);
  if (c.kind === 'create') {
    for (const key of ['unit', 'code', 'codeSystem'] as const) {
      if (
        c[key] != null &&
        (typeof c[key] !== 'string' || c[key].length > 2000)
      )
        throw new HealthOSError('Malformed observation descriptor', '22023');
    }
    if (
      c.valueNumeric != null &&
      (typeof c.valueNumeric !== 'number' ||
        !Number.isFinite(c.valueNumeric) ||
        Math.abs(c.valueNumeric) > Number.MAX_SAFE_INTEGER)
    )
      throw new HealthOSError(
        'Observation requires a finite safe-range JSON number',
        '22023'
      );
    if (
      c.domain === 'observation' &&
      c.valueNumeric == null &&
      c.valueText == null
    )
      throw new HealthOSError(
        'Observation value required; label is not a value',
        '22023'
      );
  }
  if (
    c.kind === 'create' &&
    (typeof c.displayText !== 'string' ||
      !c.displayText.trim() ||
      c.displayText.length > 2000 ||
      (c.effectiveAt != null && !timestamp(c.effectiveAt)) ||
      (c.valueText != null &&
        (typeof c.valueText !== 'string' || c.valueText.length > 2000)))
  )
    throw new HealthOSError('Malformed health fact', '22023');
}
