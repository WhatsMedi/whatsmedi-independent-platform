import type {
  ActionHandler,
} from "./action-execution";

import type {
  DiagnosticDirectoryAdapter,
  DiagnosticSearchRequest,
  PharmacyDirectoryAdapter,
  PharmacySearchRequest,
  ProviderDirectoryAdapter,
  ProviderSearchRequest,
} from "./healthcare-adapters";

export interface AppointmentBookingRequest {
  providerId: string;
  personId: string;
  requestedDate?: string;
  requestedTime?: string;

  // Production CRM transaction context.
  // Optional to preserve existing action/unit-test callers.
  accountId?: string;
  contactId?: string;
  appointmentType?: string;
  scheduledAt?: string;
  executionId?: string;
}

export interface AppointmentRecord {
  appointmentId: string;
  providerId: string;
  personId: string;
  status: "confirmed" | "pending" | "accepted" | "rejected" | "failed";
  requestedDate?: string;
  requestedTime?: string;
}

export interface AppointmentAdapter {
  create(
    request: AppointmentBookingRequest,
  ): Promise<AppointmentRecord>;
}

export interface DiagnosticBookingRequest {
  diagnosticId: string;
  personId: string;
  test: string;
  requestedDate?: string;
}

export interface DiagnosticBookingRecord {
  bookingId: string;
  diagnosticId: string;
  personId: string;
  test: string;
  status: "confirmed" | "pending";
  requestedDate?: string;
}

export interface DiagnosticBookingAdapter {
  create(
    request: DiagnosticBookingRequest,
  ): Promise<DiagnosticBookingRecord>;
}

export interface HealthcareActionHandlers {
  providerSearch: ActionHandler;
  diagnosticSearch: ActionHandler;
  pharmacySearch: ActionHandler;
  appointmentCreate: ActionHandler;
  diagnosticBook: ActionHandler;
}

export function createHealthcareActionHandlers(
  directories: {
    providers: ProviderDirectoryAdapter;
    diagnostics: DiagnosticDirectoryAdapter;
    pharmacies: PharmacyDirectoryAdapter;
  },
  transactions: {
    appointments: AppointmentAdapter;
    diagnosticBookings: DiagnosticBookingAdapter;
  },
): HealthcareActionHandlers {

  const providerSearch: ActionHandler = {
    async execute(context) {
      const request =
        context.request.input as ProviderSearchRequest;

      const providers = await directories.providers.search(
        request,
      );

      return {
        message: `${providers.length} eligible provider(s) found.`,
        data: {
          providers,
        },
      };
    },
  };

  const diagnosticSearch: ActionHandler = {
    async execute(context) {
      const request =
        context.request.input as DiagnosticSearchRequest;

      const diagnostics =
        await directories.diagnostics.search(request);

      return {
        message: `${diagnostics.length} eligible diagnostic service(s) found.`,
        data: {
          diagnostics,
        },
      };
    },
  };

  const pharmacySearch: ActionHandler = {
    async execute(context) {
      const request =
        context.request.input as PharmacySearchRequest;

      const pharmacies =
        await directories.pharmacies.search(request);

      return {
        message: `${pharmacies.length} eligible pharmacy(ies) found.`,
        data: {
          pharmacies,
        },
      };
    },
  };

  const appointmentCreate: ActionHandler = {
    async execute(context) {
      const request =
        context.request.input as AppointmentBookingRequest;

      if (!request.providerId || !request.personId) {
        throw new Error(
          "providerId and personId are required.",
        );
      }

      const transactionRequest: AppointmentBookingRequest = {
        ...request,
        accountId: context.request.accountId,
        personId: context.request.personId,
        executionId: context.request.executionId,
        scheduledAt:
          request.scheduledAt ??
          (request.requestedDate
            ? `${request.requestedDate}T${request.requestedTime ?? "09:00"}:00`
            : undefined),
        appointmentType:
          request.appointmentType ?? "medcaregpt_appointment",
      };

      const appointment =
        await transactions.appointments.create(transactionRequest);

      return {
        message: `Appointment ${appointment.appointmentId} ${appointment.status}.`,
        data: appointment,
      };
    },
  };

  const diagnosticBook: ActionHandler = {
    async execute(context) {
      const request =
        context.request.input as DiagnosticBookingRequest;

      if (
        !request.diagnosticId ||
        !request.personId ||
        !request.test
      ) {
        throw new Error(
          "diagnosticId, personId and test are required.",
        );
      }

      const booking =
        await transactions.diagnosticBookings.create(
          request,
        );

      return {
        message: `Diagnostic booking ${booking.bookingId} ${booking.status}.`,
        data: booking,
      };
    },
  };

  return {
    providerSearch,
    diagnosticSearch,
    pharmacySearch,
    appointmentCreate,
    diagnosticBook,
  };
}

