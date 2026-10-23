import { StyleSheet, View } from 'react-native';

import { TopBar } from '@/features/timeline/TopBar';
import { t as strings } from '@/i18n/en';
import { Text, useTheme } from '@/ui';

/** Screen 27 Paste a message. Route stub in Phase 1. */
export default function PasteScreen() {
  const t = useTheme();
  return (
    <View style={[styles.screen, { backgroundColor: t.colors.surface }]}>
      <TopBar variant="detail" title={strings.paste.title} />
      <View style={{ padding: t.spacing.md }}>
        <Text variant="bodyRead" color="inkMuted">
          {strings.paste.placeholder}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
});
