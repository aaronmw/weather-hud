import type { TrendMarker } from './marker-fillets'
import {
  colorAlpha,
  trendAnchorTemperature,
  type HudColors,
} from './hud-colors'
import type { TemperaturePoint } from './temperature-trend'

export function temperatureColor(temperature: number, colors: HudColors) {
  const neutral = colors['trend-zero'].slice(1).padEnd(8, 'f')
  const extreme = colors[temperature < 0 ? 'trend-cold' : 'trend-hot']
    .slice(1)
    .padEnd(8, 'f')
  const fraction = Math.min(1, Math.abs(temperature) / trendAnchorTemperature)
  const channels = [0, 2, 4, 6].map((index) => {
    const from = parseInt(neutral.slice(index, index + 2), 16)
    const to = parseInt(extreme.slice(index, index + 2), 16)
    return Math.round(from + (to - from) * fraction)
      .toString(16)
      .padStart(2, '0')
  })
  return '#' + channels.join('')
}

// Map absolute Celsius to the same vertical scale as the curve, including
// the lookahead when it's the only point that differs from the visible hours.
export function temperaturePaint(
  points: TemperaturePoint[],
  height: number,
  colors: HudColors,
) {
  const first = points[0]
  if (!first) return colors['trend-zero']
  const other = points.find((point) => point.temperature !== first.temperature)
  if (!other) return temperatureColor(first.temperature, colors)

  const yPerDegree =
    (other.y - first.y) / (other.temperature - first.temperature)
  const yAt = (temp: number) =>
    ((first.y + (temp - first.temperature) * yPerDegree) * height) / 100
  return {
    coldY: yAt(-trendAnchorTemperature),
    hotY: yAt(trendAnchorTemperature),
  }
}

export function temperaturePalette(colors: HudColors) {
  return [colors['trend-cold'], colors['trend-zero'], colors['trend-hot']]
}

export function trendLayers(
  colors: HudColors,
  byTemperature: boolean,
  requestedMarkers: TrendMarker[],
  strokeWidth: number,
) {
  const markerAlpha = colorAlpha(colors['icon-background'])
  const popAlpha = colorAlpha(colors['pop-background'])
  const markers = requestedMarkers.filter(({ kind }) => {
    if (kind === 'pop') return popAlpha > 0
    return (
      byTemperature ||
      markerAlpha > 0 ||
      (kind === 'badged-condition' && strokeWidth > 0 && popAlpha > 0)
    )
  })
  const hasPop = markers.some(({ kind }) => kind === 'pop')
  const useColorField = byTemperature || hasPop
  const hasOutline = strokeWidth > 0 && markerAlpha > 0
  const tintedOutline =
    strokeWidth > 0 && markers.some(({ kind }) => kind === 'badged-condition')
  const lineAlpha = colorAlpha(colors.trend)
  // The colour field applies alpha once across the combined line and marker surface.
  const opacity = useColorField ? 1 : Math.max(lineAlpha, markerAlpha)
  const divisor = opacity || 1
  return {
    markers,
    hasOutline,
    tintedOutline,
    useColorField,
    opacity,
    markerOpacity: markerAlpha / divisor,
    lineOpacity: lineAlpha / divisor,
    filletOpacity: Math.min(1, markerAlpha / (lineAlpha || 1)),
    cutOutOutline:
      tintedOutline ||
      (hasOutline &&
        (hasPop ||
          (byTemperature
            ? temperaturePalette(colors).some((color) => colorAlpha(color) < 1)
            : Math.min(lineAlpha, markerAlpha) < opacity))),
  }
}
