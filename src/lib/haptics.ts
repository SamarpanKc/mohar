// The phone maker's own tuned vibrations on Android (a raw "impact" buzzes there),
// the matching impact on iOS.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

const play = (android: Haptics.AndroidHaptics, ios: Haptics.ImpactFeedbackStyle) => {
  const done = Platform.OS === 'android' ? Haptics.performAndroidHapticsAsync(android) : Haptics.impactAsync(ios);
  // A phone without a vibrator, or with touch feedback off, is fine.
  void done.catch(() => undefined);
};

/** A held button has opened something. */
export const holdHaptic = () => play(Haptics.AndroidHaptics.Long_Press, Haptics.ImpactFeedbackStyle.Medium);

/** A barely-there tick: a choice made, or something put away. */
export const tickHaptic = () => play(Haptics.AndroidHaptics.Clock_Tick, Haptics.ImpactFeedbackStyle.Soft);
