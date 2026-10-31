import type { AgentDefinition } from '../types'

export const followUpAgent: AgentDefinition = {
  id: 'follow-up',
  name: 'WhatsMedi Follow-up Agent',
  description:
    'Supports authorized patient follow-up conversations and care reminders.',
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