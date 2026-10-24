import type { Account, AccountKind } from '@/db/schema';
import { t as strings } from '@/i18n/en';
import { formatAccount } from '@/lib/accounts';

import { timeAgo, type AccountSummary } from './useAccounts';

/** "Bank · ••4821", "Wallet", "Kept by you". */
export function accountSubtitle(kind: AccountKind, last4: string | null): string {
  const s = strings.accountsScreen;
  const label = kind === 'cash' ? s.keptByYou : kind === 'wallet' ? s.wallet : kind === 'card' ? s.card : s.bank;
  return last4 ? `${label} · ••${last4}` : label;
}

/** "Nabil Bank ••4821", "eSewa". */
export function accountTitle(account: Account): string {
  return formatAccount({ name: account.name, kind: account.kind, last4: account.last4 });
}

/** "From Nabil Bank SMS · 2 h ago", "Set by you · 3 days ago", or a nudge to set it. */
export function balanceSourceLabel(summary: AccountSummary, now = new Date()): string {
  const s = strings.accountsScreen;
  const { source, account } = summary;
  if (source.kind === 'sms') return s.fromSms(account.institution ?? account.name, timeAgo(source.at, now, strings.time));
  if (source.kind === 'you') return s.setByYou(timeAgo(source.at, now, strings.time));
  return s.notConfirmed;
}

/** Accounts at the same bank as `account`, first: likely the same money. */
export function mergeCandidates(account: Account, all: readonly AccountSummary[]): AccountSummary[] {
  const others = all.filter((a) => a.account.id !== account.id && a.account.kind !== 'cash');
  const same = (a: AccountSummary) => a.account.institution !== null && a.account.institution === account.institution;
  return [...others.filter(same), ...others.filter((a) => !same(a))];
}
