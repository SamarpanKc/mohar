import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetFooter,
  BottomSheetScrollView,
  BottomSheetView,
  type BottomSheetBackdropProps,
  type BottomSheetFooterProps,
} from '@gorhom/bottom-sheet';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type ReactNode, type Ref } from 'react';
import { BackHandler, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { springs } from './theme';
import { useTheme } from './useTheme';

export type SheetRef = BottomSheet;

// Which sheets are open right now, so floating chrome (the tab bar) can step aside.
const openSheets = new Set<string>();
const listeners = new Set<() => void>();

function setSheetOpen(id: string, open: boolean) {
  if (openSheets.has(id) === open) return;
  if (open) openSheets.add(id);
  else openSheets.delete(id);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** True while any Sheet is open or opening. */
export function useAnySheetOpen(): boolean {
  return useSyncExternalStore(subscribe, () => openSheets.size > 0);
}

/** Lets non-sheet full-screen overlays (like inline pull-to-search) tuck the floating tab bar away. */
export function useHideFloatingChrome(active: boolean): void {
  const id = useId();
  useEffect(() => {
    setSheetOpen(id, active);
    return () => setSheetOpen(id, false);
  }, [active, id]);
}

export type SheetProps = {
  ref?: Ref<BottomSheet>;
  /** 0 = open, -1 = closed. */
  index?: number;
  onClose?: () => void;
  /** Pinned footer content: one lg button, full width. */
  footer?: ReactNode;
  /** Scrollable body (pickers with long lists). */
  scroll?: boolean;
  /** Keep the body clear of the on-screen keyboard (search fields). */
  keyboard?: boolean;
  /** Fill the allowed height instead of fitting the content. */
  fullHeight?: boolean;
  children: ReactNode;
};

/** Spec §5 Sheet, built on @gorhom/bottom-sheet. Swipe down and Android back close it. */
export function Sheet({
  ref,
  index = 0,
  onClose,
  footer,
  scroll = false,
  keyboard = false,
  fullHeight = false,
  children,
}: SheetProps) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const s = t.size.sheet;
  const id = useId();
  const [measuredFooter, setMeasuredFooter] = useState(0);
  // Estimate for one lg button until the footer has been laid out; the real height
  // wins after that, so footers with two buttons never cover the body.
  const footerHeight = footer
    ? measuredFooter ||
      s.footerPaddingTop + t.size.button.lg + s.footerPaddingBottom + insets.bottom
    : 0;

  // Only the initial index matters here; later changes arrive through onAnimate/onChange.
  const [initialIndex] = useState(index);
  useEffect(() => {
    setSheetOpen(id, initialIndex >= 0);
    return () => setSheetOpen(id, false);
  }, [id, initialIndex]);

  // Android back closes this sheet instead of leaving the screen. The library doesn't do it.
  // Only while open, so back works as usual otherwise; the last sheet opened closes first.
  const sheet = useRef<BottomSheet>(null);
  const setRefs = useCallback(
    (node: BottomSheet | null) => {
      sheet.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref],
  );
  const [open, setOpen] = useState(index >= 0);
  const track = (next: boolean) => {
    setSheetOpen(id, next);
    setOpen(next);
  };
  useFocusEffect(
    useCallback(() => {
      if (!open) return;
      const sub = BackHandler.addEventListener('hardwareBackPress', () => {
        sheet.current?.close();
        return true;
      });
      return () => sub.remove();
    }, [open]),
  );
  const maxHeight = window.height - insets.top - s.topGap;

  const shouldScroll = scroll || keyboard;
  // The app draws edge to edge, so Android never resizes the window for the keyboard:
  // the sheet lifts itself ('interactive' + adjustPan below). 'fillParent' with
  // adjustResize left text fields behind the keyboard.
  const keyboardBehavior = keyboard ? 'interactive' : undefined;

  const body = {
    paddingTop: s.bodyPaddingTop,
    paddingHorizontal: t.spacing.lg,
    paddingBottom: s.bodyPaddingBottom + (footer ? footerHeight : insets.bottom),
    gap: t.spacing.md,
  };

  const renderBackdrop = (props: BottomSheetBackdropProps) => (
    <BottomSheetBackdrop
      {...props}
      appearsOnIndex={0}
      disappearsOnIndex={-1}
      opacity={1}
      pressBehavior="close"
      style={[props.style, { backgroundColor: t.colors.overlay }]}
    />
  );

  const renderFooter = (props: BottomSheetFooterProps) => (
    <BottomSheetFooter {...props}>
      <View
        onLayout={(e) => {
          const height = Math.ceil(e.nativeEvent.layout.height);
          if (height !== measuredFooter) setMeasuredFooter(height);
        }}
        style={{
          backgroundColor: t.colors.surfaceRaised,
          paddingTop: s.footerPaddingTop,
          paddingHorizontal: t.spacing.lg,
          paddingBottom: s.footerPaddingBottom + insets.bottom,
        }}>
        {footer}
      </View>
    </BottomSheetFooter>
  );

  return (
    <BottomSheet
      ref={setRefs}
      index={index}
      onAnimate={(_from, to) => track(to >= 0)}
      onChange={(next) => track(next >= 0)}
      onClose={onClose}
      enablePanDownToClose
      enableDynamicSizing={!fullHeight}
      snapPoints={fullHeight ? [maxHeight] : undefined}
      maxDynamicContentSize={maxHeight}
      topInset={insets.top + s.topGap}
      animateOnMount={!reduceMotion}
      animationConfigs={springs.settle}
      backdropComponent={renderBackdrop}
      footerComponent={footer ? renderFooter : undefined}
      keyboardBehavior={keyboardBehavior}
      keyboardBlurBehavior={keyboard ? 'restore' : undefined}
      // Edge to edge, the window never resizes; the sheet moves above the keyboard itself.
      android_keyboardInputMode="adjustPan"
      backgroundStyle={{
        backgroundColor: t.colors.surfaceRaised,
        borderTopLeftRadius: t.radius.xl,
        borderTopRightRadius: t.radius.xl,
      }}
      handleStyle={[styles.handle, { paddingTop: s.handleTop }]}
      handleIndicatorStyle={{
        width: t.size.handle.width,
        height: t.size.handle.height,
        borderRadius: t.radius.full,
        backgroundColor: t.colors.line,
      }}>
      {shouldScroll ? (
        <BottomSheetScrollView
          contentContainerStyle={[
            body,
            keyboard && { paddingBottom: body.paddingBottom + 24 },
          ]}
          keyboardShouldPersistTaps="handled">
          {children}
        </BottomSheetScrollView>
      ) : (
        <BottomSheetView style={body}>{children}</BottomSheetView>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  handle: { paddingBottom: 0 },
});
