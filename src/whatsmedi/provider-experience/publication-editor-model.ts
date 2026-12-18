import { approvedPublicFields, type PublicProviderFields } from './public-presence-policy';

import {validateProfileDetails,type ProfileDetails} from './profile-detail-contract';

export type EditorState = {
  revision: number;
  state: 'not_started' | 'draft' | 'consented' | 'approved' | 'withdrawn';
  mode: 'owner' | 'reviewer';
  fields?: PublicProviderFields;
  details?: ProfileDetails;
};
export type PublicationAction = 'save' | 'consent' | 'approve' | 'withdraw';

export function parseEditorState(value: unknown): EditorState | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (row.publicListingEnabled !== false || (row.mode !== 'owner' && row.mode !== 'reviewer') ||
      typeof row.revision !== 'number' || !Number.isSafeInteger(row.revision)) return null;
  if (row.state === 'not_started' && row.revision === 0 && row.fields === undefined)
    return {revision:0,state:'not_started',mode:row.mode};
  if (row.revision < 1 || (row.state !== 'draft' && row.state !== 'consented' && row.state !== 'approved' && row.state !== 'withdrawn')) return null;
  const fields = approvedPublicFields(row.fields);
  const details = validateProfileDetails(row.details ?? {});
  return fields && details ? {revision:row.revision,state:row.state,mode:row.mode,fields,...(Object.keys(details).length ? {details} : {})} : null;
}
export function availableEditorActions(state: EditorState | null, reconciled: boolean): PublicationAction[] {
  if (!state || !reconciled) return [];
  if (state.mode === 'reviewer') return state.state === 'consented' ? ['approve'] : [];
  if (state.state === 'not_started' || state.state === 'withdrawn') return ['save'];
  if (state.state === 'draft') return ['save','consent','withdraw'];
  return ['save','withdraw'];
}
