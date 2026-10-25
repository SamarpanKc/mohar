import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useYou } from '@/features/profile/useYou';
import { t as strings } from '@/i18n/en';
import { Avatar, IconButton, Text, useTheme } from '@/ui';

type TabTopBarProps = {
  variant: 'tab';
  /** "Kartik 2082", as a title; months are browsed on the Month tab. */
  monthLabel: string;
  /** Shown only when a screen has search to open. */
  onSearchPress?: () => void;
  /** The bell opens what needs a look; the badge says something is waiting. */
  onBellPress?: () => void;
  unread?: boolean;
};

type DetailTopBarProps = {
  variant: 'detail';
  title?: string;
  onBack?: () => void;
  /** One action on the right (44), or nothing. */
  action?: ReactNode;
};

type TitleTopBarProps = {
  variant: 'title';
  /** Big tab title: "People", "Accounts". */
  title: string;
  actions?: ReactNode;
};

export type TopBarProps = TabTopBarProps | DetailTopBarProps | TitleTopBarProps;

/** Spec §5 Top bar. Sits below the status-bar inset + 6 on the screen background. */
export function TopBar(props: TopBarProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const you = useYou();

  const container = [
    styles.bar,
    {
      paddingTop: insets.top + t.size.topBarOffset,
      paddingHorizontal: t.spacing.md,
      backgroundColor: t.colors.surface,
    },
  ];

  if (props.variant === 'detail') {
    return (
      <View style={container}>
        <View style={[styles.row, { minHeight: t.size.topBar, gap: t.spacing.xs }]}>
          <IconButton
            icon="ChevronLeft"
            accessibilityLabel={strings.a11y.back}
            onPress={props.onBack ?? (() => router.back())}
          />
          <Text variant="titleSection" align="center" numberOfLines={1} style={styles.flex} accessibilityRole="header">
            {props.title ?? ''}
          </Text>
          {props.action ?? <View style={{ width: t.size.iconButton.md }} />}
        </View>
      </View>
    );
  }

  if (props.variant === 'title') {
    return (
      <View style={container}>
        <View style={[styles.row, { minHeight: t.size.topBar, gap: t.spacing.xs }]}>
          <Text variant="titleScreen" numberOfLines={1} style={styles.flex} accessibilityRole="header">
            {props.title}
          </Text>
          {props.actions}
        </View>
      </View>
    );
  }

  return (
    // Room under the tab bar to match the room above it.
    <View style={[container, { paddingBottom: t.spacing.xs }]}>
      <View style={[styles.row, { minHeight: t.size.topBar, gap: t.spacing.xs }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={strings.a11y.settings}
          onPress={() => router.push('/settings')}
          onLongPress={__DEV__ ? () => router.push('/dev/ui') : undefined}
          style={[styles.avatarTarget, { width: t.size.touch, height: t.size.touch }]}>
          <Avatar kind="you" name={you.name} photo={you.photo} size={t.size.avatarTopBar} />
        </Pressable>

        <Text variant="titleSheet" numberOfLines={1} accessibilityRole="header" style={styles.flex}>
          {props.monthLabel}
        </Text>

        {/* Only actions that do something: each appears once a screen passes it. */}
        {props.onSearchPress || props.onBellPress ? (
          <View
            style={[
              styles.row,
              {
                height: t.size.pill,
                paddingHorizontal: t.spacing.xxs,
                borderRadius: t.radius.full,
                backgroundColor: t.colors.surfaceRaised,
              },
            ]}>
            {props.onSearchPress ? (
              <IconButton icon="Search" variant="ghost" accessibilityLabel={strings.a11y.search} onPress={props.onSearchPress} />
            ) : null}
            {props.onBellPress ? (
              <IconButton
                icon="Bell"
                variant="ghost"
                badge={props.unread}
                accessibilityLabel={props.unread ? strings.a11y.notificationsUnread : strings.a11y.notifications}
                onPress={props.onBellPress}
              />
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {},
  row: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  avatarTarget: { alignItems: 'center', justifyContent: 'center' },
});
