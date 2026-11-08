/** Shared public acquisition contract. Never grants identity, trial or paid access. */
export const PLG_JOURNEYS = {
  seeker: {
    title: "Your continuing healthcare relationship",
    steps: ["Ask WhatsMedi", "Receive useful guidance", "Share context with consent", "Confirm a supported care action", "Track verified completion", "Follow up and return"],
    entry: { label: "Ask WhatsMedi", href: "/whatsmedi-ai" },
    availability: "The current public experience is pre-launch. Real care actions require released services, consent and a verified provider.",
  },
  provider: {
    title: "Start with your practice. Grow through useful work.",
    steps: ["Self-register", "Verify organisation and credentials", "Activate permitted services", "Connect eligible WhatsApp", "Respond to and fulfil requests", "Review value and choose a plan"],
    entry: { label: "Join as a provider", href: "/signup?role=provider" },
    availability: "All 14 provider categories may enter the trial funnel. Operational access depends on eligibility and verification; unsupported categories remain in restricted preview or Early Access.",
  },
} as const;

export const PUBLIC_UTILITY_LINKS = [
  { label: "Healthcare on WhatsApp", href: "/whatsapp" },
  { label: "Site map", href: "/site-map" },
  { label: "How it works", href: "/how-it-works" },
  { label: "Plans & pricing", href: "/pricing" },
  { label: "Help", href: "/help" },
  { label: "Service availability", href: "/status" },
] as const;
