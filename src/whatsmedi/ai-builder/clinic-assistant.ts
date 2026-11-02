export const CLINIC_ASSISTANT_TEMPLATE = 'synthetic-clinic-assistant' as const
export const CLINIC_ASSISTANT_VERSION = 1 as const

export const CLINIC_ASSISTANT_CAPABILITIES = [
  'clinic_introduction',
  'approved_service_information',
  'opening_hours',
  'synthetic_appointment_enquiry',
  'human_handoff',
] as const

export type ClinicAssistantCapability = typeof CLINIC_ASSISTANT_CAPABILITIES[number]

export type ClinicAssistantConfig = Readonly<{
  displayName: string
  introduction: string
  approvedServices: readonly string[]
  openingHours: string
  humanHandoffLabel: string
}>

export type ClinicAssistantPlan = Readonly<{
  template: typeof CLINIC_ASSISTANT_TEMPLATE
  version: typeof CLINIC_ASSISTANT_VERSION
  capabilities: readonly ClinicAssistantCapability[]
  deniedCapabilities: readonly string[]
  config: ClinicAssistantConfig
}>

export const DENIED_CLINIC_ASSISTANT_CAPABILITIES = [
  'diagnosis', 'prescribing', 'patient_record_access', 'payments',
  'unrestricted_external_tools', 'live_whatsapp_sending', 'arbitrary_code_execution',
] as const

const text = (value: unknown, label: string, max = 240) => {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) throw new Error(`${label}_INVALID`)
  return value.trim()
}

export function validateClinicAssistantPlan(input: unknown): ClinicAssistantPlan {
  if (!input || typeof input !== 'object') throw new Error('TEMPLATE_INVALID')
  const value = input as Record<string, unknown>
  if (value.template !== CLINIC_ASSISTANT_TEMPLATE) throw new Error('TEMPLATE_UNSUPPORTED')
  if (value.version !== CLINIC_ASSISTANT_VERSION) throw new Error('TEMPLATE_VERSION_UNSUPPORTED')
  const raw = (value.config && typeof value.config === 'object' ? value.config : {}) as Record<string, unknown>
  const services = raw.approvedServices
  if (!Array.isArray(services) || services.length < 1 || services.length > 20) throw new Error('APPROVED_SERVICES_INVALID')
  const config: ClinicAssistantConfig = Object.freeze({
    displayName: text(raw.displayName, 'DISPLAY_NAME'),
    introduction: text(raw.introduction, 'INTRODUCTION', 500),
    approvedServices: Object.freeze(services.map((item) => text(item, 'SERVICE', 120))),
    openingHours: text(raw.openingHours, 'OPENING_HOURS', 160),
    humanHandoffLabel: text(raw.humanHandoffLabel, 'HANDOFF_LABEL', 120),
  })
  return Object.freeze({ template: CLINIC_ASSISTANT_TEMPLATE, version: CLINIC_ASSISTANT_VERSION, capabilities: CLINIC_ASSISTANT_CAPABILITIES, deniedCapabilities: DENIED_CLINIC_ASSISTANT_CAPABILITIES, config })
}

export function syntheticPreviewReply(plan: ClinicAssistantPlan, message: string) {
  const normalized = message.trim().toLowerCase()
  if (!normalized) throw new Error('MESSAGE_REQUIRED')
  if (normalized.includes('diagnos') || normalized.includes('prescrib') || normalized.includes('payment')) throw new Error('CAPABILITY_NOT_PERMITTED')
  if (normalized.includes('hour')) return `${plan.config.displayName}: ${plan.config.openingHours}`
  if (normalized.includes('service')) return `${plan.config.displayName} offers: ${plan.config.approvedServices.join(', ')}.`
  if (normalized.includes('appointment')) return `Synthetic enquiry recorded for ${plan.config.displayName}. A human team member must confirm availability.`
  if (normalized.includes('human') || normalized.includes('team')) return plan.config.humanHandoffLabel
  return plan.config.introduction
}
