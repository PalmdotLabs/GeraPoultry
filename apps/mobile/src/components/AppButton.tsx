import type { ComponentRef, Ref } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';
import { colors, control } from '../theme';

interface AppButtonProps {
  ref?: Ref<ComponentRef<typeof Pressable>>;
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  pending?: boolean;
  selected?: boolean;
  expanded?: boolean;
  disabled?: boolean;
  variant?: 'primary' | 'secondary' | 'danger';
}

export function AppButton({
  ref,
  label,
  accessibilityLabel = label,
  onPress,
  pending = false,
  selected,
  expanded,
  disabled = false,
  variant = 'primary',
}: AppButtonProps) {
  const unavailable = pending || disabled;
  return (
    <Pressable
      ref={ref}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityLiveRegion={pending ? 'polite' : undefined}
      accessibilityState={{
        busy: pending,
        disabled: unavailable,
        selected,
        expanded,
      }}
      disabled={unavailable}
      onPress={onPress}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        unavailable && styles.disabled,
        pressed && !unavailable && styles.pressed,
      ]}
    >
      {pending ? (
        <ActivityIndicator
          color={variant === 'primary' ? colors.white : colors.greenDark}
        />
      ) : (
        <Text
          style={[styles.label, variant === 'primary' && styles.primaryLabel]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    borderRadius: control.radius,
    borderWidth: 1,
    justifyContent: 'center',
    minHeight: control.minHeight,
    paddingHorizontal: 18,
    paddingVertical: 12,
  },
  primary: {
    backgroundColor: colors.greenDark,
    borderColor: colors.greenDark,
  },
  secondary: {
    backgroundColor: colors.surface,
    borderColor: colors.border,
  },
  danger: {
    backgroundColor: colors.dangerWash,
    borderColor: colors.danger,
  },
  disabled: {
    opacity: 0.55,
  },
  pressed: {
    opacity: 0.8,
  },
  label: {
    color: colors.greenDark,
    fontSize: control.labelSize,
    fontWeight: '700',
    textAlign: 'center',
  },
  primaryLabel: {
    color: colors.white,
  },
});
