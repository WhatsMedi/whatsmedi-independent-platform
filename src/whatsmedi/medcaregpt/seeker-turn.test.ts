import { describe, expect, it } from 'vitest';
import { answerSeekerTurn, buildSeekerContext } from './seeker-turn';

const context = buildSeekerContext({ personId: 'person-a', reportId: 'report', observationId: 'obs', completionId: 'completion', explanationId: 'explanation', nbaId: 'nba', value: 6.4, unit: '%', reportDate: '2026-11-05' }, 'person-a');
describe('governed seeker turn composition', () => {
  it('answers from the linked HbA1c evidence', () => expect(answerSeekerTurn('What was my HbA1c result and what does it mean?', context).text).toContain('6.4%'));
  it('carries context into a follow-up', () => expect(answerSeekerTurn('Do I need to do anything now?', context).text).toContain('review the report'));
  it('refuses missing data and unsupported trends', () => { expect(answerSeekerTurn('What was my fasting glucose?', context).text).toContain('do not have'); expect(answerSeekerTurn('Has my HbA1c improved?', context).text).toContain('not enough longitudinal'); });
  it('recalls the established report result in natural English and Hinglish', () => { for (const message of ['Remind me what result we were discussing.', 'What was that report result again?', 'Hum kaunsa result discuss kar rahe the?']) { const answer = answerSeekerTurn(message, context); expect(answer.text).toContain('HbA1c'); expect(answer.text).toContain('6.4%'); expect(answer.grounded).toBe(true); } });
  it('does not invent a result without prior context', () => expect(answerSeekerTurn('What result were we discussing?', { ...context, reportId: '', observationId: '', hasPriorContext: false }).text).toContain('do not have a prior'));
  it('fails closed on a foreign person context', () => expect(() => buildSeekerContext({ ...context }, 'person-b')).toThrow('Person context denied'));
});
