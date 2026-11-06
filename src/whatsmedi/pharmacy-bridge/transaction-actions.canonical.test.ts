import { describe, expect, it } from 'vitest'
import { parseProviderTransactionAction } from './transaction-actions'
const requestId='11111111-1111-4111-8111-111111111111'
describe('provider transaction action contract',()=>{
 it('accepts ordered fulfilment stages',()=>{for(const stage of ['PICKING','PHARMACIST_FINAL_CHECK','INVOICED','PACKED','READY_FOR_DISPATCH','DISPATCHED','OUT_FOR_DELIVERY','DELIVERED'])expect(parseProviderTransactionAction({action:'fulfilment',requestId,stage,evidence:{proof:true}})).toMatchObject({action:'fulfilment',stage})})
 it('requires explicit payment confirmation',()=>expect(parseProviderTransactionAction({action:'payment-confirmation',requestId,method:'COD',reference:'COD-REF-001'})).toMatchObject({method:'COD'}))
 it('accepts recoverable exception',()=>expect(parseProviderTransactionAction({action:'exception',requestId,code:'OUT_OF_STOCK',reason:'Item unavailable',recoverable:true})).toMatchObject({code:'OUT_OF_STOCK'}))
 it('rejects invalid completion evidence',()=>expect(()=>parseProviderTransactionAction({action:'complete',requestId,evidence:[]})).toThrow())
})
