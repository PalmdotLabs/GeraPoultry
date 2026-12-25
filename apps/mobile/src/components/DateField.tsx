import { usePickerFocus } from './usePickerFocus';
import { useState } from 'react';
import DateTimePicker, {
  DateTimePickerAndroid,
} from '@react-native-community/datetimepicker';
import {
  Keyboard,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, control } from '../theme';
import { AppButton } from './AppButton';
import { Message } from './Message';

const dateLabel = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium',
  timeZone: 'UTC',
});

interface Props {
  label: string;
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  error?: string;
}

export function DateField({ label, value, onChange, disabled, error }: Props) {
  const [selection, setSelection] = useState<Date | null>(null);
  const { trigger, heading, onShow, onDismiss } = usePickerFocus(!!selection);
  // Treat a calendar date as the same day regardless of the phone's time zone.
  const date = new Date(`${value}T00:00:00.000Z`);
  const formatted = dateLabel.format(date);

  function commit(next: Date) {
    const selected = next.toISOString().slice(0, 10);
    if (selected !== value) onChange(selected);
  }

  function open() {
    Keyboard.dismiss();
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: date,
        mode: 'date',
        timeZoneName: 'UTC',
        onValueChange: (_event, next) => commit(next),
      });
    } else {
      setSelection(date);
    }
  }

  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <AppButton
        ref={trigger}
        label={formatted}
        accessibilityLabel={`${label}, ${formatted}`}
        disabled={disabled}
        variant="secondary"
        onPress={open}
      />
      {error && <Message tone="error">{error}</Message>}
      <Modal
        visible={!!selection && !disabled}
        onShow={onShow}
        onDismiss={onDismiss}
        presentationStyle="pageSheet"
        allowSwipeDismissal
        animationType="slide"
        onRequestClose={() => setSelection(null)}
      >
        <SafeAreaView
          style={styles.sheet}
          accessibilityViewIsModal
          onAccessibilityEscape={() => setSelection(null)}
        >
          <ScrollView contentContainerStyle={styles.content}>
            <Text
              ref={heading}
              accessibilityRole="header"
              style={styles.heading}
            >
              {label}
            </Text>
            <DateTimePicker
              value={selection ?? date}
              mode="date"
              display="inline"
              themeVariant="light"
              accentColor={colors.greenDark}
              timeZoneName="UTC"
              onValueChange={(_event, next) => setSelection(next)}
            />
            <AppButton
              label="Use selected date"
              onPress={() => {
                setSelection(null);
                if (selection) commit(selection);
              }}
            />
            <AppButton
              label="Cancel"
              variant="secondary"
              onPress={() => setSelection(null)}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 7 },
  label: { color: colors.ink, fontSize: control.labelSize, fontWeight: '600' },
  sheet: { backgroundColor: colors.canvas, flex: 1 },
  content: { gap: 12, padding: 20 },
  heading: { color: colors.ink, fontSize: 22, fontWeight: '700' },
});
