import {describe,it,expect} from 'vitest';
import {validateProfileDetails,sameProfileDetails} from './profile-detail-contract';
describe('private profile detail contract',()=>{
  it('accepts bounded proposed practice details',()=>{
    expect(validateProfileDetails({speciality:'General medicine',hours:'Mon–Fri, 10–5',fees:'₹500',accessibility:'Wheelchair access'})).toEqual({speciality:'General medicine',hours:'Mon–Fri, 10–5',fees:'₹500',accessibility:'Wheelchair access'});
  });
  it('rejects arbitrary fields, clinical data and markup',()=>{
    for(const x of [{patient:'private'},{phone:'123'},{services:['OPD']},{services:'<script>'},{fees:'a'.repeat(161)},{hours:'a\nb'},null,[]])expect(validateProfileDetails(x)).toBeNull();
  });
  it('compares all approved draft fields independently of key order',()=>{
    expect(sameProfileDetails({hours:'10–5',fees:'₹500'},{fees:'₹500',hours:'10–5'})).toBe(true);
    expect(sameProfileDetails({fees:'₹500'},{fees:'₹600'})).toBe(false);
  });
});
