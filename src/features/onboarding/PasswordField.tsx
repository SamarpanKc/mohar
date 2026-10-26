import { useState } from 'react';
import { TextInput, View, type TextStyle } from 'react-native';

import { t as strings } from '@/i18n/en';
import { IconButton, Text, useTheme, type Theme } from '@/ui';

/** Text field look shared by the sign-in screens. */
export const fieldStyle = (t: Theme): TextStyle => ({
  ...t.type.body, color: t.colors.ink, backgroundColor: t.colors.surfaceRaised,
  borderColor: t.colors.line, borderWidth: t.size.hairline, borderRadius: t.radius.field,
  padding: t.spacing.md, minHeight: t.size.button.lg,
});

/** Password with an eye to show it. `kind` tells autofill whether to suggest a new password. */
export function PasswordField({ label, value, onChangeText, kind, editable = true, onSubmit }: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  kind: 'new' | 'current';
  editable?: boolean;
  onSubmit?: () => void;
}) {
  const t = useTheme();
  const [shown, setShown] = useState(false);
  return (
    <View style={{ gap: t.spacing.xs }}>
      <Text variant="label">{label}</Text>
      <View>
        <TextInput accessibilityLabel={label} value={value} onChangeText={onChangeText} editable={editable}
          autoCapitalize="none" autoCorrect={false} secureTextEntry={!shown}
          autoComplete={kind === 'new' ? 'new-password' : 'current-password'}
          onSubmitEditing={onSubmit} style={[fieldStyle(t), { paddingRight: t.size.touch + t.spacing.xs }]} />
        <View style={{ position: 'absolute', right: t.spacing.xxs, top: 0, bottom: 0, justifyContent: 'center' }}>
          <IconButton icon={shown ? 'EyeOff' : 'Eye'} variant="ghost" color="inkMuted"
            accessibilityLabel={shown ? strings.auth.hidePassword : strings.auth.showPassword} onPress={() => setShown(!shown)} />
        </View>
      </View>
    </View>
  );
}
