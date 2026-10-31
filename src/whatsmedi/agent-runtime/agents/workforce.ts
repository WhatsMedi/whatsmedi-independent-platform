import type { AgentDefinition } from '../types'
import { healthInformationAgent } from './health-information'
import { patientSupportAgent } from './patient-support'
import { appointmentAgent } from './appointment'
import { followUpAgent } from './follow-up'
import { careCoordinationAgent } from './care-coordination'

export const whatsMediAgentWorkforce: AgentDefinition[] = [
  healthInformationAgent,
  patientSupportAgent,
  appointmentAgent,
  followUpAgent,
  careCoordinationAgent,
]

export function getWhatsMediAgent(
  agentId: string,
): AgentDefinition | undefined {
  return whatsMediAgentWorkforce.find((agent) => agent.id === agentId)
}