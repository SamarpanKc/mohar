import { bindOwner, owner } from './local';
import { supabase } from '@/sync/client';
import { track } from '@/lib/analytics';

/** Where Google sign-in and email links (confirm, password reset) come back: app/auth/callback.tsx. */
export const AUTH_REDIRECT = 'mohar://auth/callback';

/** Why Auth said no, in words the sign-in screen can explain. */
export type AuthProblem = 'invalid' | 'exists' | 'notConfirmed' | 'weak' | 'badEmail' | 'tooSoon' | 'emailFailed' | 'signupOff' | 'offline' | 'slow' | 'failed';
export type AuthResult = 'signedIn' | 'confirmEmail' | 'unavailable' | 'wrongAccount' | AuthProblem;
export type EmailResult = 'sent' | 'tooSoon' | 'emailFailed' | 'offline' | 'slow' | 'unavailable' | 'failed';
/** 'savedElsewhere': saved for an account that isn't the one this phone's data belongs to. */
export type PasswordResult = 'saved' | 'savedElsewhere' | 'weak' | 'same' | 'expired' | 'unavailable' | 'failed';

type AuthErrorLike = { code?: string; status?: number; name?: string; message?: string };
// Whatever was thrown (a fetch TypeError, an AuthError), read for its name and message.
const asError = (thrown: unknown): AuthErrorLike => (thrown && typeof thrown === 'object' ? thrown as AuthErrorLike : {});

export function authProblem(error: AuthErrorLike): AuthProblem {
  const code = error.code ?? '';
  const message = error.message ?? '';
  // The confirmation email couldn't go out: usually the SMTP settings in Supabase. Auth answers 500.
  if (/sending .*(?:confirmation|recovery|email|mail)|(?:email|mail).*send|smtp/i.test(message)) return 'emailFailed';
  // auth-js also calls every 5xx a "retryable fetch" error: only status 0 means the request never got through.
  if ((error.name === 'AuthRetryableFetchError' && !error.status) || /network request failed|failed to fetch/i.test(message)) {
    // Our 20 s limit (lib/network.ts) aborts a server that is too slow.
    return /abort/i.test(message) ? 'slow' : 'offline';
  }
  if (code === 'invalid_credentials') return 'invalid';
  if (code === 'email_not_confirmed') return 'notConfirmed';
  if (code === 'user_already_exists' || code === 'email_exists') return 'exists';
  if (code === 'weak_password') return 'weak';
  if (code === 'email_address_invalid' || code === 'validation_failed') return 'badEmail';
  if (code === 'over_email_send_rate_limit' || code === 'over_request_rate_limit') return 'tooSoon';
  if (code === 'signup_disabled' || code === 'email_provider_disabled') return 'signupOff';
  return 'failed';
}

/** Credentials go to Auth only. No transaction or message content is sent. */
export async function authenticate(mode: 'signin' | 'signup', email: string, password: string): Promise<AuthResult> {
  const result = await authenticateWith(mode, email, password);
  track(mode === 'signin' ? 'email_sign_in' : 'email_sign_up', { result });
  return result;
}

async function authenticateWith(mode: 'signin' | 'signup', email: string, password: string): Promise<AuthResult> {
  if (!supabase) return 'unavailable';
  try {
    const result = mode === 'signin'
      ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
      : await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: AUTH_REDIRECT } });
    if (result.error) return authProblem(result.error);
    // With email confirmation on, Auth answers an email that already has an account
    // with a user that has no identities, instead of an error.
    if (mode === 'signup' && !result.data.session && result.data.user?.identities?.length === 0) return 'exists';
    if (result.data.session && !bindOwner(result.data.session.user.id)) {
      await supabase.auth.signOut({ scope: 'local' });
      return 'wrongAccount';
    }
    return result.data.session ? 'signedIn' : 'confirmEmail';
  } catch (error) {
    return authProblem(asError(error));
  }
}

const emailError = (error: AuthErrorLike): EmailResult => {
  const problem = authProblem(error);
  return problem === 'tooSoon' || problem === 'emailFailed' || problem === 'offline' || problem === 'slow' ? problem : 'failed';
};

// Email links finish on the phone that asked for them: the PKCE code is kept here.

/** Sends the confirm-email link again. */
export async function resendConfirmation(email: string): Promise<EmailResult> {
  if (!supabase) return 'unavailable';
  try {
    const { error } = await supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: AUTH_REDIRECT } });
    return error ? emailError(error) : 'sent';
  } catch (error) {
    return emailError(asError(error));
  }
}

/** Emails a reset link. Auth answers the same for unknown addresses, so nobody can probe which emails have accounts. */
export async function sendPasswordReset(email: string): Promise<EmailResult> {
  if (!supabase) return 'unavailable';
  try {
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: AUTH_REDIRECT });
    return error ? emailError(error) : 'sent';
  } catch (error) {
    return emailError(asError(error));
  }
}

/** The reset link signed you in; this saves the new password. */
export async function setNewPassword(password: string): Promise<PasswordResult> {
  if (!supabase) return 'unavailable';
  try {
    const { data, error } = await supabase.auth.updateUser({ password });
    if (!error) {
      if (bindOwner(data.user.id)) return 'saved';
      // The reset was for another account: keep the password, never this phone's data under it.
      await supabase.auth.signOut({ scope: 'local' });
      return 'savedElsewhere';
    }
    if (error.code === 'weak_password') return 'weak';
    if (error.code === 'same_password') return 'same';
    if (error.code === 'session_not_found' || error.code === 'session_expired' || error.name === 'AuthSessionMissingError') return 'expired';
    return 'failed';
  } catch {
    return 'failed';
  }
}

/** Leaving the new-password screen unsaved: a reset link for another account must not stay signed in here. */
export async function leavePasswordReset(): Promise<void> {
  if (!supabase) return;
  try {
    const { data } = await supabase.auth.getSession();
    if (data.session && owner() !== data.session.user.id) await supabase.auth.signOut({ scope: 'local' });
  } catch {
    // Nothing to undo: the next sync finds the mismatch and stops before touching data.
  }
}

export async function signOut(): Promise<void> {
 track('signed_out');
 const result = await supabase?.auth.signOut({ scope: 'local' });
 if (result?.error) throw new Error('signout_failed');
}
