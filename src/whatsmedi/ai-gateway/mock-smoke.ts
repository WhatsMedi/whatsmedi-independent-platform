import { AiGateway } from './gateway'
import { MockAiAdapter } from './providers/mock'

async function main() {
  const gateway = new AiGateway([
    new MockAiAdapter(),
  ])

  const result = await gateway.generate(
    {
      accountId: 'test-account',
      provider: 'mock',
      mode: 'managed',
      model: 'whatsmedi-local',
      message: 'What is WhatsMedi?',
      correlationId: 'mock-test-001',
    },
    'local-test-key',
  )

  console.log(JSON.stringify(result, null, 2))
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
