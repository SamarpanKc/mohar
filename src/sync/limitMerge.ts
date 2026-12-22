// Whether the account holds a newer monthly limit than this phone, from versions that saved it
// there. Pure, so it can be tested without Supabase. Compares instants: the account writes
// "+00:00" and the phone "Z", so as text one change looks like two.

export type LocalLimit = { monthlyLimit: number; limitChangedAt: string };
export type RemoteLimit = { monthly_limit: number | null; monthly_limit_at: string | null };

const instant = (iso: string) => (iso ? Date.parse(iso) : -Infinity);

/** The account's limit when it is the newer one, else null: the phone keeps its own. */
export function newerLimit(local: LocalLimit, remote: RemoteLimit | null): { monthlyLimit: number; at: string } | null {
  const at = remote?.monthly_limit_at ?? '';
  if (!at || !(instant(at) > instant(local.limitChangedAt))) return null;
  return { monthlyLimit: Math.max(0, Math.round(Number(remote?.monthly_limit ?? 0)) || 0), at };
}
