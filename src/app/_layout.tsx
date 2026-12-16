// One import per weight, so only these five font files ship in the app.
import { InterTight_500Medium } from '@expo-google-fonts/inter-tight/500Medium';
import { InterTight_600SemiBold } from '@expo-google-fonts/inter-tight/600SemiBold';
import { Manrope_500Medium } from '@expo-google-fonts/manrope/500Medium';
import { Manrope_600SemiBold } from '@expo-google-fonts/manrope/600SemiBold';
import { Manrope_700Bold } from '@expo-google-fonts/manrope/700Bold';
import { useFonts } from 'expo-font';
import { router, Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { useEffect } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { cleanUpAccounts } from '@/db/cleanup';
import { startCapture } from '@/features/capture/live';
import { UndoHost } from '@/features/navigation/UndoHost';
import { startSync } from '@/sync/engine';
import { refreshAccountProfile } from '@/sync/profile';
import { useDatabase } from '@/db/useDatabase';
import { t as strings } from '@/i18n/en';
import { hasPayments } from '@/features/onboarding/saveSms';
import { refreshDisplayRate } from '@/lib/fx';
import { deviceLocale, regionCurrency } from '@/lib/locale';
import { autoCurrency, currencyStored, getSettings, pinCurrency, updateSettings } from '@/lib/settings';
import { Text, useTheme } from '@/ui';

void SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const t = useTheme();
  const [fontsLoaded, fontError] = useFonts({
    InterTight_500Medium,
    InterTight_600SemiBold,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
  });
  const fontsReady = fontsLoaded || fontError !== null;
  const database = useDatabase();
  const ready = fontsReady && (database.ready || database.error !== null);

  useEffect(() => { if (database.ready) return startSync(); }, [database.ready]);
  // One card per real account (old demo data out, duplicates merged), then new bank SMS.
  useEffect(() => {
    if (!database.ready) return;
    void cleanUpAccounts().catch(() => undefined);
    return startCapture();
  }, [database.ready]);
  // Currency follows the phone's country while automatic and nothing is recorded.
  useEffect(() => {
    if (!database.ready) return;
    const payments = hasPayments();
    const next = pinCurrency(currencyStored(), payments, deviceLocale().currencyCode, regionCurrency())
      ?? autoCurrency(getSettings(), payments, regionCurrency());
    // Always saved with its source, so an automatic currency stays automatic.
    if (next) void updateSettings({ currency: next, currencySource: getSettings().currencySource });
    // Amounts shown in another currency: today's rate, once a day.
    void refreshDisplayRate();
  }, [database.ready]);

  // Edge to edge: the window behind the app matches the screen background.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(t.colors.surface);
  }, [t.colors.surface]);

  useEffect(() => {
    if (!ready) return;
    void SplashScreen.hideAsync();
    // The data error screen below replaces navigation; nothing to route.
    if (database.error) return;
    void (async () => {
      // A Google sign-in that cold-started the app finishes on its own route.
      const initial = await Linking.getInitialURL().catch(() => null);
      if (initial?.includes('auth/callback')) return;
      // New users start at Welcome; everyone else goes straight to the timeline,
      // except those set up before About you existed, who answer it once.
      const settings = getSettings();
      if (!settings.onboarded) router.replace('/(onboarding)/welcome');
      else if (!settings.aboutAnsweredAt) router.replace({ pathname: '/(onboarding)/about', params: { from: 'existing' } });
      else router.replace('/(tabs)');
    })();
    // Keeps your name and photo in step with the signed-in account (stored session, no network).
    void refreshAccountProfile();
  }, [ready, database.error]);

  if (!ready) return null;

  if (database.error) {
    return (
      <View style={[styles.error, { backgroundColor: t.colors.surface, padding: t.spacing.xl, gap: t.spacing.xs }]}>
        <Text variant="titleSection" align="center">
          {strings.errors.migrationTitle}
        </Text>
        <Text variant="bodyRead" color="inkMuted" align="center">
          {strings.errors.migrationText}
        </Text>
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={[styles.root, { backgroundColor: t.colors.surface }]}>
      <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: t.colors.surface },
          animation: 'fade',
          animationDuration: t.motion.base,
        }}>
        <Stack.Screen name="(onboarding)" />
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="add"
          options={{
            presentation: 'transparentModal',
            animation: 'none',
            contentStyle: { backgroundColor: 'transparent' },
          }}
        />
        <Stack.Screen name="review" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="search" options={{ animation: 'fade' }} />
        <Stack.Screen name="capture" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="paste" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="payment/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="person/[id]" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="settings" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="profile" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="legal" options={{ animation: 'slide_from_right' }} />
        <Stack.Screen name="dev/ui" />
        <Stack.Screen name="capture-check" options={{ animation: 'slide_from_right' }} />
      </Stack>
      <UndoHost />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  error: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
