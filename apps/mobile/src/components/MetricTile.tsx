import { StyleSheet, Text, View } from 'react-native';
import { panel, tones, type Tone } from '../theme';

export function MetricTile({
  label,
  value,
  tone = 'green',
  live = false,
}: {
  label: string;
  value: string;
  tone?: Tone;
  live?: boolean;
}) {
  const { ink, wash } = tones[tone];
  return (
    <View style={[styles.tile, { backgroundColor: wash }]}>
      <Text
        accessibilityLiveRegion={live ? 'polite' : undefined}
        accessibilityLabel={`${label}: ${value}`}
        style={{ color: ink }}
      >
        <Text style={styles.label}>
          {label}
          {'\n'}
        </Text>
        <Text style={styles.value}>{value}</Text>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { ...panel, borderWidth: 0, flexGrow: 1, flexBasis: 82 },
  label: { fontSize: 13, fontWeight: '700' },
  value: { fontSize: 22, fontWeight: '700', fontVariant: ['tabular-nums'] },
});
