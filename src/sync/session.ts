// The account behind this phone. Local-first: the app works fully without it,
// so failures here (offline, auth off) never block a screen. Only src/sync
// talks to Supabase; screens call these functions and move on.
import { ensureSession } from '@/sync/client';

let pending: Promise<boolean> | null = null;

/**
 * Makes sure an (anonymous) account exists for this phone. The server creates
 * the profile and starter categories on first sign-in (handle_new_user).
 * Resolves true when a session exists, false when it couldn't be made yet;
 * the next launch tries again.
 */
export function startSession(): Promise<boolean> {
  pending ??= ensureSession()
    .then((session) => session !== null)
    .catch(() => false)
    .finally(() => {
      pending = null;
    });
  return pending;
}
