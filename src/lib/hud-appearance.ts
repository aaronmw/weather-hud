export interface HudAppearance {
  sizeUnit: 'px'
  baseFont: string
  colonBlinkRate: number
  timeSize: number
  tempSize: number
  iconCircles: boolean
  hourCircles: boolean
  tempCircles: boolean
  conditionMarkerSize: number
  conditionIconScale: number
  popMarkerIconScale: number
  popBadgeIconScale: number
  rainMarkerSize: number
  rainBadgeSize: number
  iconWeight: 'thin' | 'light' | 'regular' | 'solid'
  sharpIcons: boolean
  trendColorMode: 'solid' | 'temperature'
  connectMarkerColors: boolean
  trendStrokeWidth: number
  loadingIntervalMs: number
  loadingCrossfadeMs: number
  seamBlend: number
}

export function conditionIconVariant({
  sharpIcons,
  iconWeight,
}: HudAppearance) {
  return sharpIcons ? (`sharp-${iconWeight}` as const) : iconWeight
}

export const loadingIntervalRange = { min: 100, max: 5000 } as const
export const loadingCrossfadeRange = { min: 0, max: 5000 } as const
export const hudSizeRange = { min: 1, max: 512 } as const
export const colonBlinkRateRange = { min: 0, max: 2 } as const
export const timeSizeRange = { min: 1, max: 1024 } as const
export const maxMarkerJoinRounding = 150
export const maxTrendStrokeWidth = 100
export const maxSeamBlend = 200
export const conditionMarkerSizeRange = {
  min: 1,
  max: hudSizeRange.max * 2,
} as const
export const iconScaleRange = { min: 50, max: 150 } as const

export const defaultAppearance: HudAppearance = {
  sizeUnit: 'px',
  baseFont: 'B612',
  timeSize: 51.2,
  colonBlinkRate: 1,
  tempSize: 160,
  iconCircles: true,
  hourCircles: true,
  tempCircles: false,
  conditionMarkerSize: 220,
  conditionIconScale: 100,
  popMarkerIconScale: 100,
  popBadgeIconScale: 100,
  rainMarkerSize: 110,
  rainBadgeSize: 88,
  iconWeight: 'solid',
  sharpIcons: true,
  trendColorMode: 'solid',
  connectMarkerColors: false,
  trendStrokeWidth: 0,
  loadingIntervalMs: 200,
  loadingCrossfadeMs: 50,
  seamBlend: 150,
}
