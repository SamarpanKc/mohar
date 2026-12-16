import { useSegments } from 'expo-router';

import { UndoBar } from '@/features/review/UndoBar';
import { tickHaptic } from '@/lib/haptics';
import { useTheme } from '@/ui';

import { takeUndo, useUndoOffer } from './undo';

/** Shows the app-wide undo over whichever screen is open, above the tab bar on the tabs. */
export function UndoHost() {
  const t = useTheme();
  const offer = useUndoOffer();
  const onTabs = useSegments()[0] === '(tabs)';
  return (
    <UndoBar
      message={offer?.message ?? null}
      lift={onTabs ? t.size.tabBarInset + t.size.tabBar : 0}
      onUndo={() => {
        tickHaptic();
        takeUndo();
      }}
    />
  );
}
