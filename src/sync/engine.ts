import NetInfo from '@react-native-community/netinfo';
import { addDatabaseChangeListener } from 'expo-sqlite';
import { AppState } from 'react-native';
import { useSyncExternalStore } from 'react';
import { cleanUpAccounts } from '@/db/cleanup';
import { getSettings } from '@/lib/settings';
import { supabase } from './client';
import { entities, remoteRecord, type Entity } from './records';
import { acknowledge, baseRevision, bindOwner, conflictCount, dirtyRows, lastSync, pendingCount, receive, saveConflict, setLastSync } from './local';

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
function schedule() { clearTimeout(timer); timer = setTimeout(() => void syncNow(), 1500); }
function stillOwner(id: string) { if (userId !== id || !bindOwner(id)) throw new Error('account_changed'); }

export function syncNow(): Promise<void> {
  if (pending) return pending;
  pending = run().finally(() => { pending = null; });
  return pending;
}
async function run() {
  if (!supabase || !userId) { publish({ status: 'signedOut' }); return; }
  if (!online || !active) { publish({ status: 'offline' }); return; }
  const id = userId;
  if (!bindOwner(id)) { publish({ status: 'wrongAccount' }); return; }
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
        if (response?.status === 'conflict') saveConflict(entity, remote);
        else if (response?.status === 'applied') acknowledge(entity, record, remote);
        else throw new Error('invalid_response');
      }
    }
    // Keyset pagination includes tombstones. Full scans avoid timestamp cursor gaps.
    for (const entity of entities) await pull(entity, id);
    stillOwner(id);
    // Accounts pulled from another install can repeat ones made here from SMS.
    await cleanUpAccounts().catch(() => undefined);
    setLastSync(new Date().toISOString());
    publish({ status: conflictCount() ? 'conflict' : pendingCount() ? 'error' : 'synced' });
  } catch {
    publish({ status: userId === id ? online ? 'error' : 'offline' : 'signedOut' });
  }
}
async function pull(entity: Entity, id: string) {
  if (!supabase) return;
  let after: string | null = null;
  while (true) {
    stillOwner(id);
    let query = supabase.from(entity).select('*').eq('user_id', id).order('id').limit(200);
    if (after) query = query.gt('id', after);
    const { data, error } = await query;
    if (error) {
      if (entity === 'category_rules' && (error.code === '42P01' || error.code === 'PGRST205' || /category_rules/i.test(error.message ?? ''))) return;
      throw new Error('pull_failed');
    }
    stillOwner(id);
    for (const row of data ?? []) receive(entity, remoteRecord(entity, row, id));
    if (!data?.length || data.length < 200) return;
    after = data[data.length - 1].id;
  }
}
/** Call only after SQLite migrations finish. Foreground reconnect + local edits + periodic retry. */
export function startSync(): () => void {
  if (!supabase) return () => {};
  active = AppState.currentState === 'active';
  const auth = supabase.auth.onAuthStateChange((_event, session) => {
    userId = session?.user.is_anonymous ? null : session?.user.id ?? null;
    publish({ email: session?.user.email ?? null, status: userId ? 'offline' : 'signedOut' });
    schedule();
  });
  const network = NetInfo.addEventListener(info => {
    online = info.isConnected === true && info.isInternetReachable !== false;
    if (!online) publish({ status: userId ? 'offline' : 'signedOut' });
    else schedule();
  });
  const app = AppState.addEventListener('change', value => { active = value === 'active'; if (active) schedule(); });
  const changes = addDatabaseChangeListener(event => { if ((entities as readonly string[]).includes(event.tableName)) schedule(); });
  const retry = setInterval(schedule, 60000);
  return () => { clearTimeout(timer); clearInterval(retry); auth.data.subscription.unsubscribe(); network(); app.remove(); changes.remove(); };
}

