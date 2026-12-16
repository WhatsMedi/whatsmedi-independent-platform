/**
 * Safe click-to-chat handoff only. This does not send messages, verify identity,
 * or imply a live WhatsApp Business integration.
 */
import { PROVIDER_ONBOARDING_CATEGORIES } from '../provider-experience/provider-type-registry';
import { classifyPharmacyCommand } from '../pharmacy/unified-whatsapp-command-proposal';

export const WHATSMEDI_UNIVERSAL_WHATSAPP_NUMBER = "+917060112112";
export const WHATSMEDI_WHATSAPP_DISPLAY_NUMBER = '+91 70601 12112';

export const WHATSAPP_HANDOFF_INTENTS = [
  "general",
  "seeker",
  "provider",
  "medimitra",
  "developer",
] as const;

export type WhatsAppHandoffIntent = (typeof WHATSAPP_HANDOFF_INTENTS)[number];

const intentCopy: Record<WhatsAppHandoffIntent, string> = {
  general: "Hello WhatsMedi, I would like to learn more.",
  seeker: "Hello WhatsMedi, I am a seeker and would like to join Early Access.",
  provider: "Hello WhatsMedi, I am a healthcare provider and would like to join Early Access.",
  medimitra: "Hello WhatsMedi, I would like to learn about MediMitra™ partner Early Access.",
  developer: "Hello WhatsMedi, I am interested in WhatsMedi developer and integration Early Access.",
};

/** Recognises our website's fixed entry copy only; role text never grants authority. */
export function isWhatsAppOnboardingStart(raw: string): boolean {
  const text = raw.trim();
  if (!text || text.length > 500) return false;
  // Registration is interest only; the existing language, consent and identity steps still apply.
  if (classifyPharmacyCommand(text) === 'pharmacy.register') return true;
  if (/^(hi|hello|start|register|register provider|register seeker|\/start)$/i.test(text)) return true;
  const copy = text.toLowerCase();
  if (Object.values(intentCopy).some(value => value.toLowerCase() === copy)) return true;
  if (PROVIDER_ONBOARDING_CATEGORIES.some(item => `Hello WhatsMedi, I would like to start ${item.label} provider onboarding. Please share the approved one-question-at-a-time WhatsApp path.`.toLowerCase() === copy)) return true;
  return [
    'Hello WhatsMedi, I would like to start pharmacy provider onboarding.',
    'Hello WhatsMedi, I would like to join PhlebGo as a phlebotomist. Please share the approved Early Access path.',
    'Hello WhatsMedi, I would like to explore PhlebGo as a PhleboPreneur. Please share the approved Early Access path.',
  ].some(value => value.toLowerCase() === copy);
}

export function buildWhatsAppHandoff(intent: WhatsAppHandoffIntent, message?: string) {
  const text = message?.trim() || intentCopy[intent];
  return `https://wa.me/${WHATSMEDI_UNIVERSAL_WHATSAPP_NUMBER.slice(1)}?text=${encodeURIComponent(text)}`;
}
