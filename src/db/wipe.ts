// Clears Mohar on this phone, as after a fresh install: payments, accounts, people,
// categories and settings. Starter categories and the Cash account come back.
import { defaultSettings, updateSettings } from '@/lib/settings';

import { db, sqlite } from './client';
import { seedStarterData } from './seed';

const TABLES = ['ledger_entries', 'transactions', 'category_rules', 'counterparties', 'categories', 'accounts', 'sync_conflicts', 'settings'];

export async function wipeThisPhone(): Promise<void> {
  sqlite.withTransactionSync(() => {
    for (const table of TABLES) sqlite.runSync(`DELETE FROM ${table}`);
  });
  // Saved again from the defaults, so the next launch starts at Welcome.
  await updateSettings(defaultSettings());
  await seedStarterData(db);
}
