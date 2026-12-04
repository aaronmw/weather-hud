export const animationLabels = {
  clouds: 'Cloud drift',
  rain: 'Falling rain',
  snow: 'Falling snow',
  lightning: 'Lightning',
  colon: 'Blinking colon',
  loading: 'Loading icon',
  burnIn: 'Burn-in movement',
} as const

export type AnimationKey = keyof typeof animationLabels
export type HudAnimations = Record<AnimationKey, boolean>
export const animationKeys = Object.keys(animationLabels) as AnimationKey[]

export interface HudAppearance {
  sizeUnit: 'px'
  baseFont: string
  fontWeight: number
  colonBlinkRate: number
  timeSize: number
  tempSize: number
  minusSignScale: number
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
  trendColorLimit: number
  projectionFadeDistance: number
  projectionEndOpacity: number
  connectMarkerColors: boolean
  trendStrokeWidth: number
  loadingIntervalMs: number
  loadingCrossfadeMs: number
  animations: HudAnimations
  fps: number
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
export const fontWeightRange = { min: 100, max: 900 } as const
export const colonBlinkRateRange = { min: 0, max: 2 } as const
export const timeSizeRange = { min: 1, max: 1024 } as const
export const maxMarkerJoinRounding = 150
export const maxTrendStrokeWidth = 100
export const trendColorLimitRange = { min: 10, max: 40 } as const
export const maxSeamBlend = 200
export const weatherFpsRange = { min: 0, max: 120 } as const
export function isWeatherFps(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= weatherFpsRange.min &&
    value <= weatherFpsRange.max
  )
}
export const conditionMarkerSizeRange = {
  min: 1,
  max: hudSizeRange.max * 2,
} as const
export const iconScaleRange = { min: 50, max: 150 } as const

export const defaultAppearance: HudAppearance = {
  sizeUnit: 'px',
  baseFont: 'B612',
  fontWeight: 900,
  timeSize: 51.2,
  colonBlinkRate: 1,
  tempSize: 150,
  minusSignScale: 50,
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
  trendColorMode: 'temperature',
  trendColorLimit: 15,
  projectionFadeDistance: 100,
  projectionEndOpacity: 0,
  connectMarkerColors: false,
  trendStrokeWidth: 0,
  loadingIntervalMs: 200,
  loadingCrossfadeMs: 50,
  animations: {
    clouds: true,
    rain: true,
    snow: true,
    lightning: true,
    colon: true,
    loading: true,
    burnIn: true,
  },
  fps: 15,
  seamBlend: 150,
}
