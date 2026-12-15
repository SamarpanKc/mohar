import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { deleteTransaction, nameParty, pickCategory, setDefaultCategory, setLent, setPartyKind, setRepaid, updateTransaction } from '@/db/mutations';
import { TextFieldSheetBody } from '@/features/payment/NoteSheet';
import { usePayment, usePaymentLedger } from '@/features/payment/usePayment';
import { AccountPicker } from '@/features/quick-add/AccountPicker';
import { CategoryPicker } from '@/features/quick-add/CategoryPicker';
import { useQuickAddData } from '@/features/quick-add/useQuickAddData';
import { TopBar } from '@/features/timeline/TopBar';
import { rowDisplay } from '@/features/timeline/selectors';
import { t as strings } from '@/i18n/en';
import { displayAccountName, formatAccount, shortAccountName } from '@/lib/accounts';
import { formatFullDate, formatWhen } from '@/lib/calendar';
import { formatMoney } from '@/lib/money';
import { useSettings } from '@/lib/settings';
import {
  Avatar,
  Icon,
  ListGroup,
  ListRow,
  SectionLabel,
  Money,
  Sheet,
  Switch,
  Tag,
  Text,
  toIconName,
  useTheme,
  type SheetRef,
} from '@/ui';

type Editor = 'category' | 'account' | 'note' | 'payee' | null;

