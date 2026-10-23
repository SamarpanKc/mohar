import { bindOwner } from './local';
import { clearGmailAccess } from './google';
import { supabase } from '@/sync/client';

export type AuthResult = 'signedIn' | 'confirmEmail' | 'invalid' | 'unavailable' | 'failed' | 'wrongAccount';

/** Credentials go to Auth only. No transaction or message content is sent. */
export async function authenticate(mode: 'signin' | 'signup', email: string, password: string): Promise<AuthResult> {
  if (!supabase) return 'unavailable';
  try {
    const result = mode === 'signin'
      ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
      : await supabase.auth.signUp({ email: email.trim(), password });
    if (result.error) return result.error.code === 'invalid_credentials' ? 'invalid' : 'failed';
    if (result.data.session && !bindOwner(result.data.session.user.id)) {
      await supabase.auth.signOut({ scope: 'local' });
      return 'wrongAccount';
    }
    return result.data.session ? 'signedIn' : 'confirmEmail';
  } catch {
    return 'failed';
  }
}

export async function signOut(): Promise<void> {
 clearGmailAccess();
 const result = await supabase?.auth.signOut({ scope: 'local' });
 if (result?.error) throw new Error('signout_failed');
}
