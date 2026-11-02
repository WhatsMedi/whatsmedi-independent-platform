export const JOINT_LAUNCH_CONTRACT_VERSION = 'v1' as const;

export const WHATSMEDI_INTEGRATION_PATHS = {
  privateWorkspace: '/api/private-workspace',
  conversations: '/api/v1/conversations',
  providerRequests: '/api/provider/requests',
  healthOs: '/api/v1/health-os',
  earlyAccess: '/api/v1/early-access/registrations',
  events: '/api/v1/integrations/whatsmedi/events',
} as const;

const FORBIDDEN_KEYS = new Set([
  'service_role',
  'service_role_key',
  'password',
  'refresh_token',
  'access_token',
  'authorization',
]);

/**
 * Integration payloads may carry opaque references and bounded intent only.
 * Secrets, raw credentials and bearer tokens must never cross the boundary.
 */
export function containsForbiddenIntegrationKey(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if (Array.isArray(value)) return value.some(containsForbiddenIntegrationKey);

  return Object.entries(value).some(([key, nested]) => {
    if (FORBIDDEN_KEYS.has(key.toLowerCase())) return true;
    return containsForbiddenIntegrationKey(nested);
  });
}
