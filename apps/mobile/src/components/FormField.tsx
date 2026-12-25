import { useState, type ComponentRef, type Ref } from 'react';
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { colors, control } from '../theme';

interface FormFieldProps extends TextInputProps {
  ref?: Ref<ComponentRef<typeof TextInput>>;
  label: string;
  error?: string | null;
}

export function FormField({ label, error, ...inputProps }: FormFieldProps) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text accessible={false} style={styles.label}>
        {label}
      </Text>
      <TextInput
        placeholderTextColor={colors.muted}
        {...inputProps}
        accessibilityLabel={inputProps.accessibilityLabel ?? label}
        accessibilityHint={error ?? inputProps.accessibilityHint}
        accessibilityState={{ disabled: inputProps.editable === false }}
        onFocus={(event) => {
          setFocused(true);
          inputProps.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          inputProps.onBlur?.(event);
        }}
        style={[
          styles.input,
          inputProps.multiline && styles.multiline,
          focused && styles.focused,
          error && styles.invalidInput,
          inputProps.style,
        ]}
      />
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: 7,
  },
  label: {
    color: colors.ink,
    fontSize: control.labelSize,
    fontWeight: '600',
  },
  input: {
    backgroundColor: colors.surface,
    borderColor: colors.fieldBorder,
    borderRadius: control.radius,
    borderWidth: 1,
    color: colors.ink,
    fontSize: control.inputSize,
    minHeight: control.minHeight,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  focused: {
    borderColor: colors.greenDark,
    outlineColor: colors.green,
    outlineWidth: 2,
    outlineOffset: 1,
  },
  multiline: { minHeight: 94, textAlignVertical: 'top' },
  invalidInput: {
    borderColor: colors.danger,
  },
  error: {
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
  },
});
