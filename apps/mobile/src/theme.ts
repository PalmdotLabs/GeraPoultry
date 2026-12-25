import { Platform, type TextStyle, type ViewStyle } from 'react-native';

export const colors = {
  canvas: '#f5f2e8',
  surface: '#fffdf8',
  ink: '#25332b',
  muted: '#546356',
  green: '#315c45',
  greenDark: '#274c39',
  greenWash: '#e7ede1',
  border: '#e2e0d4',
  fieldBorder: '#879586',
  forest: '#20372e',
  forestMuted: '#c0cbbc',
  gold: '#f1deaf',
  goldInk: '#795012',
  warningWash: '#fbefd3',
  blueInk: '#305b6c',
  blueWash: '#e3edf1',
  clayInk: '#934929',
  clayWash: '#f7e9de',
  danger: '#a13b35',
  dangerWash: '#f9eae7',
  white: '#ffffff',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const control = {
  minHeight: 48,
  radius: 12,
  labelSize: 16,
  inputSize: 17,
} as const;

export const tones = {
  green: { ink: colors.greenDark, wash: colors.greenWash },
  gold: { ink: colors.goldInk, wash: colors.warningWash },
  blue: { ink: colors.blueInk, wash: colors.blueWash },
  clay: { ink: colors.clayInk, wash: colors.clayWash },
} as const;

export type Tone = keyof typeof tones;

export const screenTitle = {
  color: colors.ink,
  fontFamily: Platform.OS === 'ios' ? 'Georgia' : 'serif',
  fontSize: 32,
  fontWeight: '400',
  letterSpacing: -0.6,
} satisfies TextStyle;

export const workTitle = {
  color: colors.ink,
  fontSize: 30,
  fontWeight: '700',
  letterSpacing: -0.5,
} satisfies TextStyle;

export const panel = {
  backgroundColor: colors.surface,
  borderColor: colors.border,
  borderRadius: 16,
  borderWidth: 1,
  padding: spacing.md,
} satisfies ViewStyle;
