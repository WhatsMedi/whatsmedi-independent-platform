export type PharmacyTransactionState = 'DRAFT' | 'SUBMITTED' | 'PHARMACIST_REVIEW' | 'QUOTED' | 'CUSTOMER_APPROVED' | 'PAYMENT_PENDING' | 'COD_CONFIRMED' | 'PAID' | 'PICKING' | 'PACKED' | 'READY' | 'DELIVERED' | 'COMPLETED' | 'EXCEPTION' | 'CANCELLED'

const committed = new Set<PharmacyTransactionState>(['CUSTOMER_APPROVED', 'PAYMENT_PENDING', 'COD_CONFIRMED', 'PAID', 'PICKING', 'PACKED', 'READY', 'DELIVERED', 'COMPLETED', 'EXCEPTION'])

export function qualifiesAsOrder(state: PharmacyTransactionState, acceptedQuoteVersion?: number | null): boolean {
  return committed.has(state) && (state === 'CUSTOMER_APPROVED' || state === 'PAYMENT_PENDING' || state === 'COD_CONFIRMED' || state === 'PAID' || state === 'PICKING' || state === 'PACKED' || state === 'READY' || state === 'DELIVERED' || state === 'COMPLETED' || state === 'EXCEPTION') && acceptedQuoteVersion != null
}

export function newestFirst<T extends { createdAt: string }>(rows: T[]): T[] { return [...rows].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)) }
