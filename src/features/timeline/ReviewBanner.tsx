import { router } from 'expo-router';

import { t as strings } from '@/i18n/en';
import { Nudge } from '@/ui';

/** Only shown when there is something to review. */
export function ReviewBanner({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <Nudge tone="attention" icon="Tag" title={strings.review.banner(count)} onPress={() => router.push('/review')} />
  );
}
