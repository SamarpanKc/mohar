import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { t as strings } from '@/i18n/en';
import { getSettings, updateSettings } from '@/lib/settings';
import { Avatar, Button, Icon, Money, Text, useTheme } from '@/ui';
import { radius, size, spacing } from '@/ui/theme';

export default function IntroScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();

  const onContinue = () => {
    router.push({ pathname: '/(onboarding)/restore', params: { mode: 'signup' } });
  };

  const onManual = async () => {
    await updateSettings({ onboarded: true });
    router.replace(getSettings().aboutAnsweredAt ? '/(tabs)' : { pathname: '/(onboarding)/about', params: { from: 'existing' } });
  };

  return (
    <View style={[styles.screen, { backgroundColor: t.colors.surface, paddingTop: insets.top + t.spacing.md }]}>
      {/* Brand Header */}
      <View style={[styles.brandRow, { paddingHorizontal: t.spacing.xl, marginBottom: t.spacing.xl }]}>
        <View style={[styles.logoTile, { backgroundColor: t.colors.brand }]}>
          <Icon name="Activity" size={20} color="onBrand" strokeWidth={2.4} />
        </View>
        <Text variant="titleSheet" color="ink">
          {strings.onboarding.brand}
        </Text>
      </View>

      {/* Visual Transformation demo */}
      <View style={[styles.demoContainer, { paddingHorizontal: t.spacing.xl }]}>
        {/* Raw SMS card */}
        <View style={[styles.smsCard, { backgroundColor: t.colors.surfaceSunken, borderRadius: t.radius.lg }]}>
          <View style={styles.smsHeader}>
            <Icon name="MessageSquareText" size={14} color="inkMuted" />
            <Text variant="caption" color="inkMuted">
              {strings.onboarding.intro.smsFrom}
            </Text>
          </View>
          <Text variant="meta" color="ink" style={{ marginTop: t.spacing.xs, lineHeight: 19 }}>
            {strings.onboarding.intro.smsBody}
          </Text>
        </View>

        {/* Pulse connector */}
        <View style={styles.pulseConnector}>
          <Icon name="Activity" size={28} color="flow" strokeWidth={2.5} />
        </View>

        {/* Formatted Transaction Card */}
        <View
          style={[
            styles.txnCard,
            {
              backgroundColor: t.colors.surfaceRaised,
              borderRadius: t.radius.lg,
              borderColor: t.colors.flow,
              borderWidth: 1.5,
            },
            t.shadow.shadowSm,
          ]}>
          <Avatar kind="merchant" name={strings.onboarding.intro.party} icon="Coffee" size={44} />
          <View style={styles.txnMeta}>
            <Text variant="body" color="ink" numberOfLines={1}>
              {strings.onboarding.intro.party}
            </Text>
            <Text variant="meta" color="inkMuted" numberOfLines={1}>
              {strings.onboarding.intro.meta}
            </Text>
          </View>
          <Money paisa={45000} direction="out" size="row" />
        </View>
      </View>

      {/* Title & Copy */}
      <View style={[styles.copyContainer, { paddingHorizontal: t.spacing.xl, marginTop: t.spacing.xxl }]}>
        <Text variant="titleScreen" color="ink">
          {strings.onboarding.intro.title}
        </Text>

        <Text variant="bodyRead" color="inkMuted" style={{ marginTop: t.spacing.xs }}>
          {strings.onboarding.intro.text}
        </Text>

        {/* Privacy note */}
        <View style={[styles.privacyRow, { marginTop: t.spacing.md, gap: t.spacing.xs }]}>
          <Icon name="ShieldCheck" size={18} color="moneyIn" strokeWidth={2.2} />
          <Text variant="caption" color="moneyIn" style={{ flex: 1 }}>
            {strings.onboarding.intro.privacy}
          </Text>
        </View>
      </View>

      {/* Bottom Pinned Actions */}
      <View style={[styles.bottom, { paddingHorizontal: t.spacing.xl, paddingBottom: Math.max(insets.bottom, 22) }]}>
        <Button
          label={strings.onboarding.intro.cta}
          icon="ArrowRight"
          iconEnd
          size="lg"
          fullWidth
          onPress={onContinue}
        />

        <Button
          label={strings.onboarding.intro.byHand}
          variant="ghost"
          size="md"
          fullWidth
          onPress={onManual}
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
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  logoTile: {
    width: size.logoTile,
    height: size.logoTile,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  demoContainer: {
    width: '100%',
  },
  smsCard: {
    padding: spacing.md,
  },
  smsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: size.gap.chip,
  },
  pulseConnector: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
  },
  txnCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.smd,
    gap: spacing.sm,
  },
  txnMeta: {
    flex: 1,
    gap: size.gap.hair,
  },
  copyContainer: {
    flex: 1,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  bottom: {
    width: '100%',
    alignItems: 'center',
  },
});
