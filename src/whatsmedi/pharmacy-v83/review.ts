// V8.3 review-only foundation. No external systems or real data.
export const roles = [
 ['S01','Health seeker','स्वास्थ्य जानकारी चाहने वाले','Health information and permitted navigation'],
 ['S02','Patient','मरीज़','Own information and consented support'],
 ['S03','Family member','परिवार के सदस्य','Consent-based family support'],
 ['S04','Caregiver','देखभालकर्ता','Delegated care support'],
 ['S05','Retail pharmacy owner','रिटेल फार्मेसी मालिक','Registration, verification, website and QR'],
 ['S06','Hospital administrator','अस्पताल प्रशासक','Hospital pharmacy disclosure readiness'],
 ['S07','Chain administrator','फार्मेसी चेन प्रशासक','Premises and branch-level readiness'],
 ['S08','Registered pharmacist','पंजीकृत फार्मासिस्ट','Credential and assigned tasks'],
 ['S09','Pharmacy manager','फार्मेसी मैनेजर','Stock and assigned tasks'],
 ['S10','Pharmacy staff','फार्मेसी कर्मचारी','Stock import and support'],
 ['S11','Pharma distributor','दवा वितरक','Consented pharmacy referrals'],
 ['S12','Wholesaler / stockist','थोक विक्रेता','Consented pharmacy referrals'],
 ['S13','Medical representative','मेडिकल प्रतिनिधि','Approved partner referrals'],
 ['S14','Onboarding partner','ऑनबोर्डिंग पार्टनर','Assisted registration'],
 ['S15','Chemist association','केमिस्ट एसोसिएशन','Member opt-in and support'],
 ['S16','Logistics company','लॉजिस्टिक्स कंपनी','Integration and permitted support'],
 ['S17','Rider','डिलीवरी प्रतिनिधि','Assigned synthetic delivery review'],
 ['S18','ERP / billing provider','बिलिंग सॉफ्टवेयर प्रदाता','Read-only integration review'],
 ['S19','Technology partner','टेक्नोलॉजी पार्टनर','Integration contract review'],
 ['S20','Drug inspector','औषधि निरीक्षक','Written authority required'],
 ['S21','Drug control official','औषधि नियंत्रण अधिकारी','Written authority required'],
 ['S22','Super admin','सुपर एडमिन','Verified MFA and scoped authority required'],
 ['S23','Verification officer','सत्यापन अधिकारी','Assigned evidence review'],
 ['S24','Support executive','सपोर्ट अधिकारी','Scoped support tickets'],
 ['S25','Referring healthcare provider','स्वास्थ्य सेवा प्रदाता','Professional authority and consent']
] as const;
export const p0 = ['Retail onboarding','Hospital onboarding','Chain onboarding','OTP authentication','Licence verification','Pharmacist verification','Document extraction','Individual website','Unique pharmacy hostname','Hindi and English','Searchable stock','Manufacturer/generic/brand','Applicable price disclosures','CSV/XLSX import','Column mapping','Weekly stock freshness','PNG QR','Print kit','Readiness dashboard','Reminders','WhatsApp onboarding','ERP connectivity','District directory','SaaS billing','Grievance management'] as const;
export const stages = ['DRAFT','CONSENTED','SUBMITTED','REVIEW_PENDING','ELIGIBLE','MATCHED','QUOTE_READY','APPROVED','PAYMENT_SIMULATED','PHARMACIST_VERIFIED','PACKED','ASSIGNED','IN_TRANSIT','DELIVERED','RECONCILED','CLOSED'] as const;
export type Stage = typeof stages[number];
export function nextSyntheticStage(stage: Stage, event: 'advance'|'cancel'|'wrong-item'|'expired-quote'|'carrier-failure'): {state: Stage; notice: string} {
 if(event==='cancel') return {state:stage,notice:'Scenario stopped. Restart to begin again.'};
 if(event==='wrong-item') return {state:stage,notice:'Blocked: item identity mismatch. No fulfilment permitted.'};
 if(event==='expired-quote') return {state:stage,notice:'Blocked: quote expired. New review required.'};
 if(event==='carrier-failure') return {state:stage,notice:'Held: carrier unavailable. No fabricated delivery update.'};
 const i=stages.indexOf(stage);
 if(i<0 || i===stages.length-1) return {state:stage,notice:'No further transition.'};
 return {state:stages[i+1],notice:'Synthetic transition recorded; no external action.'};
}
export function roleEntry(id: string) {
 const role=roles.find(r=>r[0]===id);
 return role ? {id:role[0],label:role[1],labelHi:role[2],purpose:role[3],authorityGranted:false as const} : null;
}
// This review implementation MUST NOT authorise any production action.
export function productionDecision(): {allowed:false;reason:string} {return {allowed:false,reason:'review_only_no_live_authority'};}
export type SampleStock = {brand:string;generic:string;manufacturer:string;quantity:number};
export function parseSyntheticStock(input: string): {rows: SampleStock[]; errors:string[]} {
 const lines=input.trim().split(/\r?\n/);const rows:SampleStock[]=[];const errors:string[]=[];
 if(input.length>20000) return {rows:[],errors:['Sample exceeds review size limit.']};
 if(lines[0]?.trim()!=='brand,generic,manufacturer,quantity') return {rows:[],errors:['Use the supplied sample header.']};
 const seen=new Set<string>();
 for(let i=1;i<lines.length;i++){
  const cells=lines[i].split(',').map(x=>x.trim());
  if(cells.length!==4 || cells.slice(0,3).some(x=>!/^DEMO[- A-Z0-9]+$/.test(x)) || !/^\d+$/.test(cells[3]||'') || Number(cells[3])>100000){errors.push('Row '+(i+1)+': synthetic DEMO values and a valid quantity required.');continue;}
  const key=cells.slice(0,3).join('|');if(seen.has(key)){errors.push('Row '+(i+1)+': duplicate item.');continue;}seen.add(key);
  rows.push({brand:cells[0],generic:cells[1],manufacturer:cells[2],quantity:Number(cells[3])});
 }
 if(!rows.length)errors.push('At least one synthetic stock row required.');
 return {rows:errors.length?[]:rows,errors};
}
