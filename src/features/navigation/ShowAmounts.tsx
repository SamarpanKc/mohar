import { t as strings } from '@/i18n/en';
import { setAmountsHidden } from '@/lib/hideAmounts';
import { IconButton } from '@/ui';

/** Put in a top bar while amounts are hidden, so they can be shown again from any screen. */
export function ShowAmounts() {
  return <IconButton icon="Eye" accessibilityLabel={strings.a11y.showAmounts} onPress={() => setAmountsHidden(false)} />;
}
