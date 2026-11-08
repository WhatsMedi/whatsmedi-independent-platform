import type { AccountRole } from '@/lib/auth/roles'

export function isApprovedDeveloperAccount(accountId: string, role: AccountRole, configured = process.env.WHATSMEDI_DEVELOPER_ACCOUNT_IDS ?? '') {
  const allowed = configured.split(',').map((item) => item.trim()).filter(Boolean)
  return allowed.includes(accountId) && (role === 'owner' || role === 'admin')
}
