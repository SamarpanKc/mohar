import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/features/navigation/TabBar';
import { t as strings } from '@/i18n/en';
import { getSettings } from '@/lib/settings';
import { useTheme } from '@/ui';

export default function TabsLayout() {
  const t = useTheme();
  // New users start at Welcome. Decided while rendering, so the timeline never flashes up first.
  if (!getSettings().onboarded) return <Redirect href="/(onboarding)/welcome" />;
  return (
    <Tabs
      tabBar={(props) => <TabBar {...props} />}
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: t.colors.surface } }}>
      <Tabs.Screen name="index" options={{ title: strings.tabs.timeline }} />
      <Tabs.Screen name="people" options={{ title: strings.tabs.people }} />
      <Tabs.Screen name="month" options={{ title: strings.tabs.month }} />
      <Tabs.Screen name="accounts" options={{ title: strings.tabs.accounts }} />
    </Tabs>
  );
}
