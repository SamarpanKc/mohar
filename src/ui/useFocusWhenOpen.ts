import { ANIMATION_STATUS, BottomSheetTextInput, useBottomSheetInternal } from '@gorhom/bottom-sheet';
import { useRef, type ComponentRef } from 'react';
import type { TextInputInstance } from 'react-native';
import { useAnimatedReaction, useSharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

/**
 * Ref for a BottomSheetTextInput: focuses it once its sheet has finished opening.
 * A keyboard that opens while the sheet is still animating is dropped: the sheet
 * restarts its opening animation at the normal height and ends up behind the
 * keyboard. The index alone can't tell, since it reads 0 from the animation's start.
 * Only the first opening focuses, so Back can close the keyboard.
 */
export function useFocusWhenOpen() {
  const ref = useRef<ComponentRef<typeof BottomSheetTextInput>>(null);
  const { animatedAnimationState, animatedIndex } = useBottomSheetInternal();
  const focused = useSharedValue(false);
  // gorhom types this ref as the TextInput class rather than an instance.
  const focus = () => (ref.current as unknown as TextInputInstance | null)?.focus();
  useAnimatedReaction(
    () => animatedAnimationState.get().status === ANIMATION_STATUS.STOPPED && animatedIndex.value > -0.01,
    (settled) => {
      if (!settled || focused.value) return;
      focused.value = true;
      scheduleOnRN(focus);
    },
  );
  return ref;
}
