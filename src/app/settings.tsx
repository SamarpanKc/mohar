import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useYou } from '@/features/profile/useYou';
import { OptionList, type Option } from '@/features/settings/OptionList';
import { TopBar } from '@/features/timeline/TopBar';
import { t as strings } from '@/i18n/en';
import { SUPPORTED_CURRENCIES, currencyInfo } from '@/lib/currencies';
import { hasPayments } from '@/features/onboarding/saveSms';
import { analyticsConfigured, setAnalyticsOn } from '@/lib/analytics';
import { refreshDisplayRate } from '@/lib/fx';
import { deviceLocale } from '@/lib/locale';
import { useAmountsHidden } from '@/lib/hideAmounts';
import { formatMoney } from '@/lib/money';
import { updateSettings, useSettings, type CalendarSystem, type ThemePreference } from '@/lib/settings';
import { Avatar, Icon, ListGroup, ListRow, SectionLabel, Sheet, Switch, Text, useTheme, type SheetRef } from '@/ui';

type Editor = 'currency' | 'calendar' | 'theme' | null;

const currencyName = (code: string): string => {
  try {
    return new Intl.DisplayNames([deviceLocale().languageTag], { type: 'currency' }).of(code) ?? code;
  } catch {
    return code;
  }
};

/** Screen 24 Settings. */
export default function SettingsScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  const amountsHidden = useAmountsHidden();
  const you = useYou();
  const sheetRef = useRef<SheetRef>(null);
  const [editor, setEditor] = useState<Editor>(null);

  const open = (next: Exclude<Editor, null>) => {
    setEditor(next);
    requestAnimationFrame(() => sheetRef.current?.snapToIndex(0));
  };
  const close = () => sheetRef.current?.close();
  // With payments saved, another currency is shown converted; the saved amounts stay as they are.
  const pickCurrency = (code: string) => {
    close();
    if (code === settings.currency) { void updateSettings({ displayCurrency: '' }); return; }
    if (!hasPayments()) { void updateSettings({ currency: code, currencySource: 'you', displayCurrency: '' }); return; }
    void updateSettings({ displayCurrency: code, fxRate: 0, fxDate: '', fxFetchedAt: 0 }).then(() => refreshDisplayRate(true));
  };
  const pick = <K extends 'currency' | 'calendar' | 'theme'>(key: K, value: string) => {
    // A currency you pick is yours; the phone's country no longer changes it.
    void updateSettings({ [key]: value, ...(key === 'currency' ? { currencySource: 'you' as const } : {}) } as Partial<Record<K, string>>);
    close();
  };

  const device = deviceLocale();
  const currency = currencyInfo(settings.currency);
  const display = settings.displayCurrency && settings.displayCurrency !== settings.currency ? currencyInfo(settings.displayCurrency) : null;
  const shownCurrency = display ?? currency;
  const currencyMeta = !display ? undefined
    : settings.fxRate > 0
      ? strings.settings.convertedAt(formatMoney(10 ** display.exponent, 'out', display), formatMoney(Math.round(10 ** currency.exponent / settings.fxRate), 'out', currency), settings.fxDate)
      : strings.settings.waitingRate(currency.code);
  const calendarLabel = settings.calendar === 'bs' ? strings.settings.bikramSambat : strings.settings.gregorian;
  const themeLabel = {
    system: strings.settings.themeSystem,
    light: strings.settings.themeLight,
    dark: strings.settings.themeDark,
  }[settings.theme];

  const currencyOptions: Option<string>[] = SUPPORTED_CURRENCIES.map((code) => ({
    value: code,
    label: currencyName(code),
    meta: code === settings.currency && display ? `${code} · ${strings.settings.savedIn}`
      : code === device.currencyCode ? `${code} · ${strings.settings.phoneDefault}` : code,
    leading: currencyInfo(code).symbol,
  }));

  const version = Constants.expoConfig?.version ?? '';

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.surface }]}>
      <TopBar variant="detail" title={strings.settings.title} />
      <ScrollView
        contentContainerStyle={{ paddingHorizontal: t.spacing.md, paddingBottom: insets.bottom + t.spacing.xxl, gap: t.spacing.sm }}>
        <ListGroup>
          <ListRow
            title={you.hasName ? settings.name : strings.settings.yourName}
            meta={you.signedIn ? strings.settings.signedInAs(you.email) : strings.settings.notBackedUp}
            metaColor={you.signedIn ? 'inkMuted' : 'attention'}
            onPress={() => router.push('/profile')}
            trailing={<Icon name="ChevronRight" size={20} color="inkSubtle" />}
            accessibilityLabel={strings.profile.title}
            leading={<Avatar kind="you" name={you.name} photo={you.photo} size={t.size.avatarPicker} />}
          />
        </ListGroup>

        <SectionLabel>{strings.settings.capture}</SectionLabel>
        <ListGroup>
          <ListRow icon="MessageSquareText" title={strings.captureSettings.title} onPress={() => router.push('/capture')} />
          <ListRow icon="ClipboardPaste" title={strings.settings.pasteMessage} meta={strings.settings.pasteMeta} onPress={() => router.push('/paste')} />
        </ListGroup>

        <SectionLabel>{strings.settings.spending}</SectionLabel>
        <ListGroup>
          <ListRow
            icon="PiggyBank"
            title={strings.safe.limit}
            meta={strings.safe.settingsMeta}
            value={settings.monthlyLimit > 0 ? (amountsHidden ? strings.settings.limitSet : formatMoney(settings.monthlyLimit)) : strings.settings.limitOff}
            onPress={() => router.dismissTo({ pathname: '/(tabs)', params: { limit: '1' } })}
          />
        </ListGroup>

        <SectionLabel>{strings.settings.display}</SectionLabel>
        <ListGroup>
          <ListRow icon="Coins" title={strings.settings.currency} meta={currencyMeta} value={`${shownCurrency.code} · ${shownCurrency.symbol}`} onPress={() => open('currency')} />
          <ListRow icon="Calendar" title={strings.settings.dates} value={calendarLabel} onPress={() => open('calendar')} />
          <ListRow icon="Moon" title={strings.settings.theme} value={themeLabel} onPress={() => open('theme')} />
          <ListRow
            icon="Eye"
            title={strings.settings.hideAmounts}
            trailing={
              <Switch
                value={settings.hideAmountsOnOpen}
                accessibilityLabel={strings.settings.hideAmounts}
                onValueChange={(v) => void updateSettings({ hideAmountsOnOpen: v })}
              />
            }
          />
        </ListGroup>

        <SectionLabel>{strings.settings.about}</SectionLabel>
        <ListGroup>
          <ListRow icon="ShieldCheck" tone="done" title={strings.settings.privacyLine} meta={strings.settings.version(version)} />
          {analyticsConfigured ? (
            <ListRow
              icon="ChartColumn"
              title={strings.settings.usageStats}
              meta={strings.settings.usageStatsMeta}
              trailing={
                <Switch
                  value={settings.analyticsOn}
                  accessibilityLabel={strings.settings.usageStats}
                  onValueChange={(v) => void setAnalyticsOn(v)}
                />
              }
            />
          ) : null}
          <ListRow icon="Lock" title={strings.settings.privacy} onPress={() => router.push({ pathname: '/legal', params: { doc: 'privacy' } })} />
          <ListRow icon="FileText" title={strings.settings.terms} onPress={() => router.push({ pathname: '/legal', params: { doc: 'terms' } })} />
        </ListGroup>
      </ScrollView>

      <Sheet ref={sheetRef} index={-1} scroll onClose={() => setEditor(null)}>
        {editor === 'currency' ? (
          <OptionList title={strings.settings.currency} options={currencyOptions} value={shownCurrency.code} onPick={pickCurrency} onClose={close} />
        ) : editor === 'calendar' ? (
          <OptionList<CalendarSystem>
            title={strings.settings.dates}
            options={[
              { value: 'gregorian', label: strings.settings.gregorian },
              { value: 'bs', label: strings.settings.bikramSambat },
            ]}
            value={settings.calendar}
            onPick={(v) => pick('calendar', v)}
            onClose={close}
          />
        ) : editor === 'theme' ? (
          <OptionList<ThemePreference>
            title={strings.settings.theme}
            options={[
              { value: 'system', label: strings.settings.themeSystem },
              { value: 'light', label: strings.settings.themeLight },
              { value: 'dark', label: strings.settings.themeDark },
            ]}
            value={settings.theme}
            onPick={(v) => pick('theme', v)}
            onClose={close}
          />
        ) : (
          <Text variant="meta"> </Text>
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
});
