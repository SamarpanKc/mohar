// Payments, accounts, people and notes stay on this phone: nothing here sends them (the person
// asked for this on 2026-12-22). Earlier versions synced them, so an account may still hold a
// copy. It is read back once per phone, so no payment is lost, and then never looked at again.
import NetInfo from '@react-native-community/netinfo';
import { AppState } from 'react-native';
import { useSyncExternalStore } from 'react';
import { cleanUpAccounts } from '@/db/cleanup';
import { getSettings } from '@/lib/settings';
import { supabase } from './client';
import { entities, remoteRecord, type Entity } from './records';
import { bindOwner, copyReadFor, receivePage, setCopyRead } from './local';

export type AccountCopyState = {
  /** 'done': the old copy, if there was one, is on this phone. */
  status: 'signedOut' | 'offline' | 'reading' | 'done' | 'error' | 'wrongAccount' | 'currencyMismatch';
  email: string | null;
  /** The old copy's currency, when it differs from this phone's. */
  currency: string | null;
};
let state: AccountCopyState = { status: 'signedOut', email: null, currency: null };
const listeners = new Set<() => void>();
function publish(patch: Partial<AccountCopyState>) {
  state = { ...state, ...patch };
  for (const l of listeners) l();
}
export function useAccountCopy() {
  return useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state);
}
let online = false;
let active = true;
let userId: string | null = null;
let pending: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(() => void readAccountCopy(), 1500);
}
function stillOwner(id: string) { if (userId !== id || !bindOwner(id)) throw new Error('account_changed'); }

/** Reads the old copy unless this phone already has it. Also "Try again". */
export function readAccountCopy(): Promise<void> {
  if (pending) return pending;
  pending = run().finally(() => { pending = null; });
  return pending;
}
async function run() {
  if (!supabase || !userId) { publish({ status: 'signedOut' }); return; }
  const id = userId;
  if (!bindOwner(id)) { publish({ status: 'wrongAccount' }); return; }
  if (copyReadFor(id)) { publish({ status: 'done' }); return; }
  if (!online || !active) { publish({ status: 'offline' }); return; }
  publish({ status: 'reading' });
  try {
    const dataset = await supabase.from('sync_datasets').select('currency').eq('user_id', id).maybeSingle();
    if (dataset.error) throw new Error('dataset_failed');
    stillOwner(id);
    // Amounts are plain numbers in the account's currency, so they can't mix with another one.
    if (dataset.data && dataset.data.currency !== getSettings().currency) {
      publish({ status: 'currencyMismatch', currency: dataset.data.currency });
      return;
    }
    let received = 0;
    for (const entity of entities) received += await pull(entity, id);
    stillOwner(id);
    // Accounts from another install can repeat ones made here from SMS.
    if (received > 0) await cleanUpAccounts().catch(() => undefined);
    // Only after every table arrived: a read that stops half way starts again.
    setCopyRead(id);
    publish({ status: 'done' });
  } catch {
    publish({ status: userId === id ? online ? 'error' : 'offline' : 'signedOut' });
  }
}
/** Returns how many rows were new or changed. Includes deleted rows, so they stay deleted here. */
async function pull(entity: Entity, id: string): Promise<number> {
  let received = 0;
  if (!supabase) return received;
  let after: string | null = null;
  while (true) {
    stillOwner(id);
    let query = supabase.from(entity).select('*').eq('user_id', id).order('id').limit(200);
    if (after) query = query.gt('id', after);
    const { data, error } = await query;
    if (error) throw new Error('pull_failed');
    stillOwner(id);
    received += receivePage(entity, (data ?? []).map(row => remoteRecord(entity, row, id)));
    if (!data?.length || data.length < 200) return received;
    after = data[data.length - 1].id;
  }
}
/** Call only after SQLite migrations finish. Tries on sign-in, back online and back in front, and each minute until done. */
export function startAccountCopy(): () => void {
  if (!supabase) return () => {};
  active = AppState.currentState === 'active';
  const auth = supabase.auth.onAuthStateChange((_event, session) => {
    const next = session?.user.is_anonymous ? null : session?.user.id ?? null;
    const email = session?.user.email ?? null;
    // Auth also reports every token refresh and return to the app; those change nothing here.
    if (next === userId) { publish({ email }); return; }
    userId = next;
    publish({ email, status: userId ? 'offline' : 'signedOut' });
    schedule();
  });
  const unfinished = () => userId !== null && state.status !== 'done';
  const network = NetInfo.addEventListener(info => {
    const was = online;
    online = info.isConnected === true && info.isInternetReachable !== false;
    // Android also reports signal changes: only coming back online matters.
    if (online && !was && unfinished()) schedule();
  });
  const app = AppState.addEventListener('change', value => { active = value === 'active'; if (active && unfinished()) schedule(); });
  const retry = setInterval(() => { if (unfinished()) schedule(); }, 60000);
  return () => { clearTimeout(timer); clearInterval(retry); auth.data.subscription.unsubscribe(); network(); app.remove(); };
}
