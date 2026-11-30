import {
  colorAlpha,
  trendAnchorTemperature,
  type HudColors,
} from './hud-colors'
import type { TemperaturePoint } from './temperature-trend'

function byteHex(value: number) {
  return Math.round(value).toString(16).padStart(2, '0')
}

export function mixColors(from: string, to: string, fraction: number) {
  const a = from.padEnd(9, 'f')
  const b = to.padEnd(9, 'f')
  return (
    '#' +
    [1, 3, 5, 7]
      .map((i) => {
        const start = parseInt(a.slice(i, i + 2), 16)
        const end = parseInt(b.slice(i, i + 2), 16)
        return byteHex(start + (end - start) * fraction)
      })
      .join('')
  )
}

export function temperatureColor(temperature: number, colors: HudColors) {
  return mixColors(
    colors['trend-zero'],
    colors[temperature < 0 ? 'trend-cold' : 'trend-hot'],
    Math.min(1, Math.abs(temperature) / trendAnchorTemperature),
  )
}

// Resolve one source-over operation before painting the entire silhouette.
// Its overlapping joins, discs and strokes must all share the resulting alpha.
export function markerFace(tint: string, lineColor: string) {
  const alpha = colorAlpha(tint)
  if (alpha === 0) return lineColor
  if (alpha === 1 || colorAlpha(lineColor) === 0) return tint
  const combined = alpha + colorAlpha(lineColor) * (1 - alpha)
  return (
    mixColors(lineColor, tint, alpha / combined).slice(0, 7) +
    byteHex(combined * 255)
  )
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
