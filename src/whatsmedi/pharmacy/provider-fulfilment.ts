export type FulfilmentMethod = 'PHARMACY_DELIVERY' | 'CUSTOMER_PICKUP' | 'LOGISTICS_PARTNER'
export type ProviderAcceptanceInput = { providerId: string; selectedProviderId: string; quoteVersion: number; selectedQuoteVersion: number; providerEligible: boolean; requestActionable: boolean; staffAuthorized: boolean; competingOwner: boolean }
export type Invoice = { reference: string; quoteVersion: number; totalMinor: number; currency: string; fulfilmentMethod: FulfilmentMethod; issuedAt: string }

export function acceptProviderFulfilment(input: ProviderAcceptanceInput): 'PROVIDER_ACCEPTED' {
  if (input.providerId !== input.selectedProviderId || input.quoteVersion !== input.selectedQuoteVersion || !input.providerEligible || !input.requestActionable || !input.staffAuthorized || input.competingOwner) throw new Error('provider_acceptance_denied')
  return 'PROVIDER_ACCEPTED'
}

export function canBeginPreparation(providerState: string): boolean { return providerState === 'PROVIDER_ACCEPTED' }
export function issueInvoice(quoteVersion: number, totalMinor: number, currency: string, fulfilmentMethod: FulfilmentMethod, reference: string, issuedAt: string): Invoice { if (totalMinor < 0 || !currency || !reference) throw new Error('invoice_input_invalid'); return { reference, quoteVersion, totalMinor, currency, fulfilmentMethod, issuedAt } }
