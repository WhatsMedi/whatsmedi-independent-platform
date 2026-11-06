import { describe, expect, it } from 'vitest'
import { permittedOrderActions } from './order-actions'
describe('Pharmacy order action matrix', () => { it('keeps actions truthful', () => { expect(permittedOrderActions('PAYMENT_PENDING')).toEqual(['CHECKOUT', 'DETAILS']); expect(permittedOrderActions('FULFILMENT')).toEqual(['TRACK', 'DETAILS']); expect(permittedOrderActions('COMPLETED')).toEqual(['DETAILS', 'REFILL_REORDER']) }); it('routes exceptions to support', () => { expect(permittedOrderActions('EXCEPTION')).toContain('SUPPORT') }) })
