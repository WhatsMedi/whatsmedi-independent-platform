import { describe, expect, it } from "vitest";
import {
  HEALTHCARE_ACTION_CATALOG,
  HealthcareActionCatalog,
} from "./action-catalog";

describe("MedCareGPT Healthcare Action Catalog", () => {
  it("contains the core healthcare action surface", () => {
    const catalog = new HealthcareActionCatalog();

    expect(catalog.has("health.information.explain")).toBe(true);
    expect(catalog.has("health.assessment.run")).toBe(true);
    expect(catalog.has("provider.search")).toBe(true);
    expect(catalog.has("diagnostics.book")).toBe(true);
    expect(catalog.has("appointment.create")).toBe(true);
    expect(catalog.has("pharmacy.order")).toBe(true);
    expect(catalog.has("followup.schedule")).toBe(true);
    expect(catalog.has("family.care.coordinate")).toBe(true);
    expect(catalog.has("human.support.request")).toBe(true);
  });

  it("keeps action identifiers unique", () => {
    const ids = HEALTHCARE_ACTION_CATALOG.map(
      (item) => item.actionId,
    );

    expect(new Set(ids).size).toBe(ids.length);
  });

  it("returns actions by domain", () => {
    const catalog = new HealthcareActionCatalog();

    const appointments = catalog.byDomain("appointments");

    expect(
      appointments.map((item) => item.actionId),
    ).toEqual([
      "appointment.create",
      "appointment.reschedule",
      "appointment.cancel",
    ]);
  });

  it("marks transactional actions with confirmation requirements", () => {
    const catalog = new HealthcareActionCatalog();

    const appointment = catalog.get("appointment.create");
    const pharmacy = catalog.get("pharmacy.order");

    expect(appointment?.requiresConfirmation).toBe(true);
    expect(pharmacy?.requiresConfirmation).toBe(true);
    expect(pharmacy?.risk).toBe("high");
  });

  it("marks human escalation explicitly", () => {
    const catalog = new HealthcareActionCatalog();

    const escalation = catalog.get(
      "human.support.request",
    );

    expect(escalation?.humanReviewRequired).toBe(true);
    expect(escalation?.requiresConsent).toBe(true);
    expect(escalation?.risk).toBe("high");
  });

  it("supports catalog inspection", () => {
    const catalog = new HealthcareActionCatalog();

    expect(catalog.list().length).toBe(
      HEALTHCARE_ACTION_CATALOG.length,
    );

    expect(
      catalog.byDomain("diagnostics").length,
    ).toBeGreaterThan(0);
  });
});
