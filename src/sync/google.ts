import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { supabase } from './client';
import { bindOwner } from './local';

export const AUTH_REDIRECT = 'trackflow://auth/callback';
export type GoogleResult = 'signedIn' | 'cancelled' | 'failed' | 'unavailable' | 'wrongAccount';
let gmailToken: string | null = null;
let gmailUser: string | null = null;
let exchange: { code: string; promise: Promise<GoogleResult> } | null = null;
let connecting = false;
let requestingMail = false;
WebBrowser.maybeCompleteAuthSession();
export function googleWantsMail() { return requestingMail; }
export function clearGmailAccess() { gmailToken = null; gmailUser = null; }
export async function getGmailToken(): Promise<string | null> {
  const session = await supabase?.auth.getSession();
  return session?.data.session?.user.id === gmailUser ? gmailToken : null;
}
async function accept(code: string, flowId?: string): Promise<GoogleResult> {
  if (!supabase) return 'unavailable';
  const { data, error } = await supabase.auth.exchangeCodeForSession(code, flowId ? { flowId } : undefined);
  if (error || !data.session) return 'failed';
  if (!bindOwner(data.session.user.id)) {
    clearGmailAccess();
    await supabase.auth.signOut({ scope: 'local' });
    return 'wrongAccount';
  }
  if (requestingMail && data.session.provider_token) {
    gmailToken = data.session.provider_token;
    gmailUser = data.session.user.id;
  }
  return 'signedIn';
}
/** Shared by browser completion and the cold-start deep-link route; exchange once. */
export function finishGoogle(url: string): Promise<GoogleResult> {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'trackflow:' || parsed.hostname !== 'auth' || parsed.pathname !== '/callback') return Promise.resolve('failed');
    const code = parsed.searchParams.get('code');
    if (!code || parsed.searchParams.has('error')) return Promise.resolve('failed');
    if (exchange?.code === code) return exchange.promise;
    const promise = accept(code, parsed.searchParams.get('sb_flow_id') ?? undefined).catch((): GoogleResult => 'failed');
    exchange = { code, promise };
    return promise;
  } catch { return Promise.resolve('failed'); }
}
export async function connectGoogle(mail = false): Promise<GoogleResult> {
  if (!supabase || Platform.OS === 'web') return 'unavailable';
  if (connecting) return 'cancelled';
  connecting = true;
  requestingMail = mail;
  try {
    const { data, error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true,
        scopes: mail ? 'openid email profile https://www.googleapis.com/auth/gmail.readonly' : 'openid email profile',
        queryParams: { prompt: mail ? 'consent select_account' : 'select_account' },
      },
    });
    if (error || !data.url) return 'failed';
    const result = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT);
    if (result.type !== 'success') return 'cancelled';
    return await finishGoogle(result.url);
  } catch { return 'failed'; }
  finally { connecting = false; requestingMail = false; }
}

