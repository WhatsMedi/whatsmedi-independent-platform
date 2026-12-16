import { PHARMACY_MVP_CAPABILITIES, type PharmacyMvpCapability } from './unified-mvp-catalogue';
import type { WorkspaceLoginResult } from './unified-workspace-login';

/** Offline intent proposal only. No transport, execution, authentication,
 * handoff URL, or release authority. All results are NO_SEND.
 * Full-text healthcare safety checks remain mandatory before any live use.
 */
export const PHARMACY_COMMAND_ALIASES = {
  'workspace.select': ['switch workspace', 'वर्कस्पेस बदलें', 'workspace badlo'],
  'pharmacy.register': ['register pharmacy', 'फार्मेसी रजिस्टर करें', 'pharmacy register karo'],
  'licence.submit': ['submit licence', 'लाइसेंस जमा करें', 'licence jama karo'],
  'licence.verify': ['verify licence', 'लाइसेंस सत्यापित करें', 'licence verify karo'],
  'pharmacist.submit': ['register pharmacist', 'फार्मासिस्ट रजिस्टर करें', 'pharmacist register karo'],
  'pharmacist.verify': ['verify pharmacist', 'फार्मासिस्ट सत्यापित करें', 'pharmacist verify karo'],
  'website.preview': ['preview website', 'वेबसाइट देखें', 'website dikhao'],
  'website.publish': ['publish website', 'वेबसाइट प्रकाशित करें', 'website publish karo'],
  'qr.generate': ['generate qr', 'क्यूआर कोड बनाएं', 'qr code banao'],
  'stock.update': ['update stock', 'स्टॉक अपडेट करें', 'stock update karo'],
  'stock.import': ['import stock', 'स्टॉक फाइल अपलोड करें', 'stock file upload karo'],
  'staff.manage': ['manage staff', 'स्टाफ प्रबंधन', 'staff manage karo'],
  'enquiry.general': ['general enquiry', 'सामान्य पूछताछ', 'general enquiry karo'],
  'prescription.review': ['review prescription', 'प्रिस्क्रिप्शन समीक्षा', 'prescription review karo'],
  'support.create': ['contact support', 'सहायता चाहिए', 'help chahiye'],
  'subscription.view': ['view subscription', 'सदस्यता देखें', 'subscription dikhao'],
  'management.summary': ['business summary', 'व्यवसाय रिपोर्ट', 'business report dikhao'],
  'service.assurance': ['service gaps', 'सेवा में कमी', 'service gaps dikhao'],
  'medicine.order': ['order medicine', 'दवा ऑर्डर करें', 'dawa order karo'],
  'medicine.payment': ['pay for medicine', 'दवा का भुगतान करें', 'dawa payment karo'],
  'medicine.delivery': ['deliver medicine', 'दवा डिलीवरी करें', 'dawa delivery karo'],
} as const satisfies Record<PharmacyMvpCapability, readonly [string, string, string]>;

export type PharmacyCommandProposal = Readonly<{
  outcome: 'unrecognized' | 'blocked' | 'authentication_required' | 'role_denied' | 'candidate';
  capability: PharmacyMvpCapability | null;
  surface: 'none' | 'conversation_candidate' | 'flow_candidate' | 'secure_handoff_candidate';
  execution: 'NO_ACTION';
  delivery: 'NO_SEND';
}>;

function proposal(outcome: PharmacyCommandProposal['outcome'], capability: PharmacyMvpCapability | null = null,
  surface: PharmacyCommandProposal['surface'] = 'none'): PharmacyCommandProposal {
  return { outcome, capability, surface, execution: 'NO_ACTION', delivery: 'NO_SEND' };
}

export function classifyPharmacyCommand(raw: unknown): PharmacyMvpCapability | null {
  if (typeof raw !== 'string' || raw.length > 200) return null;
  const command = raw.normalize('NFC').trim().toLowerCase().replace(/[ \t]+/g, ' ');
  const matches = (Object.keys(PHARMACY_COMMAND_ALIASES) as PharmacyMvpCapability[])
    .filter(key => (PHARMACY_COMMAND_ALIASES[key] as readonly string[]).includes(command));
  return matches.length === 1 ? matches[0] : null;
}

/** The login result must come from a fresh trusted server boundary in future
 * integration; this offline projection cannot prove identity or permission.
 */
export function proposePharmacyCommand(raw: unknown, login: WorkspaceLoginResult): PharmacyCommandProposal {
  const id = classifyPharmacyCommand(raw);
  if (!id) return proposal('unrecognized');
  const cap = PHARMACY_MVP_CAPABILITIES[id];
  if (cap.phase === 'DEFERRED' || (cap.whatsapp as string) === 'blocked') return proposal('blocked', id);
  if (login.state !== 'selected') return proposal('authentication_required');
  const role = login.workspace.role;
  if (!(cap.roles as readonly string[]).includes(role) || (role as string) === 'ai_agent')
    return proposal('role_denied');
  // Sensitive actions, including workspace switching, never become ordinary chat actions.
  const surface = cap.sensitive ? 'secure_handoff_candidate' : cap.whatsapp;
  if (surface === 'blocked') return proposal('blocked', id);
  return proposal('candidate', id, surface);
}
