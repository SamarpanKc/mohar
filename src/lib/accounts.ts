import type { AccountKind } from '@/db/schema';

/** Spec §8: banks "Nabil ••4821"; wallets and cash by name. */
export function formatAccount(account: { name: string; kind: AccountKind; last4: string | null }): string {
  if ((account.kind === 'bank' || account.kind === 'card') && account.last4) {
    return `${account.name} ••${account.last4}`;
  }
  return account.name;
}

export const accountIcon = { bank: 'Landmark', card: 'Landmark', wallet: 'Wallet', cash: 'Banknote' } as const;
