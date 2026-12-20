// App settings: an in-memory snapshot (so formatting can read it synchronously)
// backed by the SQLite `settings` table. Defaults come from the phone's locale.
import { useSyncExternalStore } from 'react';

import type { Goal, IncomeBand, LifeStage, MoneyKind, Profession } from '@/features/about/answers';

import { deviceLocale, inNepal, regionCurrency } from './locale';

export type CalendarSystem = 'gregorian' | 'bs';
export type ThemePreference = 'system' | 'light' | 'dark';
/** Where `name` came from: the account (Google) may refill it, a name you typed is never replaced. */
export type NameSource = 'account' | 'you';
/** auto: the account photo when there is one, else initials. */
export type AvatarSource = 'auto' | 'photo' | 'initials';

export type Settings = {
  /** ISO 4217 code of the money you track. */
  currency: string;
  /** auto: follows the phone's country until you pick one in Settings. */
  currencySource: 'auto' | 'you';
  /** Amounts are shown in this currency, converted at fxRate; '' shows them as saved. */
  displayCurrency: string;
  /** One unit of `currency` in `displayCurrency`. 0 until a rate is fetched. */
  fxRate: number;
  /** The day the rate was published, YYYY-MM-DD. */
  fxDate: string;
  fxFetchedAt: number;
  calendar: CalendarSystem;
  theme: ThemePreference;
  hideAmountsOnOpen: boolean;
  /** Your name, for the avatar and copy. */
  name: string;
  nameSource: NameSource;
  /** What Mohar calls you in copy (src/lib/callName.ts); '' uses your first name. Stays on this phone. */
  callName: string;
  /** Email of the signed-in account; empty when signed out. */
  email: string;
  /** How that account signs in: 'google', 'email'; empty when signed out. */
  accountProvider: string;
  /** Photo URL from the signed-in account (Google); empty when it has none. */
  accountPhoto: string;
  /** A photo you picked from the gallery (local file URI). */
  photoUri: string;
  avatarSource: AvatarSource;
  /** First run (Screens 01–04) is done. */
  onboarded: boolean;
  /** When the 90-day SMS import last finished on this phone (ISO), empty if never. */
  smsImportedAt: string;
  /** Inbox read up to this time (ms); the next catch-up starts here. 0 if never. */
  smsScannedAt: number;
  /** When every SMS payment was last re-checked for transfers (ISO); empty runs it once. */
  transfersCheckedAt: string;
  // About you (src/features/about/answers.ts); empty until answered.
  /** AD date of birth, YYYY-MM-DD. */
  birthDate: string;
  lifeStage: LifeStage | '';
  goal: Goal | '';
  moneyKinds: MoneyKind[];
  incomeBand: IncomeBand | '';
  /** Field of work, for working and self-employed people; '' when not asked or skipped. */
  profession: Profession | '';
  /** Typed when profession is 'other'. */
  professionOther: string;
  /** When About you was finished (ISO); empty asks it once. */
  aboutAnsweredAt: string;
  /** When those answers last reached the account (ISO). */
  aboutSyncedAt: string;
  /** When old demo data was removed (ISO); empty runs it once (src/db/cleanup.ts). */
  demoCleanedAt: string;
  /** Evening reminder on/off and its time ("HH:MM", local). */
  reminderOn: boolean;
  reminderTime: ReminderTime;
  /** Last time the bell sheet was opened (ms), so a newer reminder shows a dot. */
  bellSeenAt: number;
  /** When 'Not now' was tapped on the 90-day import offer (ms); it stays away 30 days. */
  importNudgeDismissedAt: number;
  /** When this phone last signed in or finished setup (ms); the import offer waits 12 hours after it. */
  startedAt: number;
  /** A sort card was accepted by swiping, so the swipe hint is no longer shown. */
  reviewSwipeLearned: boolean;
  /** Most you want to spend in a month (minor units); 0 when not set. Drives "Safe to spend today". */
  monthlyLimit: number;
  /** 'Not now' was tapped on the monthly limit offer; it stays in Settings. */
  limitOfferDismissed: boolean;
  /** When you last set or turned off the limit (ISO); empty if never. The newest change wins across phones. */
  limitChangedAt: string;
  /** Card colour you picked per account id (a palette name from accountGradients); absent is automatic. Stays on this phone. */
  accountColors: Record<string, string>;
  /** Share anonymous usage stats (src/lib/analytics.ts). Off sends nothing. Stays on this phone. */
  analyticsOn: boolean;
};

