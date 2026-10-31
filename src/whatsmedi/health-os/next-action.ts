import type { HealthOSNextAction, HealthOSState } from './types';

const kindOrder: HealthOSNextAction['kind'][] = [
  'follow_up_due',
  'appointment_pending',
  'report_awaiting_review',
  'care_plan_task_due',
  'journey_step_pending',
];

const closedJourney = new Set(['CLOSED', 'OUTCOME_RECORDED']);
const openTask = new Set(['pending', 'open', 'in_progress', 'due']);
const doneFollowUp = new Set(['completed', 'cancelled']);

/**
 * Deterministic operational next step. This is state logic, not model reasoning.
 */
export function deriveNextActions(
  state: Pick<
    HealthOSState,
    'followUps' | 'appointments' | 'reports' | 'tasks' | 'journeys'
  >,
  now: string
): HealthOSNextAction[] {
  if (!Number.isFinite(Date.parse(now)))
    throw new TypeError('Valid evaluation time required');
  const actions: HealthOSNextAction[] = [];
  for (const followUp of state.followUps) {
    if (doneFollowUp.has(followUp.status) || followUp.scheduledAt == null)
      continue;
    if (
      !Number.isFinite(Date.parse(followUp.scheduledAt)) ||
      Date.parse(followUp.scheduledAt) > Date.parse(now)
    )
      continue;
    actions.push({
      kind: 'follow_up_due',
      entityId: followUp.id,
      reason: 'Follow-up is due',
    });
  }
  for (const appointment of state.appointments) {
    if (['completed', 'cancelled', 'no_show'].includes(appointment.status))
      continue;
    const pending =
      appointment.bookingState === 'pending' ||
      appointment.status === 'pending' ||
      appointment.status === 'planned';
    if (!pending) continue;
    actions.push({
      kind: 'appointment_pending',
      entityId: appointment.id,
      reason: 'Appointment is pending',
    });
  }
  for (const report of state.reports) {
    if (report.verificationStatus !== 'unverified') continue;
    actions.push({
      kind: 'report_awaiting_review',
      entityId: report.id,
      reason: 'Report is awaiting review',
    });
  }
  for (const task of state.tasks) {
    if (!openTask.has(task.status)) continue;
    if (
      !task.dueAt ||
      !Number.isFinite(Date.parse(task.dueAt)) ||
      Date.parse(task.dueAt) > Date.parse(now)
    )
      continue;
    actions.push({
      kind: 'care_plan_task_due',
      entityId: task.id,
      reason: 'Care-plan task is due',
    });
  }
  for (const journey of state.journeys) {
    if (closedJourney.has(journey.state)) continue;
    actions.push({
      kind: 'journey_step_pending',
      entityId: journey.id,
      reason: 'Journey step is pending',
    });
  }
  return actions.sort(
    (left, right) =>
      kindOrder.indexOf(left.kind) - kindOrder.indexOf(right.kind) ||
      left.entityId.localeCompare(right.entityId)
  );
}
