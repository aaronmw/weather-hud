export interface TrendPoint {
  x: number
  y: number
}

export interface TemperaturePoint extends TrendPoint {
  temperature: number
}

export function temperaturePoints(
  temperatures: number[],
  lookahead?: number,
): TemperaturePoint[] {
  if (!temperatures.length) return []
  const high = Math.max(...temperatures)
  const range = high - Math.min(...temperatures)
  const values =
    lookahead === undefined ? temperatures : [...temperatures, lookahead]
  return values.map((temperature, i) => ({
    temperature,
    x: ((i + 0.5) * 100) / temperatures.length,
    // A flat visible forecast stays centered, even if the following hour changes.
    y: range
      ? ((high - temperature) * 100) / range
      : 50 + 50 * Math.sign(high - temperature),
  }))
}

// Slopes use one hour as the horizontal unit. Level runs and turning points
// have horizontal tangents so smoothing cannot invent a hotter or colder hour.
function tangent(incoming: number, outgoing: number) {
  return incoming * outgoing <= 0
    ? 0
    : (2 * incoming * outgoing) / (incoming + outgoing)
}

export type TrendSegment = [TrendPoint, TrendPoint, TrendPoint, TrendPoint]

export function cubicCommand([, a, b, end]: TrendSegment) {
  return `C ${a.x} ${a.y} ${b.x} ${b.y} ${end.x} ${end.y}`
}

export function temperatureSegments(
  points: TrendPoint[],
  smoothing: number,
): TrendSegment[] {
  const strength = Math.min(100, Math.max(0, smoothing)) / 100
  const steps = points.slice(1).map((point, i) => point.y - points[i].y)
  return steps.map((step, i) => {
    const a = points[i]
    const b = points[i + 1]
    const start = tangent(steps[i - 1] ?? step, step)
    const end = tangent(step, steps[i + 1] ?? step)
    const dx = (b.x - a.x) / 3
    return [
      a,
      { x: a.x + dx, y: a.y + (step + strength * (start - step)) / 3 },
      { x: b.x - dx, y: b.y - (step + strength * (end - step)) / 3 },
      b,
    ]
  })
}
