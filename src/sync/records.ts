import type { Json } from '@/types/supabase';

export const entities = ['categories', 'accounts', 'counterparties', 'category_rules', 'transactions', 'ledger_entries'] as const;
export type Entity = typeof entities[number];
export type RecordData = { id: string } & Record<string, Json>;
export type RemoteRecord = RecordData & { revision: number; user_id: string };
export const fields: Record<Entity, readonly string[]> = {
  accounts: ['name','kind','institution','last4','aliases','opening_balance','balance_as_of','deleted_at'],
  categories: ['name','icon','hue','direction','excluded_from_spending','deleted_at'],
  counterparties: ['name','kind','phone','aliases','hue','default_category_id','deleted_at'],
  category_rules: ['key','category_id','hits','overrides','last_used','deleted_at'],
  transactions: ['account_id','to_account_id','direction','amount','occurred_at','counterparty_id','category_id','note','source','source_key','balance_after','needs_review','deleted_at'],
  ledger_entries: ['counterparty_id','transaction_id','amount','kind','occurred_at','due_on','note','deleted_at'],
};
export function payload(entity: Entity, row: Record<string, unknown>): RecordData {
  if (typeof row.id !== 'string') throw new Error('invalid_record');
  const result: RecordData = { id: row.id };
  for (const key of fields[entity]) {
    let value: unknown = row[key] ?? null;
    if (key === 'aliases' && typeof value === 'string') value = JSON.parse(value) as unknown;
    if (key === 'needs_review' || key === 'excluded_from_spending') value = Boolean(value);
    if (typeof value === 'number' && !Number.isSafeInteger(value)) throw new Error('unsafe_number');
    result[key] = value as Json;
  }
  return result;
}
export function remoteRecord(entity: Entity, value: unknown, owner: string): RemoteRecord {
  if (!value || typeof value !== 'object') throw new Error('invalid_record');
  const row = value as Record<string, unknown>;
  if (row.user_id !== owner || typeof row.revision !== 'number' || !Number.isSafeInteger(row.revision) || row.revision < 1) throw new Error('invalid_owner');
  if (fields[entity].some(key => !(key in row))) throw new Error('missing_field');
  return { ...payload(entity, row), revision: row.revision, user_id: owner };
}
// Moments, which the server writes as "+00:00" and the phone as "Z". due_on is a plain day.
const MOMENTS = new Set(['occurred_at', 'deleted_at', 'balance_as_of', 'last_used']);
function comparable(entity: Entity, record: RecordData): string {
  return JSON.stringify(payload(entity, record), (key, value: unknown) =>
    MOMENTS.has(key) && typeof value === 'string' && Number.isFinite(Date.parse(value)) ? Date.parse(value) : value);
}
/** The same content, whichever side wrote it. */
export function sameRecord(entity: Entity, left: RecordData, right: RecordData): boolean {
  return comparable(entity, left) === comparable(entity, right);
}
