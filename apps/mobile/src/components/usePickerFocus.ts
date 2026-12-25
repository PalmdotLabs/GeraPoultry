import { type ComponentRef, useEffect, useRef } from 'react';
import {
  AccessibilityInfo,
  Platform,
  type Pressable,
  type Text,
} from 'react-native';

// Android's window focus can override accessibility events during a modal slide.
const androidSlideMs = 350;

export function usePickerFocus(open: boolean) {
  const trigger = useRef<ComponentRef<typeof Pressable>>(null);
  const heading = useRef<ComponentRef<typeof Text>>(null);
  const wasOpen = useRef(false);
  const pendingFocus = useRef<ReturnType<typeof setTimeout> | null>(null);
  function focusHeading() {
    if (heading.current)
      AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
  }
  function onShow() {
    if (Platform.OS !== 'android') return focusHeading();
    pendingFocus.current = setTimeout(focusHeading, androidSlideMs);
  }
  function onDismiss() {
    if (trigger.current)
      AccessibilityInfo.sendAccessibilityEvent(trigger.current, 'focus');
  }
  // Only iOS sends Modal.onDismiss. Wait for Android to return to the form.
  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      return () => {
        if (pendingFocus.current !== null) clearTimeout(pendingFocus.current);
        pendingFocus.current = null;
      };
    }
    const returning = wasOpen.current;
    wasOpen.current = false;
    if (returning && Platform.OS === 'android') {
      const timer = setTimeout(onDismiss, androidSlideMs);
      return () => clearTimeout(timer);
    }
  }, [open]);
  return { trigger, heading, onShow, onDismiss };
}
