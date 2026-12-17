import type { SupabaseClient } from '@supabase/supabase-js'

export async function assertConversationInAccount(
  db: SupabaseClient,
  conversationId: string,
  accountId: string,
): Promise<void> {
  const { data, error } = await db
    .from('conversations')
    .select('id')
    .eq('id', conversationId)
    .eq('account_id', accountId)
    .maybeSingle()
  if (error) {
    throw new Error('conversation lookup failed')
  }
  if (!data) {
    throw new Error('conversation not found for this account')
  }
}
