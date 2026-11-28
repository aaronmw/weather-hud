export interface TrendPoint {
  x: number
  y: number
}

export function temperaturePoints(temperatures: number[]): TrendPoint[] {
  const high = Math.max(...temperatures)
  const range = high - Math.min(...temperatures)
  return temperatures.map((temperature, i) => ({
    x: ((i + 0.5) * 100) / temperatures.length,
    y: range ? ((high - temperature) * 100) / range : 50,
  }))
}

// Slopes use one hour as the horizontal unit. Level runs and turning points
// have horizontal tangents so smoothing cannot invent a hotter or colder hour.
function tangent(incoming: number, outgoing: number) {
  return incoming * outgoing <= 0
    ? 0
    : (2 * incoming * outgoing) / (incoming + outgoing)
}

export function temperaturePath(
  points: TrendPoint[],
  smoothing: number,
): string {
  if (!points.length) return ''
  const strength = Math.min(100, Math.max(0, smoothing)) / 100
  const steps = points.slice(1).map((point, i) => point.y - points[i].y)
  let path = `M ${points[0].x} ${points[0].y}`
  for (let i = 0; i < steps.length; i++) {
    const a = points[i]
    const b = points[i + 1]
    if (strength === 0) {
      path += ` L ${b.x} ${b.y}`
      continue
    }
    const step = steps[i]
    const start = tangent(steps[i - 1] ?? step, step)
    const end = tangent(step, steps[i + 1] ?? step)
    const dx = (b.x - a.x) / 3
    path += ` C ${a.x + dx} ${a.y + (step + strength * (start - step)) / 3}, ${b.x - dx} ${b.y - (step + strength * (end - step)) / 3}, ${b.x} ${b.y}`
  }
  return path
}