/** Screen 11 Payment detail. */
export default function PaymentDetailScreen() {
  const { id, edit } = useLocalSearchParams<{ id: string; edit?: string }>();
  const t = useTheme();
  const insets = useSafeAreaInsets();
  useSettings();
  const { payment, loading } = usePayment(id);
  const ledger = usePaymentLedger(id, payment?.partyId ?? null);
  const data = useQuickAddData();
  const sheetRef = useRef<SheetRef>(null);
  const [editor, setEditor] = useState<Editor>(null);

  const open = (next: Exclude<Editor, null>) => {
    setEditor(next);
    requestAnimationFrame(() => sheetRef.current?.snapToIndex(0));
  };
  const close = () => sheetRef.current?.close();

  // "Add a name" on a timeline row comes straight to the name field, once.
  const canEdit = Boolean(payment && !payment.deletedAt);
  const openedEdit = useRef(false);
  useEffect(() => {
    if (edit !== 'payee' || !canEdit || openedEdit.current) return;
    openedEdit.current = true;
    setEditor('payee');
    requestAnimationFrame(() => sheetRef.current?.snapToIndex(0));
  }, [canEdit, edit]);

  if (loading) return <View style={[styles.flex, { backgroundColor: t.colors.surface }]} />;

  if (!payment || payment.deletedAt) {
    return (
      <View style={[styles.flex, { backgroundColor: t.colors.surface }]}>
        <TopBar variant="detail" />
        <Text variant="bodyRead" color="inkMuted" align="center" style={{ padding: t.spacing.xl }}>
          {strings.payment.notFound}
        </Text>
      </View>
    );
  }

  const when = new Date(payment.occurredAt);
  const isTransfer = payment.direction === 'transfer';
  const direction = payment.direction === 'in' ? 'in' : 'out';
  const account = payment.accountName && payment.accountKind
    ? formatAccount({ name: payment.accountName, kind: payment.accountKind, last4: payment.accountLast4 })
    : null;
  const cleanAccount = payment.accountName ? displayAccountName(payment.accountName) : null;
  const shortAccount = payment.accountName ? shortAccountName(payment.accountName) : null;
  const display = rowDisplay(
    {
      partyName: payment.partyName,
      partyKind: payment.partyKind,
      categoryName: payment.categoryName,
      categoryIcon: payment.categoryIcon,
      direction: payment.direction,
      accountName: payment.accountName,
      accountKind: payment.accountKind,
      accountLast4: payment.accountLast4,
    },
    shortAccount,
    { ...strings.row, unnamed: undefined },
  );
  const name = display.title;
  const captured = payment.source === 'sms' || payment.source === 'notification';
  const capturedFrom = `${cleanAccount ?? ''} ${payment.source === 'sms' ? strings.payment.capturedSms : strings.payment.capturedNotification}`.trim();
  const verb = isTransfer ? strings.payment.transfer : direction === 'in' ? strings.payment.received : strings.payment.paid;
  const alwaysOn = !!payment.partyDefaultCategoryId && payment.partyDefaultCategoryId === payment.categoryId;
  const categoryChoices = data.categories.filter((c) => c.direction === (direction === 'in' ? 'in' : 'out'));

  const confirmDelete = () => {
    Alert.alert(strings.payment.deleteConfirmTitle, strings.payment.deleteConfirmText(`${name}, ${formatMoney(payment.amount, direction)}`), [
      { text: strings.common.cancel, style: 'cancel' },
      {
        text: strings.common.delete,
        style: 'destructive',
        onPress: () => {
          deleteTransaction(payment.id);
          router.back();
        },
      },
    ]);
  };

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.surface }]}>
      <TopBar variant="detail" />
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: t.spacing.md,
          paddingBottom: insets.bottom + t.spacing.xxl,
          gap: t.spacing.smd,
        }}>
        <View style={[styles.hero, { gap: t.spacing.xs, paddingVertical: t.spacing.md }]}>
          {payment.partyKind === 'person' ? (
            <Avatar kind="person" name={name} hue={payment.partyHue ?? 'sky'} size={t.size.detailAvatar} />
          ) : (
            <Avatar kind="merchant" name={name} icon={toIconName(display.icon)} size={t.size.detailAvatar} />
          )}
          <Text variant="titleSection" align="center" accessibilityRole="header">
            {name}
          </Text>
          <Money paisa={payment.amount} direction={isTransfer ? 'out' : direction} size="hero" />
          <Text variant="meta" color="inkMuted">{`${verb} · ${formatWhen(when)}`}</Text>
          {captured ? <Tag icon="MessageSquareText" label={strings.payment.capturedFrom(capturedFrom)} /> : null}
        </View>

        <ListGroup>
          <ListRow
            icon="Pencil"
            title={strings.payment.payee}
            value={payment.partyName ?? strings.payment.noteAdd}
            onPress={() => open('payee')}
          />
          <ListRow
            icon="Tag"
            title={strings.payment.category}
            value={payment.categoryName ?? strings.payment.none}
            onPress={() => open('category')}
          />
          <ListRow icon="Landmark" title={strings.payment.account} value={account ?? strings.payment.none} onPress={() => open('account')} />
          <ListRow
            icon="Calendar"
            title={strings.payment.date}
            meta={formatFullDate(when)}
            trailing={
              <Text variant="meta" color="inkMuted">
                {formatWhen(when)}
              </Text>
            }
          />
          <ListRow
            icon="FileText"
            title={strings.payment.note}
            meta={payment.note || null}
            value={payment.note ? null : strings.payment.noteAdd}
            onPress={() => open('note')}
          />
        </ListGroup>

        <SectionLabel>{strings.payment.thisPaymentIs}</SectionLabel>
        <ListGroup>
          {/* Money between you and a person: lent out, or paid back while they owe you. */}
          {payment.partyId && direction === 'out' && !isTransfer ? (
            <ListRow
              icon="ArrowUpRight"
              title={strings.payment.lentTo(name)}
              meta={!ledger.lent && payment.needsReview && payment.partyKind === 'person' ? strings.payment.lentPrompt : strings.payment.lentMeta}
              trailing={
                <Switch value={ledger.lent} accessibilityLabel={strings.payment.lentTo(name)} onValueChange={(on) => setLent(payment.id, on)} />
              }
            />
          ) : null}
          {payment.partyId && direction === 'in' && (ledger.repaid || ledger.owed > 0) ? (
            <ListRow
              icon="ArrowDownLeft"
              title={strings.payment.paidBack(name)}
              meta={strings.payment.paidBackMeta(formatMoney(Math.max(0, ledger.owed)))}
              trailing={
                <Switch value={ledger.repaid} accessibilityLabel={strings.payment.paidBack(name)} onValueChange={(on) => setRepaid(payment.id, on)} />
              }
            />
          ) : null}
          {direction === 'out' ? (
            <ListRow
              icon="ArrowLeftRight"
              title={strings.payment.transferTitle}
              meta={strings.payment.transferMeta}
              trailing={
                <Switch
                  value={isTransfer}
                  accessibilityLabel={strings.payment.transferTitle}
                  onValueChange={(on) => updateTransaction(payment.id, { direction: on ? 'transfer' : 'out' })}
                />
              }
            />
          ) : null}
          {payment.partyId ? (
            <ListRow
              icon="Users"
              title={strings.payment.isPerson}
              meta={strings.payment.isPersonMeta}
              trailing={
                <Switch
                  value={payment.partyKind === 'person'}
                  accessibilityLabel={strings.payment.isPerson}
                  onValueChange={(on) => setPartyKind(payment.partyId as string, on ? 'person' : 'merchant')}
                />
              }
            />
          ) : null}
          {payment.partyId && payment.categoryId && payment.categoryName ? (
            <ListRow
              icon="Check"
              title={strings.payment.alwaysFile(name, payment.categoryName)}
              trailing={
                <Switch
                  value={alwaysOn}
                  accessibilityLabel={strings.payment.alwaysFile(name, payment.categoryName)}
                  onValueChange={(on) => setDefaultCategory(payment.partyId as string, on ? payment.categoryId : null)}
                />
              }
            />
          ) : null}
        </ListGroup>

        {captured ? (
          <View style={[styles.row, { gap: t.spacing.xs, paddingHorizontal: t.spacing.xxs }]}>
            <Icon name="ShieldCheck" size={16} color="moneyIn" />
            <Text variant="meta" color="moneyIn">
              {strings.payment.privacy}
            </Text>
          </View>
        ) : null}

        <ListGroup>
          <ListRow icon="Trash2" tone="danger" title={strings.payment.delete} onPress={confirmDelete} />
        </ListGroup>
      </ScrollView>

      <Sheet ref={sheetRef} index={-1} onClose={() => setEditor(null)} scroll keyboard={editor === 'note' || editor === 'payee'}>
        {editor === 'category' ? (
          <CategoryPicker
            categories={categoryChoices}
            selectedId={payment.categoryId}
            onClose={close}
            onPick={(c) => {
              pickCategory(payment.id, payment.partyId, c.id);
              close();
            }}
          />
        ) : editor === 'account' ? (
          <AccountPicker
            received={direction === 'in'}
            accounts={data.accounts}
            selectedId={payment.accountId}
            onClose={close}
            onPick={(a) => {
              updateTransaction(payment.id, { account_id: a.id });
              close();
            }}
          />
        ) : editor === 'payee' ? (
          <TextFieldSheetBody
            title={strings.payment.payee}
            initial={payment.partyName ?? ''}
            placeholder={strings.payment.payeePlaceholder}
            onClose={close}
            onSave={(value) => {
              nameParty(payment.id, payment.partyId, value);
              close();
            }}
          />
        ) : editor === 'note' ? (
          <TextFieldSheetBody
            title={strings.payment.note}
            initial={payment.note ?? ''}
            placeholder={strings.payment.notePlaceholder}
            multiline
            onClose={close}
            onSave={(value) => {
              updateTransaction(payment.id, { note: value.trim() || null });
              close();
            }}
          />
        ) : null}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { alignItems: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
});
