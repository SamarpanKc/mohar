import { getSettings } from '@/lib/settings';
import { fetchWithTimeout } from '@/lib/network';
import { parseSms } from '@/features/onboarding/parseSms';
import { saveSms } from '@/features/onboarding/saveSms';
import { emailAddress, emailText, type EmailPart } from '@/features/onboarding/emailMessage';
import { clearGmailAccess, getGmailToken } from './google';

export type MailProgress = { scanned: number; imported: number; skipped: number; duplicates: number };
export class GmailError extends Error {
  constructor(public readonly reason: 'connect' | 'failed' | 'sender' | 'busy') { super(reason); }
}
type Message = { id: string; internalDate: string; payload: EmailPart & { headers?: { name: string; value: string }[] } };
let running = false;
async function read<T>(path: string, token: string): Promise<T> {
  const response = await fetchWithTimeout('https://gmail.googleapis.com/gmail/v1/users/me/' + path, {
    headers: { Authorization: 'Bearer ' + token },
  });
  if (response.status === 401 || response.status === 403) { clearGmailAccess(); throw new GmailError('connect'); }
  if (!response.ok) throw new GmailError('failed');
  return await response.json() as T;
}
/** Explicit sender filter, last 90 days, no attachments, no raw email persistence. */
export async function importGmail(sender: string, bank: string, progress: (value: MailProgress) => void): Promise<MailProgress> {
  const address = sender.trim().toLowerCase();
  if (!/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(address)) throw new GmailError('sender');
  if (running) throw new GmailError('busy');
  const token = await getGmailToken();
  if (!token) throw new GmailError('connect');
  running = true;
  const result: MailProgress = { scanned: 0, imported: 0, skipped: 0, duplicates: 0 };
  let page: string | undefined;
  const seenPages = new Set<string>();
  try {
    do {
      const query = new URLSearchParams({ q: `from:(${address}) newer_than:90d {debited credited paid received withdrawn deposited}`, maxResults: '50' });
      if (page) query.set('pageToken', page);
      const list = await read<{ messages?: { id: string }[]; nextPageToken?: string }>('messages?' + query, token);
      for (const item of list.messages ?? []) {
        // Stop if account/token was disconnected or switched during a scan.
        if (await getGmailToken() !== token) throw new GmailError('connect');
        const message = await read<Message>('messages/' + encodeURIComponent(item.id) + '?format=full', token);
        const from = message.payload.headers?.find(header => header.name.toLowerCase() === 'from')?.value ?? '';
        const body = emailText(message.payload);
        const timestamp = Number(message.internalDate);
        const parsed = emailAddress(from) === address ? parseSms(bank, body) : null;
        result.scanned++;
        if (parsed && parsed.currency === getSettings().currency && Number.isSafeInteger(timestamp) && timestamp > 0 && timestamp <= Date.now()) {
          const added = await saveSms({ id: 'gmail:' + message.id, sender: bank, body: '', timestamp }, parsed, 'import');
          if (added) result.imported++; else result.duplicates++;
        } else result.skipped++;
        progress({ ...result });
      }
      page = list.nextPageToken;
      if (page && seenPages.has(page)) throw new GmailError('failed');
      if (page) seenPages.add(page);
    } while (page);
    return result;
  } catch (error) {
    if (error instanceof GmailError) throw error;
    throw new GmailError('failed');
  } finally { running = false; }
}

