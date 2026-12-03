export type ThemeModePreference = 'dark' | 'light' | 'system';

export interface CkcPalette {
  mode: 'dark' | 'light';
  bg: string;
  bgElevated: string;
  surface: string;
  surfaceGlass: string;
  surfaceHighlight: string;
  border: string;
  borderGold: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  gold: string;
  goldBright: string;
  goldSoft: string;
  burgundy: string;
  burgundySoft: string;
  ivory: string;
  black: string;
  white: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  tabBarBg: string;
  heroGradient: readonly [string, string, string];
  goldGradient: readonly [string, string];
  burgundyGradient: readonly [string, string];
}

export const BRAND_COLORS = {
  ivoryCream: '#F5EFE3',
  royalGold: '#C8A45D',
  royalGoldLight: '#DFBE7D',
  classicBlack: '#171717',
  royalBurgundy: '#722F37',
  pureWhite: '#FFFFFF',
  obsidian: '#09090B',
  charcoal: '#141414',
  elevatedSlate: '#202020',
  secondarySilver: '#A1A1AA',
} as const;

export const DARK_PALETTE: CkcPalette = {
  mode: 'dark',
  bg: '#09090B',
  bgElevated: '#121216',
  surface: '#141414',
  surfaceGlass: 'rgba(20, 20, 22, 0.80)',
  surfaceHighlight: '#202024',
  border: 'rgba(255, 255, 255, 0.10)',
  borderGold: 'rgba(200, 164, 93, 0.35)',
  text: '#F5EFE3',
  textMuted: '#A1A1AA',
  textSubtle: '#71717A',
  gold: '#C8A45D',
  goldBright: '#E4C788',
  goldSoft: 'rgba(200, 164, 93, 0.16)',
  burgundy: '#722F37',
  burgundySoft: 'rgba(114, 47, 55, 0.25)',
  ivory: '#F5EFE3',
  black: '#171717',
  white: '#FFFFFF',
  success: '#34D399',
  successSoft: 'rgba(52, 211, 153, 0.16)',
  warning: '#FBBF24',
  warningSoft: 'rgba(251, 191, 36, 0.16)',
  danger: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.16)',
  info: '#60A5FA',
  infoSoft: 'rgba(96, 165, 250, 0.16)',
  tabBarBg: 'rgba(13, 13, 16, 0.96)',
  heroGradient: ['#09090B', '#181312', '#171717'],
  goldGradient: ['#DFBE7D', '#B28A3F'],
  burgundyGradient: ['#8A3842', '#521F25'],
};

export const LIGHT_PALETTE: CkcPalette = {
  mode: 'light',
  bg: '#F8F5EE',
  bgElevated: '#F5EFE3',
  surface: '#FFFFFF',
  surfaceGlass: 'rgba(255, 255, 255, 0.88)',
  surfaceHighlight: '#EFE7D6',
  border: 'rgba(23, 23, 23, 0.10)',
  borderGold: 'rgba(178, 138, 63, 0.42)',
  text: '#171717',
  textMuted: '#52525B',
  textSubtle: '#71717A',
  gold: '#B28A3F',
  goldBright: '#C8A45D',
  goldSoft: 'rgba(200, 164, 93, 0.18)',
  burgundy: '#722F37',
  burgundySoft: 'rgba(114, 47, 55, 0.12)',
  ivory: '#F5EFE3',
  black: '#171717',
  white: '#FFFFFF',
  success: '#059669',
  successSoft: 'rgba(5, 150, 105, 0.12)',
  warning: '#D97706',
  warningSoft: 'rgba(217, 119, 6, 0.12)',
  danger: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.12)',
  info: '#2563EB',
  infoSoft: 'rgba(37, 99, 235, 0.12)',
  tabBarBg: 'rgba(255, 255, 255, 0.97)',
  heroGradient: ['#F5EFE3', '#EFE5D1', '#FFFFFF'],
  goldGradient: ['#C8A45D', '#A47D34'],
  burgundyGradient: ['#722F37', '#4B1C22'],
};

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const RADII = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;
