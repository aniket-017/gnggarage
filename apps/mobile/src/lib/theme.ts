import type { JobStatus } from '@gng/shared';

/** Deep navy + safety amber: the colours of garage tools and signage. */
export const colors = {
  navy: '#0E1A2B',
  navySoft: '#1C2C45',
  amber: '#F5A524',
  amberDark: '#B97700',
  amberTint: '#FFF4DE',
  bg: '#F3F4F6',
  card: '#FFFFFF',
  border: '#E2E5EA',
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
