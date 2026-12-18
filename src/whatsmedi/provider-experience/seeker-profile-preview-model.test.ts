import { describe, expect, it } from 'vitest';
import { buildSeekerProfilePreview } from './seeker-profile-preview-model';

describe('private seeker-facing provider website template',()=>{
  it.each([['DOCTOR','Doctor'],['CLINIC','Clinic'],['HOSPITAL','Hospital']])('supports %s without granting public authority',(providerType,category)=>{
    const view=buildSeekerProfilePreview({displayName:'Demo Provider',providerType},{hours:'10–5',fees:'₹500'});
    expect(view?.category).toBe(category);
    expect(view?.sections.map(x=>x.key)).toEqual(['hours','fees']);
    expect(view?.publicationEnabled).toBe(false);
    expect(view?.actions.every(x=>!x.enabled)).toBe(true);
  });
  it('does not expose unknown identity or content fields',()=>{
    expect(buildSeekerProfilePreview({displayName:'Demo',providerType:'CLINIC',accountId:'private'},{})).toBeNull();
    expect(buildSeekerProfilePreview({displayName:'Demo',providerType:'CLINIC'},{patientName:'private'})).toBeNull();
    expect(buildSeekerProfilePreview({displayName:'Demo',providerType:'CLINIC'},{services:'<script>'})).toBeNull();
  });
  it('does not invent missing details or accept unsupported provider categories',()=>{
    expect(buildSeekerProfilePreview({displayName:'Demo',providerType:'CLINIC'}, {})?.sections).toEqual([]);
    expect(buildSeekerProfilePreview({displayName:'Demo',providerType:'PHARMACY'}, {})).toBeNull();
  });
});
