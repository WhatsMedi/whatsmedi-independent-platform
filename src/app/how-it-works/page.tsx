import type { Metadata } from "next";
import { PublicPage } from "@/whatsmedi/website/public-site";
import { PlgJourney } from "@/whatsmedi/website/plg-journey";
export const metadata: Metadata = { title: 'How it works' + " | WhatsMedi", robots: { index: false, follow: false } };
export default function Page() { return <PublicPage eyebrow={'How it works'} title={'One relationship, from question to follow-up.'} summary={'Start on WhatsApp or secure web. Supported actions continue through the same governed healthcare journey.'}><PlgJourney audience="seeker"/><PlgJourney audience="provider"/></PublicPage>; }
