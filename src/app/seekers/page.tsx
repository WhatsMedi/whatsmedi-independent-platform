import { PlgJourney } from "@/whatsmedi/website/plg-journey";
import type { Metadata } from "next";
import Link from "next/link";
import { Journey, PreviewNotice, PublicPage } from "@/whatsmedi/website/public-site";
import {
  SEEKER_CONSENT_GUARDRAIL,
  SEEKER_SAFE_PATH,
  SEEKER_URGENT_CARE_NOTICE,
} from "@/whatsmedi/website/seeker-public-contract";
import { ContinuityReadback } from "./continuity-readback";

export const metadata: Metadata = { title: "For Seekers | WhatsMedi™", robots: { index: false, follow: false } };
export default function SeekersPage(){return <PublicPage eyebrow="For seekers and families" title="Start with a clearer healthcare next step." summary="WhatsMedi Health is intended to help seekers understand information and navigate future supported care experiences."><div className="grid gap-5 lg:grid-cols-2"><Journey title="A seeker journey" steps={SEEKER_SAFE_PATH}/><article className="rounded-2xl border border-slate-200 p-6"><h2 className="text-xl font-semibold">Available honestly</h2><p className="mt-3 text-sm leading-6 text-slate-600">The public site does not diagnose, treat, book appointments, or create a medical record. The private workspace is a restricted synthetic test preview.</p><Link href="/whatsmedi-ai" className="mt-6 inline-flex text-sm font-semibold text-teal-700">Open private workspace preview</Link></article></div><ContinuityReadback/><section className="mt-8 rounded-2xl border border-slate-200 p-6"><h2 className="text-xl font-semibold">One continuing, consent-aware journey.</h2><p className="mt-3 text-sm leading-6 text-slate-600">{SEEKER_CONSENT_GUARDRAIL}</p></section><aside className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm leading-6 text-slate-800" aria-label="Urgent care notice">{SEEKER_URGENT_CARE_NOTICE}</aside><PlgJourney audience="seeker"/><PreviewNotice/></PublicPage>}
