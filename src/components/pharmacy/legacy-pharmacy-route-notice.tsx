import Link from "next/link";
import { PreviewNotice, PublicPage } from "@/whatsmedi/website/public-site";

export function LegacyPharmacyRouteNotice({ path }: { path: string }) {
  return (
    <PublicPage
      eyebrow="Pharmacy workflow · controlled local boundary"
      title="This Pharmacy workflow is not active in the public preview"
      summary={`The recovered legacy route ${path} is accounted for in the canonical WhatsMedi Pharmacy map. It requires an authenticated, consented and role-authorized workflow before any request, quote, payment or fulfilment state can be used.`}
    >
      <section className="rounded-2xl border border-slate-200 bg-slate-50 p-6">
        <h2 className="text-xl font-semibold">No transaction was created</h2>
        <p className="mt-3 text-sm leading-6 text-slate-600">Inventory, prescription review, pricing, payment, delivery and refill history are unavailable in this public local preview. This boundary is intentionally fail-closed.</p>
        <div className="mt-5 flex flex-wrap gap-3">
          <Link className="rounded-xl bg-slate-950 px-4 py-2 text-sm font-semibold text-white" href="/providers/pharmacies">View Pharmacy direction</Link>
          <Link className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-800" href="/login">Continue to secure sign-in</Link>
        </div>
      </section>
      <PreviewNotice />
    </PublicPage>
  );
}
