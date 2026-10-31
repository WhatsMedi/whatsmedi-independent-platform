export type RuntimeEnvironment = Record<string, string | undefined>;

export class RuntimeConfigurationError extends Error {
  constructor(readonly missingOrInvalid: string[]) {
    super(`Invalid production configuration: ${missingOrInvalid.join(', ')}`);
    this.name = 'RuntimeConfigurationError';
  }
}

/** Validate server-only configuration without ever including values in errors. */
export function validateProductionEnvironment(
  env: RuntimeEnvironment = process.env,
): void {
  const invalid: string[] = [];
  const required = [
    'NEXT_PUBLIC_SUPABASE_URL',
    'NEXT_PUBLIC_SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'ENCRYPTION_KEY',
    'REDIS_URL',
  ];

  for (const name of required) {
    if (!env[name]?.trim()) invalid.push(name);
  }

  if (env.ENCRYPTION_KEY && !/^[a-f0-9]{64}$/i.test(env.ENCRYPTION_KEY)) {
    invalid.push('ENCRYPTION_KEY (expected 64 hexadecimal characters)');
  }
  if (env.ENCRYPTION_KEY_PREVIOUS && !/^[a-f0-9]{64}$/i.test(env.ENCRYPTION_KEY_PREVIOUS)) {
    invalid.push('ENCRYPTION_KEY_PREVIOUS (expected 64 hexadecimal characters)');
  }
  if (
    env.ENCRYPTION_KEY &&
    env.ENCRYPTION_KEY_PREVIOUS &&
    /^[a-f0-9]{64}$/i.test(env.ENCRYPTION_KEY) &&
    /^[a-f0-9]{64}$/i.test(env.ENCRYPTION_KEY_PREVIOUS) &&
    env.ENCRYPTION_KEY.toLowerCase() === env.ENCRYPTION_KEY_PREVIOUS.toLowerCase()
  ) {
    invalid.push('ENCRYPTION_KEY_PREVIOUS (must differ from ENCRYPTION_KEY)');
  }

  for (const name of ['NEXT_PUBLIC_SUPABASE_URL', 'REDIS_URL'] as const) {
    const value = env[name];
    if (!value) continue;
    try {
      const parsed = new URL(value);
      const privateRedisHosts = new Set([
        'localhost',
        '127.0.0.1',
        '::1',
        'redis',
        'redis.railway.internal',
      ]);
      const allowed = name === 'REDIS_URL'
        ? (parsed.protocol === 'rediss:' || (parsed.protocol === 'redis:' && privateRedisHosts.has(parsed.hostname))
          ? ['redis:', 'rediss:']
          : ['rediss:'])
        : ['https:'];
      if (!allowed.includes(parsed.protocol)) invalid.push(`${name} (invalid scheme)`);
      if (!parsed.hostname) invalid.push(`${name} (missing host)`);
    } catch {
      invalid.push(`${name} (invalid URL)`);
    }
  }

  if (invalid.length) throw new RuntimeConfigurationError([...new Set(invalid)]);
}

/** Meta webhooks stay unavailable until a real app secret is configured. */
export function isMetaIntegrationConfigured(
  env: RuntimeEnvironment = process.env,
): boolean {
  return Boolean(env.META_APP_SECRET?.split(',').some((secret) => secret.trim()));
}
