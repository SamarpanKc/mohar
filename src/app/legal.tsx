import { useLocalSearchParams } from 'expo-router';
import { Linking, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TopBar } from '@/features/timeline/TopBar';
import { t as strings } from '@/i18n/en';
import { CONTACT_EMAIL, DELETE_ACCOUNT_URL, PRIVACY_URL, privacy, terms } from '@/i18n/legal';
import { ListGroup, ListRow, Text, useTheme } from '@/ui';

/** The address is on screen too, so a phone with no mail app or browser still shows it. */
const open = (url: string) => void Linking.openURL(url).catch(() => undefined);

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
        <ListGroup>
          <ListRow icon="Mail" title={strings.legal.contact} meta={CONTACT_EMAIL} onPress={() => open(`mailto:${CONTACT_EMAIL}`)} />
          {doc === privacy ? (
            <>
              <ListRow icon="FileText" title={strings.legal.web} onPress={() => open(PRIVACY_URL)} />
              <ListRow icon="Trash2" title={strings.legal.deleteWeb} onPress={() => open(DELETE_ACCOUNT_URL)} />
            </>
          ) : null}
        </ListGroup>
      </ScrollView>
    </View>
  );
}
