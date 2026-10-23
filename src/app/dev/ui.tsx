// Dev-only gallery of every primitive, in the order of
// docs/design/components-light.png. Open with trackflow://dev/ui
// (or long-press your avatar on the Timeline in a dev build).
import { Stack } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { currencyInfo } from '@/lib/currencies';
import { formatMoney, toMinor, type MoneyDirection } from '@/lib/money';
import {
  Avatar,
  Button,
  Chip,
  EmptyState,
  Icon,
  IconButton,
  Keypad,
  Money,
  Nudge,
  SegmentedControl,
  SkeletonRow,
  Text,
  useTheme,
  type IconName,
} from '@/ui';

const ICONS: IconName[] = [
  'List', 'Users', 'ChartColumn', 'Landmark', 'Wallet', 'Banknote', 'Plus', 'Check', 'X', 'Search',
  'Bell', 'EllipsisVertical', 'ChevronLeft', 'ChevronRight', 'ChevronDown', 'ArrowUpRight', 'ArrowDownLeft',
  'ArrowLeftRight', 'Split', 'MessageSquareText', 'ClipboardPaste', 'CircleHelp', 'TriangleAlert', 'Tag',
  'ShieldCheck', 'Lock', 'CloudOff', 'Delete', 'Eye', 'EyeOff', 'Coffee', 'ShoppingBasket', 'Bus',
  'Smartphone', 'House', 'ShoppingBag', 'Heart', 'BriefcaseBusiness',
];

const NPR = currencyInfo('NPR');
const FORMAT_CASES: { paisa: number; direction: MoneyDirection; expected: string }[] = [
  { paisa: 45000, direction: 'out', expected: 'Rs 450' },
  { paisa: 26140000, direction: 'out', expected: 'Rs 2,61,400' },
  { paisa: 125050, direction: 'out', expected: 'Rs 1,250.50' },
  { paisa: 8500000, direction: 'in', expected: '+ Rs 85,000' },
  { paisa: 50000, direction: 'reduce', expected: '− Rs 500' },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  const t = useTheme();
  return (
    <View style={{ gap: t.spacing.sm }}>
      <Text variant="eyebrow" color="inkSubtle">
        {title}
      </Text>
      {children}
    </View>
  );
}

function Row({ children }: { children: ReactNode }) {
  const t = useTheme();
  return <View style={[styles.row, { gap: t.spacing.xs }]}>{children}</View>;
}

