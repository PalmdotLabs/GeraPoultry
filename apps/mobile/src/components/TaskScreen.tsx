import {
  type ComponentRef,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  AccessibilityInfo,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { colors, control, workTitle } from '../theme';
import { inlineActions } from '../farm/navigation';
import { BackSurface } from './BackSurface';
import { Message } from './Message';

type Props = {
  title: string;
  backLabel: string;
  onBack: () => void;
  disabled?: boolean;
  children: ReactNode | ((header: ReactNode) => ReactNode);
  footer?: ReactNode;
  errors?: Record<string, string | undefined>;
};

export function TaskScreen({
  title,
  backLabel,
  onBack,
  disabled,
  children,
  footer,
  errors,
}: Props) {
  const heading = useRef<ComponentRef<typeof Text>>(null);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const { height, fontScale } = useWindowDimensions();
  const [keyboard, setKeyboard] = useState(() => Keyboard.isVisible());
  const inline = inlineActions(height, fontScale, keyboard);

  const firstError = errors && Object.values(errors).find(Boolean);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      if (heading.current)
        AccessibilityInfo.sendAccessibilityEvent(heading.current, 'focus');
    });
    return () => cancelAnimationFrame(frame);
  }, [title]);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () =>
      setKeyboard(true),
    );
    const hide = Keyboard.addListener('keyboardDidHide', () =>
      setKeyboard(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  useEffect(() => {
    if (!firstError) return;
    Keyboard.dismiss();
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [errors, firstError]);
  function back() {
    if (disabled) return;
    Keyboard.dismiss();
    onBack();
  }
  const list = typeof children === 'function';
  const pinned = height >= 620 && fontScale < 1.3;
  const done = keyboard && (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Dismiss keyboard"
      onPress={() => Keyboard.dismiss()}
      style={styles.done}
    >
      <Text style={styles.link}>Done</Text>
    </Pressable>
  );
  const header = (
    <View style={[styles.header, !pinned && { paddingHorizontal: 0 }]}>
      <View style={styles.navigation}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={backLabel}
          accessibilityState={{ disabled: !!disabled }}
          disabled={disabled}
          onPress={back}
          style={({ pressed }) => [styles.back, pressed && styles.pressed]}
        >
          <Text
            accessible={false}
            allowFontScaling={false}
            style={styles.arrow}
          >
            ‹
          </Text>
          <Text style={styles.link}>{backLabel}</Text>
        </Pressable>
        {pinned && done}
      </View>
      <Text ref={heading} accessibilityRole="header" style={workTitle}>
        {title}
      </Text>
    </View>
  );
  const actions = footer ? <View style={styles.actions}>{footer}</View> : null;

  return (
    <BackSurface onBack={back}>
      {pinned ? header : done}
      {list ? (
        children(pinned ? null : header)
      ) : (
        <ScrollView
          ref={scroll}
          automaticallyAdjustKeyboardInsets
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          {!pinned && header}
          {firstError && (
            <Message tone="error" announce>
              {firstError}
            </Message>
          )}
          {children}
          {inline && actions}
        </ScrollView>
      )}
      {!inline && actions}
    </BackSurface>
  );
}
const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 8, gap: 4 },
  navigation: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  done: {
    minHeight: control.minHeight,
    minWidth: control.minHeight,
    paddingHorizontal: 12,
    alignSelf: 'flex-end',
    alignItems: 'center',
    justifyContent: 'center',
  },
  back: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    minHeight: control.minHeight,
    gap: 7,
  },
  arrow: { color: colors.greenDark, fontSize: 30, lineHeight: 34 },
  link: {
    color: colors.greenDark,
    fontSize: control.labelSize,
    fontWeight: '600',
    flexShrink: 1,
  },
  pressed: { opacity: 0.65 },
  content: { gap: 16, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 32 },
  actions: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderTopWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 10,
    gap: 8,
  },
});
