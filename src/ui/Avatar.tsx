import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, Text as RNText, View } from 'react-native';

import { Icon, type IconName } from './Icon';
import { fonts, hueToken, type Hue } from './theme';
import { useTheme } from './useTheme';

export type AvatarProps =
  | { kind: 'person'; name: string; hue?: Hue; size?: number }
  /** `photo`: your account or gallery photo; initials show while it loads and if it fails. */
  | { kind: 'you'; name: string; photo?: string; size?: number }
  | { kind: 'merchant'; name: string; icon?: IconName; size?: number };

const INITIALS_RATIO = 0.36;
const ICON_RATIO = 0.5;
// Initials sit inside a fixed circle, so they stop growing at the spec's max font scale.
const MAX_FONT_SCALE = 1.3;

/** "Ram Shrestha" -> "RS", "Pathao" -> "PA". */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[words.length - 1][0]).toUpperCase();
}

/** People are round, merchants are square (AGENTS.md). */
export function Avatar(props: AvatarProps) {
  const t = useTheme();
  const box = props.size ?? t.size.avatar;
  const photo = props.kind === 'you' ? props.photo : undefined;
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [photo]);

  if (props.kind === 'merchant') {
    return (
      <View
        accessibilityLabel={props.name}
        style={[
          styles.center,
          {
            width: box,
            height: box,
            borderRadius: t.radius.avatarSquare,
            backgroundColor: t.colors.surfaceSunken,
          },
        ]}>
        <Icon name={props.icon ?? 'CircleHelp'} size={box * ICON_RATIO} color="inkMuted" strokeWidth={2} />
      </View>
    );
  }

  const bg = props.kind === 'you' ? t.colors.spark : t.colors[hueToken[props.hue ?? 'sky']];
  return (
    <View
      accessibilityLabel={props.name}
      style={[styles.center, { width: box, height: box, borderRadius: t.radius.full, backgroundColor: bg }]}>
      <RNText
        maxFontSizeMultiplier={MAX_FONT_SCALE}
        style={{
          fontFamily: fonts.interSemiBold,
          fontSize: box * INITIALS_RATIO,
          color: t.colors.tileInk,
          includeFontPadding: false,
        }}>
        {initialsOf(props.name)}
      </RNText>
      {photo && !broken ? (
        <Image
          source={{ uri: photo }}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          transition={t.motion.base}
          cachePolicy="disk"
          accessible={false}
          onError={() => setBroken(true)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
