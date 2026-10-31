import { vi } from 'vitest';

// Fixture clients supply their own in-process SQL transport; external fetch is forbidden.
vi.stubGlobal('fetch', async () => {
  throw new Error('External network forbidden in synthetic B2B proof');
});
