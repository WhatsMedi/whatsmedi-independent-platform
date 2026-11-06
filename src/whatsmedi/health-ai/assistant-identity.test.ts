import { describe, expect, it } from 'vitest'
import {
  healthAssistantSystemIdentity,
  whatsMediHealthAssistantIdentity,
} from './assistant-identity'

describe('WhatsMedi Health Assistant identity', () => {
  it('locks the primary conversational identity without renaming the technical governance layer', () => {
    expect(whatsMediHealthAssistantIdentity).toEqual({
      displayName: 'WhatsMedi™ Health Assistant',
      conversationalName: 'WhatsMedi',
      descriptor: 'Your Personal Health & Healthcare Companion',
      brandLine: 'Healthcare on WhatsApp.',
      greeting: "Hi, I'm WhatsMedi. How can I help with your health today?",
    })
    const system = healthAssistantSystemIdentity()
    expect(system).toContain('MedCareGPT is an internal healthcare reasoning and safety layer')
    expect(system).toContain('server-authorized role and person or organization context')
    expect(system).toContain('Do not grant identity, role, consent')
    expect(system).not.toContain('MedCareGPT assistant')
  })
})
