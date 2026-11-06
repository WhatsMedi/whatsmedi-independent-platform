import {
  parseStructuredHealthcareIntent,
  routeStructuredHealthcareIntent,
  type StructuredHealthcareIntentOutput,
  type UniversalConversationRoute,
} from '../medcaregpt/universal-entry-router'
import {
  GovernedActionProposalService,
  type GovernedActionProposal,
} from '../medcaregpt/proposal-lifecycle'
import {
  isAccountAuthorization,
  type AccountAuthorization,
} from '../operations/account-authorization'
import { isTrustedHealthContext } from '../health-context/service'
import type { HealthContext } from '../health-context/types'

export type GovernedIntentProposalInput = Readonly<{
  authority: AccountAuthorization
  healthContext: HealthContext
  modelOutput: unknown
  sourceEventId: string
  requestId: string
  correlationId: string
  idempotencyKey: string
}>

export type GovernedIntentProposalResult = Readonly<{
  route: UniversalConversationRoute
  parsedIntent: StructuredHealthcareIntentOutput | null
  proposal: GovernedActionProposal | null
  disposition: 'pending_review' | 'withheld'
}>

/**
 * A narrow composition adapter between untrusted structured model output and
 * the existing durable proposal lifecycle. It can only create a pending review
 * record; it never invokes a healthcare action, provider, or Health OS write.
 */
export class GovernedStructuredIntentProposalService {
  constructor(private readonly proposals: GovernedActionProposalService) {}

  async submit(input: GovernedIntentProposalInput): Promise<GovernedIntentProposalResult> {
    if (!isAccountAuthorization(input.authority))
      throw new Error('Application authorization required')
    if (!isTrustedHealthContext(input.healthContext))
      throw new Error('Trusted Health Context required')
    if (input.healthContext.accountId !== input.authority.accountId)
      throw new Error('Cross-tenant structured intent proposal denied')
    if (input.healthContext.purpose !== 'clinical_conversation')
      throw new Error('Clinical conversation context required')

    const parsedIntent = parseStructuredHealthcareIntent(input.modelOutput)
    const route = routeStructuredHealthcareIntent(input.modelOutput)
    if (!parsedIntent || route.action !== 'governed_medcare') {
      return Object.freeze({
        route,
        parsedIntent,
        proposal: null,
        disposition: 'withheld' as const,
      })
    }

    const proposed = await this.proposals.propose(input.authority, {
      personId: input.healthContext.personId,
      sourceEventId: input.sourceEventId,
      requestId: input.requestId,
      actionId: `structured_intent.${parsedIntent.intent}`,
      capability: 'care_coordination',
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      // Keep only the validated intent vocabulary in the digest; never persist
      // an untrusted model response, prompt, or protected health context here.
      proposedInput: {
        schemaVersion: parsedIntent.schemaVersion,
        intent: parsedIntent.intent,
      },
    })
    const proposal = await this.proposals.submit(input.authority, proposed.id)
    return Object.freeze({
      route,
      parsedIntent,
      proposal,
      disposition: 'pending_review' as const,
    })
  }
}
