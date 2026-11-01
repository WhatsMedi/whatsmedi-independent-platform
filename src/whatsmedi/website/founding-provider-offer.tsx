import Link from "next/link";
import { FOUNDING_PROVIDER_OFFER, UNIVERSAL_PROVIDER_TRIAL } from "@/whatsmedi/provider-experience/founding-offer";

type FoundingProviderOfferProps = {
  compact?: boolean;
  categoryLabel?: string;
};

/** Shared, truthful provider acquisition offer. Rendering never creates an entitlement. */
export function FoundingProviderOffer({ compact = false, categoryLabel }: FoundingProviderOfferProps) {
  return (
    <section
      aria-labelledby="founding-provider-offer-title"
      className={compact ? "rounded-2xl border border-teal-200 bg-teal-50 p-5" : "rounded-2xl border border-teal-200 bg-teal-50 p-6"}
      data-provider-offer="universal-15-day-trial"
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-teal-800">Provider offer{categoryLabel ? ` · ${categoryLabel}` : ""}</p>
      <h2 id="founding-provider-offer-title" className={compact ? "mt-2 text-xl font-semibold" : "mt-2 text-2xl font-semibold"}>
        {UNIVERSAL_PROVIDER_TRIAL.name}
      </h2>
      <p className="mt-2 text-sm font-semibold text-slate-900">
        Founding 1,000 Providers — {FOUNDING_PROVIDER_OFFER.discountPercent}% Off Your First Year
      </p>
      <div className="mt-3 grid gap-2 text-sm leading-6 text-slate-700">
        <p><strong>Supported categories:</strong> a verified organisation may receive a server-authorized Digital Space trial after approval and activation.</p>
        <p><strong>Unsupported categories:</strong> restricted preview or Early Access only; no privileged provider access is granted.</p>
        <p>The trial clock starts only at server-authorized activation, never at signup. The Founding 1,000 discount is separate, subject to verification and promotion terms; no award or billing redemption is active in this preview.</p>
      </div>
      <Link href="/signup?role=provider" className="mt-5 inline-flex rounded-xl bg-slate-950 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800">
        Join as a Provider
      </Link>
    </section>
  );
}
