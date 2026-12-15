import { hydrateSettings, type Settings } from '@/lib/settings';

import type { Db } from './client';
import { settings } from './schema';

const KEYS: readonly (keyof Settings)[] = [
  'currency', 'calendar', 'theme', 'hideAmountsOnOpen', 'name', 'nameSource', 'email',
  'accountProvider', 'accountPhoto', 'photoUri', 'avatarSource', 'onboarded', 'smsImportedAt',
  'smsScannedAt', 'transfersCheckedAt', 'currencySource',
  'birthDate', 'lifeStage', 'goal', 'moneyKinds', 'incomeBand', 'aboutAnsweredAt', 'aboutSyncedAt', 'demoCleanedAt', 'profession', 'professionOther', 'reminderOn', 'reminderTime', 'bellSeenAt', 'importNudgeDismissedAt', 'startedAt',
];

/** Loads stored settings into memory and wires saving back to SQLite. */
export async function loadSettings(db: Db): Promise<void> {
  const rows = await db.select().from(settings);
  const stored: Partial<Record<keyof Settings, unknown>> = {};
  for (const row of rows) {
    if ((KEYS as readonly string[]).includes(row.key)) stored[row.key as keyof Settings] = row.value;
  }
  hydrateSettings(stored as Partial<Settings>, async (patch) => {
    for (const [key, value] of Object.entries(patch)) {
      await db
        .insert(settings)
        .values({ key, value })
        .onConflictDoUpdate({ target: settings.key, set: { value } });
    }
  });
}
