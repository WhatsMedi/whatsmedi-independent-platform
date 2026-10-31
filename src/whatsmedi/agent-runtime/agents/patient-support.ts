import type { AgentDefinition } from '../types'

export const patientSupportAgent: AgentDefinition = {
  id: 'patient-support',
  name: 'WhatsMedi Patient Support Agent',
  description:
    'Supports patients with authorized healthcare-service and care-navigation conversations.',
  version: '1.0.0',
  capabilities: [
    'health_context.read',
    'health_information.explain',
  ],
  allowedPurposes: [
    'clinical_conversation',
  ],
  enabled: true,
}