import { AiGateway } from './gateway'
import { OpenAiAdapter } from './providers/openai'
import { GoogleAdapter } from './providers/google'
import { AnthropicAdapter } from './providers/anthropic'

export const whatsMediAiGateway = new AiGateway([
  new OpenAiAdapter(),
  new GoogleAdapter(),
  new AnthropicAdapter(),
])
