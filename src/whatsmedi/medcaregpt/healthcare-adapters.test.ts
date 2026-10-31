import { describe, expect, it } from "vitest";
import {
  InMemoryDiagnosticDirectory,
  InMemoryPharmacyDirectory,
  InMemoryProviderDirectory,
} from "./healthcare-adapters";

describe("WhatsMedi healthcare adapter layer", () => {
  it("returns only verified active providers", async () => {
    const directory = new InMemoryProviderDirectory([
      {
        providerId: "P1",
        name: "Noida Heart Clinic",
        providerType: "clinic",
        specialties: ["Cardiology"],
        city: "Noida",
        locality: "Sector 62",
        verified: true,
        active: true,
      },
      {
        providerId: "P2",
        name: "Inactive Clinic",
        providerType: "clinic",
        specialties: ["Cardiology"],
        city: "Noida",
        verified: true,
        active: false,
      },
      {
        providerId: "P3",
        name: "Unverified Clinic",
        providerType: "clinic",
        specialties: ["Cardiology"],
        city: "Noida",
        verified: false,
        active: true,
      },
    ]);

    const result = await directory.search({
      specialty: "cardiology",
      city: "Noida",
    });

    expect(result.map((item) => item.providerId)).toEqual(["P1"]);
  });

  it("supports provider locality filtering", async () => {
    const directory = new InMemoryProviderDirectory([
      {
        providerId: "P1",
        name: "Clinic One",
        providerType: "clinic",
        specialties: ["General Medicine"],
        city: "Noida",
        locality: "Sector 62",
        verified: true,
        active: true,
      },
      {
        providerId: "P2",
        name: "Clinic Two",
        providerType: "clinic",
        specialties: ["General Medicine"],
        city: "Noida",
        locality: "Sector 18",
        verified: true,
        active: true,
      },
    ]);

    const result = await directory.search({
      city: "Noida",
      locality: "Sector 62",
    });

    expect(result).toHaveLength(1);
    expect(result[0].providerId).toBe("P1");
  });

  it("filters diagnostic services by test and home collection", async () => {
    const directory = new InMemoryDiagnosticDirectory([
      {
        diagnosticId: "D1",
        name: "Diagnostic Centre One",
        tests: ["CBC", "HbA1c"],
        city: "Noida",
        locality: "Sector 62",
        homeCollection: true,
        verified: true,
        active: true,
      },
      {
        diagnosticId: "D2",
        name: "Diagnostic Centre Two",
        tests: ["MRI"],
        city: "Noida",
        locality: "Sector 62",
        homeCollection: false,
        verified: true,
        active: true,
      },
    ]);

    const result = await directory.search({
      test: "HbA1c",
      homeCollection: true,
    });

    expect(result.map((item) => item.diagnosticId)).toEqual([
      "D1",
    ]);
  });

  it("resolves eligible pharmacies", async () => {
    const directory = new InMemoryPharmacyDirectory([
      {
        pharmacyId: "PH1",
        name: "Health Pharmacy",
        city: "Noida",
        locality: "Sector 62",
        delivery: true,
        verified: true,
        active: true,
      },
      {
        pharmacyId: "PH2",
        name: "Inactive Pharmacy",
        city: "Noida",
        locality: "Sector 62",
        delivery: true,
        verified: true,
        active: false,
      },
    ]);

    const result = await directory.search({
      city: "Noida",
      locality: "Sector 62",
      medicine: "metformin",
    });

    expect(result.map((item) => item.pharmacyId)).toEqual([
      "PH1",
    ]);
  });
});
