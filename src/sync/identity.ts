// Reads who signed in from a Supabase user (Google fills user_metadata).
// Pure on purpose: no imports, so tests run it directly.
import type { Settings } from '@/lib/settings';

export type AccountIdentity = { name: string; email: string; photo: string; provider: string };

type UserLike = {
  email?: string | null;
  is_anonymous?: boolean;
  user_metadata?: Record<string, unknown> | null;
  app_metadata?: Record<string, unknown> | null;
};

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/** Google serves avatars at 96 px by default; ask for a size that stays sharp at 96 dp. */
function sharpPhoto(url: string): string {
  return url.replace(/=s\d+-c$/, '=s256-c');
}

/** Null for no user or an anonymous one: there is no identity to show. */
export function identityOf(user: UserLike | null | undefined): AccountIdentity | null {
  if (!user || user.is_anonymous) return null;
  const meta = user.user_metadata ?? {};
  const given = [text(meta.given_name), text(meta.family_name)].filter(Boolean).join(' ');
  const name = text(meta.full_name) || text(meta.name) || given;
  const photo = text(meta.avatar_url) || text(meta.picture);
  return {
    name,
    email: text(user.email) || text(meta.email),
    // Only https photos: anything else could point at a local file or tracker.
    photo: photo.startsWith('https://') ? sharpPhoto(photo) : '',
    provider: text(user.app_metadata?.provider),
  };
}

/**
 * What a sign-in changes in Settings. Email and account photo always follow the
 * account; the name only when you haven't typed your own.
 */
export function profilePatch(
  current: Pick<Settings, 'name' | 'nameSource'>,
  identity: AccountIdentity,
): Partial<Settings> {
  const patch: Partial<Settings> = {
    email: identity.email,
    accountProvider: identity.provider,
    accountPhoto: identity.photo,
  };
  const keepYours = current.nameSource === 'you' && current.name.trim() !== '';
  if (!keepYours && identity.name) {
    patch.name = identity.name;
    patch.nameSource = 'account';
  }
  return patch;
}