export type ReminderTime = '19:00' | '20:30' | '22:00';
export const REMINDER_TIMES: readonly ReminderTime[] = ['19:00', '20:30', '22:00'];

export function defaultSettings(): Settings {
  const device = deviceLocale();
  return {
    currency: regionCurrency(device),
    currencySource: 'auto',
    displayCurrency: '',
    fxRate: 0,
    fxDate: '',
    fxFetchedAt: 0,
    calendar: inNepal(device) ? 'bs' : 'gregorian',
    theme: 'system',
    hideAmountsOnOpen: false,
    name: '',
    nameSource: 'account',
    callName: '',
    email: '',
    accountProvider: '',
    accountPhoto: '',
    photoUri: '',
    avatarSource: 'auto',
    onboarded: false,
    smsImportedAt: '',
    smsScannedAt: 0,
    transfersCheckedAt: '',
    birthDate: '',
    lifeStage: '',
    goal: '',
    moneyKinds: [],
    incomeBand: '',
    profession: '',
    professionOther: '',
    aboutAnsweredAt: '',
    aboutSyncedAt: '',
    demoCleanedAt: '',
    reminderOn: true,
    reminderTime: '20:30',
    bellSeenAt: 0,
    importNudgeDismissedAt: 0,
    startedAt: 0,
    reviewSwipeLearned: false,
    monthlyLimit: 0,
    limitOfferDismissed: false,
    limitChangedAt: '',
    accountColors: {},
    analyticsOn: true,
  };
}

let state: Settings = defaultSettings();
let hydrated = false;
const listeners = new Set<() => void>();
type Persist = (patch: Partial<Settings>) => Promise<void>;
let persist: Persist | null = null;

export function getSettings(): Settings {
  return state;
}

/**
 * The currency to switch to on launch, or null: only while it is automatic and
 * nothing is recorded yet, so your amounts are never relabelled.
 */
export function autoCurrency(settings: Pick<Settings, 'currency' | 'currencySource'>, hasPayments: boolean, region: string): string | null {
  if (settings.currencySource !== 'auto' || hasPayments || settings.currency === region) return null;
  return region;
}

/**
 * A currency that was never saved is pinned on first launch, so later trips abroad
 * can't relabel your amounts: the one you saw before (the phone locale's) when you
 * already have payments, else your country's. Null once a currency is stored.
 */
export function pinCurrency(stored: boolean, hasPayments: boolean, legacy: string, region: string): string | null {
  if (stored) return null;
  return hasPayments ? legacy : region;
}

/** limitChangedAt for a limit saved before limits reached the account. */
export const LEGACY_LIMIT_AT = '1970-01-01T00:00:00.000Z';

let currencyWasStored = false;
/** Whether a currency was saved before this launch (see pinCurrency). */
export function currencyStored(): boolean {
  return currencyWasStored;
}

/** Called once by the database layer after loading stored values. */
export function hydrateSettings(stored: Partial<Settings>, save: Persist): void {
  state = { ...defaultSettings(), ...stored };
  // A name saved before nameSource existed was typed by you; an account must not replace it.
  if (stored.name && stored.nameSource === undefined) state.nameSource = 'you';
  currencyWasStored = stored.currency !== undefined;
  // Likewise a currency saved before currencySource existed was chosen, not guessed.
  if (stored.currency && stored.currencySource === undefined) state.currencySource = 'you';
  // A limit set before it was saved to the account: oldest possible, so one already in the account wins.
  if ((stored.monthlyLimit ?? 0) > 0 && !stored.limitChangedAt) state.limitChangedAt = LEGACY_LIMIT_AT;
  persist = save;
  hydrated = true;
  for (const l of listeners) l();
}

/** False until stored settings are loaded (a background task may start before the app). */
export function settingsLoaded(): boolean {
  return hydrated;
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  state = { ...state, ...patch };
  for (const l of listeners) l();
  await persist?.(patch);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings);
}
