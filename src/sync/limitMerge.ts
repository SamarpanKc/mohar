// Which monthly limit to keep when this phone and the account disagree. Pure, so it
// can be tested without Supabase. The newest change wins; ISO times compare as text.

export type LocalLimit = { monthlyLimit: number; limitChangedAt: string };
export type RemoteLimit = { monthly_limit: number | null; monthly_limit_at: string | null };

export type LimitStep =
  /** The account has a newer limit: take it on this phone. */
  | { kind: 'pull'; monthlyLimit: number; at: string }
  /** This phone has a change the account has not seen: send it. */
  | { kind: 'push'; monthlyLimit: number; at: string }
  | { kind: 'none' };

export function limitStep(local: LocalLimit, remote: RemoteLimit | null): LimitStep {
  const remoteAt = remote?.monthly_limit_at ?? '';
  const remoteLimit = Math.max(0, Math.round(Number(remote?.monthly_limit ?? 0)) || 0);
  if (remoteAt && (!local.limitChangedAt || remoteAt > local.limitChangedAt)) {
    return { kind: 'pull', monthlyLimit: remoteLimit, at: remoteAt };
  }
  if (local.limitChangedAt && local.limitChangedAt > remoteAt) {
    return { kind: 'push', monthlyLimit: local.monthlyLimit, at: local.limitChangedAt };
  }
  return { kind: 'none' };
}
