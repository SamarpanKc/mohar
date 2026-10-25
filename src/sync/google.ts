import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { supabase } from './client';
import { bindOwner } from './local';

export const AUTH_REDIRECT = 'mohar://auth/callback';
export type GoogleResult = 'signedIn' | 'cancelled' | 'failed' | 'unavailable' | 'wrongAccount';
let exchange: { code: string; promise: Promise<GoogleResult> } | null = null;
let connecting = false;
WebBrowser.maybeCompleteAuthSession();
async function accept(code: string, flowId?: string): Promise<GoogleResult> {
  if (!supabase) return 'unavailable';
  const { data, error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
  if (error || !data.session) return 'failed';
  if (!bindOwner(data.session.user.id)) {
    await supabase.auth.signOut({ scope: 'local' });
    return 'wrongAccount';
  }
  return 'signedIn';
}
/** Shared by browser completion and the cold-start deep-link route; exchange once. */
export function finishGoogle(url: string): Promise<GoogleResult> {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'mohar:' || parsed.hostname !== 'auth' || parsed.pathname !== '/callback') return Promise.resolve('failed');
    const code = parsed.searchParams.get('code');
    if (!code || parsed.searchParams.has('error')) return Promise.resolve('failed');
    if (exchange?.code === code) return exchange.promise;
    const promise = accept(code, parsed.searchParams.get('sb_flow_id') ?? undefined).catch((): GoogleResult => 'failed');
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
    return await finishGoogle(result.url);
  } catch { return 'failed'; }
  finally { connecting = false; }
}
