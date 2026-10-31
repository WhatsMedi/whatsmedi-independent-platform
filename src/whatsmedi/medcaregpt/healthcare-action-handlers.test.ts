import { describe, expect, it } from "vitest";
import {
  createHealthcareActionHandlers,
} from "./healthcare-action-handlers";

describe("MedCareGPT healthcare action handlers", () => {
  const handlers = createHealthcareActionHandlers(
    {
      providers: {
        async search(request) {
          return [
            {
              providerId: "P1",
              name: "Test Clinic",
              providerType: "clinic",
              specialties: [request.specialty ?? "General Medicine"],
              city: request.city ?? "Noida",
              verified: true,
              active: true,
            },
          ];
        },
      },

      diagnostics: {
        async search() {
          return [
            {
              diagnosticId: "D1",
              name: "Test Diagnostics",
              tests: ["CBC"],
              city: "Noida",
              homeCollection: true,
              verified: true,
              active: true,
            },
          ];
        },
      },

      pharmacies: {
        async search() {
          return [
            {
              pharmacyId: "PH1",
              name: "Test Pharmacy",
              city: "Noida",
              delivery: true,
              verified: true,
              active: true,
            },
          ];
        },
      },
    },
    {
      appointments: {
        async create(request) {
          return {
            appointmentId: "APT-001",
            providerId: request.providerId,
            personId: request.personId,
            status: "confirmed",
            requestedDate: request.requestedDate,
            requestedTime: request.requestedTime,
          };
        },
      },

      diagnosticBookings: {
        async create(request) {
          return {
            bookingId: "DB-001",
            diagnosticId: request.diagnosticId,
            personId: request.personId,
            test: request.test,
            status: "confirmed",
            requestedDate: request.requestedDate,
          };
        },
      },
    },
  );

  it("connects provider search", async () => {
    const result = await handlers.providerSearch.execute({
      request: {
        actionId: "provider.search",
        capability: "provider.search",
        accountId: "A1",
        personId: "P1",
        correlationId: "C1",
        idempotencyKey: "I1",
        input: {
          specialty: "Cardiology",
          city: "Noida",
        },
        consentGranted: false,
        userConfirmed: false,
      },
      risk: "low",
      timestamp: "2026-09-22T16:00:00.000Z",
    });

    expect(result.message).toContain("1");
  });

  it("connects diagnostic search", async () => {
    const result =
      await handlers.diagnosticSearch.execute({
        request: {
          actionId: "diagnostics.search",
          capability: "diagnostics.search",
          accountId: "A1",
          personId: "P1",
          correlationId: "C2",
          idempotencyKey: "I2",
          input: {
            test: "CBC",
            city: "Noida",
          },
          consentGranted: false,
          userConfirmed: false,
        },
        risk: "low",
        timestamp: "2026-09-22T16:00:00.000Z",
      });

    expect(result.message).toContain("1");
  });

  it("connects pharmacy search", async () => {
    const result =
      await handlers.pharmacySearch.execute({
        request: {
          actionId: "pharmacy.search",
          capability: "pharmacy.search",
          accountId: "A1",
          personId: "P1",
          correlationId: "C3",
          idempotencyKey: "I3",
          input: {
            medicine: "metformin",
            city: "Noida",
          },
          consentGranted: false,
          userConfirmed: false,
        },
        risk: "low",
        timestamp: "2026-09-22T16:00:00.000Z",
      });

    expect(result.message).toContain("1");
  });

  it("connects appointment creation", async () => {
    const result =
      await handlers.appointmentCreate.execute({
        request: {
          actionId: "appointment.create",
          capability: "appointment.create",
          accountId: "A1",
          personId: "P1",
          correlationId: "C4",
          idempotencyKey: "I4",
          input: {
            providerId: "PROV-1",
            personId: "P1",
            requestedDate: "2026-09-25",
            requestedTime: "10:00",
          },
          consentGranted: true,
          userConfirmed: true,
        },
        risk: "moderate",
        timestamp: "2026-09-22T16:00:00.000Z",
      });

    expect(result.data).toMatchObject({
      appointmentId: "APT-001",
      status: "confirmed",
    });
  });

  it("connects diagnostic booking", async () => {
    const result =
      await handlers.diagnosticBook.execute({
        request: {
          actionId: "diagnostics.book",
          capability: "diagnostics.book",
          accountId: "A1",
          personId: "P1",
          correlationId: "C5",
          idempotencyKey: "I5",
          input: {
            diagnosticId: "D1",
            personId: "P1",
            test: "CBC",
          },
          consentGranted: true,
          userConfirmed: true,
        },
        risk: "moderate",
        timestamp: "2026-09-22T16:00:00.000Z",
      });

    expect(result.data).toMatchObject({
      bookingId: "DB-001",
      status: "confirmed",
    });
  });

  it("rejects incomplete appointment input", async () => {
    await expect(
      handlers.appointmentCreate.execute({
        request: {
          actionId: "appointment.create",
          capability: "appointment.create",
          accountId: "A1",
          personId: "P1",
          correlationId: "C6",
          idempotencyKey: "I6",
          input: {},
          consentGranted: true,
          userConfirmed: true,
        },
        risk: "moderate",
        timestamp: "2026-09-22T16:00:00.000Z",
      }),
    ).rejects.toThrow("providerId and personId are required");
  });

  it("executes provider.search through the provider directory", async () => {
    const result = await handlers.providerSearch.execute({
      request: {
        actionId: "provider.search",
        capability: "provider.search",
        accountId: "A1",
        personId: "P1",
        correlationId: "C-PROVIDER-001",
        idempotencyKey: "I-PROVIDER-001",
        input: {},
        consentGranted: true,
        userConfirmed: false,
      },
      risk: "low",
      timestamp: "2026-09-22T16:00:00.000Z",
    });

    expect(result.data).toBeDefined();
  });
});
