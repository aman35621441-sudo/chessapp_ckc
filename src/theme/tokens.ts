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
  pastelLavender: string;
  pastelLavenderStroke: string;
  pastelPeach: string;
  pastelPeachStroke: string;
  pastelSky: string;
  pastelSkyStroke: string;
  pastelMint: string;
  pastelMintStroke: string;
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
  pastelLavender: 'rgba(108, 92, 231, 0.16)',
  pastelLavenderStroke: '#9B8FFF',
  pastelPeach: 'rgba(224, 122, 63, 0.16)',
  pastelPeachStroke: '#F59E6C',
  pastelSky: 'rgba(56, 163, 209, 0.16)',
  pastelSkyStroke: '#60C3EB',
  pastelMint: 'rgba(62, 180, 137, 0.16)',
  pastelMintStroke: '#5DD3A8',
};

export const LIGHT_PALETTE: CkcPalette = {
  mode: 'light',
  bg: '#F0F0EE',
  bgElevated: '#F7F7F5',
  surface: '#FFFFFF',
  surfaceGlass: '#FFFFFF',
  surfaceHighlight: '#EFEFED',
  border: 'rgba(24, 22, 20, 0.09)',
  borderGold: 'rgba(181, 65, 17, 0.22)',
  text: '#161514',
  textMuted: '#625F5A',
  textSubtle: '#706C66',
  gold: '#B84614',
  goldBright: '#A63B0C',
  goldSoft: '#FFF0E7',
  burgundy: '#722F37',
  burgundySoft: 'rgba(114, 47, 55, 0.10)',
  ivory: '#FAFAFC',
  black: '#161514',
  white: '#FFFFFF',
  success: '#15713A',
  successSoft: '#E5F8EE',
  warning: '#944200',
  warningSoft: '#FFF0E5',
  danger: '#B82929',
  dangerSoft: 'rgba(239, 68, 68, 0.12)',
  info: '#175F83',
  infoSoft: '#E5F3FF',
  tabBarBg: 'rgba(245, 243, 240, 0.98)',
  heroGradient: ['#F0F0EE', '#F0F0EE', '#F5EFEB'],
  goldGradient: ['#C34A12', '#AB3A0D'],
  burgundyGradient: ['#722F37', '#4B1C22'],
  pastelLavender: '#ECE8FF',
  pastelLavenderStroke: '#6C5CE7',
  pastelPeach: '#FFF0E5',
  pastelPeachStroke: '#E07A3F',
  pastelSky: '#E5F3FF',
  pastelSkyStroke: '#38A3D1',
  pastelMint: '#E5F8EE',
  pastelMintStroke: '#3EB489',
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
