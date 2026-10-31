export type LegacyPharmacyRoute = {
  legacyPath: string;
  targetPath: string;
  classification: "existing-equivalent" | "restricted-workflow" | "canonical-redirect";
  status: "TESTED" | "UNAVAILABLE";
};

/**
 * Canonical map for the recovered Pharmacy pages. Static legacy files are not
 * copied into the Next.js app; each URL is either an existing shared contract
 * or an explicit restricted boundary.
 */
export const LEGACY_PHARMACY_ROUTES: LegacyPharmacyRoute[] = [
  { legacyPath: "/pharmacy", targetPath: "/providers/pharmacies", classification: "existing-equivalent", status: "TESTED" },
  { legacyPath: "/find-pharmacy", targetPath: "/providers/pharmacies", classification: "canonical-redirect", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy-network", targetPath: "/providers/pharmacies", classification: "canonical-redirect", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy-marketplace", targetPath: "/providers/pharmacies", classification: "canonical-redirect", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy-ai", targetPath: "/providers/pharmacies", classification: "canonical-redirect", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy-partners", targetPath: "/providers/pharmacies", classification: "canonical-redirect", status: "UNAVAILABLE" },
  { legacyPath: "/my-pharmacy", targetPath: "/pharmacy", classification: "existing-equivalent", status: "TESTED" },
  { legacyPath: "/pharmacy/request", targetPath: "/pharmacy/request", classification: "existing-equivalent", status: "TESTED" },
  { legacyPath: "/pharmacy/order", targetPath: "/pharmacy/order", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/upload", targetPath: "/pharmacy/upload", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/medicine-list", targetPath: "/pharmacy/medicine-list", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/review", targetPath: "/pharmacy/review", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/quote", targetPath: "/pharmacy/quote", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/quote-expired", targetPath: "/pharmacy/quote-expired", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/checkout", targetPath: "/pharmacy/checkout", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/payment/success", targetPath: "/pharmacy/payment/success", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/payment/failed", targetPath: "/pharmacy/payment/failed", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/cancelled", targetPath: "/pharmacy/cancelled", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/orders", targetPath: "/pharmacy/orders", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/track", targetPath: "/pharmacy/track", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/find-order", targetPath: "/pharmacy/find-order", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/refund-status", targetPath: "/pharmacy/refund-status", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/refill", targetPath: "/pharmacy/refill", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/reorder", targetPath: "/pharmacy/reorder", classification: "restricted-workflow", status: "UNAVAILABLE" },
  { legacyPath: "/pharmacy/resume", targetPath: "/pharmacy/resume", classification: "restricted-workflow", status: "UNAVAILABLE" },
];

export function legacyPharmacyRoute(path: string) {
  return LEGACY_PHARMACY_ROUTES.find((route) => route.legacyPath === path);
}
