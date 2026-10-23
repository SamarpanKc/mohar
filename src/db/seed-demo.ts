// Demo data from spec §9, for comparing the app with Screen 06.
// Loaded only in dev builds and only when there are no transactions.
import { count, eq } from 'drizzle-orm';

import { startOfDay } from '@/lib/calendar';
import { currentCurrency } from '@/lib/money';
import { getSettings, updateSettings } from '@/lib/settings';

import type { Db } from './client';
import {
  accounts,
  categories,
  counterparties,
  ledgerEntries,
  transactions,
  type AccountKind,
  type HueName,
  type PartyKind,
  type TxnDirection,
} from './schema';

const DEMO_YOU = 'Samarpan KC';
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

type DemoAccount = { key: string; name: string; kind: AccountKind; institution?: string; last4?: string };
type DemoParty = { key: string; name: string; kind: PartyKind; hue?: HueName };
type DemoRow = {
  daysAgo: number;
  /** Local clock time, used when it is not in the future. */
  time: [number, number];
  party: string;
  category: string | null;
  account: string;
  direction: TxnDirection;
  rupees: number;
  review?: boolean;
};

const ACCOUNTS: DemoAccount[] = [
  { key: 'nabil', name: 'Nabil', kind: 'bank', institution: 'Nabil Bank', last4: '4821' },
  { key: 'nic', name: 'NIC Asia', kind: 'bank', institution: 'NIC Asia Bank', last4: '0193' },
  { key: 'esewa', name: 'eSewa', kind: 'wallet', institution: 'eSewa' },
];

const PARTIES: DemoParty[] = [
  { key: 'java', name: 'Himalayan Java', kind: 'merchant' },
  { key: 'pathao', name: 'Pathao', kind: 'merchant' },
  { key: 'ram', name: 'Ram Shrestha', kind: 'person', hue: 'sky' },
  { key: 'bhatbhateni', name: 'Bhatbhateni Supermarket', kind: 'merchant' },
  { key: 'sagarmatha', name: 'Sagarmatha Digital', kind: 'employer' },
  { key: 'ntc', name: 'NTC', kind: 'merchant' },
  { key: 'momo', name: 'Momo Hut', kind: 'merchant' },
  { key: 'worldlink', name: 'WorldLink', kind: 'merchant' },
];

const ROWS: DemoRow[] = [
  { daysAgo: 0, time: [9, 15], party: 'java', category: 'Food & drinks', account: 'nabil', direction: 'out', rupees: 450 },
  { daysAgo: 0, time: [8, 40], party: 'pathao', category: 'Transport', account: 'esewa', direction: 'out', rupees: 230 },
  { daysAgo: 0, time: [7, 5], party: 'ram', category: 'Lending', account: 'esewa', direction: 'out', rupees: 2000 },
  { daysAgo: 1, time: [19, 20], party: 'bhatbhateni', category: 'Groceries', account: 'nic', direction: 'out', rupees: 3240 },
  { daysAgo: 1, time: [16, 2], party: 'sagarmatha', category: 'Salary', account: 'nabil', direction: 'in', rupees: 85000 },
  { daysAgo: 1, time: [13, 30], party: 'ntc', category: null, account: 'esewa', direction: 'out', rupees: 500, review: true },
  { daysAgo: 1, time: [12, 10], party: 'momo', category: 'Food & drinks', account: 'cash', direction: 'out', rupees: 175 },
  { daysAgo: 2, time: [18, 45], party: 'worldlink', category: 'Mobile & internet', account: 'nabil', direction: 'out', rupees: 1120 },
];

/** An instant `daysAgo` days back at a Kathmandu clock time, never in the future. */
function occurredAt(now: Date, row: DemoRow): string {
  const dayStart = startOfDay(new Date(now.getTime() - row.daysAgo * DAY_MS));
  const [h, m] = row.time;
  const wanted = new Date(dayStart.getTime() + h * HOUR_MS + m * 60 * 1000);
  if (wanted.getTime() < now.getTime()) return wanted.toISOString();
  // Early in the morning: spread today's rows between midnight and now, in the same order.
  const order = ROWS.indexOf(row) + 1;
  const step = (now.getTime() - dayStart.getTime()) / (ROWS.length + 1);
  return new Date(now.getTime() - order * step).toISOString();
}

export async function seedDemo(db: Db, now: Date = new Date()): Promise<boolean> {
  if (!__DEV__) return false;
  const [{ value: txnCount }] = await db.select({ value: count() }).from(transactions);
  if (txnCount > 0) return false;
  if (!getSettings().name) await updateSettings({ name: DEMO_YOU });
  // Demo amounts are whole major units of whatever currency the phone uses.
  const unit = 10 ** currentCurrency().exponent;

  const cats = await db.select({ id: categories.id, name: categories.name }).from(categories);
  const categoryId = (name: string | null) => (name ? cats.find((c) => c.name === name)?.id ?? null : null);

  const [cash] = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.kind, 'cash')).limit(1);
  const accountIds: Record<string, string> = { cash: cash.id };
  for (const a of ACCOUNTS) {
    const [row] = await db
      .insert(accounts)
      .values({ name: a.name, kind: a.kind, institution: a.institution, last4: a.last4 })
      .returning({ id: accounts.id });
    accountIds[a.key] = row.id;
  }

  const partyIds: Record<string, string> = {};
  for (const p of PARTIES) {
    const [row] = await db
      .insert(counterparties)
      .values({ name: p.name, kind: p.kind, hue: p.hue })
      .returning({ id: counterparties.id });
    partyIds[p.key] = row.id;
  }

  for (const r of ROWS) {
    const when = occurredAt(now, r);
    const [txn] = await db
      .insert(transactions)
      .values({
        account_id: accountIds[r.account],
        direction: r.direction,
        amount: r.rupees * unit,
        occurred_at: when,
        counterparty_id: partyIds[r.party],
        category_id: categoryId(r.category),
        source: r.review ? 'sms' : 'manual',
        needs_review: r.review ?? false,
      })
      .returning({ id: transactions.id });
    if (r.category === 'Lending') {
      await db.insert(ledgerEntries).values({
        counterparty_id: partyIds[r.party],
        transaction_id: txn.id,
        amount: r.rupees * unit,
        kind: 'lent',
        occurred_at: when,
      });
    }
  }
  return true;
}
