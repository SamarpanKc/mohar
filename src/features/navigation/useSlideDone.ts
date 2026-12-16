import { useNavigation } from 'expo-router';
import { useEffect, useState } from 'react';

/** Longer than any screen slide, for a screen opened without one (a link, a restart). */
const NO_SLIDE_MS = 600;

/**
 * False while this screen is sliding in. A heavy screen shows placeholders until then:
 * building many views during the slide is what makes it stutter.
 */
export function useSlideDone(): boolean {
  const navigation = useNavigation();
  const [done, setDone] = useState(false);
  useEffect(() => {
    if (done) return;
    const finish = () => setDone(true);
    const timer = setTimeout(finish, NO_SLIDE_MS);
    // Sent by the native stack; the generic navigation type doesn't know it.
    const stop = navigation.addListener('transitionEnd' as 'focus', finish);
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [done, navigation]);
  return done;
}
