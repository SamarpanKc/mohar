import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { AUTH_REDIRECT } from './auth';
import { supabase } from './client';
import { bindOwner } from './local';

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
  if (!bindOwner(data.session.user.id)) {
    await supabase.auth.signOut({ scope: 'local' });
    return 'wrongAccount';
  }
  // auth-js marks reset links 'recovery' at runtime; its result type leaves the field out.
  return 'redirectType' in data && data.redirectType === 'recovery' ? 'recovery' : 'signedIn';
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
    return link === 'recovery' ? 'signedIn' : link;
  } catch { return 'failed'; }
  finally { connecting = false; }
}
