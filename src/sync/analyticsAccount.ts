// Links analytics to the signed-in account. Lives in src/sync because only
// src/sync talks to Supabase. Anonymous accounts stay anonymous in analytics.
import { identifyAccount, resetAnalytics } from '@/lib/analytics';
import { supabase } from '@/sync/client';

export function startAnalyticsAccount(): () => void {
  if (!supabase) return () => undefined;
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT') { resetAnalytics(); return; }
    const user = session?.user;
    if (user && !user.is_anonymous) identifyAccount(user.id);
  });
  return () => data.subscription.unsubscribe();
}
