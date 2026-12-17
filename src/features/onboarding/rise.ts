import { withDelay, withSpring, withTiming, type EntryExitAnimationFunction } from 'react-native-reanimated';

import { motion, springs } from '@/ui/theme';

/** First-run blocks fade in while they spring up into place, one after another. */
export function rise(delay: number): EntryExitAnimationFunction {
  return () => {
    'worklet';
    return {
      initialValues: { opacity: 0, transform: [{ translateY: 18 }] },
      animations: {
        opacity: withDelay(delay, withTiming(1, { duration: motion.slow })),
        transform: [{ translateY: withDelay(delay, withSpring(0, springs.fluid)) }],
      },
    };
  };
}
