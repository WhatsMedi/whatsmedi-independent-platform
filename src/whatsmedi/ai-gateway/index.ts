import { AiGateway } from './gateway'
import { OpenAiAdapter } from './providers/openai'
import { GoogleAdapter } from './providers/google'

export const whatsMediAiGateway = new AiGateway([
  new OpenAiAdapter(),
  new GoogleAdapter(),
])
