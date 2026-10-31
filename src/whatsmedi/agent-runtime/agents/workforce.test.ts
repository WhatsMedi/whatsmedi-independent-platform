import { describe, expect, it } from 'vitest'
import {
  whatsMediAgentWorkforce,
  getWhatsMediAgent,
} from './workforce'

describe('WhatsMedi Agent Workforce', () => {
  it('contains the V1 agent workforce', () => {
    expect(
      whatsMediAgentWorkforce.map((agent) => agent.id),
    ).toEqual([
      'health-information',
      'patient-support',
      'appointment',
      'follow-up',
      'care-coordination',
    ])
  })

  it('keeps every V1 agent enabled', () => {
    for (const agent of whatsMediAgentWorkforce) {
      expect(agent.enabled).toBe(true)
      expect(agent.capabilities.length).toBeGreaterThan(0)
      expect(agent.allowedPurposes.length).toBeGreaterThan(0)
    }
  })

  it('resolves every V1 agent', () => {
    for (const agent of whatsMediAgentWorkforce) {
      expect(getWhatsMediAgent(agent.id)?.id).toBe(agent.id)
    }
  })

  it('does not resolve unknown agents', () => {
    expect(getWhatsMediAgent('unknown-agent')).toBeUndefined()
  })
})