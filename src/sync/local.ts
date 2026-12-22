import { sqlite } from '@/db/client';
import { fields, type Entity, type RemoteRecord } from './records';

type SqlValue = string | number | null;
function stored(key: string): unknown {
  const row = sqlite.getFirstSync<{ value: string }>('SELECT value FROM settings WHERE key=?', key);
  return row ? JSON.parse(row.value) as unknown : null;
}
function store(key: string, value: unknown) {
  sqlite.runSync('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, JSON.stringify(value));
}
export function owner(): string | null { const value = stored('sync_owner'); return typeof value === 'string' ? value : null; }
export function bindOwner(id: string): boolean {
  const current = owner();
  if (current && current !== id) return false;
  if (!current) store('sync_owner', id);
  return true;
}
/** This phone has everything the account held from versions that synced. */
export function copyReadFor(id: string): boolean { return stored('account_copy_read') === id; }
export function setCopyRead(id: string) { store('account_copy_read', id); }

function setBase(entity: Entity, id: string, revision: number) {
  sqlite.runSync('INSERT INTO sync_meta(entity,record_id,base_revision) VALUES(?,?,?) ON CONFLICT(entity,record_id) DO UPDATE SET base_revision=excluded.base_revision', entity, id, revision);
}
function putRemote(entity: Entity, remote: RemoteRecord) {
  const keys = ['id', ...fields[entity], 'dirty', 'updated_at'];
  const values: SqlValue[] = keys.map(key => {
    if (key === 'dirty') return 0;
    if (key === 'updated_at') return new Date().toISOString();
    const value = remote[key];
    if (typeof value === 'boolean') return value ? 1 : 0;
    if (Array.isArray(value) || (value !== null && typeof value === 'object')) return JSON.stringify(value);
    return value === undefined ? null : value as SqlValue;
  });
  sqlite.runSync(`INSERT INTO ${entity}(${keys.join(',')}) VALUES(${keys.map(() => '?').join(',')})
    ON CONFLICT(id) DO UPDATE SET ${keys.filter(key => key !== 'id').map(key => `${key}=excluded.${key}`).join(',')}`, ...values);
  setBase(entity, remote.id, remote.revision);
}
/**
 * One page of the account's old copy, saved in one write. A row edited on this phone since it
 * last synced (dirty) always keeps the phone's version, and rows the account doesn't have are
 * never touched. Returns how many rows were new or newer.
 */
export function receivePage(entity: Entity, remotes: readonly RemoteRecord[]): number {
  if (remotes.length === 0) return 0;
  const here = new Map(sqlite.getAllSync<{ id: string; dirty: number; base_revision: number | null }>(
    `SELECT r.id, r.dirty, m.base_revision FROM ${entity} r LEFT JOIN sync_meta m ON m.entity=? AND m.record_id=r.id
      WHERE r.id IN (${remotes.map(() => '?').join(',')})`, entity, ...remotes.map(remote => remote.id),
  ).map(row => [row.id, row]));
  const fresh = remotes.filter(remote => {
    const row = here.get(remote.id);
    return !row || (!row.dirty && remote.revision > (row.base_revision ?? 0));
  });
  if (fresh.length > 0) sqlite.withTransactionSync(() => { for (const remote of fresh) putRemote(entity, remote); });
  return fresh.length;
}
