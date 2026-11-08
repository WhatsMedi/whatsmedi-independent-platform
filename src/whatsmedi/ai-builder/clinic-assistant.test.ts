import { describe, expect, it } from 'vitest'
import { syntheticPreviewReply, validateClinicAssistantPlan } from './clinic-assistant'

const plan = { template: 'synthetic-clinic-assistant', version: 1, config: { displayName: 'Synthetic Clinic', introduction: 'A synthetic clinic preview.', approvedServices: ['General information'], openingHours: 'Mon-Fri 09:00-17:00', humanHandoffLabel: 'Ask the clinic team to follow up.' } }

describe('synthetic clinic assistant contract', () => {
  it('validates the versioned bounded plan and produces a deterministic preview', () => {
    const parsed = validateClinicAssistantPlan(plan)
    expect(parsed.deniedCapabilities).toContain('diagnosis')
    expect(syntheticPreviewReply(parsed, 'What are your hours?')).toContain('Mon-Fri')
  })
  it('rejects clinical and unrestricted capabilities', () => {
    const parsed = validateClinicAssistantPlan(plan)
    expect(() => syntheticPreviewReply(parsed, 'Can you diagnose me?')).toThrow('CAPABILITY_NOT_PERMITTED')
    expect(() => validateClinicAssistantPlan({ ...plan, template: 'arbitrary-code' })).toThrow('TEMPLATE_UNSUPPORTED')
  })
})
