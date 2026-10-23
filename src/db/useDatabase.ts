import { useMigrations } from 'drizzle-orm/expo-sqlite/migrator';
import { useEffect, useState } from 'react';

import { db } from './client';
import migrations from './migrations/migrations';
import { seedStarterData } from './seed';
import { loadSettings } from './settings';
import { seedDemo } from './seed-demo';

export type DatabaseState = { ready: boolean; error: Error | null };

/** Applies migrations, then first-run data (and demo data in dev builds). */
export function useDatabase(): DatabaseState {
  const migration = useMigrations(db, migrations);
  const [seeded, setSeeded] = useState(false);
  const [seedError, setSeedError] = useState<Error | null>(null);

  useEffect(() => {
    if (!migration.success || seeded) return;
    let cancelled = false;
    (async () => {
      await loadSettings(db);
      await seedStarterData(db);
      if (__DEV__ && process.env.EXPO_PUBLIC_DEMO_DATA === 'true') await seedDemo(db);
    })()
      .then(() => {
        if (!cancelled) setSeeded(true);
      })
      .catch((e: unknown) => {
        if (!cancelled) setSeedError(e instanceof Error ? e : new Error(String(e)));
      });
    return () => {
      cancelled = true;
    };
  }, [migration.success, seeded]);

  return { ready: migration.success && seeded, error: migration.error ?? seedError };
}
