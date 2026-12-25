import { useEffect } from 'react';
import {
  AccessibilityInfo,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { colors } from '../theme';

interface MessageProps {
  children: string;
  announce?: boolean;
  tone?: 'error' | 'info' | 'success' | 'warning';
}

export function Message({
  children,
  tone = 'info',
  announce = tone === 'success',
}: MessageProps) {
  useEffect(() => {
    if (announce && Platform.OS === 'ios')
      AccessibilityInfo.announceForAccessibilityWithOptions(children, {
        queue: true,
      });
  }, [announce, children]);
  return (
    <View
      accessible
      accessibilityLabel={children}
      accessibilityRole={tone === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion={announce ? 'polite' : undefined}
      style={[styles.container, styles[tone]]}
    >
      <Text style={[styles.text, tone === 'error' && styles.errorText]}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 10,
    padding: 13,
  },
  info: {
    backgroundColor: colors.blueWash,
  },
  warning: { backgroundColor: colors.warningWash },
  success: {
    backgroundColor: colors.greenWash,
  },
  error: {
    backgroundColor: colors.dangerWash,
  },
  text: {
    color: colors.ink,
    fontSize: 14,
    lineHeight: 21,
  },
  errorText: {
    color: colors.danger,
  },
});
