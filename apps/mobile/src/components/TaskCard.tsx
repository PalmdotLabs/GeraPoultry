import { Pressable, StyleSheet, Text, View } from 'react-native';
import { colors, panel, tones, type Tone } from '../theme';

export function TaskCard({
  title,
  description,
  tone,
  onPress,
  disabled = false,
}: {
  title: string;
  description: string;
  tone: Tone;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title + ', ' + description}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        (pressed || disabled) && styles.inactive,
      ]}
    >
      <View style={[styles.marker, { backgroundColor: tones[tone].ink }]} />
      <View style={styles.copy}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.description}>{description}</Text>
      </View>
      <View style={[styles.arrow, { backgroundColor: tones[tone].wash }]}>
        <Text
          allowFontScaling={false}
          style={[styles.arrowText, { color: tones[tone].ink }]}
        >
          ›
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { ...panel, alignItems: 'center', flexDirection: 'row', gap: 12 },
  copy: { flex: 1, gap: 4, minWidth: 0 },
  marker: { width: 3, borderRadius: 2, alignSelf: 'stretch' },
  arrow: {
    alignItems: 'center',
    justifyContent: 'center',
    width: 32,
    height: 32,
    borderRadius: 10,
  },
  arrowText: { fontSize: 23, lineHeight: 26, includeFontPadding: false },
  title: { color: colors.ink, fontSize: 16, fontWeight: '700' },
  description: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  inactive: { opacity: 0.6 },
});
