import { bindOwner } from './local';
import { supabase } from '@/sync/client';

/** Where Google sign-in and email links (confirm, password reset) come back: app/auth/callback.tsx. */
export const AUTH_REDIRECT = 'mohar://auth/callback';

export type AuthResult = 'signedIn' | 'confirmEmail' | 'invalid' | 'unavailable' | 'failed' | 'wrongAccount';
export type EmailResult = 'sent' | 'tooSoon' | 'unavailable' | 'failed';
export type PasswordResult = 'saved' | 'weak' | 'same' | 'expired' | 'unavailable' | 'failed';

/** Credentials go to Auth only. No transaction or message content is sent. */
export async function authenticate(mode: 'signin' | 'signup', email: string, password: string): Promise<AuthResult> {
  if (!supabase) return 'unavailable';
  try {
    const result = mode === 'signin'
      ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
      : await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: AUTH_REDIRECT } });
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

const emailError = (code?: string): EmailResult =>
  code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit' ? 'tooSoon' : 'failed';

// Email links finish on the phone that asked for them: the PKCE code is kept here.

/** Sends the confirm-email link again. */
export async function resendConfirmation(email: string): Promise<EmailResult> {
  if (!supabase) return 'unavailable';
  try {
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: AUTH_REDIRECT } });
    return error ? emailError(error.code) : 'sent';
  } catch {
    return 'failed';
  }
}

/** Emails a reset link. Auth answers the same for unknown addresses, so nobody can probe which emails have accounts. */
export async function sendPasswordReset(email: string): Promise<EmailResult> {
  if (!supabase) return 'unavailable';
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: AUTH_REDIRECT });
    return error ? emailError(error.code) : 'sent';
  } catch {
    return 'failed';
  }
}

/** The reset link signed you in; this saves the new password. */
export async function setNewPassword(password: string): Promise<PasswordResult> {
  if (!supabase) return 'unavailable';
  try {
    const { error } = await supabase.auth.updateUser({ password });
    if (!error) return 'saved';
    if (error.code === 'weak_password') return 'weak';
    if (error.code === 'same_password') return 'same';
    if (error.code === 'session_not_found' || error.code === 'session_expired' || error.name === 'AuthSessionMissingError') return 'expired';
    return 'failed';
  } catch {
    return 'failed';
  }
}

export async function signOut(): Promise<void> {
 const result = await supabase?.auth.signOut({ scope: 'local' });
 if (result?.error) throw new Error('signout_failed');
}
