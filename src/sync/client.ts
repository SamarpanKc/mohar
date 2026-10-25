import 'react-native-url-polyfill/auto';
import '@/lib/pkceCrypto';
import { fetchWithTimeout } from '@/lib/network';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import type { BackendDatabase } from '@/types/supabase';

export const supabase = process.env.EXPO_PUBLIC_SUPABASE_URL && process.env.EXPO_PUBLIC_SUPABASE_KEY ? createClient<BackendDatabase>(
  process.env.EXPO_PUBLIC_SUPABASE_URL!,
  process.env.EXPO_PUBLIC_SUPABASE_KEY!,
  {
    global: { fetch: fetchWithTimeout },
    auth: {
      storage: {
        getItem: (key: string) => AsyncStorage.getItem(key),
        removeItem: (key: string) => AsyncStorage.removeItem(key),
        setItem: async (key: string, value: string) => {
          // Do not persist Google API tokens; sign-in needs only the Supabase session.
          let stored = value;
          try {
            const parsed: unknown = JSON.parse(value);
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
              const session = parsed as Record<string, unknown>;
              delete session.provider_token; delete session.provider_refresh_token;
              stored = JSON.stringify(session);
            }
          } catch { /* PKCE verifier is a plain string. */ }
          await AsyncStorage.setItem(key, stored);
        },
      },
      flowType: 'pkce',
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  },
) : null;

// Only refresh tokens while the app is in the foreground.
AppState.addEventListener('change', (state) => {
  if (state === 'active') supabase?.auth.startAutoRefresh();
  else supabase?.auth.stopAutoRefresh();
});

export async function ensureSession() {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  if (data.session) return data.session;
  const { data: anon, error } = await supabase.auth.signInAnonymously();
  if (error) throw error;
  return anon.session;
}