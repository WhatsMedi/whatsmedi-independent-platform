import { describe, expect, it } from 'vitest';
import { availableEditorActions, parseEditorState } from './publication-editor-model';
const base={revision:1,state:'draft',mode:'owner',publicListingEnabled:false,fields:{displayName:'Demo Clinic',providerType:'CLINIC'}};
describe('private publication editor state',()=>{
  it('separates owner and independent reviewer actions',()=>{
    expect(availableEditorActions(parseEditorState(base),true)).toEqual(['save','consent','withdraw']);
    expect(availableEditorActions(parseEditorState({...base,state:'consented',mode:'reviewer'}),true)).toEqual(['approve']);
    expect(availableEditorActions(parseEditorState({...base,state:'consented'}),true)).not.toContain('approve');
    expect(availableEditorActions(parseEditorState({...base,state:'draft',mode:'reviewer'}),true)).toEqual([]);
  });
  it('locks actions until reconciled and never offers publish',()=>{
    expect(availableEditorActions(parseEditorState(base),false)).toEqual([]);
    expect(availableEditorActions(parseEditorState({...base,state:'approved'}),true)).toEqual(['save','withdraw']);
  });
  it('rejects unexpected state, public listing, missing mode and unsafe data',()=>{
    for(const bad of [{state:'published'},{publicListingEnabled:true},{mode:undefined},{fields:{...base.fields,privateId:'bad'}},{revision:0}]) expect(parseEditorState({...base,...bad})).toBeNull();
    expect(parseEditorState({revision:0,state:'not_started',mode:'owner',publicListingEnabled:false})).toEqual({revision:0,state:'not_started',mode:'owner'});
  });
});
