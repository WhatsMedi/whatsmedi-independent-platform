export interface ProviderSearchRequest {
  specialty?: string;
  city?: string;
  locality?: string;
  providerType?: string;
  query?: string;
}

export interface ProviderRecord {
  providerId: string;
  name: string;
  providerType: string;
  specialties: readonly string[];
  city: string;
  locality?: string;
  verified: boolean;
  active: boolean;
}

export interface DiagnosticSearchRequest {
  test?: string;
  city?: string;
  locality?: string;
  homeCollection?: boolean;
}

export interface DiagnosticRecord {
  diagnosticId: string;
  name: string;
  tests: readonly string[];
  city: string;
  locality?: string;
  homeCollection: boolean;
  verified: boolean;
  active: boolean;
}

export interface PharmacySearchRequest {
  medicine?: string;
  city?: string;
  locality?: string;
}

export interface PharmacyRecord {
  pharmacyId: string;
  name: string;
  city: string;
  locality?: string;
  delivery: boolean;
  verified: boolean;
  active: boolean;
}

export interface ProviderDirectoryAdapter {
  search(
    request: ProviderSearchRequest,
  ): Promise<readonly ProviderRecord[]>;
}

export interface DiagnosticDirectoryAdapter {
  search(
    request: DiagnosticSearchRequest,
  ): Promise<readonly DiagnosticRecord[]>;
}

export interface PharmacyDirectoryAdapter {
  search(
    request: PharmacySearchRequest,
  ): Promise<readonly PharmacyRecord[]>;
}

export interface HealthcareDirectory {
  providers: ProviderDirectoryAdapter;
  diagnostics: DiagnosticDirectoryAdapter;
  pharmacies: PharmacyDirectoryAdapter;
}

export class InMemoryProviderDirectory
  implements ProviderDirectoryAdapter
{
  constructor(
    private readonly records: readonly ProviderRecord[],
  ) {}

  async search(
    request: ProviderSearchRequest,
  ): Promise<readonly ProviderRecord[]> {
    const query = request.query?.toLowerCase();

    return this.records.filter((provider) => {
      if (!provider.active) return false;
      if (!provider.verified) return false;

      if (
        request.city &&
        provider.city.toLowerCase() !==
          request.city.toLowerCase()
      ) {
        return false;
      }

      if (
        request.locality &&
        provider.locality?.toLowerCase() !==
          request.locality.toLowerCase()
      ) {
        return false;
      }

      if (
        request.providerType &&
        provider.providerType.toLowerCase() !==
          request.providerType.toLowerCase()
      ) {
        return false;
      }

      if (
        request.specialty &&
        !provider.specialties.some(
          (specialty) =>
            specialty.toLowerCase() ===
            request.specialty!.toLowerCase(),
        )
      ) {
        return false;
      }

      if (
        query &&
        !(
          provider.name.toLowerCase().includes(query) ||
          provider.specialties.some((specialty) =>
            specialty.toLowerCase().includes(query),
          )
        )
      ) {
        return false;
      }

      return true;
    });
  }
}

export class InMemoryDiagnosticDirectory
  implements DiagnosticDirectoryAdapter
{
  constructor(
    private readonly records: readonly DiagnosticRecord[],
  ) {}

  async search(
    request: DiagnosticSearchRequest,
  ): Promise<readonly DiagnosticRecord[]> {
    const test = request.test?.toLowerCase();

    return this.records.filter((diagnostic) => {
      if (!diagnostic.active) return false;
      if (!diagnostic.verified) return false;

      if (
        request.city &&
        diagnostic.city.toLowerCase() !==
          request.city.toLowerCase()
      ) {
        return false;
      }

      if (
        request.locality &&
        diagnostic.locality?.toLowerCase() !==
          request.locality.toLowerCase()
      ) {
        return false;
      }

      if (
        request.homeCollection !== undefined &&
        diagnostic.homeCollection !==
          request.homeCollection
      ) {
        return false;
      }

      if (
        test &&
        !diagnostic.tests.some((item) =>
          item.toLowerCase().includes(test),
        )
      ) {
        return false;
      }

      return true;
    });
  }
}

export class InMemoryPharmacyDirectory
  implements PharmacyDirectoryAdapter
{
  constructor(
    private readonly records: readonly PharmacyRecord[],
  ) {}

  async search(
    request: PharmacySearchRequest,
  ): Promise<readonly PharmacyRecord[]> {
    const medicine = request.medicine?.toLowerCase();

    return this.records.filter((pharmacy) => {
      if (!pharmacy.active) return false;
      if (!pharmacy.verified) return false;

      if (
        request.city &&
        pharmacy.city.toLowerCase() !==
          request.city.toLowerCase()
      ) {
        return false;
      }

      if (
        request.locality &&
        pharmacy.locality?.toLowerCase() !==
          request.locality.toLowerCase()
      ) {
        return false;
      }

      // Medicine inventory belongs to the transactional
      // pharmacy adapter; directory search only resolves
      // eligible pharmacies.
      void medicine;

      return true;
    });
  }
}
