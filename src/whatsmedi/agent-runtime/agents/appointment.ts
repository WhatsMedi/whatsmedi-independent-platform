import type { AgentDefinition } from '../types'

export const appointmentAgent: AgentDefinition = {
  id: 'appointment',
  name: 'WhatsMedi Appointment Agent',
  description:
    'Handles appointment-related patient conversations within authorized healthcare context.',
  version: '1.0.0',
  capabilities: [
    'health_context.read',
    'health_information.explain',
    'appointment.create',
  ],
  allowedPurposes: [
    'clinical_conversation',
    'appointment_booking',
  ],
  enabled: true,
}
