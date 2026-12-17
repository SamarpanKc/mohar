import { Stack } from 'expo-router';

import { useTheme } from '@/ui';

export default function OnboardingLayout() {
  const t = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: t.colors.surface },
        animation: 'slide_from_right',
        animationDuration: t.motion.base,
      }}>
      <Stack.Screen name="welcome" />
      <Stack.Screen name="intro" />
      <Stack.Screen name="about" />
      <Stack.Screen name="setup" />
      <Stack.Screen name="import" />
      <Stack.Screen name="balances" />
      <Stack.Screen name="restore" />
    </Stack>
  );
}
