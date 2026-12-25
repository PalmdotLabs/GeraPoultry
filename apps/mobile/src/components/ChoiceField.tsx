import { FormField } from '../components/FormField';
import { useState } from 'react';
import {
  FlatList,
  Keyboard,
  Modal,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AppButton } from './AppButton';
import { Message } from './Message';
import { usePickerFocus } from './usePickerFocus';
import { colors, control } from '../theme';

type Choice = { id: string; name: string };
interface Props {
  label: string;
  value: string;
  options: Choice[];
  placeholder: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  error?: string;
}

// Keep the form mounted so scrolling and other edits survive a picker round trip.
export function ChoiceField({
  label,
  value,
  options,
  placeholder,
  onChange,
  disabled,
  error,
}: Props) {
  const [search, setSearch] = useState('');
  const filtered = options.filter((row) =>
    row.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const [open, setOpen] = useState(false);
  const { trigger, heading, onShow, onDismiss } = usePickerFocus(open);
  const selected = options.find((row) => row.id === value);
  function close() {
    setOpen(false);
  }
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <AppButton
        ref={trigger}
        variant="secondary"
        label={selected?.name ?? placeholder}
        accessibilityLabel={label + ', ' + (selected?.name ?? 'choose')}
        disabled={disabled}
        onPress={() => {
          Keyboard.dismiss();
          setSearch('');
          setOpen(true);
        }}
      />
      {error && <Message tone="error">{error}</Message>}
      <Modal
        visible={open}
        presentationStyle="pageSheet"
        animationType="slide"
        allowSwipeDismissal
        onRequestClose={close}
        onShow={onShow}
        onDismiss={onDismiss}
      >
        <SafeAreaView
          style={styles.sheet}
          accessibilityViewIsModal
          onAccessibilityEscape={close}
        >
          <View style={styles.header}>
            <Text ref={heading} accessibilityRole="header" style={styles.title}>
              {label}
            </Text>
            <AppButton label="Cancel" variant="secondary" onPress={close} />
          </View>
          <View style={{ paddingHorizontal: 16, paddingBottom: 10 }}>
            <FormField
              label="Search"
              placeholder="Type to filter…"
              autoCorrect={false}
              autoCapitalize="none"
              value={search}
              onChangeText={setSearch}
              clearButtonMode="while-editing"
            />
            {!filtered.length && (
              <Text style={styles.label}>No matches found.</Text>
            )}
          </View>
          <FlatList
            keyboardShouldPersistTaps="handled"
            data={filtered}
            keyExtractor={(item) => item.id}
            extraData={value}
            contentContainerStyle={styles.options}
            renderItem={({ item }) => (
              <AppButton
                label={item.name}
                selected={value === item.id}
                variant={value === item.id ? 'primary' : 'secondary'}
                disabled={disabled}
                onPress={() => {
                  onChange(item.id);
                  close();
                }}
              />
            )}
          />
        </SafeAreaView>
      </Modal>
    </View>
  );
}
const styles = StyleSheet.create({
  field: { gap: 7 },
  label: { color: colors.ink, fontSize: control.labelSize, fontWeight: '600' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    padding: 16,
  },
  title: { color: colors.ink, fontSize: 22, fontWeight: '700', flexShrink: 1 },
  sheet: { flex: 1, backgroundColor: colors.canvas },
  options: { gap: 10, paddingHorizontal: 16, paddingBottom: 36 },
});
