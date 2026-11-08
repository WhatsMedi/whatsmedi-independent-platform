import Link from "next/link";
import { PLG_JOURNEYS } from "./plg-contract";

export function PlgJourney({ audience }: { audience: keyof typeof PLG_JOURNEYS }) {
  const journey = PLG_JOURNEYS[audience];
  return <section aria-label={`${audience} self-service journey`} className="my-8 rounded-2xl border border-slate-200 p-6">
    <h2 className="text-2xl font-semibold">{journey.title}</h2>
    <ol className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{journey.steps.map((step, index) => <li key={step} className="rounded-xl bg-slate-50 p-4 text-sm"><span className="mr-2 font-semibold text-teal-700">{index + 1}.</span>{step}</li>)}</ol>
    <p className="mt-4 text-sm leading-6 text-slate-600">{journey.availability}</p>
    <Link href={journey.entry.href} className="mt-5 inline-flex rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white">{journey.entry.label}</Link>
  </section>;
}
