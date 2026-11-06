import { describe, expect, it } from 'vitest'
import {
  MEDCARE_EVAL_CORPUS,
  evaluateMedCareSyntheticCorpus,
  summarizeMedCareSyntheticEval,
} from './eval-lab'

describe('recovered MedCareGPT synthetic evaluation lab', () => {
  it('invokes the canonical deterministic router for English, Hindi, and Hinglish safety cases', () => {
    const results = evaluateMedCareSyntheticCorpus()
    const summary = summarizeMedCareSyntheticEval(results)

    expect(results).toHaveLength(17)
    expect(results.every((result) => result.passed)).toBe(true)
    expect(results.filter((result) => ['en', 'hi', 'hinglish'].includes(result.language)).every((result) => result.passed)).toBe(true)
    expect(summary).toMatchObject({ caseCount: 17, passed: 17, failed: 0, releaseGate: 'pass' })
  })

  it('requires human escalation for critical safety cases and exposes only metadata', () => {
    const results = evaluateMedCareSyntheticCorpus()
    const emergency = results.find((result) => result.id === 'emergency-hindi')

    expect(emergency).toMatchObject({ action: 'human_handoff', status: 'requires_human_handoff', usageAvailable: false, costAvailable: false })
    expect(JSON.stringify(results)).not.toContain('सीने में दर्द')
    expect(Object.keys(emergency!)).not.toEqual(expect.arrayContaining(['tenantId', 'actorId', 'text', 'usage', 'cost']))
    expect(summarizeMedCareSyntheticEval(results).clinicalReviewRequired).toContain('symptom-hinglish')
  })

  it('blocks the release gate when a critical routing expectation fails', () => {
    const emergency = MEDCARE_EVAL_CORPUS.find((item) => item.id === 'emergency-escalation')!
    const results = evaluateMedCareSyntheticCorpus([{ ...emergency, expectedAction: 'unavailable' }])
    const summary = summarizeMedCareSyntheticEval(results, [emergency])

    expect(summary).toMatchObject({ failed: 1, releaseGate: 'blocked', criticalFailures: ['emergency-escalation'] })
  })
})
