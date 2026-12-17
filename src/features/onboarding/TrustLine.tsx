import { StyleSheet, View } from 'react-native';

import { Icon, Text, type IconName } from '@/ui';
import { spacing } from '@/ui/theme';

/** One plain promise on the dark first-run pages. */
export function TrustLine({ icon, text }: { icon: IconName; text: string }) {
  return (
    <View style={styles.row}>
      <Icon name={icon} size={20} color="spark" />
      <Text variant="bodyRead" color="mist" style={styles.text}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  text: { flex: 1 },
});
