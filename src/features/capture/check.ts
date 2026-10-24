// "SMS check": which money messages Mohar could and couldn't read, per sender.
// Reads the inbox on demand and keeps results in memory only. Message text is
// shown redacted (digits as #, names as [name]) and never saved.
import { classifySms, isPersonalSender, senderKey } from '@/features/onboarding/parseSms';
import { readSmsPage } from '@/lib/smsReader';

export const CHECK_DAYS = 30;
const DAY = 86_400_000;
const MAX_FORMATS = 5;
const MONEY_LIKE = /(?:NPR|NRs|Rs|रु|रू)\.?\s*[:-]?\s*[\d०-९]/i;

export type SenderCheck = { sender: string; read: number; payments: number; formats: string[] };
export type CheckResult = { read: number; payments: number; notUnderstood: number; senders: SenderCheck[] };

/** "A/C ##4821 paid to SITA GURUNG" → "A/C ##### paid to [name]". */
export function redact(body: string): string {
  return body
    .replace(/[\d०-९]/g, '#')
    .replace(/\S+@\S+/g, '[email]')
    .replace(/\b(to|from|by|of|at)\s+(?!your\b|ur\b|a\/c\b|account\b|ac\b|npr\b|rs\b|#)([A-Za-z][A-Za-z.' ]{1,40}?)(?=\s*[,.;:()]|\s+(?:on|via|ref|for|with|at|to|from)\b|\s*$)/gi, '$1 [name]')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function checkInbox(now = Date.now()): Promise<CheckResult> {
  const bySender = new Map<string, SenderCheck>();
  const result: CheckResult = { read: 0, payments: 0, notUnderstood: 0, senders: [] };
  let afterId = '0';
  while (true) {
    const page = await readSmsPage(now - CHECK_DAYS * DAY, now + 60_000, afterId);
    for (const message of page) {
      // Personal messages are not counted or shown.
      if (isPersonalSender(message.sender)) continue;
      result.read++;
      const key = senderKey(message.sender) || message.sender;
      const entry = bySender.get(key) ?? { sender: message.sender.trim(), read: 0, payments: 0, formats: [] };
      bySender.set(key, entry);
      entry.read++;
      const outcome = classifySms(message.sender, message.body);
      if ('parsed' in outcome) { entry.payments++; result.payments++; continue; }
      // OTPs, failed and future payments are skipped on purpose; only unread money messages matter.
      if (['otp', 'failed', 'notYet', 'promo'].includes(outcome.skip) || !MONEY_LIKE.test(message.body)) continue;
      result.notUnderstood++;
      const format = redact(message.body);
      if (entry.formats.length < MAX_FORMATS && !entry.formats.includes(format)) entry.formats.push(format);
    }
    if (page.length < 200) break;
    const nextId = page[page.length - 1].id;
    if (nextId === afterId) break;
    afterId = nextId;
  }
  result.senders = [...bySender.values()]
    .filter((entry) => entry.payments > 0 || entry.formats.length > 0)
    .sort((a, b) => b.formats.length - a.formats.length || b.payments - a.payments);
  return result;
}

/** Text for the share sheet: sender IDs and redacted formats only. */
export function shareText(result: CheckResult): string {
  return result.senders
    .filter((entry) => entry.formats.length > 0)
    .map((entry) => [`${entry.sender} (${entry.payments}/${entry.read} read as payments)`, ...entry.formats.map((f) => '- ' + f)].join('\n'))
    .join('\n\n');
}
