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

export type TrendSegment = [TrendPoint, TrendPoint, TrendPoint, TrendPoint]

export function cubicCommand([, a, b, end]: TrendSegment) {
  return `C ${a.x} ${a.y} ${b.x} ${b.y} ${end.x} ${end.y}`
}

// Natural cubic interpolation minimizes the integral of (d²y/dx²)² while
// passing through every point. The second derivative is zero at both ends.
export function temperatureSegments(
  points: TrendPoint[],
  smoothing: number,
): TrendSegment[] {
  if (points.length < 2) return []
  const strength = Math.min(100, Math.max(0, smoothing)) / 100
  const second = Array<number>(points.length).fill(0)
  const upper = Array<number>(points.length).fill(0)

  // Solve the tridiagonal system for the second derivative at each hour.
  for (let i = 1; i < points.length - 1; i++) {
    const before = points[i - 1]
    const here = points[i]
    const after = points[i + 1]
    const left = here.x - before.x
    const right = after.x - here.x
    const slopeChange = (after.y - here.y) / right - (here.y - before.y) / left
    const diagonal = 2 * (left + right) - left * upper[i - 1]
    upper[i] = right / diagonal
    second[i] = (6 * slopeChange - left * second[i - 1]) / diagonal
  }
  for (let i = points.length - 2; i > 0; i--) {
    second[i] -= upper[i] * second[i + 1]
  }

  return points.slice(1).map((end, i): TrendSegment => {
    const start = points[i]
    const width = end.x - start.x
    // At zero smoothing the controls lie on the chord. At full strength
    // their offsets give the exact cubic with the solved end derivatives.
    const offset = (strength * width * width) / 18
    const first = lerp(start, end, 1 / 3)
    const last = lerp(end, start, 1 / 3)
    first.y -= offset * (2 * second[i] + second[i + 1])
    last.y -= offset * (second[i] + 2 * second[i + 1])
    return [start, first, last, end]
  })
}

export function lerp(a: TrendPoint, b: TrendPoint, t: number): TrendPoint {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}
