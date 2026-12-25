import { type PropsWithChildren, useCallback, useEffect, useMemo } from 'react';
import {
  BackHandler,
  Keyboard,
  PanResponder,
  Platform,
  View,
  useWindowDimensions,
} from 'react-native';
import { completesBackDrag, isBackDrag } from '../farm/navigation';

// Only the visible screen owns Back. A native Modal handles its own dismissal.
// Gesture release, accessibility escape and hardware Back use the same guard.
export function BackSurface({
  onBack,
  children,
}: PropsWithChildren<{ onBack?: () => void }>) {
  const { width } = useWindowDimensions();
  const enabled = !!onBack;
  const back = useCallback(() => {
    Keyboard.dismiss();
    onBack?.();
  }, [onBack]);
  useEffect(() => {
    if (!enabled) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => listener.remove();
  }, [enabled, back]);
  const responder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, drag) => isBackDrag(drag),
        onPanResponderRelease: (_, drag) => {
          if (completesBackDrag(drag.dx, drag.dy, width)) back();
        },
      }),
    [width, back],
  );
  return (
    <View
      style={{ flex: 1 }}
      onAccessibilityEscape={enabled ? back : undefined}
      {...(enabled && Platform.OS === 'ios' ? responder.panHandlers : {})}
    >
      {children}
    </View>
  );
}
