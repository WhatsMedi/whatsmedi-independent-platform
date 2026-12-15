import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Ask WhatsMedi | Quick Start',
  description: 'Choose a path for yourself, your family or your healthcare organisation and continue to WhatsMedi on WhatsApp.',
  robots: { index: false, follow: false },
};

export default function StartLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
