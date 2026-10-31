import type { HealthOSEvent } from './types';

/** Stable reconstruction order: earlier timestamp first, then event id. */
export function orderTimeline(
  events: readonly HealthOSEvent[]
): HealthOSEvent[] {
  return [...events].sort(
    (left, right) =>
      Date.parse(left.timestamp) - Date.parse(right.timestamp) ||
      left.eventId.localeCompare(right.eventId)
  );
}
