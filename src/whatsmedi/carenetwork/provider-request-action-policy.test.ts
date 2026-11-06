import { describe, expect, it } from 'vitest'
import { PROVIDER_WORKFLOW_PACKS } from './provider-workflow-packs'
import {
  SEEKER_PROVIDER_ACTION_POLICIES,
  authorizeProviderRequestActionPolicy,
} from './provider-request-action-policy'

describe('universal provider request-action category policy', () => {
  it('derives each supported category request type from its existing canonical workflow pack', () => {
    expect(SEEKER_PROVIDER_ACTION_POLICIES.IMAGING.allowedRequestTypes).toEqual(
      PROVIDER_WORKFLOW_PACKS.IMAGING_CENTRE.services.map((service) => service.id)
    )
    expect(SEEKER_PROVIDER_ACTION_POLICIES.PHYSIOTHERAPY.allowedRequestTypes).toEqual(
      PROVIDER_WORKFLOW_PACKS.PHYSIOTHERAPIST.services.map((service) => service.id)
    )
    expect(SEEKER_PROVIDER_ACTION_POLICIES.NURSING.allowedRequestTypes).toEqual(
      PROVIDER_WORKFLOW_PACKS.NURSING_PROVIDER.services.map((service) => service.id)
    )
    expect(SEEKER_PROVIDER_ACTION_POLICIES.SPECIALTY_CARE.allowedRequestTypes).toEqual(
      expect.arrayContaining([
        ...PROVIDER_WORKFLOW_PACKS.SPECIALTY_CARE.services.map((service) => service.id),
        ...PROVIDER_WORKFLOW_PACKS.MENTAL_HEALTH_PROFESSIONAL.services.map((service) => service.id),
      ])
    )
  })

  it.each([
    'IMAGING_CENTRE',
    'OPTICAL_PRACTICE',
    'OPTOMETRIST',
    'PHYSIOTHERAPIST',
    'NURSING_PROVIDER',
    'SPECIALTY_CARE',
    'MENTAL_HEALTH_PROFESSIONAL',
  ] as const)('permits only named governed actions for %s through secure web authority', (providerType) => {
    expect(authorizeProviderRequestActionPolicy(providerType, 'REQUEST_CLARIFICATION')).toMatchObject({ permitted: true })
    expect(authorizeProviderRequestActionPolicy(providerType, 'UPDATE_STATUS')).toMatchObject({ permitted: true })
    expect(authorizeProviderRequestActionPolicy(providerType, 'COMPLETE')).toMatchObject({ permitted: true })
  })

  it('states the exact Gate 5 booking-consent boundary without granting coordination-only authority', () => {
    for (const category of ['IMAGING', 'OPTICAL', 'PHYSIOTHERAPY', 'NURSING', 'SPECIALTY_CARE'] as const)
      expect(SEEKER_PROVIDER_ACTION_POLICIES[category].consentRequirements).toEqual([
        'appointment_booking',
      ])
  })

  it('keeps Optical constrained to named verified types and does not accept a forged type', () => {
    expect(SEEKER_PROVIDER_ACTION_POLICIES.OPTICAL).toMatchObject({
      providerTypes: ['OPTICAL_PRACTICE', 'OPTOMETRIST'],
      allowedRequestTypes: expect.arrayContaining(['optical_exam_coordination', 'optometry_consultation']),
      status: 'SUPPORTED',
    })
    expect(authorizeProviderRequestActionPolicy('OPTICAL_PROVIDER', 'ACCEPT')).toEqual({
      permitted: false,
      reason: 'unknown_provider_type',
    })
  })

  it('does not let an otherwise recognized category gain action authority without a named policy', () => {
    expect(authorizeProviderRequestActionPolicy('DOCTOR', 'ACCEPT')).toEqual({
      permitted: false,
      reason: 'category_restricted',
    })
    expect(authorizeProviderRequestActionPolicy('DOCTOR', 'COMPLETE')).toEqual({
      permitted: false,
      reason: 'category_restricted',
    })
    expect(authorizeProviderRequestActionPolicy('not-a-category', 'ACCEPT')).toEqual({
      permitted: false,
      reason: 'unknown_provider_type',
    })
  })
})
