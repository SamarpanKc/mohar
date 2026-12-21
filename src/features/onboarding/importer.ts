import { useSyncExternalStore } from 'react';
import { track } from '@/lib/analytics';
import { addDays, monthRange } from '@/lib/calendar';
import { checkSms } from '@/lib/captureAccess';
import { updateSettings } from '@/lib/settings';
import { smsReaderAvailable } from '@/lib/smsReader';
import { newBatch, settleCards } from './cards';
import { exclusive, IMPORT_DAYS, scanWindow } from './scan';

export { IMPORT_DAYS };
export type ImportSource = { id: string; name: string; payments: number; done: boolean };
export type ImportState = {
  status: 'idle' | 'running' | 'done' | 'error';
  daysTotal: number; daysDone: number; sources: ImportSource[];
  scanned: number; skipped: number; duplicates: number;
  /** Payments found in a currency other than the app's (after you already had entries). */
  otherCurrency: number;
  error: 'permission' | 'unavailable' | 'failed' | null;
};
const idle: ImportState = { status: 'idle', daysTotal: IMPORT_DAYS, daysDone: 0, sources: [],
  scanned: 0, skipped: 0, duplicates: 0, otherCurrency: 0, error: null };
let state: ImportState = idle;
const listeners = new Set<() => void>();
function set(next: ImportState) { state = next; for (const listener of listeners) listener(); }
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function getImportState() { return state; }
export function useImport() { return useSyncExternalStore(subscribe, getImportState); }
export function readingMonth(s: ImportState, now = new Date()) {
  return monthRange(addDays(now, -(s.daysTotal - s.daysDone))).name;
}

async function run() {
  try {
    if (!smsReaderAvailable) { track('sms_import_failed', { reason: 'unavailable' }); set({ ...state, status: 'error', error: 'unavailable' }); return; }
    if (await checkSms() !== 'granted') { track('sms_import_failed', { reason: 'permission' }); set({ ...state, status: 'error', error: 'permission' }); return; }
    const end = Date.now();
    const batch = newBatch();
    // Day-sized windows bound memory and make progress reflect actual scanned days.
    for (let day = 0; day < IMPORT_DAYS; day++) {
      const start = addDays(new Date(end), day - IMPORT_DAYS).getTime();
      const until = addDays(new Date(end), day + 1 - IMPORT_DAYS).getTime();
      await scanWindow(start, until, batch, (outcome) => {
        const sources = [...state.sources];
        if (outcome.kind === 'added') {
          const previous = sources.findIndex((source) => source.id === outcome.parsed.institution);
          if (previous < 0) sources.push({ id: outcome.parsed.institution, name: outcome.parsed.institution, payments: 1, done: false });
          else sources[previous] = { ...sources[previous], payments: sources[previous].payments + 1 };
        }
        set({ ...state, sources, scanned: state.scanned + 1,
          skipped: state.skipped + (outcome.kind === 'skipped' ? 1 : 0),
          duplicates: state.duplicates + (outcome.kind === 'duplicate' ? 1 : 0),
          otherCurrency: state.otherCurrency + (outcome.kind === 'otherCurrency' ? 1 : 0) });
      });
      set({ ...state, daysDone: day + 1 });
    }
    await settleCards(batch, { all: true });
    // Remembered so later sign-ins skip the import and catch-up starts from here.
    await updateSettings({ smsImportedAt: new Date().toISOString(), smsScannedAt: end });
    set({ ...state, status: 'done', sources: state.sources.map((source) => ({ ...source, done: true })) });
    track('sms_import_finished', {
      payments: state.sources.reduce((sum, source) => sum + source.payments, 0),
      banks: state.sources.length, messages_read: state.scanned, days: IMPORT_DAYS,
    });
  } catch {
    track('sms_import_failed', { reason: 'failed' });
    set({ ...state, status: 'error', error: 'failed' });
  }
}
/** Retry/re-scan is safe: each payment has a stable unique source key. */
export function startImport(): void {
  if (state.status === 'running') return;
  set({ ...idle, status: 'running' });
  void exclusive(run);
}
