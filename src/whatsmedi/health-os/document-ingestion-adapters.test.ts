import { randomUUID } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { authorizeAccountAccess } from '../operations/account-authorization';
import {
  DeterministicHealthVaultExtractorAdapter,
  DeterministicHealthVaultScannerAdapter,
  HealthVaultExtractorAuthorityRunner,
  HealthVaultIngestionAuthorityError,
  HealthVaultScannerAuthorityRunner,
} from './document-ingestion-adapters';

function accountClient(accountId: string) {
  const row = { account_id: accountId, account_role: 'owner' };
  const maybeSingle = vi.fn(async () => ({ data: row, error: null }));
  const eq = vi.fn(() => ({ eq, maybeSingle }));
  const select = vi.fn(() => ({ eq }));
  return { from: vi.fn(() => ({ select })) };
}

async function actor() {
  const accountId = randomUUID();
  const authorization = await authorizeAccountAccess(accountClient(accountId) as never, {
    userId: randomUUID(),
    minimumRole: 'owner',
  });
  return { accountId, authorization };
}

function job(accountId: string) {
  return {
    personId: randomUUID() as never,
    documentId: randomUUID(),
    versionId: randomUUID(),
    versionSha256: 'a'.repeat(64),
    mimeType: 'application/pdf' as const,
    byteSize: 1024,
    privateObjectReference: `health-vault/${accountId}/sealed-object`,
    commandKey: 'synthetic-ingestion-job-0001',
  };
}

describe('Health Vault scanner/extractor adapter boundary', () => {
  it('uses a server-owned scanner adapter and persists only opaque terminal scan evidence', async () => {
    const { accountId, authorization } = await actor();
    const vault = { attestScan: vi.fn(async () => ({ accepted: true })) };
    const runner = new HealthVaultScannerAuthorityRunner(
      authorization,
      'synthetic_scanner',
      new DeterministicHealthVaultScannerAdapter({
        status: 'clean',
        scannerProvider: 'synthetic_scanner',
        scannerVersion: 'v1',
        scannerReference: 'opaque-job-42',
        reasonCode: 'clean',
      }),
      vault
    );

    await runner.scanAndAttest(job(accountId));
    expect(vault.attestScan).toHaveBeenCalledWith(
      authorization,
      expect.objectContaining({
        scanStatus: 'clean',
        scannerAuthorityId: 'synthetic_scanner',
        scannerReference: 'synthetic_scanner@v1:opaque-job-42',
      })
    );
    expect(JSON.stringify(vault.attestScan.mock.calls)).not.toContain('privateObjectReference');
  });

  it('refuses extractor execution unless the durable scan status is clean', async () => {
    const { accountId, authorization } = await actor();
    const extractor = new DeterministicHealthVaultExtractorAdapter({
      extractorName: 'synthetic_extractor',
      extractorVersion: 'v1',
      status: 'completed',
      subjectMatchStatus: 'matched',
      pages: [{ pageNumber: 1 }],
      findings: [],
    });
    const vault = {
      addPage: vi.fn(),
      recordExtraction: vi.fn(),
      recordFinding: vi.fn(),
    };
    const runner = new HealthVaultExtractorAuthorityRunner(
      authorization,
      extractor,
      vault
    );

    await expect(
      runner.extractSafe(job(accountId), 'rejected' as never)
    ).rejects.toBeInstanceOf(HealthVaultIngestionAuthorityError);
    expect(vault.addPage).not.toHaveBeenCalled();
    expect(vault.recordExtraction).not.toHaveBeenCalled();
    expect(vault.recordFinding).not.toHaveBeenCalled();
  });

  it('records page-cited deterministic extraction only through the server authority port', async () => {
    const { accountId, authorization } = await actor();
    const extractionId = randomUUID();
    const vault = {
      addPage: vi.fn(async () => ({ accepted: true })),
      recordExtraction: vi.fn(async () => ({ extractionId })),
      recordFinding: vi.fn(async () => ({ accepted: true })),
    };
    const runner = new HealthVaultExtractorAuthorityRunner(
      authorization,
      new DeterministicHealthVaultExtractorAdapter({
        extractorName: 'synthetic_extractor',
        extractorVersion: 'v1',
        status: 'completed',
        subjectMatchStatus: 'matched',
        pages: [{ pageNumber: 1, pageSha256: 'b'.repeat(64) }],
        findings: [
          {
            findingType: 'value',
            label: 'Synthetic result',
            valueText: '7.2',
            unit: 'unit',
            printedRange: '4.0-8.0',
            sourcePage: 1,
            sourceLocator: { kind: 'text-range', start: 10, end: 13 },
          },
        ],
      }),
      vault
    );

    await runner.extractSafe(job(accountId), 'clean');
    expect(vault.addPage).toHaveBeenCalledWith(
      authorization,
      expect.objectContaining({ pageNumber: 1, pageSha256: 'b'.repeat(64) })
    );
    expect(vault.recordExtraction).toHaveBeenCalledWith(
      authorization,
      expect.objectContaining({ pageCount: 1, status: 'completed' })
    );
    expect(vault.recordFinding).toHaveBeenCalledWith(
      authorization,
      expect.objectContaining({
        extractionId,
        sourcePage: 1,
        sourceLocator: { kind: 'text-range', start: 10, end: 13 },
      })
    );
  });
});
