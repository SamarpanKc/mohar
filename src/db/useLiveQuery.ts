// Live queries that survive big writes. SQLite reports one change per row, and Drizzle's
// own hook re-runs its query for each, so sorting 200 payments froze the app. Here a burst
// of changes marks tables as changed, and every query on them re-runs once, together.
import { addDatabaseChangeListener } from 'expo-sqlite';
import type { useLiveQuery as drizzleLiveQuery } from 'drizzle-orm/expo-sqlite';
import { getTableConfig, type SQLiteTable } from 'drizzle-orm/sqlite-core';
import { useMemo, useSyncExternalStore } from 'react';

const BURST_MS = 60;

type Watcher = { tables: readonly string[]; run: () => void };
const watchers = new Set<Watcher>();
const changed = new Set<string>();
let listener: { remove: () => void } | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;

function flush() {
  timer = null;
  const tables = new Set(changed);
  changed.clear();
  for (const watcher of [...watchers]) if (watcher.tables.some((name) => tables.has(name))) watcher.run();
}

function watch(watcher: Watcher): () => void {
  watchers.add(watcher);
  listener ??= addDatabaseChangeListener(({ tableName }) => {
    changed.add(tableName);
    // Not pushed back by later changes, so a long import still shows progress.
    timer ??= setTimeout(flush, BURST_MS);
  });
  return () => {
    watchers.delete(watcher);
    if (watchers.size > 0) return;
    listener?.remove();
    listener = null;
    if (timer) clearTimeout(timer);
    timer = null;
    changed.clear();
  };
}

type Selectable = Parameters<typeof drizzleLiveQuery>[0];
/**
 * Every table a select reads, joined ones too: renaming a payee changes the payments that
 * show it. Drizzle keeps them on the query but leaves them out of the types.
 */
function tablesOf(query: Selectable): string[] {
  const { table, joins = [] } = (query as unknown as { config: { table: SQLiteTable; joins?: { table: SQLiteTable }[] } }).config;
  return [...new Set([table, ...joins.map((join) => join.table)].map((each) => getTableConfig(each).name))];
}

type Live<T> = { data: T; updatedAt: Date | undefined; error: Error | undefined };
type Shared<T> = { subscribe: (listener: () => void) => () => void; get: () => Live<T> };
const shared = new WeakMap<object, Shared<unknown>>();

/**
 * One result per query object, for every screen that shows it. The tabs stay mounted, so a
 * screen opened over them starts with the rows already here instead of reading them all again.
 * Forgotten once nobody shows it, so old rows never flash up later.
 */
function sharedResult<T>(query: Selectable): Shared<T> {
  const existing = shared.get(query);
  if (existing) return existing as Shared<T>;
  const empty: Live<T> = { data: [] as unknown as T, updatedAt: undefined, error: undefined };
  let state = empty;
  let shown: string | null = null;
  let stop: (() => void) | null = null;
  // Answers to a read asked for before everyone left are dropped.
  let round = 0;
  const listeners = new Set<() => void>();
  const show = (next: Live<T>) => {
    state = next;
    for (const listener of [...listeners]) listener();
  };
  const run = () => {
    const asked = round;
    Promise.resolve(query).then(
      (rows) => {
        if (asked !== round) return;
        // Sync marks each uploaded row as saved, which changes nothing on screen: don't draw it again.
        const next = JSON.stringify(rows);
        if (next === shown) return;
        shown = next;
        show({ data: rows as T, updatedAt: new Date(), error: undefined });
      },
      (error: Error) => {
        if (asked !== round) return;
        shown = null;
        show({ ...state, error });
      },
    );
  };
  const result: Shared<T> = {
    get: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      if (!stop) {
        run();
        stop = watch({ tables: tablesOf(query), run });
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size > 0) return;
        stop?.();
        stop = null;
        round += 1;
        shown = null;
        state = empty;
      };
    },
  };
  shared.set(query, result as Shared<unknown>);
  return result;
}

/** Same contract as Drizzle's useLiveQuery, for `db.select()` queries. */
export function useLiveQuery<T extends Selectable>(query: T, deps: unknown[] = []): Live<Awaited<T>> {
  // A query built while rendering is kept until `deps` change; one made once per module is shared.
  const kept = useMemo(() => query, deps);
  const { subscribe, get } = sharedResult<Awaited<T>>(kept);
  return useSyncExternalStore(subscribe, get);
}
