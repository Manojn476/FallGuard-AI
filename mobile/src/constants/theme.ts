export const C = {
  bg0: '#060914',
  bg1: '#0B1430',
  bg2: '#1A0F3D',
  card: 'rgba(255,255,255,0.06)',
  cardStrong: 'rgba(255,255,255,0.10)',
  border: 'rgba(255,255,255,0.10)',
  text: '#EEF2FF',
  muted: '#8E9AC0',
  faint: '#56618A',
  teal: '#2EE6C5',
  cyan: '#38BDF8',
  violet: '#8B5CF6',
  pink: '#F472B6',
  danger: '#FF4D6D',
  warn: '#FFB020',
  ok: '#34D399',
} as const;

export const gradients = {
  screen: [C.bg0, C.bg1, C.bg2] as const,
  primary: ['#2EE6C5', '#38BDF8', '#8B5CF6'] as const,
  danger: ['#FF4D6D', '#F43F5E', '#B91C1C'] as const,
  alertBg: ['#2A0010', '#4C0519', '#14030A'] as const,
};

export const R = { sm: 10, md: 16, lg: 24, xl: 32 };
export const S = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
