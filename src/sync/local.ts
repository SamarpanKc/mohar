import { sqlite } from '@/db/client';
import { newId } from '@/db/id';
import { fields, payload, sameRecord, type Entity, type RecordData, type RemoteRecord } from './records';

type SqlValue = string | number | null;
type LocalRow = Record<string, SqlValue> & { id: string; dirty: number };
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
export function lastSync(): string | null { const value = stored('sync_last'); return typeof value === 'string' ? value : null; }
export function setLastSync(value: string) { store('sync_last', value); }
export function localRow(entity: Entity, id: string): LocalRow | null {
  return sqlite.getFirstSync<LocalRow>(`SELECT * FROM ${entity} WHERE id=?`, id);
}
export function dirtyRows(entity: Entity): RecordData[] {
  return sqlite.getAllSync<LocalRow>(`SELECT * FROM ${entity} WHERE dirty=1 AND id NOT IN
    (SELECT record_id FROM sync_conflicts WHERE entity=? AND resolved_at IS NULL)`, entity).map(row => payload(entity, row));
}
export function pendingCount(): number {
  return ['accounts','categories','counterparties','transactions','ledger_entries'].reduce((total, entity) =>
    total + (sqlite.getFirstSync<{ n: number }>(`SELECT COUNT(*) n FROM ${entity} WHERE dirty=1`)?.n ?? 0), 0);
}
export function conflictCount(): number {
  return sqlite.getFirstSync<{ n: number }>('SELECT COUNT(*) n FROM sync_conflicts WHERE resolved_at IS NULL')?.n ?? 0;
}
export function baseRevision(entity: Entity, id: string): number {
  return sqlite.getFirstSync<{ base_revision: number }>('SELECT base_revision FROM sync_meta WHERE entity=? AND record_id=?', entity, id)?.base_revision ?? 0;
}
function setBase(entity: Entity, id: string, revision: number) {
  sqlite.runSync('INSERT INTO sync_meta(entity,record_id,base_revision) VALUES(?,?,?) ON CONFLICT(entity,record_id) DO UPDATE SET base_revision=excluded.base_revision', entity, id, revision);
}
/** Only clear the exact edit that was acknowledged. Edits made during upload stay dirty. */
export function acknowledge(entity: Entity, sent: RecordData, remote: RemoteRecord) {
  sqlite.withTransactionSync(() => {
    setBase(entity, sent.id, remote.revision);
    const current = localRow(entity, sent.id);
    if (current && sameRecord(entity, payload(entity, current), sent)) {
      sqlite.runSync(`UPDATE ${entity} SET dirty=0 WHERE id=?`, sent.id);
    }
  });
}
export function saveConflict(entity: Entity, remote: RemoteRecord) {
  const current = localRow(entity, remote.id);
  if (!current) return;
  sqlite.runSync(`INSERT INTO sync_conflicts(id,entity,record_id,local_data,remote_data,remote_revision,created_at)
    VALUES(?,?,?,?,?,?,?) ON CONFLICT(entity,record_id) WHERE resolved_at IS NULL
    DO UPDATE SET remote_data=excluded.remote_data, remote_revision=excluded.remote_revision`,
    newId(), entity, remote.id, JSON.stringify(payload(entity, current)), JSON.stringify(remote), remote.revision, new Date().toISOString());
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
export function receive(entity: Entity, remote: RemoteRecord) {
  sqlite.withTransactionSync(() => {
    const current = localRow(entity, remote.id);
    if (current?.dirty) {
      if (sameRecord(entity, payload(entity, current), remote)) {
        setBase(entity, remote.id, remote.revision);
        sqlite.runSync(`UPDATE ${entity} SET dirty=0 WHERE id=?`, remote.id);
      }
      else if (remote.revision !== baseRevision(entity, remote.id)) saveConflict(entity, remote);
      return;
    }
    if (!current || remote.revision > baseRevision(entity, remote.id)) putRemote(entity, remote);
  });
}
/** Both versions remain archived locally; the chosen version is then synced. */
export function resolveConflict(id: string, choice: 'phone' | 'cloud') {
  sqlite.withTransactionSync(() => {
    const item = sqlite.getFirstSync<{ entity: Entity; record_id: string; remote_data: string; remote_revision: number }>(
      'SELECT * FROM sync_conflicts WHERE id=? AND resolved_at IS NULL', id);
    if (!item) return;
    const current = localRow(item.entity, item.record_id);
    // Archive the latest phone edit too, not only the version seen when conflict was first detected.
    if (current) sqlite.runSync('UPDATE sync_conflicts SET local_data=? WHERE id=?', JSON.stringify(payload(item.entity, current)), id);
    if (choice === 'cloud') putRemote(item.entity, JSON.parse(item.remote_data) as RemoteRecord);
    else setBase(item.entity, item.record_id, item.remote_revision);
    sqlite.runSync('UPDATE sync_conflicts SET resolved_at=? WHERE id=?', new Date().toISOString(), id);
  });
}

