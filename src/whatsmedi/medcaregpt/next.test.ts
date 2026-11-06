import { it, expect } from 'vitest';
import { interpretAppointmentContext, evaluateAppointmentNext } from './next';
import type { HealthContext } from '../health-context/types';
import type { ProductionAppointmentRequest } from './gate-1-production-runtime';
const context: HealthContext = {
  accountId: 'account',
  personId: 'person' as HealthContext['personId'],
  generatedAt: '2026-10-03T00:00:00Z',
  purpose: 'appointment_booking',
  activeActor: { type: 'patient', id: 'person' },
  items: [],
};
const request: ProductionAppointmentRequest = {
  contact: {
    accountId: 'account',
    wacrmContactId: 'contact',
    phone: '12025550189',
    source: 'whatsapp',
  },
  actorId: 'contact',
  correlationId: 'correlation',
  idempotencyKey: 'key',
  actionId: 'appointment.create',
  providerId: 'provider',
  serviceId: 'service',
  scheduledAt: '2026-10-04T10:00:00Z',
  appointmentType: 'Diabetes health check',
  userConfirmed: false,
};
it('creates a deterministic recommendation without granting execution authority or clinical certainty', () => {
  const interpretation = interpretAppointmentContext(context, request);
  const next = evaluateAppointmentNext(interpretation, request);
  expect(next).toEqual(evaluateAppointmentNext(interpretation, request));
  expect(next.executionAuthorized).toBe(false);
  expect(next.status).toBe('proposed');
  expect(next.requirements.policy.requiresConsent).toBe(true);
  expect(next.requirements.explicitConfirmation).toBe(true);
  expect(next.proposedAction.input.appointmentType).toBe(
    'Diabetes health check'
  );
  expect(next.interpretation.meaning).toContain('no diagnosis');
});
it('rejects cross-account interpretation and unsupported decisions', () => {
  expect(() =>
    interpretAppointmentContext({ ...context, accountId: 'other' }, request)
  ).toThrow();
  expect(() =>
    evaluateAppointmentNext(interpretAppointmentContext(context, request), {
      ...request,
      actionId: 'unregistered',
    })
  ).toThrow();
});
it('binds the candidate identity to action payload and context subject', () => {
  const evaluate = (input: ProductionAppointmentRequest) =>
    evaluateAppointmentNext(interpretAppointmentContext(context, input), input);
  expect(evaluate(request).id).not.toBe(
    evaluate({ ...request, providerId: 'other-provider' }).id
  );
  expect(evaluate(request).idempotencyKey).toBe(request.idempotencyKey);
});
