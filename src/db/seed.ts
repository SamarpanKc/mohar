// First-run data every install needs: the starter categories and a Cash account.
// Icons and hues come from spec §1 and §4. Categories the spec gives no hue stay null.
import { eq } from 'drizzle-orm';

import type { Db } from './client';
import { accounts, categories, type HueName, type TxnDirection } from './schema';

type StarterCategory = {
  name: string;
  icon: string;
  hue: HueName | null;
  direction: TxnDirection;
  excluded_from_spending: boolean;
};

export const STARTER_CATEGORIES: readonly StarterCategory[] = [
  { name: 'Food & drinks', icon: 'Coffee', hue: 'coral', direction: 'out', excluded_from_spending: false },
  { name: 'Groceries', icon: 'ShoppingBasket', hue: 'mint', direction: 'out', excluded_from_spending: false },
  { name: 'Transport', icon: 'Bus', hue: 'sky', direction: 'out', excluded_from_spending: false },
  { name: 'Rent', icon: 'House', hue: 'spark', direction: 'out', excluded_from_spending: false },
  { name: 'Mobile & internet', icon: 'Smartphone', hue: 'amber', direction: 'out', excluded_from_spending: false },
  { name: 'Shopping', icon: 'ShoppingBag', hue: null, direction: 'out', excluded_from_spending: false },
  { name: 'Health', icon: 'Heart', hue: null, direction: 'out', excluded_from_spending: false },
  { name: 'Family support', icon: 'Users', hue: null, direction: 'out', excluded_from_spending: false },
  // Where money goes in daily life in Nepal; added on top of the originals by name.
  { name: 'Fuel', icon: 'Fuel', hue: null, direction: 'out', excluded_from_spending: false },
  { name: 'Bills & utilities', icon: 'Zap', hue: null, direction: 'out', excluded_from_spending: false },
  { name: 'Education', icon: 'GraduationCap', hue: null, direction: 'out', excluded_from_spending: false },
  { name: 'Digital subscriptions', icon: 'Repeat', hue: null, direction: 'out', excluded_from_spending: false },
  { name: 'Entertainment', icon: 'Clapperboard', hue: null, direction: 'out', excluded_from_spending: false },
  { name: 'Travel', icon: 'Plane', hue: null, direction: 'out', excluded_from_spending: false },
  { name: 'Personal care', icon: 'Sparkles', hue: null, direction: 'out', excluded_from_spending: false },
  { name: 'Gifts & donations', icon: 'Gift', hue: null, direction: 'out', excluded_from_spending: false },
  { name: 'EMI & loans', icon: 'HandCoins', hue: null, direction: 'out', excluded_from_spending: false },
  { name: 'Fees & charges', icon: 'Receipt', hue: null, direction: 'out', excluded_from_spending: false },
  // Money set aside is still yours: not spending.
  { name: 'Savings & investments', icon: 'PiggyBank', hue: null, direction: 'out', excluded_from_spending: true },
  { name: 'Lending', icon: 'ArrowUpRight', hue: null, direction: 'out', excluded_from_spending: true },
  { name: 'Repayment paid', icon: 'ArrowUpRight', hue: null, direction: 'out', excluded_from_spending: true },
  { name: 'Salary', icon: 'BriefcaseBusiness', hue: null, direction: 'in', excluded_from_spending: false },
  { name: 'Business income', icon: 'Store', hue: null, direction: 'in', excluded_from_spending: false },
  { name: 'Interest', icon: 'Percent', hue: null, direction: 'in', excluded_from_spending: false },
  { name: 'Refund & cashback', icon: 'RotateCcw', hue: null, direction: 'in', excluded_from_spending: false },
  { name: 'Repayment received', icon: 'ArrowDownLeft', hue: null, direction: 'in', excluded_from_spending: true },
  // Where money comes from in Nepal, beyond a salary.
  { name: 'Remittance', icon: 'Globe', hue: null, direction: 'in', excluded_from_spending: false },
  { name: 'Freelance & online work', icon: 'Laptop', hue: null, direction: 'in', excluded_from_spending: false },
  { name: 'Rent received', icon: 'House', hue: null, direction: 'in', excluded_from_spending: false },
  { name: 'Dividend', icon: 'Coins', hue: null, direction: 'in', excluded_from_spending: false },
  { name: 'Pension & allowance', icon: 'Landmark', hue: null, direction: 'in', excluded_from_spending: false },
  { name: 'Gifts received', icon: 'Gift', hue: null, direction: 'in', excluded_from_spending: false },
  // Your own money coming back, or money you owe: not income.
  { name: 'Shares & IPO refund', icon: 'TrendingUp', hue: null, direction: 'in', excluded_from_spending: true },
  { name: 'Savings & fund withdrawal', icon: 'PiggyBank', hue: null, direction: 'in', excluded_from_spending: true },
  { name: 'Borrowed money', icon: 'HandCoins', hue: null, direction: 'in', excluded_from_spending: true },
];

export const CASH_ACCOUNT_NAME = 'Cash';

/** Idempotent: adds any starter category that is missing by name, and a Cash account. */
export async function seedStarterData(db: Db): Promise<void> {
  const existing = new Set((await db.select({ name: categories.name }).from(categories)).map((c) => c.name));
  const missing = STARTER_CATEGORIES.filter((c) => !existing.has(c.name));
  if (missing.length > 0) {
    await db.insert(categories).values(missing.map((c) => ({ ...c })));
  }

  const cash = await db.select({ id: accounts.id }).from(accounts).where(eq(accounts.kind, 'cash')).limit(1);
  if (cash.length === 0) {
    await db.insert(accounts).values({ name: CASH_ACCOUNT_NAME, kind: 'cash' });
  }
}
