// Product analytics (PostHog). The project key is public (PostHog's client keys are
// meant to ship inside apps), so it is the default and every build sends events;
// EXPO_PUBLIC_POSTHOG_KEY in .env overrides it, and an empty value turns analytics off. What leaves the phone: which screen is open, app
// opens and closes, named feature events, and the account id once signed in.
// Never amounts, names, notes, category names, raw SMS or notification text:
// event properties are only kinds, flags and counts. No touch autocapture or
// session replay, because the labels on screen are people's money.
//
// The client starts with the app's UI (startAnalytics in the root layout), not on
// import: the SMS and alert tasks run headless with the app closed, and must not
// count as app opens. Events from there are dropped.
import { PostHog } from 'posthog-react-native';

const DEFAULT_KEY = 'phc_nfmjDN97ACyakeb5ezgAmMmUw5xYvZdCagYjuRKUW9UN';
const apiKey = process.env.EXPO_PUBLIC_POSTHOG_KEY ?? DEFAULT_KEY;
const host = process.env.EXPO_PUBLIC_POSTHOG_HOST ?? 'https://us.i.posthog.com';

let client: PostHog | null = null;

/**
 * PostHog adds the link that opened the app to "Application Opened". Email confirm and
 * password reset links carry a one-time sign-in code, so the link never leaves the phone.
 */
export function withoutLaunchUrl<T extends { properties?: Record<string, unknown> }>(event: T): T {
  if (event.properties) delete event.properties.url;
  return event;
}

export function startAnalytics(): PostHog | null {
  if (!client && apiKey) {
    client = new PostHog(apiKey, {
      host,
      captureAppLifecycleEvents: true,
      personProfiles: 'identified_only',
      enableSessionReplay: false,
      before_send: withoutLaunchUrl,
    });
  }
  return client;
}

/** Only kinds, flags and counts. Nothing a person typed or a bank sent. */
export type EventProps = Record<string, string | number | boolean | null>;

/** A feature was used. Event names are snake_case, object then verb: `payment_added`. */
export function track(event: string, props?: EventProps): void {
  client?.capture(event, props);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "/payment/3f2c…" becomes "/payment/[id]", so screens group by kind, not by record. */
export function screenName(pathname: string): string {
  const name = pathname.split('/').map((part) => (UUID.test(part) ? '[id]' : part)).join('/');
  return name === '' ? '/' : name;
}

export function trackScreen(pathname: string): void {
  if (client) void client.screen(screenName(pathname));
}

/** Ties events to the account (its id only, no email or name). */
export function identifyAccount(accountId: string): void {
  client?.identify(accountId);
}

/** Signed out: later events start a new anonymous person. */
export function resetAnalytics(): void {
  client?.reset();
}
