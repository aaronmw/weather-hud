export interface HudAppearance {
  sizeUnit: 'px'
  baseFont: string
  hourSize: number
  numberSizeIncrease: number
  tempSize: number
  hourCircles: boolean
  tempCircles: boolean
  conditionIconSize: number
  iconWeight: 'thin' | 'light' | 'regular' | 'solid'
  sharpIcons: boolean
}

export const hudSizeRange = { min: 1, max: 512 } as const
export const maxMarkerJoinRounding = 150

export const defaultAppearance: HudAppearance = {
  sizeUnit: 'px',
  baseFont: 'Ubuntu Condensed',
  hourSize: 32,
  numberSizeIncrease: 1.6,
  tempSize: 160,
  hourCircles: true,
  tempCircles: false,
  conditionIconSize: 120,
  iconWeight: 'solid',
  sharpIcons: true,
}
