// Live queries that survive big writes. SQLite reports one change per row, and Drizzle's
// own hook re-runs its query for each, so sorting 200 payments froze the app. Here a burst
// of changes marks tables as changed, and every query on them re-runs once, together.
import { addDatabaseChangeListener } from 'expo-sqlite';
import type { useLiveQuery as drizzleLiveQuery } from 'drizzle-orm/expo-sqlite';
import { getTableConfig, type SQLiteTable } from 'drizzle-orm/sqlite-core';
import { useEffect, useState } from 'react';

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

/** Same contract as Drizzle's useLiveQuery, for `db.select()` queries. */
export function useLiveQuery<T extends Selectable>(query: T, deps: unknown[] = []) {
  const [state, setState] = useState<{ data: Awaited<T>; updatedAt: Date | undefined; error: Error | undefined }>({
    data: [] as unknown as Awaited<T>,
    updatedAt: undefined,
    error: undefined,
  });
  useEffect(() => {
    let live = true;
    let shown: string | null = null;
    const run = () => {
      Promise.resolve(query).then(
        (data) => {
          // Sync marks each uploaded row as saved, which changes nothing on screen: don't draw it again.
          const next = JSON.stringify(data);
          if (!live || next === shown) return;
          shown = next;
          setState({ data, updatedAt: new Date(), error: undefined });
        },
        (error: Error) => { shown = null; if (live) setState((previous) => ({ ...previous, error })); },
      );
    };
    run();
    const stop = watch({ tables: tablesOf(query), run });
    return () => {
      live = false;
      stop();
    };
  }, deps);
  return state;
}
