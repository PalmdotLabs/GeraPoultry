import { FormField } from '../components/FormField';
import { usePickerFocus } from '../components/usePickerFocus';
import { useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { FarmSetupRecord } from '@poultry/validation';
import { AppButton } from '../components/AppButton';
import { colors, control, panel } from '../theme';

export function ShedSelector({
  sheds,
  selected,
  onSelect,
}: {
  sheds: FarmSetupRecord[];
  selected: string;
  onSelect: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const filtered = [{ id: '', name: 'All sheds' }, ...sheds].filter((row) =>
    row.name.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const [open, setOpen] = useState(false);
  const { trigger, heading, onShow, onDismiss } = usePickerFocus(open);
  const name = selected
    ? (sheds.find((s) => s.id === selected)?.name ??
      'Shed ref ' + selected.slice(0, 8))
    : 'All sheds';
  if (!sheds.length && !selected) return null;
  return (
    <>
      <View style={styles.row}>
        <Pressable
          ref={trigger}
          accessibilityRole="button"
          accessibilityLabel={'Choose shed, ' + name}
          accessibilityState={{ expanded: open }}
          onPress={() => {
            setSearch('');
            setOpen(true);
          }}
          style={({ pressed }) => [styles.trigger, pressed && styles.active]}
        >
          <Text style={styles.label}>{name}</Text>
          <Text accessible={false} style={styles.change}>
            Change
          </Text>
        </Pressable>
        {!!selected && (
          <AppButton
            variant="secondary"
            label="Show all"
            accessibilityLabel="Show all sheds"
            onPress={() => onSelect('')}
          />
        )}
      </View>
      <Modal
        visible={open}
        onShow={onShow}
        onDismiss={onDismiss}
        presentationStyle="pageSheet"
        animationType="slide"
        allowSwipeDismissal
        onRequestClose={() => setOpen(false)}
      >
        <View
          style={styles.sheet}
          accessibilityViewIsModal
          onAccessibilityEscape={() => setOpen(false)}
        >
          <View style={styles.row}>
            <Text ref={heading} accessibilityRole="header" style={styles.title}>
              Choose shed
            </Text>
            <AppButton
              label="Cancel"
              variant="secondary"
              onPress={() => setOpen(false)}
            />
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
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.options}
          >
            {filtered.map((s) => (
              <Pressable
                key={s.id}
                accessibilityRole="radio"
                accessibilityState={{ checked: s.id === selected }}
                onPress={() => {
                  onSelect(s.id);
                  setOpen(false);
                }}
                style={({ pressed }) => [
                  styles.option,
                  (pressed || s.id === selected) && styles.active,
                ]}
              >
                <Text style={styles.label}>{s.name}</Text>
                {s.id === selected && (
                  <Text accessible={false} style={styles.change}>
                    ✓
                  </Text>
                )}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}
const row = {
  flexDirection: 'row',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: 10,
} as const;
const styles = StyleSheet.create({
  row: { ...row, flexWrap: 'wrap' },
  sheet: { flex: 1, padding: 20, gap: 16, backgroundColor: colors.canvas },
  options: { gap: 10, paddingBottom: 44 },
  title: { fontWeight: '700', fontSize: 22, color: colors.ink, flexShrink: 1 },
  label: { fontWeight: '600', fontSize: 17, color: colors.ink, flexShrink: 1 },
  change: { fontWeight: '700', fontSize: 15, color: colors.greenDark },
  trigger: {
    ...panel,
    ...row,
    flexWrap: 'wrap',
    flexGrow: 1,
    flexBasis: 176,
    minHeight: control.minHeight,
    paddingVertical: 12,
  },
  option: { ...panel, ...row, minHeight: control.minHeight },
  active: { backgroundColor: colors.greenWash, borderColor: colors.green },
});
