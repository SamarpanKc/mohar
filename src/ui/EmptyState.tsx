import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { Button } from './Button';
import { Icon, type IconName } from './Icon';
import { Text } from './Text';
import { useTheme } from './useTheme';

export type EmptyStateProps = {
  icon: IconName;
  title: string;
  text: string;
  action?: { label: string; icon?: IconName; onPress: () => void };
  /** Shown inside a day-card-style container (default). */
  contained?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function EmptyState({ icon, title, text, action, contained = true, style }: EmptyStateProps) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.box,
        {
          paddingVertical: t.size.emptyPaddingV,
          paddingHorizontal: t.spacing.xl,
          gap: t.spacing.xs,
        },
        contained ? { backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.xl } : null,
        contained ? t.shadow.shadowSm : null,
        style,
      ]}>
      <View
        style={[
          styles.tile,
          {
            width: t.size.emptyTile,
            height: t.size.emptyTile,
            borderRadius: t.radius.tile,
            backgroundColor: t.colors.brandSoft,
            marginBottom: t.spacing.xxs,
          },
        ]}>
        <Icon name={icon} size={26} color="brandText" />
      </View>
      <Text variant="titleSection" align="center" accessibilityRole="header">
        {title}
      </Text>
      <Text variant="bodyRead" color="inkMuted" align="center" style={{ maxWidth: t.size.emptyTextMaxWidth }}>
        {text}
      </Text>
      {action ? (
        <Button
          label={action.label}
          icon={action.icon}
          onPress={action.onPress}
          variant="secondary"
          size="sm"
          style={[styles.action, { marginTop: t.size.gap.hair }]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center' },
  tile: { alignItems: 'center', justifyContent: 'center' },
  action: { alignSelf: 'center' },
});
