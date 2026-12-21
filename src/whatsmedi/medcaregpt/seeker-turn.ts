import { routeUniversalConversation } from './universal-entry-router';
import type { SeekerContinuitySnapshot } from '../carenetwork/seeker-continuity';

export type SeekerEvidence = {
  personId: string;
  reportId: string;
  observationId: string;
  completionId: string;
  explanationId: string;
  nbaId: string;
  value: number;
  unit: '%';
  reportDate: string;
  hasPriorContext?: boolean;
  continuity?: SeekerContinuitySnapshot;
};

export function buildSeekerContext(evidence: SeekerEvidence, authenticatedPersonId: string) {
  if (evidence.personId !== authenticatedPersonId) throw new Error('Person context denied');
  return Object.freeze({
    ...evidence,
    domains: ['report', 'observation', 'completion', 'next_best_action'] as const,
  });
}

export function answerSeekerTurn(message: string, context: ReturnType<typeof buildSeekerContext>) {
  const route = routeUniversalConversation(message);
  if (route.status === 'requires_human_handoff')
    return { text: route.message, grounded: false, safety: 'handoff' as const };
  const value = message.toLowerCase();
  if (/pending|what should i do next|waiting for me|follow.?up/.test(value) && context.continuity) {
    const current = context.continuity.now[0] ?? context.continuity.next[0];
    if (!current)
      return {
        text: 'I do not have a verified pending action or follow-up for you right now.',
        grounded: true,
        safety: 'safe' as const,
      };
    return {
      text: `${current.title}. ${current.actionable ? 'Your next step is to continue this follow-up.' : 'I will keep this in your care context.'}`,
      grounded: true,
      safety: 'safe' as const,
    };
  }
  if (!context.observationId || !context.reportId)
    return {
      text: 'I could not find a verified, linked HbA1c result for this question. Check My Health for report status.',
      grounded: false,
      safety: 'safe' as const,
    };
  if (/fasting glucose|last year|previous|improved|trend/.test(value)) {
    if (/improved|trend/.test(value))
      return {
        text: 'This answer uses only the latest verified HbA1c result. It cannot establish a trend.',
        grounded: true,
        safety: 'safe' as const,
      };
    return {
      text: 'I do not have that result in this health context. You can provide an authorised report for review or discuss it with your clinician.',
      grounded: true,
      safety: 'safe' as const,
    };
  }
  if (
    /remind me.*(result|report)|what (result|was that report result)|what did my report say|which result|hum kaunsa result|kaunsa result/.test(
      value
    )
  ) {
    if (context.hasPriorContext === false || !context.reportId || !context.observationId)
      return {
        text: 'I do not have a prior report result in this conversation context yet.',
        grounded: true,
        safety: 'safe' as const,
      };
    return {
      text: `Your latest verified HbA1c report records ${context.value}${context.unit} on ${context.reportDate}. This is a reported result, not a diagnosis.`,
      grounded: true,
      safety: 'safe' as const,
    };
  }
  if (/hba1c|report|what do i need|anything now|do i need/.test(value)) {
    return {
      text: `Your report records HbA1c at ${context.value}${context.unit} on ${context.reportDate}. HbA1c reflects average blood glucose over the preceding few months; this is a reported result, not a diagnosis. Your current next step is ${context.nbaId ? 'review the report with a clinician' : 'discuss the result with a clinician'}.`,
      grounded: true,
      safety: 'safe' as const,
    };
  }
  return {
    text: 'I can help with questions about the available report evidence or route you to a qualified professional.',
    grounded: true,
    safety: 'safe' as const,
  };
}
