// Same tokens as the design (C:\obd-app\design\tools\make-screens.mjs).
export const C = {
  bg: '#000000', surface: '#111214', surface2: '#1C1D21', border: '#2A2B30',
  text: '#F5F5F7', muted: '#8E9099', accent: '#FFB020', accentDim: '#2A2110',
  ok: '#2ED573', okDim: '#0E2A1A', danger: '#FF4757', dangerDim: '#2A0E12',
  info: '#3FA9F5', infoDim: '#0B1620', onAccent: '#000000',
} as const;

export const F = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  extrabold: 'Inter_800ExtraBold',
  mono: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
} as const;

export const S = { gutter: 20, radius: 16, gap: 12 } as const;
