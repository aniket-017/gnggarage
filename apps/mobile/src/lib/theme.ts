import type { JobStatus } from '@gng/shared';

/** Deep navy + safety amber: the colours of garage tools and signage. */
export const colors = {
  navy: '#0E1A2B',
  navySoft: '#1C2C45',
  /** Lines and tiles on the navy header. */
  navyLine: 'rgba(255,255,255,0.10)',
  navyTile: 'rgba(255,255,255,0.07)',
  navyMuted: '#9FAABD',
  amber: '#F5A524',
  amberDark: '#B97700',
  amberTint: '#FFF4DE',
  bg: '#EEF0F4',
  card: '#FFFFFF',
  border: '#E1E5EB',
  text: '#0E1A2B',
  textSoft: '#5D6776',
  textFaint: '#8A93A1',
  green: '#1E9E57',
  greenTint: '#E3F6EB',
  red: '#D64545',
  redTint: '#FCE8E8',
  blue: '#2D6BE6',
  blueTint: '#E6EEFD',
  white: '#FFFFFF',
};

export const radius = { sm: 10, md: 14, lg: 20, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

/** Minimum sizes from the plan: readable in sunlight, usable with gloves. */
export const type = {
  small: 13,
  body: 16,
  bodyLg: 18,
  title: 22,
  amount: 22,
  hero: 30,
};

export const touch = { min: 56, mic: 72 };

export const statusColor: Record<JobStatus, { fg: string; bg: string }> = {
  received: { fg: colors.blue, bg: colors.blueTint },
  estimate_sent: { fg: colors.amberDark, bg: colors.amberTint },
  approved: { fg: colors.blue, bg: colors.blueTint },
  in_progress: { fg: colors.amberDark, bg: colors.amberTint },
  ready: { fg: colors.green, bg: colors.greenTint },
  billed: { fg: colors.green, bg: colors.greenTint },
  closed: { fg: colors.textSoft, bg: colors.bg },
};

export const shadow = {
  shadowColor: '#0E1A2B',
  shadowOpacity: 0.08,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
  elevation: 3,
};

/** Resting cards: a soft lift instead of a border. */
export const cardShadow = {
  shadowColor: '#0E1A2B',
  shadowOpacity: 0.06,
  shadowRadius: 10,
  shadowOffset: { width: 0, height: 3 },
  elevation: 2,
};

/**
 * Anek Devanagari (Ek Type, Mumbai) for headings, amounts, buttons and labels; the same face as the
 * website. It covers English, Hindi, Marathi and ₹. Body text stays on the phone's system font.
 * fontWeight is reset because the weight is in the font file itself.
 */
export const fontFiles = {
  AnekDevanagari_500Medium: require('../../assets/fonts/AnekDevanagari_500Medium.ttf'),
  AnekDevanagari_600SemiBold: require('../../assets/fonts/AnekDevanagari_600SemiBold.ttf'),
  AnekDevanagari_700Bold: require('../../assets/fonts/AnekDevanagari_700Bold.ttf'),
  AnekDevanagari_800ExtraBold: require('../../assets/fonts/AnekDevanagari_800ExtraBold.ttf'),
};

export const font = {
  medium: { fontFamily: 'AnekDevanagari_500Medium', fontWeight: 'normal' },
  semibold: { fontFamily: 'AnekDevanagari_600SemiBold', fontWeight: 'normal' },
  bold: { fontFamily: 'AnekDevanagari_700Bold', fontWeight: 'normal' },
  heavy: { fontFamily: 'AnekDevanagari_800ExtraBold', fontWeight: 'normal' },
} as const;
