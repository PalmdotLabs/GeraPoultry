import { Image, StyleSheet, Text, View } from 'react-native';
import { colors, screenTitle } from '../theme';

export function FarmBanner({
  title,
  context,
  description,
}: {
  title: string;
  context: string;
  description: string;
}) {
  return (
    <View style={styles.banner}>
      <Image
        accessible={false}
        source={require('../../assets/farm-eggs.jpg')}
        resizeMode="cover"
        style={styles.photo}
      />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.scrim]}
      />
      <Text style={styles.context}>{context}</Text>
      <Text accessibilityRole="header" style={styles.title}>
        {title}
      </Text>
      <Text style={styles.description}>{description}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.forest,
    borderRadius: 20,
    gap: 6,
    overflow: 'hidden',
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  photo: {
    position: 'absolute',
    width: '64%',
    height: '100%',
    right: 0,
    top: 0,
  },
  scrim: {
    backgroundColor: '#20372ebf',
  },
  context: { color: colors.gold, fontSize: 13, fontWeight: '700' },
  title: { ...screenTitle, color: colors.surface, fontSize: 40 },
  description: { color: colors.surface, fontSize: 15, lineHeight: 22 },
});
