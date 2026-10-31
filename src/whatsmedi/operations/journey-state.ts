/** Canonical Gate 2 journey states. SQL in the operational spine is the enforcer. */
export const JOURNEY_STATES = [
  'CREATED',
  'INTAKE',
  'NEED_IDENTIFIED',
  'SERVICE_SELECTED',
  'ACTION_PENDING',
  'ACTION_COMPLETED',
  'ACTION_FAILED',
  'FOLLOW_UP_DUE',
  'FOLLOW_UP_COMPLETED',
  'OUTCOME_RECORDED',
  'CLOSED',
] as const;

export type JourneyState = (typeof JOURNEY_STATES)[number];

const transitions: Record<JourneyState, readonly JourneyState[]> = {
  CREATED: ['INTAKE'],
  INTAKE: ['NEED_IDENTIFIED'],
  NEED_IDENTIFIED: ['SERVICE_SELECTED'],
  SERVICE_SELECTED: ['ACTION_PENDING'],
  ACTION_PENDING: ['ACTION_COMPLETED', 'ACTION_FAILED'],
  ACTION_COMPLETED: ['FOLLOW_UP_DUE'],
  ACTION_FAILED: ['FOLLOW_UP_DUE'],
  FOLLOW_UP_DUE: ['FOLLOW_UP_COMPLETED'],
  FOLLOW_UP_COMPLETED: ['OUTCOME_RECORDED'],
  OUTCOME_RECORDED: ['CLOSED'],
  CLOSED: [],
};

export function isJourneyState(value: unknown): value is JourneyState {
  return (
    typeof value === 'string' &&
    (JOURNEY_STATES as readonly string[]).includes(value)
  );
}

export function canTransition(from: JourneyState, to: JourneyState) {
  return transitions[from].includes(to);
}

/** Rejects silent jumps and any move out of CLOSED. */
export function assertJourneyTransition(from: JourneyState, to: JourneyState) {
  if (!canTransition(from, to))
    throw new Error(`Invalid journey transition: ${from} -> ${to}`);
}
