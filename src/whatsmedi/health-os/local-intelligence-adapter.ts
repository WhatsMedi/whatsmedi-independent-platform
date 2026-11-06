export type LocalIntelligenceInput = Readonly<{ phrase: string; locality?: string | null; pincode?: string | null; city?: string | null; serviceCategory?: string | null; deliveryMode?: 'PHYSICAL'|'HOME_SERVICE'|'FACILITY'|'VIRTUAL'|'HYBRID' }>
export type LocalIntelligenceResult = Readonly<{ normalizedPlace: string | null; locality: string | null; city: string | null; region: string | null; country: string; pincode: string | null; publicPlaceCandidates: readonly Readonly<{ name: string; verificationStatus: 'UNVERIFIED' }>[]; confidence: 'LOW'|'MEDIUM'|'HIGH'; sourceType: 'USER_AUTHORIZED_LOCATION'|'PUBLIC_WEB'|'OPENAI_LOCAL_DISCOVERY'; sourceName: string; retrievedAt: string; verificationStatus: 'UNVERIFIED' }>

/** Non-authoritative locality normalization. It can suggest context, never healthcare eligibility. */
export interface LocalIntelligenceAdapter { resolve(input: LocalIntelligenceInput): Promise<LocalIntelligenceResult> }

export class DeterministicLocalIntelligenceAdapter implements LocalIntelligenceAdapter {
  async resolve(input: LocalIntelligenceInput): Promise<LocalIntelligenceResult> {
    const phrase = input.phrase.trim()
    const nearMe = /\b(near me|mere paas|around here)\b/i.test(phrase)
    const locality = input.locality?.trim() || (nearMe ? null : phrase || null)
    const city = input.city?.trim() || null
    return Object.freeze({ normalizedPlace: locality ? [locality, city].filter(Boolean).join(', ') : null, locality, city, region: null, country: 'IN', pincode: input.pincode?.trim() || null, publicPlaceCandidates: Object.freeze([]), confidence: locality ? 'MEDIUM' : 'LOW', sourceType: nearMe ? 'USER_AUTHORIZED_LOCATION' : 'OPENAI_LOCAL_DISCOVERY', sourceName: 'deterministic-local-normalizer', retrievedAt: new Date().toISOString(), verificationStatus: 'UNVERIFIED' })
  }
}
