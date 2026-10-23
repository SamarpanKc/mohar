import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WelcomeHero } from '@/features/onboarding/WelcomeHero';
import { t as strings } from '@/i18n/en';

import { Button, Icon, Text, useTheme } from '@/ui';

export default function WelcomeScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();

  const onGetStarted = () => {

    router.push('/(onboarding)/intro');
  };

  const onExisting = () => {
    router.push('/(onboarding)/restore');
  };

  return (
    <View style={[styles.screen, { backgroundColor: t.colors.surface }]}>
      <StatusBar style="light" />

      {/* Top Hero with art */}
      <WelcomeHero />

      {/* Body Content */}
      <View style={[styles.body, { paddingHorizontal: t.spacing.xl, paddingTop: t.spacing.xl }]}>
        <Text variant="titleScreen" color="ink">
          {strings.onboarding.welcome.title}
        </Text>

        <Text variant="bodyRead" color="inkMuted" style={{ marginTop: t.spacing.xs }}>
          {strings.onboarding.welcome.text}
        </Text>

        {/* Privacy badge */}
        <View style={[styles.privacyRow, { marginTop: t.spacing.md, gap: t.spacing.xs }]}>
          <Icon name="ShieldCheck" size={18} color="moneyIn" strokeWidth={2.2} />
          <Text variant="chip" color="moneyIn">
            {strings.onboarding.privacyShort}
          </Text>
        </View>
      </View>

      {/* Bottom Pinned Actions */}
      <View style={[styles.bottom, { paddingHorizontal: t.spacing.xl, paddingBottom: Math.max(insets.bottom, 22) }]}>
        <Button
          label={strings.onboarding.welcome.cta}
          icon="ArrowRight"
          iconEnd
          size="lg"
          fullWidth
          onPress={onGetStarted}
        />

        <Button
          label={strings.onboarding.welcome.existing}
          variant="ghost"
          size="md"
          fullWidth
          onPress={onExisting}
          style={{ marginTop: t.spacing.xs }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'space-between',
  },
  body: {
    flex: 1,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  bottom: {
    width: '100%',
    alignItems: 'center',
  },
});
