/**
 * RankFit Mobile Theme Tokens (drop-in replacement for src/ui/theme.js)
 * Refreshed energetic palette matching the web app.
 */
export const colors = {
  bg: '#F5F4EE',
  surface: '#FFFFFF',
  surfaceAlt: '#ECEBE3',
  card: '#FFFFFF',
  line: '#E2E0D6',
  text: '#141916',
  muted: '#4A544E',
  subtle: '#6A756E',

  // Primary electric volt accent
  accent: '#C8F135',
  accentHover: '#B9E323',
  accentText: '#141916',

  // Semantic sport & fuel colors
  coral: '#E8542F',
  coralSoft: '#FFF3F0',
  emerald: '#128F5B',
  emeraldSoft: '#EAF7F1',
  cobalt: '#2764DF',
  cobaltSoft: '#EDF3FF',
  plum: '#7353E8',
  plumSoft: '#F2EEFF',

  danger: '#E8542F',
  success: '#128F5B',
  warning: '#B45309',
  white: '#FFFFFF',
};

export const radii = {
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
};

export const spacing = {
  xs: 6,
  sm: 10,
  md: 16,
  lg: 20,
  xl: 28,
};

export const typography = {
  display: {
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.text,
  },
  heading: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  body: {
    fontSize: 14,
    fontWeight: '400',
    color: colors.text,
  },
  caption: {
    fontSize: 12,
    fontWeight: '500',
    color: colors.subtle,
  },
};
