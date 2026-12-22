import NetInfo from '@react-native-community/netinfo';
import { addDatabaseChangeListener } from 'expo-sqlite';
import { AppState } from 'react-native';
import { useSyncExternalStore } from 'react';
import { cleanUpAccounts } from '@/db/cleanup';
import { getSettings } from '@/lib/settings';
import { supabase } from './client';
import { entities, remoteRecord, sameRecord, type Entity } from './records';
import { acknowledge, baseRevision, bindOwner, conflictCount, dirtyRows, hasDirtyRows, lastSync, pendingCount, receivePage, saveConflict, setLastSync } from './local';

export type SyncState = {
  status: 'signedOut' | 'offline' | 'syncing' | 'synced' | 'error' | 'conflict' | 'wrongAccount' | 'currencyMismatch';
  pending: number; conflicts: number; lastSync: string | null; email: string | null; currency: string | null;
};
let state: SyncState = { status: 'signedOut', pending: 0, conflicts: 0, lastSync: null, email: null, currency: null };
const listeners = new Set<() => void>();
function publish(patch: Partial<SyncState>) {
  state = { ...state, ...patch, pending: pendingCount(), conflicts: conflictCount(), lastSync: lastSync() };
  for (const l of listeners) l();
}
export function useSyncStatus() {
  return useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l); }; }, () => state);
}
let online = false;
let active = true;
let userId: string | null = null;
let pending: Promise<void> | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
// Reading the whole account back is the heavy half of a sync. It runs when the account may hold
// something new (sign-in, back online, back in front, "Sync now") and every so often while open.
// In between, only edits made on this phone are sent, and with none nothing touches the network.
const READ_EVERY = 15 * 60_000;
const READ_AGAIN = 60_000;
let readsAsked = 1;
let readsDone = 0;
let lastRead = 0;
const readDue = () => readsDone !== readsAsked || Date.now() - lastRead >= READ_EVERY;
function schedule(read = false) {
  if (read) readsAsked += 1;
  clearTimeout(timer);
  timer = setTimeout(() => void sync(), 1500);
}
function stillOwner(id: string) { if (userId !== id || !bindOwner(id)) throw new Error('account_changed'); }

/** A full sync, asked for by you. One already running may be past its read, so another follows it. */
export function syncNow(): Promise<void> {
  readsAsked += 1;
  return pending ? pending.then(sync) : sync();
}
function sync(): Promise<void> {
  if (pending) return pending;
  pending = run().finally(() => { pending = null; });
  return pending;
}
async function run() {
  if (!supabase || !userId) { publish({ status: 'signedOut' }); return; }
  if (!online || !active) { publish({ status: 'offline' }); return; }
  const id = userId;
  if (!bindOwner(id)) { publish({ status: 'wrongAccount' }); return; }
  const reading = readDue();
  if (!reading && !hasDirtyRows()) { publish({ status: conflictCount() ? 'conflict' : 'synced' }); return; }
  const asked = readsAsked;
  publish({ status: 'syncing' });
  try {
    const dataset = await supabase.rpc('sync_open_dataset', { p_currency: getSettings().currency });
    if (dataset.error) throw new Error('dataset_failed');
    stillOwner(id);
    if (dataset.data !== getSettings().currency) { publish({ status: 'currencyMismatch', currency: dataset.data }); return; }
    // Push dependencies first. Every ack checks the snapshot still matches local data.
    for (const entity of entities) {
      for (const record of dirtyRows(entity)) {
        stillOwner(id);
        const result = await supabase.rpc('sync_apply', { p_entity: entity, p_record: record, p_expected: baseRevision(entity, record.id) });
        if (result.error) {
          // Graceful fallback if the remote DB hasn't applied the category_rules migration yet.
          if (entity === 'category_rules' && /Invalid record|category_rules/i.test(result.error.message ?? '')) break;
          throw new Error('push_failed');
        }
        stillOwner(id);
        const response = result.data as { status?: string; record?: unknown } | null;
        const remote = remoteRecord(entity, response?.record, id);
        // The same edit already there (its answer was lost on a bad connection) is no conflict.
        const landed = response?.status === 'conflict' && sameRecord(entity, record, remote);
        if (response?.status === 'conflict' && !landed) saveConflict(entity, remote);
        else if (landed || response?.status === 'applied') acknowledge(entity, record, remote);
        else throw new Error('invalid_response');
      }
    }
    // Keyset pagination includes tombstones. Full scans avoid timestamp cursor gaps.
    if (reading) {
      let received = 0;
      for (const entity of entities) received += await pull(entity, id);
      stillOwner(id);
      // Accounts pulled from another install can repeat ones made here from SMS.
      if (received > 0) await cleanUpAccounts().catch(() => undefined);
      readsDone = asked;
      lastRead = Date.now();
    }
    setLastSync(new Date().toISOString());
    publish({ status: conflictCount() ? 'conflict' : pendingCount() ? 'error' : 'synced' });
  } catch {
    publish({ status: userId === id ? online ? 'error' : 'offline' : 'signedOut' });
  }
}
/** Returns how many rows were new or changed. */
async function pull(entity: Entity, id: string): Promise<number> {
  let received = 0;
  if (!supabase) return received;
  let after: string | null = null;
  while (true) {
    stillOwner(id);
    let query = supabase.from(entity).select('*').eq('user_id', id).order('id').limit(200);
    if (after) query = query.gt('id', after);
    const { data, error } = await query;
    if (error) {
      if (entity === 'category_rules' && (error.code === '42P01' || error.code === 'PGRST205' || /category_rules/i.test(error.message ?? ''))) return received;
      throw new Error('pull_failed');
    }
    stillOwner(id);
    received += receivePage(entity, (data ?? []).map(row => remoteRecord(entity, row, id)));
    if (!data?.length || data.length < 200) return received;
    after = data[data.length - 1].id;
  }
}
/** Call only after SQLite migrations finish. Foreground reconnect + local edits + periodic retry. */
export function startSync(): () => void {
  if (!supabase) return () => {};
  active = AppState.currentState === 'active';
  const auth = supabase.auth.onAuthStateChange((_event, session) => {
    const next = session?.user.is_anonymous ? null : session?.user.id ?? null;
    const email = session?.user.email ?? null;
    // Auth also reports every token refresh and return to the app; those change nothing here.
    if (next === userId) { publish({ email }); return; }
    userId = next;
    publish({ email, status: userId ? 'offline' : 'signedOut' });
    schedule(true);
  });
  const network = NetInfo.addEventListener(info => {
    const was = online;
    online = info.isConnected === true && info.isInternetReachable !== false;
    if (!online) publish({ status: userId ? 'offline' : 'signedOut' });
    // Android also reports signal changes: only coming back online matters.
    else if (!was) schedule(true);
  });
  const app = AppState.addEventListener('change', value => { active = value === 'active'; if (active) schedule(Date.now() - lastRead >= READ_AGAIN); });
  const changes = addDatabaseChangeListener(event => { if ((entities as readonly string[]).includes(event.tableName)) schedule(); });
  const retry = setInterval(() => schedule(), 60000);
  return () => { clearTimeout(timer); clearInterval(retry); auth.data.subscription.unsubscribe(); network(); app.remove(); changes.remove(); };
}

