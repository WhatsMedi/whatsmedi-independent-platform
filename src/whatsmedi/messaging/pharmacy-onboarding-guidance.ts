import { pharmacySetupSignInHref } from '@/lib/auth/login-destination';
import { PHARMACY_COMMAND_ALIASES, classifyPharmacyCommand } from '../pharmacy/unified-whatsapp-command-proposal';
import type { OnboardingSession } from './onboarding-state';

const handoffCommands = new Set([
  'licence.submit', 'pharmacist.submit', 'website.preview', 'stock.update', 'stock.import',
]);
const blockedCommands = new Set([
  'website.publish', 'qr.generate', 'medicine.order', 'medicine.payment', 'medicine.delivery',
]);

/** Informational guidance only, never a role grant or a private data read.
 * The signed adapter supplies an approved preview origin; the existing
 * onboarding transaction owns replay, consent and outbound queue handling. */
export function pharmacyOnboardingGuidance(session: OnboardingSession, raw: string, origin?: string): string | null {
  if (!origin || !['ONBOARDING_RECORDED','VERIFY_PENDING'].includes(session.state) ||
      session.role !== 'provider' || session.providerDetails?.providerType !== 'PHARMACY' ||
      session.consent?.necessary !== true || session.consent.messaging !== true ||
      !session.consent.noticeVersion) return null;
  let url: URL;
  try {
    url = new URL(origin);
    if (url.protocol !== 'https:' || url.username || url.password ||
        (origin !== url.origin && origin !== url.origin + '/')) return null;
  } catch { return null; }
  const id = classifyPharmacyCommand(raw);
  const normalized = raw.normalize('NFC').trim().toLowerCase().replace(/[ \t]+/g, ' ');
  const statusAliases = ['pharmacy status','फार्मेसी की स्थिति','pharmacy status dikhao'];
  const lang = id ? (PHARMACY_COMMAND_ALIASES[id] as readonly string[]).indexOf(normalized) : statusAliases.indexOf(normalized);
  if (lang < 0) return null;
  if (id && blockedCommands.has(id)) return [
    'This action is not available in the pharmacy preview. No publication, live QR, order, payment or delivery has been initiated.',
    'यह सुविधा फार्मेसी प्रीव्यू में उपलब्ध नहीं है। वेबसाइट प्रकाशन, लाइव क्यूआर, ऑर्डर, भुगतान या डिलीवरी शुरू नहीं हुई है।',
    'Yeh action pharmacy preview mein available nahi hai. Publication, live QR, order, payment ya delivery shuru nahi hui hai.',
  ][lang];
  if (id ? !handoffCommands.has(id) : !statusAliases.includes(normalized)) return null;
  const link = new URL(pharmacySetupSignInHref(), url.origin).href;
  return [
    'Continue in the authenticated pharmacy workspace: ' + link + '. Sign in and complete MFA. Use fictional preview data only. Do not send licences, stock files or patient information in this chat. No action or approval has been recorded.',
    'सुरक्षित फार्मेसी वर्कस्पेस में आगे बढ़ें: ' + link + '। साइन इन और MFA पूरा करें। केवल काल्पनिक प्रीव्यू डेटा इस्तेमाल करें। इस चैट में लाइसेंस, स्टॉक फाइल या मरीज की जानकारी न भेजें। कोई कार्रवाई या मंजूरी दर्ज नहीं हुई है।',
    'Secure pharmacy workspace mein continue karein: ' + link + '. Sign in aur MFA complete karein. Sirf fictional preview data use karein. Chat mein licence, stock file ya patient details na bhejein. Koi action ya approval record nahi hua hai.',
  ][lang];
}
