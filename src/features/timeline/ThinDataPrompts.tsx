import { router } from 'expo-router';
import { View } from 'react-native';

import { t as strings } from '@/i18n/en';
import { ListGroup, ListRow, SectionLabel, useTheme } from '@/ui';

import type { ThinPrompt } from './insights';

/** Actionable setup rows shown inside the timeline list while history is still thin. */
export function ThinDataPrompts({ prompts }: { prompts: readonly ThinPrompt[] }) {
  const t = useTheme();
  const s = strings.timeline;
  if (prompts.length === 0) return null;

  return (
    <View style={{ paddingTop: t.spacing.lg, gap: t.spacing.xs }}>
      <SectionLabel>{s.setupHeading}</SectionLabel>
      <ListGroup>
        {prompts.map((prompt) => {
          if (prompt.id === 'balance') {
            return (
              <ListRow
                key="balance"
                tone="brand"
                icon={prompt.kind === 'wallet' ? 'Wallet' : 'Landmark'}
                title={s.promptBalance(prompt.accountName)}
                meta={s.promptBalanceMeta}
                onPress={() => router.push('/(tabs)/accounts')}
              />
            );
          }
          if (prompt.id === 'payees') {
            return (
              <ListRow
                key="payees"
                tone="brand"
                icon="Pencil"
                title={s.promptPayees(prompt.count)}
                meta={s.promptPayeesMeta}
                onPress={() =>
                  prompt.count === 1
                    ? router.push({ pathname: '/payment/[id]', params: { id: prompt.firstPaymentId } })
                    : router.push('/review')
                }
              />
            );
          }
          return (
            <ListRow
              key="cash"
              tone="brand"
              icon="Banknote"
              title={s.promptCash}
              meta={s.promptCashMeta}
              onPress={() => router.push('/add')}
            />
          );
        })}
      </ListGroup>
    </View>
  );
}
