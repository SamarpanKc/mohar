// Product analytics (PostHog). Off unless EXPO_PUBLIC_POSTHOG_KEY is set, so builds
// without a key send nothing. What leaves the phone: which screen is open, app
// opens and closes, and the account id once signed in. Never amounts, names,
// raw SMS or notification text, and no touch autocapture or session replay,
// because the labels on screen are people's money.
import { PostHog } from 'posthog-react-native';

const apiKey = process.env.EXPO_PUBLIC_POSTHOG_KEY;
const host = process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com';

export const analytics: PostHog | null = apiKey
  ? new PostHog(apiKey, {
      host,
      captureAppLifecycleEvents: true,
      personProfiles: 'identified_only',
      enableSessionReplay: false,
    })
  : null;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "/payment/3f2c…" becomes "/payment/[id]", so screens group by kind, not by record. */
export function screenName(pathname: string): string {
  const parts = pathname.split('/').map((part) => (UUID.test(part) ? '[id]' : part));
  const name = parts.join('/');
  return name === '' ? '/' : name;
}

export function trackScreen(pathname: string): void {
  if (!analytics) return;
  const name = screenName(pathname);
  void analytics.screen(name);
}

/** Ties events to the account (its id only, no email or name). */
export function identifyAccount(accountId: string): void {
  analytics?.identify(accountId);
}

/** Signed out: later events start a new anonymous person. */
export function resetAnalytics(): void {
  analytics?.reset();
}
