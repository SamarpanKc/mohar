// Real blur of whatever is behind a view, from Android 12, where the phone's graphics chip does it.
// Below that it stutters, and iOS has no way yet to fade a blur out, so there callers draw a plain fade.
import { BlurTargetView, BlurView } from 'expo-blur';
import type { ComponentRef, ReactNode, RefObject } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';

const ANDROID_12 = 31;

export const canBlur = Platform.OS === 'android' && Number(Platform.Version) >= ANDROID_12;

export type BlurSourceRef = RefObject<ComponentRef<typeof View> | null>;

/** Wraps the content that a `SoftBlur` drawn after it will blur. */
export function BlurSource({ source, children }: { source: BlurSourceRef; children: ReactNode }) {
  return canBlur ? (
    <BlurTargetView ref={source} style={styles.fill}>
      {children}
    </BlurTargetView>
  ) : (
    <View style={styles.fill}>{children}</View>
  );
}

// Light blur first, then stronger ones that start higher up. Each fades out over `fade`, so one
// melts into the next and there is no line where a blur begins.
const LAYERS = [
  { height: '100%', radius: 5, fade: 26 },
  { height: '90%', radius: 14, fade: 38 },
  { height: '78%', radius: 30, fade: 50 },
] as const;

/** Fills its parent: strongest at the top, gone at the bottom. Draws nothing where `canBlur` is false. */
export function SoftBlur({ source, dark }: { source: BlurSourceRef; dark: boolean }) {
  if (!canBlur) return null;
  return LAYERS.map((layer) => (
    // Never scrolls: Android's scroll view is the one view that can fade its content out at an edge.
    <ScrollView
      key={layer.radius}
      pointerEvents="none"
      scrollEnabled={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      fadingEdgeLength={{ start: 0, end: layer.fade }}
      style={[styles.layer, { height: layer.height }]}
      contentContainerStyle={styles.content}>
      <BlurView
        blurTarget={source}
        blurMethod="dimezisBlurViewSdk31Plus"
        // The library adds a grey tint that grows with `intensity`, and blurs by intensity / factor.
        // Lowest intensity, small factor: full blur, and only the content's own colours.
        intensity={1}
        blurReductionFactor={1 / layer.radius}
        tint={dark ? 'dark' : 'light'}
        style={styles.blur}
      />
    </ScrollView>
  ));
}

const BACKDROP_RADIUS = 24;

/**
 * Uniform full-surface GPU blur for de-emphasising the page behind a foreground focus element
 * (such as the pull-to-search bar). Fade its parent `Animated.View` opacity for smooth transitions.
 */
export function BackdropBlur({ source, dark }: { source?: BlurSourceRef; dark: boolean }) {
  if (canBlur && source) {
    return (
      <BlurView
        pointerEvents="none"
        blurTarget={source}
        blurMethod="dimezisBlurViewSdk31Plus"
        intensity={.3}
        blurReductionFactor={1 / BACKDROP_RADIUS}
        tint={dark ? 'dark' : 'light'}
        style={StyleSheet.absoluteFill}
      />
    );
  }
  if (Platform.OS === 'ios') {
    return (
      <BlurView
        pointerEvents="none"
        intensity={36}
        tint={dark ? 'dark' : 'light'}
        style={StyleSheet.absoluteFill}
      />
    );
  }
  return null;
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  layer: { position: 'absolute', top: 0, left: 0, right: 0 },
  content: { flexGrow: 1 },
  // Runs past the visible part, so the blur already knows the colours just below its edge.
  blur: { position: 'absolute', top: 0, left: 0, right: 0, bottom: -40 },
});
