/** Illustrative technology-only annual cohort economics. All monetary inputs are integer paise.
 * No billing, payments, tax determination or partner entitlement is created.
 */
export function modelRevenue({ pharmacies, smart, pro, hospital, partnerBasisPoints, baseCost, paidExtraCost, acquisitionCost, fixedCost }) {
  const values = [pharmacies, smart, pro, hospital, partnerBasisPoints, baseCost, paidExtraCost, acquisitionCost, fixedCost];
  if (!values.every(v => Number.isSafeInteger(v) && v >= 0)) throw Error('INVALID_INPUT');
  const n = BigInt(pharmacies), paid = BigInt(smart) + BigInt(pro) + BigInt(hospital);
  if (paid > n || partnerBasisPoints > 2500) throw Error('INVALID_COHORT');
  const revenue = BigInt(smart)*49900n + BigInt(pro)*199900n + BigInt(hospital)*399900n;
  const commission = revenue*BigInt(partnerBasisPoints)/10000n;
  const cost = n*(BigInt(baseCost)+BigInt(acquisitionCost))+paid*BigInt(paidExtraCost)+BigInt(fixedCost);
  const contribution = revenue-commission-cost;
  const result = { paid, free:n-paid, revenue, commission, cost, contribution };
  if (Object.values(result).some(v => v > BigInt(Number.MAX_SAFE_INTEGER) || v < -BigInt(Number.MAX_SAFE_INTEGER))) throw Error('OVERFLOW');
  return Object.fromEntries(Object.entries(result).map(([k,v])=>[k,Number(v)]));
}
