// App settings: an in-memory snapshot (so formatting can read it synchronously)
// backed by the SQLite `settings` table. Defaults come from the phone's locale.
import { useSyncExternalStore } from 'react';

import { deviceLocale } from './locale';

export type CalendarSystem = 'gregorian' | 'bs';
export type ThemePreference = 'system' | 'light' | 'dark';
/** Where `name` came from: the account (Google) may refill it, a name you typed is never replaced. */
export type NameSource = 'account' | 'you';
/** auto: the account photo when there is one, else initials. */
export type AvatarSource = 'auto' | 'photo' | 'initials';

export type Settings = {
  /** ISO 4217 code of the money you track. */
  currency: string;
  calendar: CalendarSystem;
  theme: ThemePreference;
  hideAmountsOnOpen: boolean;
  /** Your name, for the avatar and copy. */
  name: string;
  nameSource: NameSource;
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
};

export function defaultSettings(): Settings {
  const device = deviceLocale();
  return {
    currency: device.currencyCode,
    calendar: device.regionCode === 'NP' ? 'bs' : 'gregorian',
    theme: 'system',
    hideAmountsOnOpen: false,
    name: '',
    nameSource: 'account',
    email: '',
    accountProvider: '',
    accountPhoto: '',
    photoUri: '',
    avatarSource: 'auto',
    onboarded: false,
    smsImportedAt: '',
  };
}

let state: Settings = defaultSettings();
const listeners = new Set<() => void>();
type Persist = (patch: Partial<Settings>) => Promise<void>;
let persist: Persist | null = null;

export function getSettings(): Settings {
  return state;
}

/** Called once by the database layer after loading stored values. */
export function hydrateSettings(stored: Partial<Settings>, save: Persist): void {
  state = { ...defaultSettings(), ...stored };
  // A name saved before nameSource existed was typed by you; an account must not replace it.
  if (stored.name && stored.nameSource === undefined) state.nameSource = 'you';
  persist = save;
  for (const l of listeners) l();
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
