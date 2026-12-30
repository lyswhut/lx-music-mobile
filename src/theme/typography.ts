export const TYPOGRAPHY = {
  largeTitle: { fontSize: 30, lineHeight: 38, fontWeight: '700', letterSpacing: -0.4 },
  title: { fontSize: 22, lineHeight: 30, fontWeight: '700', letterSpacing: -0.2 },
  headline: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 17, fontWeight: '500' },
  tabularNums: { fontVariant: ['tabular-nums'] as const },
} as const

export const FontWeights = {
  Bold: { fontFamily: 'sans-serif', fontWeight: '700', color: '#000' },
  Regular: { fontFamily: 'sans-serif', fontWeight: '400', color: '#000' },
  Light: { fontFamily: 'sans-serif', fontWeight: '300', color: '#000' },
} as const

const size = ({ fontSize, lineHeight }: { fontSize: number, lineHeight: number }) => ({ fontSize, lineHeight })

export const FontSizes = {
  Heading: size(TYPOGRAPHY.largeTitle),
  SubHeading: size(TYPOGRAPHY.title),
  Label: size(TYPOGRAPHY.headline),
  Body: size(TYPOGRAPHY.body),
  Caption: size(TYPOGRAPHY.caption),
}

export const BorderWidths = { normal: 0.4, normal1: 0.6, normal2: 1, normal3: 1.4, normal4: 2 }
export const BorderRadius = { normal: 4 }
