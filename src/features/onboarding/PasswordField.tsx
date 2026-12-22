import { useState } from 'react';
import { TextInput, View, type TextStyle } from 'react-native';

import { passwordTips } from '@/features/onboarding/passwordTips';
import { t as strings } from '@/i18n/en';
import { Icon, IconButton, Text, useTheme, type Theme } from '@/ui';

/** Text field look shared by the sign-in screens. `onDark`: on the grainy gradient. */
export const fieldStyle = (t: Theme, onDark = false): TextStyle => ({
  ...t.type.body, color: onDark ? t.colors.mist : t.colors.ink, backgroundColor: onDark ? t.colors.scrimLight : t.colors.surfaceRaised,
  borderColor: onDark ? t.colors.hueSky : t.colors.line, borderWidth: t.size.hairline, borderRadius: t.radius.field,
  padding: t.spacing.md, minHeight: t.size.button.lg,
});

/** What would make a new password stronger, ticked off while typing. */
function PasswordTips({ password, onDark }: { password: string; onDark: boolean }) {
  const t = useTheme();
  const copy = strings.passwordTips;
  return (
    <View style={{ gap: t.spacing.xs, paddingTop: t.spacing.xs }}>
      <Text variant="label" color={onDark ? 'mist' : 'inkMuted'}>{copy.title}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: t.spacing.lg, rowGap: t.spacing.xs }}>
        {passwordTips(password).map(({ tip, met }) => (
          <View key={tip} accessible accessibilityLabel={met ? copy.added(copy[tip]) : copy.missing(copy[tip])}
            style={{ flexDirection: 'row', alignItems: 'center', gap: t.spacing.xs }}>
            <Icon name={met ? 'Check' : 'Plus'} size={16} color={onDark ? (met ? 'spark' : 'mist') : met ? 'brandText' : 'inkMuted'} />
            <Text variant="label" color={onDark ? 'mist' : met ? 'ink' : 'inkMuted'}>{copy[tip]}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Password with an eye to show it. `kind` 'new' gets autofill's suggestion and tips for a stronger one. */
export function PasswordField({ label, value, onChangeText, kind, editable = true, onSubmit, onDark = false }: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  kind: 'new' | 'current';
  editable?: boolean;
  onSubmit?: () => void;
  onDark?: boolean;
}) {
  const t = useTheme();
  const [shown, setShown] = useState(false);
  return (
    <View style={{ gap: t.spacing.xs }}>
      <Text variant="label" color={onDark ? 'mist' : 'ink'}>{label}</Text>
      <View>
        <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} editable={editable}
          autoCapitalize="none" autoCorrect={false} secureTextEntry={!shown}
          autoComplete={kind === 'new' ? 'new-password' : 'current-password'}
          onSubmitEditing={onSubmit} selectionColor={onDark ? t.colors.spark : undefined} style={[fieldStyle(t, onDark), { paddingRight: t.size.touch + t.spacing.xs }]} />
        <View style={{ position: 'absolute', right: t.spacing.xxs, top: 0, bottom: 0, justifyContent: 'center' }}>
          <IconButton icon={shown ? 'EyeOff' : 'Eye'} variant="ghost" color={onDark ? 'mist' : 'inkMuted'}
            accessibilityLabel={shown ? strings.auth.hidePassword : strings.auth.showPassword} onPress={() => setShown(!shown)} />
        </View>
      </View>
      {kind === 'new' ? <PasswordTips password={value} onDark={onDark} /> : null}
    </View>
  );
}
