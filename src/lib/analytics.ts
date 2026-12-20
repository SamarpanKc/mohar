// Usage stats through PostHog. Event names only, plus a few fixed labels:
// never amounts, names of people or merchants, notes, or SMS/notification text.
// No key in .env, or "Share usage stats" off in Settings: nothing is created or sent.
import PostHog from 'posthog-react-native';

import { getSettings, settingsLoaded, updateSettings } from './settings';

/** Every event Mohar sends, with the only properties it may carry. */
export type AnalyticsEvents = {
  onboarding_completed: Record<string, never>;
  transaction_added: { direction: 'in' | 'out' };
  lend_opened: { from: 'plus' | 'person' | 'settle' | 'edit' };
  lend_saved: { way: 'gave' | 'got'; settle: boolean; edit: boolean };
};

const KEY = (process.env.EXPO_PUBLIC_POSTHOG_KEY ?? '').trim();
const HOST = (process.env.EXPO_PUBLIC_POSTHOG_HOST ?? '').trim() || 'https://us.i.posthog.com';

/** False while the key is missing or still the placeholder from .env.example. */
export const analyticsConfigured = KEY.startsWith('phc_') && KEY !== 'phc_your_project_key';

let client: PostHog | null = null;

function allowed(): boolean {
  // Settings load before the first screen; until then the choice isn't known, so nothing goes out.
  return analyticsConfigured && settingsLoaded() && getSettings().analyticsOn;
}

function getClient(): PostHog | null {
  if (!allowed()) return null;
  if (!client) {
    client = new PostHog(KEY, {
      host: HOST,
      // Anonymous: no person profiles, and Mohar never calls identify().
      personProfiles: 'never',
      enableSessionReplay: false,
      // Crash text can hold anything that was on screen, so errors are not sent.
      errorTracking: { autocapture: false },
      captureAppLifecycleEvents: true,
    });
    // A choice to share made after an earlier opt-out on this phone.
    void client.optIn();
  }
  return client;
}

/** Starts the client after settings load, so app opens are counted. No-op when not allowed. */
export function startAnalytics(): void {
  getClient();
}

export function track<E extends keyof AnalyticsEvents>(
  event: E,
  ...props: AnalyticsEvents[E] extends Record<string, never> ? [] : [AnalyticsEvents[E]]
): void {
  try {
    getClient()?.capture(event, props[0]);
  } catch {
    // Stats never get in the way of the app.
  }
}

/** The Settings switch. Off stops sending at once; on lets events go again from now. */
export async function setAnalyticsOn(on: boolean): Promise<void> {
  await updateSettings({ analyticsOn: on });
  if (on) {
    if (client) await client.optIn().catch(() => undefined);
    else getClient();
    return;
  }
  await client?.optOut().catch(() => undefined);
}
