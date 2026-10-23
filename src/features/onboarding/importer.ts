import { useSyncExternalStore } from 'react';
import { addDays, monthRange } from '@/lib/calendar';
import { checkSms } from '@/lib/captureAccess';
import { getSettings, updateSettings } from '@/lib/settings';
import { readSmsPage, smsReaderAvailable } from '@/lib/smsReader';
import { parseSms } from './parseSms';
import { saveSms } from './saveSms';

export const IMPORT_DAYS = 90;
export type ImportSource = { id: string; name: string; payments: number; done: boolean };
export type ImportState = {
  status: 'idle' | 'running' | 'done' | 'error';
  daysTotal: number; daysDone: number; sources: ImportSource[];
  scanned: number; skipped: number; duplicates: number;
  error: 'permission' | 'unavailable' | 'failed' | null;
};
const idle: ImportState = { status: 'idle', daysTotal: IMPORT_DAYS, daysDone: 0, sources: [],
  scanned: 0, skipped: 0, duplicates: 0, error: null };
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
    if (!smsReaderAvailable) { set({ ...state, status: 'error', error: 'unavailable' }); return; }
    if (await checkSms() !== 'granted') { set({ ...state, status: 'error', error: 'permission' }); return; }
    const end = Date.now();
    const currency = getSettings().currency;
    // Day-sized windows bound memory and make progress reflect actual scanned days.
    for (let day = 0; day < IMPORT_DAYS; day++) {
      const start = addDays(new Date(end), day - IMPORT_DAYS).getTime();
      const until = addDays(new Date(end), day + 1 - IMPORT_DAYS).getTime();
      let afterId = '0';
      while (true) {
        const messages = await readSmsPage(start, until, afterId);
        if (messages.length === 0) break;
        for (const message of messages) {
          const parsed = parseSms(message.sender, message.body);
          let added = false;
          if (parsed && parsed.currency === currency) added = await saveSms(message, parsed);
          const sources = [...state.sources];
          if (added && parsed) {
            const previous = sources.findIndex((source) => source.id === parsed.institution);
            if (previous < 0) sources.push({ id: parsed.institution, name: parsed.institution, payments: 1, done: false });
            else sources[previous] = { ...sources[previous], payments: sources[previous].payments + 1 };
          }
          set({ ...state, sources, scanned: state.scanned + 1,
            skipped: state.skipped + (!parsed || parsed.currency !== currency ? 1 : 0),
            duplicates: state.duplicates + (parsed && parsed.currency === currency && !added ? 1 : 0) });
        }
        const nextId = messages[messages.length - 1].id;
        if (nextId === afterId) throw new Error('sms_page_stalled');
        afterId = nextId;
        if (messages.length < 200) break;
      }
      set({ ...state, daysDone: day + 1 });
    }
    // Remembered so later sign-ins go straight to the timeline instead of scanning again.
    await updateSettings({ smsImportedAt: new Date().toISOString() });
    set({ ...state, status: 'done', sources: state.sources.map((source) => ({ ...source, done: true })) });
  } catch {
    set({ ...state, status: 'error', error: 'failed' });
  }
}
/** Retry/re-scan is safe: each payment has a stable unique source key. */
export function startImport(): void {
  if (state.status === 'running') return;
  set({ ...idle, status: 'running' });
  void run();
}

