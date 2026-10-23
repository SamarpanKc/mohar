// Pure, conservative Nepal bank parser. No raw text is retained in its output.
export type ParsedSms = {
  institution: string; last4: string | null; amount: number;
  direction: 'in' | 'out' | 'transfer'; currency: 'NPR';
  party: string | null; category: string | null; reference?: string;
};
const BANKS: readonly [RegExp, string][] = [
  [/^(?:[A-Z]{2}-)?NABIL(?:BANK)?$/i, 'Nabil Bank'],
  [/^(?:[A-Z]{2}-)?NIC\s*ASIA(?:BANK)?$/i, 'NIC Asia'],
  [/^(?:[A-Z]{2}-)?NIMB(?:BANK)?$/i, 'NIMB'],
  [/^(?:[A-Z]{2}-)?GLOBAL(?:IME)?(?:BANK)?$/i, 'Global IME'],
  [/^(?:[A-Z]{2}-)?NMB(?:BANK)?$/i, 'NMB Bank'],
  [/^(?:[A-Z]{2}-)?SIDDHARTHA(?:BANK)?$/i, 'Siddhartha Bank'],
];
const MERCHANTS: readonly [RegExp, string, string][] = [
  [/\bHIMALAYAN JAVA\b/i, 'Himalayan Java', 'Food & drinks'],
  [/\bBHATBHATENI\b/i, 'Bhatbhateni', 'Groceries'],
  [/\bPATHAO\b/i, 'Pathao', 'Transport'],
  [/\bWORLDLINK\b/i, 'WorldLink', 'Mobile & internet'],
  [/\bNTC\b/i, 'NTC', 'Mobile & internet'],
];
const NUMBER = '(\\d+(?:,\\d+)*(?:\\.\\d{1,2})?)(?![\\d,]|\\.\\d)';
const MONEY = '(?:NPR|Rs\\.?)\\s*' + NUMBER;
const OUT = '\\b(?:debited|paid|withdrawn|spent)\\b';
const IN = '\\b(?:credited|received|deposited)\\b';
const outBefore = new RegExp(OUT + '\\s*(?:by|with|of|for)?\\s*' + MONEY, 'i');
const inBefore = new RegExp(IN + '\\s*(?:by|with|of|for)?\\s*' + MONEY, 'i');
const outAfter = new RegExp(MONEY + '\\s*(?:has been |is |was )?' + OUT, 'i');
const inAfter = new RegExp(MONEY + '\\s*(?:has been |is |was )?' + IN, 'i');

function minor(text: string): number | null {
  // Validate grouped numbers before stripping separators (western and South Asian).
  if (!/^(?:\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.\d{1,2})?$/.test(text)) return null;
  const [whole, fraction = ''] = text.replaceAll(',', '').split('.');
  const value = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}
export function parseSms(sender: string, body: string): ParsedSms | null {
  const institution = BANKS.find(([pattern]) => pattern.test(sender.trim()))?.[1];
  if (!institution || body.length > 4000) return null;
  if (/\b(?:otp|one.time.password|verification|failed|declined|unsuccessful|pending|reversed|reversal|requested|request|due|will be|not|never|unpaid)\b/i.test(body)) return null;
  if (/\b(?:USD|INR|EUR|GBP)\b/i.test(body)) return null;
  if ([...body.matchAll(/\b(?:debited|paid|withdrawn|spent|credited|received|deposited)\b/gi)].length !== 1) return null;
  const debit = outBefore.exec(body) ?? outAfter.exec(body);
  const credit = inBefore.exec(body) ?? inAfter.exec(body);
  if ((!debit && !credit) || (debit && credit)) return null;
  const amount = minor((debit ?? credit)![1]);
  if (amount === null) return null;
  const last4 = /(?:A\/?C|account)\s*(?:no\.?|number)?\s*[:#*xX\s-]*([\d*xX#]{4,})/i.exec(body)?.[1]?.replace(/\D/g, '').slice(-4);
  const merchant = MERCHANTS.find(([pattern]) => pattern.test(body));
  return {
    reference: /\b(?:txn|transaction|ref(?:erence)?)\s*(?:id|no\.?)?\s*[:#-]\s*([A-Z0-9-]{6,40})\b/i.exec(body)?.[1]?.toUpperCase(),
    institution, last4: last4?.length === 4 ? last4 : null, amount,
    direction: /\b(?:self transfer|own account|wallet load|wallet top.up)\b/i.test(body) ? 'transfer' : debit ? 'out' : 'in',
    currency: 'NPR', party: merchant?.[1] ?? null,
    category: debit ? merchant?.[2] ?? null : /\bsalary\b/i.test(body) ? 'Salary' : null,
  };
}

