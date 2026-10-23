import { Tabs } from 'expo-router/js-tabs';

import { TabBar } from '@/features/navigation/TabBar';
import { t as strings } from '@/i18n/en';
import { useTheme } from '@/ui';

export default function TabsLayout() {
  const t = useTheme();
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
