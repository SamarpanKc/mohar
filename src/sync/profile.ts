// Your profile on this phone, filled from the signed-in account. Screens call
// these functions; only this module and the rest of src/sync talk to Supabase.
// The photo stays on the phone; only the display name is saved to the account.
import { getSettings, updateSettings } from '@/lib/settings';

import { signOut } from './auth';
import { supabase } from './client';
import { identityOf, profilePatch } from './identity';

/** Best effort: offline or a failed write leaves the name on the phone only. */
async function pushDisplayName(name: string): Promise<void> {
  if (!supabase) return;
  try {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user || user.is_anonymous) return;
    await supabase.from('profiles').update({ display_name: name }).eq('id', user.id);
  } catch {
    // The next edit or sign-in tries again.
  }
}

/**
 * About you answers to `profiles`, once per change. Best effort: signed out,
 * anonymous, offline or a failed write leaves them pending for the next sign-in.
 */
export async function pushAboutYou(): Promise<boolean> {
  const s = getSettings();
  if (!supabase || !s.aboutAnsweredAt || (s.aboutSyncedAt && s.aboutSyncedAt >= s.aboutAnsweredAt)) return false;
  try {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user || user.is_anonymous) return false;
    const { error } = await supabase.from('profiles').update({
      birth_date: s.birthDate || null,
      life_stage: s.lifeStage || null,
      goal: s.goal || null,
      money_kinds: s.moneyKinds,
      income_band: s.incomeBand || null,
      about_answered_at: s.aboutAnsweredAt,
    }).eq('id', user.id);
    if (error) return false;
    await updateSettings({ aboutSyncedAt: s.aboutAnsweredAt });
    return true;
  } catch {
    return false;
  }
}

/**
 * Copies name, email and photo from the signed-in account into Settings.
 * Reads the stored session only (no network). Resolves true when someone is signed in.
 */
export async function refreshAccountProfile(): Promise<boolean> {
  if (!supabase) return false;
  try {
    const { data } = await supabase.auth.getSession();
    const identity = identityOf(data.session?.user);
    if (!identity) return false;
    const patch = profilePatch(getSettings(), identity);
    await updateSettings(patch);
    if (patch.name) void pushDisplayName(patch.name);
    void pushAboutYou();
    return true;
  } catch {
    return false;
  }
}

/** A name you typed: kept even when you sign in with an account later. */
export async function saveYourName(name: string): Promise<void> {
  const trimmed = name.trim();
  await updateSettings({ name: trimmed, nameSource: trimmed ? 'you' : 'account' });
  if (trimmed) void pushDisplayName(trimmed);
}

/**
 * Signs out on this phone. Payments and unsynced edits stay; the phone stays
 * linked to the same account, so only that account can sync it again.
 */
export async function signOutOfAccount(): Promise<void> {
  await signOut();
  await updateSettings({ email: '', accountProvider: '', accountPhoto: '' });
}
