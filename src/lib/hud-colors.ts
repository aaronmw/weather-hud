import type { HudAppearance } from './hud-appearance'

export const trendAnchorTemperature = 30

// Sky endpoints are sampled from the original artwork. Layers shared by
// several forecasts (such as rain at night and during the day) share a token.
export const hudColorTokens = {
  'day-sky': ['Day sky', '#002c9c'],
  'day-horizon': ['Day horizon', '#4d6cba'],
  'overcast-sky': ['Overcast sky', '#394564'],
  'overcast-horizon': ['Overcast horizon', '#747d92'],
  'night-sky': ['Night sky', '#000000'],
  'night-horizon': ['Night horizon', '#000b26'],
  stars: ['Stars', '#ffffff'],
  sunlight: ['Sun flare', '#ffffff'],
  clouds: ['Clouds', '#020202'],
  storm: ['Storm sky', '#010101'],
  rain: ['Rain', '#ffffff'],
  lightning: ['Lightning', '#ffffff'],
  'scene-backdrop': ['Sky backdrop', '#102b39'],
  'hour-foreground': ['Hour foreground', '#ffffff'],
  'hour-background': ['Hour background', '#000000'],
  'icon-foreground': ['Icon foreground', '#000000'],
  'icon-background': ['Icon background', '#ffffff'],
  'pop-foreground': ['POP foreground', '#000000'],
  'pop-background': ['POP background', '#2268c300'],
  'temp-foreground': ['Temperature foreground', '#ffffff'],
  'temp-background': ['Temperature background', '#000000'],
  trend: ['Trend line', '#ffffff'],
  'trend-cold': [`Trend at −${trendAnchorTemperature}°C`, '#0066ff'],
  'trend-zero': ['Trend at 0°C', '#ffffff'],
  'trend-hot': [`Trend at ${trendAnchorTemperature}°C`, '#ff3028'],
  caption: ['Location and credits', '#ffe9a4'],
  'aqi-moderate': ['Moderate air quality', '#795500'],
  'aqi-sensitive': ['Unhealthy for sensitive groups', '#8a3f00'],
  'aqi-unhealthy': ['Unhealthy air quality', '#760000'],
  'aqi-very-unhealthy': ['Very unhealthy air quality', '#4d225c'],
  'aqi-hazardous': ['Hazardous air quality', '#4b1928'],
} as const

export type HudColorKey = keyof typeof hudColorTokens
export type HudColors = Record<HudColorKey, string>
export const hudColorKeys = Object.keys(hudColorTokens) as HudColorKey[]
export const defaultHudColors = Object.fromEntries(
  hudColorKeys.map((key) => [key, hudColorTokens[key][1]]),
) as HudColors

export const markerPalettes = [
  {
    toggle: 'hourCircles',
    label: 'Hour markers',
    foreground: 'hour-foreground',
    background: 'hour-background',
  },
  {
    toggle: 'iconCircles',
    label: 'Condition icon markers',
    foreground: 'icon-foreground',
    background: 'icon-background',
  },
  {
    toggle: 'tempCircles',
    label: 'Temperature markers',
    foreground: 'temp-foreground',
    background: 'temp-background',
  },
] as const

type MarkerToggles = Pick<
  HudAppearance,
  (typeof markerPalettes)[number]['toggle']
>

// Bare glyphs start white. Marked glyphs use their own palette's foreground.
// An explicitly chosen foreground applies in either mode.
export function resolveHudColors(
  overrides: Partial<HudColors>,
  toggles: MarkerToggles,
): HudColors {
  const colors = { ...defaultHudColors }
  for (const { toggle, foreground } of markerPalettes) {
    if (!toggles[toggle]) colors[foreground] = '#ffffff'
  }
  return { ...colors, ...overrides }
}

function validColor(value: unknown) {
  return typeof value === 'string' &&
    /^#[0-9a-f]{6}(?:[0-9a-f]{2})?$/i.test(value)
    ? value.toLowerCase()
    : undefined
}

export function restoreHudColors(
  saved: Record<string, unknown>,
  toggles: MarkerToggles,
): Partial<HudColors> {
  const overrides: Partial<HudColors> = {}
  for (const key of hudColorKeys) {
    const color = validColor(saved[key])
    if (color) overrides[key] = color
  }
  // Prefer a customized colour from either old swatch. The marker wins a tie.
  for (const role of ['foreground', 'background'] as const) {
    const key = `pop-${role}` as const
    if (overrides[key]) continue
    const marker = validColor(saved[`rain-marker-${role}`])
    const badge = validColor(saved[`rain-badge-${role}`])
    const oldDefault = role === 'foreground' ? '#ffffffff' : '#155a91ff'
    const previous = [marker, badge].find(
      (color) => color && color.padEnd(9, 'f') !== oldDefault,
    )
    if (previous) overrides[key] = previous
  }
  // Older snapshots stored the full shared palette, including its defaults.
  if (
    'circle-ink' in saved ||
    'forecast-text' in saved ||
    'label-circle' in saved
  ) {
    for (const { toggle, foreground, background } of markerPalettes) {
      const legacyInk = validColor(
        saved[toggles[toggle] ? 'circle-ink' : 'forecast-text'],
      )
      const oldDefault = toggles[toggle] ? '#000000' : '#ffffff'
      const newDefault = toggles[toggle]
        ? defaultHudColors[foreground]
        : '#ffffff'
      if (
        legacyInk &&
        (legacyInk !== oldDefault || oldDefault !== newDefault)
      ) {
        overrides[foreground] ??= legacyInk
      }
      const legacyBackground = validColor(
        saved[toggle === 'iconCircles' ? 'trend' : 'label-circle'],
      )
      if (legacyBackground) overrides[background] ??= legacyBackground
    }
  }
  return overrides
}

export function colorAlpha(hex: string) {
  return hex.length === 9 ? parseInt(hex.slice(7), 16) / 255 : 1
}
