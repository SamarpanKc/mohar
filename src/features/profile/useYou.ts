import { t as strings } from '@/i18n/en';
import { useSettings, type Settings } from '@/lib/settings';

/** The photo your avatar shows, or undefined for initials. */
export function yourPhoto(s: Pick<Settings, 'avatarSource' | 'photoUri' | 'accountPhoto'>): string | undefined {
  if (s.avatarSource === 'initials') return undefined;
  if (s.avatarSource === 'photo') return s.photoUri || s.accountPhoto || undefined;
  return s.accountPhoto || undefined;
}

/** You, as the top bar, Settings and Profile show you. */
export function useYou() {
  const s = useSettings();
  return {
    name: s.name || strings.a11y.you,
    hasName: s.name.trim() !== '',
    photo: yourPhoto(s),
    email: s.email,
    signedIn: s.email !== '',
  };
}
