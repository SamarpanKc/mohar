// Your profile on this phone, filled from the signed-in account. Screens call
// these functions; only this module and the rest of src/sync talk to Supabase.
// The photo stays on the phone; only the display name is saved to the account.
import type { Goal, IncomeBand, LifeStage, MoneyKind, Profession } from '@/features/about/answers';
import { getSettings, updateSettings } from '@/lib/settings';

import { signOut } from './auth';
import { supabase } from './client';
import { identityOf, profilePatch } from './identity';
import { limitStep } from './limitMerge';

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
    const { data: updated, error } = await supabase.from('profiles').update({
      birth_date: s.birthDate || null,
      life_stage: s.lifeStage || null,
      goal: s.goal || null,
      money_kinds: s.moneyKinds,
      income_band: s.incomeBand || null,
      profession: s.profession || null,
      profession_other: s.profession === 'other' ? s.professionOther || null : null,
      about_answered_at: s.aboutAnsweredAt,
    }).eq('id', user.id).select('id');
    // No row updated (missing profile, or RLS): still pending, so the next sign-in retries.
    if (error || !updated || updated.length === 0) return false;
    await updateSettings({ aboutSyncedAt: s.aboutAnsweredAt });
    return true;
  } catch {
    return false;
  }
}

const STAGES: readonly LifeStage[] = ['student', 'working', 'self_employed', 'other'];
const GOALS: readonly Goal[] = ['track', 'save', 'split', 'shop'];
const KINDS: readonly MoneyKind[] = ['bank', 'wallet', 'cash', 'card'];
const BANDS: readonly IncomeBand[] = ['b1', 'b2', 'b3', 'b4', 'none'];
const PROFESSIONS: readonly Profession[] = ['it', 'teaching', 'finance', 'health', 'government', 'business', 'driving', 'other'];
const oneOf = <T extends string>(list: readonly T[], value: unknown): T | '' =>
  list.includes(value as T) ? (value as T) : '';

/**
 * About you answers saved in the account come back to a phone that has none
 * (a reinstall or a new phone). Answers already on this phone are never replaced.
 * Best effort: offline, the questions are asked again.
 */
async function pullAboutYou(userId: string | undefined): Promise<void> {
  if (!supabase || !userId || getSettings().aboutAnsweredAt) return;
  try {
    const { data, error } = await supabase.from('profiles')
      .select('birth_date, life_stage, goal, money_kinds, income_band, profession, profession_other, about_answered_at, display_name')
      .eq('id', userId).maybeSingle();
    if (error || !data?.about_answered_at) return;
    // Any of these may be empty: first run only asks your name now.
    const name = typeof data.display_name === 'string' ? data.display_name.trim() : '';
    await updateSettings({
      ...(name && !getSettings().name ? { name, nameSource: 'you' as const } : {}),
      birthDate: data.birth_date ?? '', lifeStage: oneOf(STAGES, data.life_stage), goal: oneOf(GOALS, data.goal),
      moneyKinds: (data.money_kinds ?? []).filter((k: string): k is MoneyKind => KINDS.includes(k as MoneyKind)),
      incomeBand: oneOf(BANDS, data.income_band),
      profession: oneOf(PROFESSIONS, data.profession),
      professionOther: typeof data.profession_other === 'string' ? data.profession_other : '',
      aboutAnsweredAt: data.about_answered_at, aboutSyncedAt: data.about_answered_at,
    });
  } catch {
    // Asked again; answering pushes the new answers.
  }
}

/**
 * Keeps the monthly limit in step with the account, so it survives signing out,
 * reinstalling and new phones: the newest change wins, in either direction.
 * Best effort: signed out or offline, it waits for the next launch or sign-in.
 */
export async function syncMonthlyLimit(): Promise<void> {
  if (!supabase) return;
  try {
    const { data } = await supabase.auth.getSession();
    const user = data.session?.user;
    if (!user || user.is_anonymous) return;
    const { data: row, error } = await supabase.from('profiles')
      .select('monthly_limit, monthly_limit_at').eq('id', user.id).maybeSingle();
    // Column missing (migration not applied) or no profile row yet: try again later.
    if (error || !row) return;
    const step = limitStep(getSettings(), row);
    if (step.kind === 'pull') {
      await updateSettings({ monthlyLimit: step.monthlyLimit, limitChangedAt: step.at, limitOfferDismissed: true });
    } else if (step.kind === 'push') {
      await supabase.from('profiles').update({ monthly_limit: step.monthlyLimit, monthly_limit_at: step.at }).eq('id', user.id);
    }
  } catch {
    // Kept on this phone; the next launch or sign-in tries again.
  }
}

/** You set or turned off the limit: saved on this phone now, and to the account when signed in. */
export async function saveMonthlyLimit(limit: number): Promise<void> {
  // Turning it off is a choice too: the offer isn't shown again.
  await updateSettings({ monthlyLimit: limit, limitOfferDismissed: true, limitChangedAt: new Date().toISOString() });
  void syncMonthlyLimit();
}

/**
 * Copies name, email and photo from the signed-in account into Settings, and About
 * you answers when this phone has none (one network read). Resolves true when signed in.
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
    // Waited for, so a sign-in after a reinstall skips the questions already answered.
    await pullAboutYou(data.session?.user.id);
    // Waited for too, so the timeline shows your limit right after signing in.
    await syncMonthlyLimit();
    void pushAboutYou();
    return true;
  } catch {
    return false;
  }
}

/** A name you typed: kept even when you sign in with an account later. */
export async function saveYourName(name: string): Promise<void> {
  const trimmed = name.trim();
  // A nickname picked for the old name no longer fits.
  await updateSettings({ name: trimmed, nameSource: trimmed ? 'you' : 'account', callName: '' });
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

