// Deleting your account: the server first, then this phone.
import { wipeThisPhone } from '@/db/wipe';

import { signOut } from './auth';
import { supabase } from './client';
import { track } from '@/lib/analytics';

export type DeleteResult = 'deleted' | 'offline' | 'failed';

/**
 * Deletes the signed-in account and everything synced to it, then clears this
 * phone. Nothing on the phone is touched unless the server delete succeeded.
 */
export async function deleteMyAccount(): Promise<DeleteResult> {
  if (!supabase) return 'failed';
  try {
    const { error } = await supabase.rpc('delete_my_account');
    if (error) return /network|fetch/i.test(error.message) ? 'offline' : 'failed';
  } catch (thrown) {
    return thrown instanceof TypeError ? 'offline' : 'failed';
  }
  track('user_account_deleted');
  // The account is gone, so its session is too; a failed local sign-out changes nothing.
  await signOut().catch(() => undefined);
  await wipeThisPhone();
  return 'deleted';
}
