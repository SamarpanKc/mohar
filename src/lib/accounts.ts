import type { AccountKind } from '@/db/schema';
import { normalizeInstitutionName } from '@/features/onboarding/parseSms';

const KEEP_BANK_WORD = /^(?:Nepal Bank|Rastriya Banijya Bank|Agricultural Development Bank)$/i;

/** Clean bank name for display: maps raw sender IDs like "Gbime" -> "Global IME". */
export function displayAccountName(name: string): string {
  return normalizeInstitutionName(name) ?? name;
}

/** Compact bank name for tight rows: "Nabil Bank" -> "Nabil", "Gbime" -> "Global IME". */
export function shortAccountName(name: string): string {
  const clean = displayAccountName(name).trim();
  if (KEEP_BANK_WORD.test(clean)) return clean;
  return clean.replace(/\s+(?:Bikas\s+|Development\s+)?Bank$/i, '');
}

/** Spec §8: banks "Nabil ••4821"; wallets and cash by name. */
export function formatAccount(account: { name: string; kind: AccountKind; last4: string | null }): string {
  const cleanName = displayAccountName(account.name);
  if ((account.kind === 'bank' || account.kind === 'card') && account.last4) {
    return `${cleanName} ••${account.last4}`;
  }
  return cleanName;
}

export const accountIcon = { bank: 'Landmark', card: 'Landmark', wallet: 'Wallet', cash: 'Banknote' } as const;
