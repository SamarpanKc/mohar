// Which monthly limit to keep when this phone and the account disagree. Pure, so it
// can be tested without Supabase. The newest change wins, comparing instants: the account
// writes "+00:00" and the phone "Z", so as text one change looks like two.

export type LocalLimit = { monthlyLimit: number; limitChangedAt: string };
export type RemoteLimit = { monthly_limit: number | null; monthly_limit_at: string | null };

export type LimitStep =
  /** The account has a newer limit: take it on this phone. */
  | { kind: 'pull'; monthlyLimit: number; at: string }
  /** This phone has a change the account has not seen: send it. */
  | { kind: 'push'; monthlyLimit: number; at: string }
  | { kind: 'none' };

const instant = (iso: string) => (iso ? Date.parse(iso) : -Infinity);

export function limitStep(local: LocalLimit, remote: RemoteLimit | null): LimitStep {
  const remoteAt = remote?.monthly_limit_at ?? '';
  const remoteLimit = Math.max(0, Math.round(Number(remote?.monthly_limit ?? 0)) || 0);
  if (remoteAt && instant(remoteAt) > instant(local.limitChangedAt)) {
    return { kind: 'pull', monthlyLimit: remoteLimit, at: remoteAt };
  }
  if (local.limitChangedAt && instant(local.limitChangedAt) > instant(remoteAt)) {
    return { kind: 'push', monthlyLimit: local.monthlyLimit, at: local.limitChangedAt };
  }
  return { kind: 'none' };
}
