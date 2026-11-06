import type { Gate } from './gates';

/**
 * A recorded historical closure is intentionally not interchangeable with
 * current, reproducible acceptance evidence. Keep both signals visible.
 */
export function hasCurrentClosureEvidence(gate: Gate): boolean {
  return (
    gate.closureState === 'CLOSED' &&
    gate.state === 'CLOSED' &&
    !gate.locked &&
    gate.warning === null &&
    gate.freshness === 'CURRENT' &&
    gate.checks.length > 0 &&
    gate.checks.every(
      (check) =>
        check.status === 'PASS' && check.freshness === 'CURRENT'
    )
  );
}

export function summarizeGates(gates: Gate[]) {
  const recorded = gates.filter((gate) => gate.closureState === 'CLOSED');
  return {
    // `closed` is preserved for the existing API contract and means recorded.
    closed: recorded.length,
    recordedClosed: recorded.length,
    verifiedClosed: recorded.filter(hasCurrentClosureEvidence).length,
    firstRecordedClosureNeedingReview:
      recorded.find((gate) => !hasCurrentClosureEvidence(gate))?.number ??
      null,
    inProgress: gates.filter((gate) => gate.state === 'IN_PROGRESS').length,
    notStarted: gates.filter((gate) => gate.state === 'NOT_STARTED').length,
    current: gates.find((gate) => gate.closureState !== 'CLOSED') ?? null,
  };
}