export default function DevUi() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const [segment, setSegment] = useState<'paid' | 'received'>('paid');
  const [filter, setFilter] = useState<'all' | 'owe' | 'owed'>('all');
  const [typed, setTyped] = useState('');

  if (!__DEV__) return null;

  const toMinorOk = toMinor('1,250.5', NPR) === 125050;

  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView
        style={{ backgroundColor: t.colors.surface }}
        contentContainerStyle={{
          paddingTop: insets.top + t.spacing.md,
          paddingBottom: insets.bottom + t.spacing.xxxl,
          paddingHorizontal: t.spacing.md,
          gap: t.spacing.xxl,
        }}>
        <Text variant="titleScreen">UI primitives</Text>

        <Section title="Icon">
          <View style={[styles.wrap, { gap: t.spacing.md }]}>
            {ICONS.map((name) => (
              <Icon key={name} name={name} />
            ))}
          </View>
        </Section>

        <Section title="Money">
          <Money paisa={4235000} size="hero" />
          <Row>
            <Money paisa={45000} size="sm" />
            <Money paisa={8500000} size="sm" direction="in" />
            <Money paisa={50000} size="sm" direction="reduce" />
            <Money paisa={125050} size="sm" />
          </Row>
          <Row>
            <Money paisa={26140000} size="card" />
            <Money paisa={120000} size="card" tone="danger" />
            <Money paisa={0} size="card" masked />
          </Row>
          <Money paisa={35000} size="xl" />
          <Money paisa={0} size="xl" tone="inkSubtle" />
        </Section>

        <Section title="formatMoney (NPR)">
          {FORMAT_CASES.map((c) => {
            const actual = formatMoney(c.paisa, c.direction, NPR);
            const ok = actual === c.expected;
            return (
              <Text key={c.expected} variant="meta" color={ok ? 'moneyIn' : 'danger'}>
                {`${c.direction} ${c.paisa} → "${actual}" ${ok ? 'ok' : `expected "${c.expected}"`}`}
              </Text>
            );
          })}
          <Text variant="meta" color={toMinorOk ? 'moneyIn' : 'danger'}>
            {`toMinor("1,250.5") → ${String(toMinor('1,250.5', NPR))} ${toMinorOk ? 'ok' : 'expected 125050'}`}
          </Text>
        </Section>

        <Section title="Button">
          <Row>
            <Button label="Add payment" icon="Plus" />
            <Button label="Remind" icon="Bell" variant="secondary" />
          </Row>
          <Row>
            <Button label="Skip for now" variant="ghost" size="sm" />
            <Button label="Delete payment" icon="X" variant="danger" size="sm" />
          </Row>
          <Row>
            <Button label="Save · Rs 350" size="lg" />
            <Button label="Disabled" disabled />
          </Row>
          <View style={[styles.gradientSwatch, { backgroundColor: t.colors.deep, borderRadius: t.radius.xl, padding: t.spacing.md }]}>
            <Button label="Glass" variant="glass" size="sm" />
          </View>
        </Section>

        <Section title="IconButton">
          <Row>
            <IconButton icon="ChevronLeft" accessibilityLabel="Back" />
            <IconButton icon="Search" accessibilityLabel="Search" variant="ghost" />
            <IconButton icon="Bell" accessibilityLabel="Notifications" variant="ghost" badge />
            <IconButton icon="Plus" accessibilityLabel="Add a payment" variant="brand" />
            <IconButton icon="EllipsisVertical" accessibilityLabel="More" variant="ghost" />
            <IconButton icon="X" accessibilityLabel="Close" size="sm" />
            <IconButton icon="Plus" accessibilityLabel="Large" variant="brand" size="lg" />
          </Row>
          <View style={[styles.row, { backgroundColor: t.colors.deep, borderRadius: t.radius.xl, padding: t.spacing.md }]}>
            <IconButton icon="Eye" accessibilityLabel="Hide amounts" variant="glass" size="sm" />
          </View>
        </Section>

        <Section title="Chip">
          <Row>
            <Chip label="Kartik" state="selected" />
            <Chip label="Food & drinks" />
            <Chip label="Needs a look 3" />
            <Chip label="Cash" icon="Banknote" />
          </Row>
          <Row>
            <Chip label="Food & drinks" state="suggested" />
          </Row>
        </Section>

        <Section title="SegmentedControl">
          <SegmentedControl
            options={[
              { value: 'paid', label: 'Paid' },
              { value: 'received', label: 'Received' },
            ]}
            value={segment}
            onChange={setSegment}
          />
          <SegmentedControl
            options={[
              { value: 'all', label: 'All' },
              { value: 'owe', label: 'Owe you' },
              { value: 'owed', label: 'You owe' },
            ]}
            value={filter}
            onChange={setFilter}
          />
        </Section>

        <Section title="Keypad">
          <Text variant="meta" color="inkMuted">{`Typed: "${typed}"`}</Text>
          <Keypad
            onKey={(k) => setTyped((s) => (k === 'del' ? s.slice(0, -1) : s + k))}
            onClear={() => setTyped('')}
          />
        </Section>

        <Section title="Nudge">
          <Nudge tone="attention" icon="Tag" title="3 payments need a look" onPress={() => undefined} />
          <Nudge
            tone="danger"
            icon="CloudOff"
            title="Couldn't sync"
            text="Your entries are safe on this phone."
          />
          <Nudge
            tone="brand"
            icon="Coffee"
            title="Food is Rs 3,200 more than Asoj"
            text="Mostly Himalayan Java · 9 visits"
          />
        </Section>

        <Section title="EmptyState">
          <EmptyState
            icon="MessageSquareText"
            title="Nothing here yet"
            text="Payments from your bank SMS will appear on their own. Add cash spends with +."
            action={{ label: 'Paste a message', icon: 'ClipboardPaste', onPress: () => undefined }}
          />
        </Section>

        <Section title="Avatar">
          <Row>
            <Avatar kind="you" name="Samarpan KC" />
            <Avatar kind="person" name="Ram Shrestha" hue="sky" />
            <Avatar kind="person" name="Sita Gurung" hue="coral" />
            <Avatar kind="merchant" name="Himalayan Java" icon="Coffee" />
            <Avatar kind="merchant" name="Bhatbhateni" icon="ShoppingBasket" />
            <Avatar kind="merchant" name="Unknown" />
          </Row>
        </Section>

        <Section title="Skeleton row">
          <View style={[{ backgroundColor: t.colors.surfaceRaised, borderRadius: t.radius.xl }, t.shadow.shadowSm]}>
            <SkeletonRow />
          </View>
        </Section>
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap' },
  gradientSwatch: { alignSelf: 'flex-start' },
});
