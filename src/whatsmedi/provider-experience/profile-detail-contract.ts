/** Proposed public-facing text only. All values remain unapproved private drafts. */
export const PROFILE_DETAIL_FIELDS = [
  ['speciality','Speciality / clinical focus'],
  ['qualifications','Qualifications / clinical team'],
  ['registration','Public professional or facility registration reference'],
  ['services','Services / departments'],
  ['hours','Consultation or visiting hours'],
  ['fees','Consultation fees / enquiry information'],
  ['practiceAddress','Public practice or facility address'],
  ['accessibility','Accessibility / visitor guidance'],
] as const;
export type ProfileDetailKey = typeof PROFILE_DETAIL_FIELDS[number][0];
export type ProfileDetails = Partial<Record<ProfileDetailKey,string>>;
export function validateProfileDetails(input:unknown):ProfileDetails|null {
  if(!input||typeof input!=='object'||Array.isArray(input))return null;
  const raw=input as Record<string,unknown>;
  if(Object.keys(raw).some(key=>!PROFILE_DETAIL_FIELDS.some(([k])=>k===key)))return null;
  const details:ProfileDetails={};
  for(const [key] of PROFILE_DETAIL_FIELDS){
    if(!Object.prototype.hasOwnProperty.call(raw,key))continue;
    const value=raw[key];
    if(typeof value!=='string'||value!==value.trim()||!value||value.length>160||/[\x00-\x1f\x7f\u2028\u2029<>]/u.test(value))return null;
    details[key]=value;
  }
  return details;
}
export function sameProfileDetails(a:ProfileDetails,b:ProfileDetails):boolean {
  return PROFILE_DETAIL_FIELDS.every(([key])=>(a[key]??'')===(b[key]??''));
}
