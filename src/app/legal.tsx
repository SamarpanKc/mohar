import { useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TopBar } from '@/features/timeline/TopBar';
import { privacy, terms } from '@/i18n/legal';
import { Text, useTheme } from '@/ui';

/** Terms or privacy, from Settings → About. */
export default function LegalScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const doc = useLocalSearchParams<{ doc?: string }>().doc === 'privacy' ? privacy : terms;
  return (
    <View style={{ flex: 1, backgroundColor: t.colors.surface }}>
      <TopBar variant="detail" title={doc.title} />
      <ScrollView contentContainerStyle={{ padding: t.spacing.xl, paddingBottom: insets.bottom + t.spacing.xxl, gap: t.spacing.lg }}>
        <Text variant="meta" color="inkSubtle">{doc.updated}</Text>
        {doc.sections.map((section) => (
          <View key={section.heading} style={{ gap: t.spacing.xs }}>
            <Text variant="titleSection" accessibilityRole="header">{section.heading}</Text>
            <Text variant="bodyRead" color="inkMuted">{section.body}</Text>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
