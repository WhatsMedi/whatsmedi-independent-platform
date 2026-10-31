import type { AgentDefinition } from '../types'

export const careCoordinationAgent: AgentDefinition = {
  id: 'care-coordination',
  name: 'WhatsMedi Care Coordination Agent',
  description:
    'Coordinates authorized healthcare conversations across patient-care workflows.',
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