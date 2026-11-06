export type MarketplaceQuoteOption = { requestId: string; providerId: string; invitationState: 'RESPONDED' | 'DECLINED' | 'TIMED_OUT' | 'CANCELLED'; quoteReference: string; quoteVersion: number; expiresAt: string; current: boolean }
export type ExactQuoteSelection = { requestId: string; providerId: string; quoteReference: string; quoteVersion: number }

export function selectExactQuote(options: MarketplaceQuoteOption[], selection: ExactQuoteSelection, now = new Date()): MarketplaceQuoteOption {
  const option = options.find((candidate) => candidate.requestId === selection.requestId && candidate.providerId === selection.providerId && candidate.quoteReference === selection.quoteReference && candidate.quoteVersion === selection.quoteVersion)
  if (!option || option.invitationState !== 'RESPONDED' || !option.current || Date.parse(option.expiresAt) <= now.getTime()) throw new Error('quote_selection_denied')
  return option
}
