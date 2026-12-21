import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { AUTH_REDIRECT } from './auth';
import { supabase } from './client';
import { bindOwner } from './local';
import { track } from '@/lib/analytics';

export type GoogleResult = 'signedIn' | 'cancelled' | 'failed' | 'unavailable' | 'wrongAccount';
/** 'recovery': a password reset link signed you in; a new password comes next. */
export type LinkResult = GoogleResult | 'recovery';
let exchange: { code: string; promise: Promise<LinkResult> } | null = null;
let connecting = false;
WebBrowser.maybeCompleteAuthSession();
async function accept(code: string, flowId?: string): Promise<LinkResult> {
  if (!supabase) return 'unavailable';
  const { data, error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
  if (error || !data.session) return 'failed';
  // auth-js marks reset links 'recovery' at runtime; its result type leaves the field out.
  const recovery = 'redirectType' in data && data.redirectType === 'recovery';
  if (!bindOwner(data.session.user.id)) {
    // A new password never touches this phone's data, so a reset link for another
    // account still gets its new-password screen; saving it signs that account out again.
    if (recovery) return 'recovery';
    await supabase.auth.signOut({ scope: 'local' });
    return 'wrongAccount';
  }
  return recovery ? 'recovery' : 'signedIn';
}
/** Shared by Google's browser completion and the deep-link route (Google, confirm-email and reset links); exchange once. */
export function finishAuthLink(url: string): Promise<LinkResult> {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'mohar:' || parsed.hostname !== 'auth' || parsed.pathname !== '/callback') return Promise.resolve('failed');
    const code = parsed.searchParams.get('code');
    if (!code || parsed.searchParams.has('error')) return Promise.resolve('failed');
    if (exchange?.code === code) return exchange.promise;
    const promise = accept(code, parsed.searchParams.get('sb_flow_id') ?? undefined).catch((): LinkResult => 'failed');
    exchange = { code, promise };
    return promise;
  } catch { return Promise.resolve('failed'); }
}
/** Google sign-in for name, email and photo only. */
export async function connectGoogle(): Promise<GoogleResult> {
  const result = await connectGoogleOnce();
  track('google_sign_in', { result });
  return result;
}

async function connectGoogleOnce(): Promise<GoogleResult> {
  if (!supabase || Platform.OS === 'web') return 'unavailable';
  if (connecting) return 'cancelled';
  connecting = true;
  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true,
        scopes: 'openid email profile',
        queryParams: { prompt: 'select_account' },
      },
    });
    if (error || !data.url) return 'failed';
    const result = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT);
    if (result.type !== 'success') return 'cancelled';
    const link = await finishAuthLink(result.url);
    // Google never sends reset links.
    return link === 'recovery' ? 'signedIn' : link;
  } catch { return 'failed'; }
  finally { connecting = false; }
}
