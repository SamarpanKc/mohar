import { router } from 'expo-router';

import { t as strings } from '@/i18n/en';
import { EmptyState } from '@/ui';

/** Screen 07, empty: no transactions at all. */
export function TimelineEmpty() {
  return (
    <EmptyState
      icon="MessageSquareText"
      title={strings.timeline.emptyTitle}
      text={strings.timeline.emptyText}
      action={{
        label: strings.timeline.pasteMessage,
        icon: 'ClipboardPaste',
        onPress: () => router.push('/paste'),
      }}
    />
  );
}
