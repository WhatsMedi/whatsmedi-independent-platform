/**
 * Safe click-to-chat handoff only. This does not send messages, verify identity,
 * or imply a live WhatsApp Business integration.
 */
export const WHATSMEDI_UNIVERSAL_WHATSAPP_NUMBER = "+917060112112";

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

export function buildWhatsAppHandoff(intent: WhatsAppHandoffIntent, message?: string) {
  const text = message?.trim() || intentCopy[intent];
  return `https://wa.me/${WHATSMEDI_UNIVERSAL_WHATSAPP_NUMBER.slice(1)}?text=${encodeURIComponent(text)}`;
}
