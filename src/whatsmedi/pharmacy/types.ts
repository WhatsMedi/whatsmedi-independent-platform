import type { PersonId } from '../identity/types';

export const requestStates = [
  'DRAFT',
  'SUBMITTED',
  'PHARMACIST_REVIEW',
  'CLARIFICATION_REQUIRED',
  'STOCK_CHECK',
  'QUOTE_PREPARATION',
  'QUOTE_SENT',
  'CUSTOMER_APPROVED',
  'CONVERTED_TO_ORDER',
  'REJECTED',
  'EXPIRED',
  'CANCELLED',
  'OUT_OF_STOCK',
] as const;
export const orderStates = [
  'APPROVED',
  'PAYMENT_MODE_SELECTED',
  'PICKING',
  'PHARMACIST_FINAL_CHECK',
  'INVOICED',
  'PACKED',
  'READY_FOR_DISPATCH',
  'DISPATCHED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'COMPLETED',
  'PAYMENT_FAILED',
  'CANCELLED',
  'DELIVERY_FAILED',
  'RTS',
  'RETURNED',
  'SUPPORT_HOLD',
] as const;
export type RequestState = (typeof requestStates)[number];
export type OrderState = (typeof orderStates)[number];
export type Role = 'customer' | 'staff' | 'pharmacist' | 'admin';
/** Resolved by a trusted adapter, never accepted from an HTTP body. */
export interface Actor {
  id: string;
  accountId: string;
  pharmacyId: string;
  role: Role;
  personId?: PersonId;
}
export interface Pharmacy {
  id: string;
  accountId: string;
  providerId: string;
  partnerId: string;
  slug: string;
  url: string;
  qrId: string;
  verification: 'DRAFT' | 'VERIFIED' | 'ACTIVE' | 'SUSPENDED';
}
export interface Member {
  userId: string;
  pharmacyId: string;
  role: Exclude<Role, 'customer'>;
  active: boolean;
}
export interface Pharmacist extends Member {
  role: 'pharmacist';
  registration: string;
  verified: boolean;
}
export interface PharmacyDocument {
  id: string;
  pharmacyId: string;
  kind: 'LICENCE' | 'PHARMACIST' | 'BUSINESS';
  privateStorageKey: string;
  validUntil: string;
}
export interface MedicineItem {
  id: string;
  name: string;
  quantity: number;
  prescriptionRequired: boolean;
}
export interface Prescription {
  id: string;
  personId: PersonId;
  files: { id: string; privateStorageKey: string }[];
}
export interface ComplianceRule {
  itemId: string;
  decision: 'PROCEED' | 'HOLD' | 'BLOCK';
  reason: string;
  source: string;
  effectiveAt: string;
  reviewedAt: string;
}
export interface Consent {
  purpose: 'privacy' | 'prescription_processing';
  status: 'granted' | 'withdrawn';
  timestamp: string;
  source: string;
  policyVersion: string;
}
export interface Review {
  pharmacistId: string;
  decision: 'APPROVED' | 'CLARIFY' | 'REJECTED';
  note: string;
  timestamp: string;
}
export interface Quote {
  version: number;
  items: { itemId: string; quantity: number; unitPricePaise: number }[];
  totalPaise: number;
  expiresAt: string;
}
export interface MedicineRequest {
  id: string;
  pharmacyId: string;
  accountId: string;
  personId: PersonId;
  state: RequestState;
  items: MedicineItem[];
  prescriptions: Prescription[];
  consents: Consent[];
  reviews: Review[];
  availability: { itemId: string; availableQuantity: number }[];
  quotes: Quote[];
  approvedQuoteVersion: number | null;
  previousOrderId: string | null;
}
export interface Order {
  id: string;
  requestId: string;
  personId: PersonId;
  pharmacyId: string;
  accountId: string;
  state: OrderState;
  quote: Quote;
  payment: { mode: 'COD' | 'PHARMACY_UPI'; reference: string | null } | null;
  finalCheck: { pharmacistId: string; timestamp: string } | null;
  invoice: { number: string; privateStorageKey: string } | null;
  delivery: { rider: string; reference: string } | null;
}
export interface AuditEvent {
  id: string;
  actorId: string;
  entityId: string;
  type: string;
  timestamp: string;
  from?: string;
  to?: string;
}
export interface PharmacyState {
  pharmacy: Pharmacy;
  requests: MedicineRequest[];
  orders: Order[];
  audit: AuditEvent[];
}
export interface Command {
  key: string;
  actorId: string;
  fingerprint: string;
  result: string;
}
/** Atomic lock/read/write of state, audit and command receipt; rollback on any error. */
export interface PharmacyRepository {
  transaction<T>(
    accountId: string,
    pharmacyId: string,
    operation: (state: PharmacyState, receipts: Command[]) => T | Promise<T>
  ): Promise<T>;
}
/** Must use canonical Person/contact mapping and trusted membership/consent/compliance records. */
export interface PharmacyPolicy {
  authorize(actor: Actor): Promise<void>;
  assertPerson(accountId: string, personId: PersonId): Promise<void>;
  assertConsent(accountId: string, personId: PersonId): Promise<void>;
  classify(
    accountId: string,
    items: readonly MedicineItem[]
  ): Promise<ComplianceRule[]>;
}
