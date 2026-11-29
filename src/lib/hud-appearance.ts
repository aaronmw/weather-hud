export interface HudAppearance {
  sizeUnit: 'px'
  baseFont: string
  hourSize: number
  numberSizeIncrease: number
  tempSize: number
  iconCircles: boolean
  hourCircles: boolean
  tempCircles: boolean
  conditionIconSize: number
  rainMarkerSize: number
  rainBadgeSize: number
  iconWeight: 'thin' | 'light' | 'regular' | 'solid'
  sharpIcons: boolean
  trendColorMode: 'solid' | 'temperature'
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
export const maxMarkerJoinRounding = 150
export const maxTrendStrokeWidth = 100
export const maxSeamBlend = 200
const defaultConditionIconSize = 110

export const defaultAppearance: HudAppearance = {
  sizeUnit: 'px',
  baseFont: 'Lexend',
  hourSize: 32,
  numberSizeIncrease: 1.6,
  tempSize: 160,
  iconCircles: true,
  hourCircles: true,
  tempCircles: false,
  conditionIconSize: defaultConditionIconSize,
  rainMarkerSize: 2 * defaultConditionIconSize,
  rainBadgeSize: 88,
  iconWeight: 'solid',
  sharpIcons: true,
  trendColorMode: 'solid',
  trendStrokeWidth: 0,
  loadingIntervalMs: 500,
  loadingCrossfadeMs: 0,
  seamBlend: 150,
}
