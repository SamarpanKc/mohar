import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TextFieldSheetBody } from '@/features/payment/NoteSheet';
import { HoldToConfirm } from '@/features/profile/HoldToConfirm';
import { ProfileHero } from '@/features/profile/ProfileHero';
import { useYou } from '@/features/profile/useYou';
import { SheetTitle } from '@/features/quick-add/AccountPicker';
import { t as strings } from '@/i18n/en';
import { pickAvatarPhoto } from '@/lib/photoPicker';
import { updateSettings, useSettings } from '@/lib/settings';
import { deleteMyAccount } from '@/sync/deleteAccount';
import { saveYourName, signOutOfAccount } from '@/sync/profile';
import { Avatar, Button, ListGroup, ListRow, SectionLabel, Sheet, Text, useTheme, type SheetRef } from '@/ui';

type Panel = 'name' | 'photo' | 'signOut' | 'delete' | null;

/** Your name, photo and account. Reached from the top of Settings. */
export default function ProfileScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const settings = useSettings();
  // "Save more": the goal from About you; the email lives under Account.
  const identity = settings.goal ? strings.about.goals[settings.goal] : '';
  const you = useYou();
  const sheetRef = useRef<SheetRef>(null);
  const [panel, setPanel] = useState<Panel>(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const copy = strings.profile;

  const open = (next: Exclude<Panel, null>) => {
    setNotice('');
    setPanel(next);
    requestAnimationFrame(() => sheetRef.current?.snapToIndex(0));
  };
  const close = () => sheetRef.current?.close();

  const chooseFromGallery = async () => {
    close();
    const result = await pickAvatarPhoto();
    if (result.status === 'picked') await updateSettings({ photoUri: result.uri, avatarSource: 'photo' });
    else if (result.status === 'unavailable') setNotice(copy.galleryUnavailable);
  };

  const signOut = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await signOutOfAccount();
      close();
      router.back();
    } catch {
      setNotice(copy.signOutFailed);
      close();
    } finally {
      setBusy(false);
    }
  };

  const deleteAccount = async () => {
    if (busy) return;
    setBusy(true);
    const result = await deleteMyAccount();
    setBusy(false);
    if (result === 'deleted') {
      close();
      router.dismissAll();
      router.replace('/(onboarding)/welcome');
      return;
    }
    setNotice(result === 'offline' ? copy.deleteOffline : copy.deleteFailed);
    close();
  };

  return (
    <View style={[styles.flex, { backgroundColor: t.colors.surface }]}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: insets.bottom + t.spacing.xxl,
          gap: t.spacing.md,
        }}>
        {/* 1:1 Aspect Ratio Hero with bottom curved mask and floating controls */}
        <ProfileHero
          name={you.name}
          photo={you.photo}
          onChangePhoto={() => open('photo')}
        />

        <View style={{ paddingHorizontal: t.spacing.md, gap: t.spacing.sm }}>
          <View style={[styles.nameBlock, { gap: t.spacing.xxs }]}>
            <Text variant="titleScreen" align="center" numberOfLines={2}>
              {you.hasName ? settings.name : copy.addName}
            </Text>
            {/* Who you are, from About you; the email lives under Account. */}
            {identity ? (
              <View style={styles.signedInBadge}>
                <Text variant="meta" color="inkMuted" numberOfLines={2} align="center">
                  {identity}
                </Text>
              </View>
            ) : null}
          </View>

          {notice ? (
            <Text variant="bodyRead" color="danger" align="center" accessibilityLiveRegion="polite">
              {notice}
            </Text>
          ) : null}

          <ListGroup>
            <ListRow
              icon="Pencil"
              title={copy.name}
              value={you.hasName ? settings.name : copy.addName}
              onPress={() => open('name')}
            />
            {/* About you answers, editable on the same pages as onboarding. */}
            <ListRow
              icon="Sparkles"
              title={strings.about.profileRow}
              meta={strings.about.profileMeta}
              value={settings.goal ? strings.about.goals[settings.goal] : strings.about.profileAdd}
              onPress={() => router.push({ pathname: '/(onboarding)/about', params: { from: 'edit' } })}
            />
          </ListGroup>

          <SectionLabel>{copy.account}</SectionLabel>
          <ListGroup>
            {you.signedIn ? (
              <>
                <ListRow
                  icon="Mail"
                  title={copy.email}
                  meta={settings.accountProvider === 'google' ? copy.signedInWithGoogle : copy.signedIn}
                  metaColor="moneyIn"
                  value={settings.email}
                />
                <ListRow icon="ShieldCheck" title={copy.account} onPress={() => router.push('/cloud')} />
                <ListRow icon="LogOut" tone="danger" title={copy.signOut} chevron={false} onPress={() => open('signOut')} />
                <ListRow icon="Trash2" tone="danger" title={copy.deleteAccount} meta={copy.deleteMeta} chevron={false} onPress={() => open('delete')} />
              </>
            ) : (
              <ListRow
                icon="UserPlus"
                tone="brand"
                title={copy.signIn}
                meta={copy.signInText}
                onPress={() => router.push('/(onboarding)/restore')}
              />
            )}
          </ListGroup>
        </View>
      </ScrollView>

      <Sheet
        ref={sheetRef}
        index={-1}
        scroll
        keyboard={panel === 'name'}
        onClose={() => setPanel(null)}
        footer={
          panel === 'signOut' ? (
            <View style={{ gap: t.spacing.xs }}>
              <Button fullWidth size="lg" variant="danger" disabled={busy} label={copy.signOutConfirm} onPress={() => void signOut()} />
              <Button fullWidth variant="ghost" disabled={busy} label={copy.cancel} onPress={close} />
            </View>
          ) : panel === 'delete' ? (
            <View style={{ gap: t.spacing.xs }}>
              <HoldToConfirm label={copy.deleteHold} holdingLabel={copy.deleteHolding} disabled={busy} onConfirm={() => void deleteAccount()} />
              <Button fullWidth variant="ghost" disabled={busy} label={copy.cancel} onPress={close} />
            </View>
          ) : undefined
        }>
        {panel === 'name' ? (
          <TextFieldSheetBody
            title={strings.settings.yourName}
            initial={settings.name}
            placeholder={strings.settings.namePlaceholder}
            onClose={close}
            onSave={(name) => {
              void saveYourName(name);
              close();
            }}
          />
        ) : panel === 'photo' ? (
          <>
            <SheetTitle title={copy.photoTitle} onClose={close} />
            <ListGroup>
              {settings.accountPhoto ? (
                <ListRow
                  leading={<Avatar kind="you" name={you.name} photo={settings.accountPhoto} size={t.size.avatarPicker} />}
                  title={copy.useAccountPhoto}
                  chevron={false}
                  onPress={() => {
                    void updateSettings({ avatarSource: 'auto' });
                    close();
                  }}
                />
              ) : null}
              <ListRow icon="Image" title={copy.chooseFromGallery} chevron={false} onPress={() => void chooseFromGallery()} />
              <ListRow
                leading={<Avatar kind="you" name={you.name} size={t.size.avatarPicker} />}
                title={copy.useInitials}
                chevron={false}
                onPress={() => {
                  void updateSettings({ avatarSource: 'initials' });
                  close();
                }}
              />
            </ListGroup>
          </>
        ) : panel === 'delete' ? (
          <View style={{ gap: t.spacing.xs }}>
            <SheetTitle title={copy.deleteTitle} onClose={close} />
            <Text variant="bodyRead" color="inkMuted">{copy.deleteText}</Text>
          </View>
        ) : panel === 'signOut' ? (
          <View style={{ gap: t.spacing.xs }}>
            <SheetTitle title={copy.signOutTitle} onClose={close} />
            <Text variant="bodyRead" color="inkMuted">
              {copy.signOutText}
            </Text>
          </View>
        ) : (
          <Text variant="meta"> </Text>
        )}
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  nameBlock: { alignItems: 'center', marginTop: 10, marginBottom: 4 },
  signedInBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
