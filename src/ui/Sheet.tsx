import BottomSheet, {
  BottomSheetBackdrop,
  BottomSheetFooter,
  BottomSheetScrollView,
  BottomSheetView,
  type BottomSheetBackdropProps,
  type BottomSheetFooterProps,
} from '@gorhom/bottom-sheet';
import type { ReactNode, Ref } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from './useTheme';

export type SheetRef = BottomSheet;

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
  const footerHeight = footer
    ? t.size.hairline + s.footerPaddingTop + t.size.button.lg + s.footerPaddingBottom + insets.bottom
    : 0;
  const maxHeight = window.height - insets.top - s.topGap;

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
        style={{
          borderTopWidth: t.size.hairline,
          borderTopColor: t.colors.line,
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
      ref={ref}
      index={index}
      onClose={onClose}
      enablePanDownToClose
      enableDynamicSizing={!fullHeight}
      snapPoints={fullHeight ? [maxHeight] : undefined}
      maxDynamicContentSize={maxHeight}
      topInset={insets.top + s.topGap}
      animateOnMount={!reduceMotion}
      backdropComponent={renderBackdrop}
      footerComponent={footer ? renderFooter : undefined}
      keyboardBehavior={keyboard ? 'interactive' : undefined}
      keyboardBlurBehavior={keyboard ? 'restore' : undefined}
      // Keep the default (adjustPan): the sheet lifts itself above the keyboard.
      // 'adjustResize' tells it Android will shrink the window instead, which an
      // edge-to-edge app's window never does, so the keyboard covered the sheet.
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
      {scroll ? (
        <BottomSheetScrollView contentContainerStyle={body} keyboardShouldPersistTaps="handled">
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
