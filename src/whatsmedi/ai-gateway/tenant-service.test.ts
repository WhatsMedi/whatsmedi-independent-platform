import { describe, expect, it, vi } from 'vitest'
import { TenantAiService } from './tenant-service'
import type { AiGateway } from './gateway'

describe('TenantAiService', () => {
  it('requires tenant AI configuration', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: null,
      error: null,
    })

    const eq = vi.fn(() => ({
      maybeSingle,
    }))

    const select = vi.fn(() => ({
      eq,
    }))

    const from = vi.fn(() => ({
      select,
    }))

    const db = {
      from,
    } as never

    const service = new TenantAiService(db)

    const generate = vi.fn()

    const gateway = {
      generate,
    } as unknown as AiGateway

    await expect(
      service.execute({
        accountId: 'account-1',
        message: 'hello',
        correlationId: 'corr-1',
        gateway,
        managedKeys: {},
      }),
    ).rejects.toThrow('AI configuration not found')

    expect(generate).not.toHaveBeenCalled()
  })
})
