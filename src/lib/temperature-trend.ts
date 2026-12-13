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

// Fit the curved stretches between plateaus and steady climbs or drops.
export function temperatureSegments(
  points: TrendPoint[],
  smoothing: number,
  lineThickness: number,
): TrendSegment[] {
  if (points.length < 2) return []
  const strength = Math.min(100, Math.max(0, smoothing)) / 100
  const intervals = points.slice(1).map((end, i) => {
    const width = end.x - points[i].x
    return { width, slope: (end.y - points[i].y) / width }
  })
  // The first hour of a climb or drop eases into the new slope. Only its
  // continuations are straight. Allow for roundoff from scaling to pixels.
  const straight = intervals.map(
    ({ slope }, i) =>
      slope === 0 || (i > 0 && Math.abs(slope - intervals[i - 1].slope) < 1e-9),
  )
  const tangents = Array<number>(points.length).fill(0)
  const upper = Array<number>(points.length).fill(0)

  // Match the slope of an adjoining straight run. At a reversal the
  // curved side must level off to avoid carrying the run past its peak.
  for (let i = 0; i < points.length; i++) {
    const before = intervals[i - 1]
    const after = intervals[i]
    if (straight[i - 1] || straight[i]) {
      if (before && after && before.slope * after.slope <= 0) continue
      tangents[i] = straight[i - 1] ? before.slope : after.slope
      continue
    }

    const left = before ? 1 / before.width : 0
    const right = after ? 1 / after.width : 0
    const weightedSlope =
      left * (before?.slope ?? 0) + right * (after?.slope ?? 0)
    const diagonal = 2 * (left + right) - left * (upper[i - 1] ?? 0)
    upper[i] = right / diagonal
    tangents[i] = (3 * weightedSlope - left * (tangents[i - 1] ?? 0)) / diagonal
  }
  for (let i = points.length - 2; i >= 0; i--) {
    tangents[i] -= upper[i] * tangents[i + 1]
  }

  const segments = intervals.map(({ width }, i): TrendSegment => {
    const start = points[i]
    const end = points[i + 1]
    if (straight[i]) {
      return [start, lerp(start, end, 1 / 3), lerp(end, start, 1 / 3), end]
    }

    function control(point: TrendPoint, tangent: number, direction: 1 | -1) {
      const neighbor = i - direction
      const rise = end.y - start.y
      let reach = width / 3
      if (intervals[neighbor]?.slope === 0) {
        // Extend the horizontal handle into a steep climb or drop, up to
        // halfway across the hour so the two handles can't cross.
        reach = Math.min(Math.hypot(width, rise) / 3, width / 2)
      } else if (
        straight[neighbor] &&
        Math.abs(tangent * reach) > Math.abs(rise)
      ) {
        // A steep run meeting a shallow curve can push its handle past
        // the next temperature. Shorten it along the same tangent.
        reach = Math.abs(rise / tangent)
      }
      const dx = ((1 - strength) * width) / 3 + strength * reach
      const dy = ((1 - strength) * rise) / 3 + strength * reach * tangent
      return { x: point.x + direction * dx, y: point.y + direction * dy }
    }

    return [
      start,
      control(start, tangents[i], 1),
      control(end, tangents[i + 1], -1),
      end,
    ]
  })

  // A flat tangent at the exact corner would have to overshoot the steady
  // slope to catch up by the next hour. Round across the corner instead.
  if (strength > 0 && lineThickness > 0) {
    for (let i = 1; i < intervals.length - 1; i++) {
      const { slope, width } = intervals[i]
      if (intervals[i - 1].slope !== 0 || slope === 0) continue
      if (!straight[i + 1] || intervals[i + 1].slope === 0) continue

      const { x, y } = points[i]
      const reach =
        strength *
        Math.min(
          intervals[i - 1].width / 3,
          width / 3,
          (2 * lineThickness) / (3 * Math.abs(slope)),
        )
      // Matching handles on the two original lines give a single turn.
      // Keep their midpoint within one third of a stroke of the hour.
      const incoming = { x: x - reach, y }
      const outgoing = { x: x + reach, y: y + slope * reach }
      const join = lerp(incoming, outgoing, 0.5)
      segments[i - 1][2] = incoming
      segments[i - 1][3] = join
      segments[i][0] = join
      segments[i][1] = outgoing
    }
  }
  return segments
}

export function lerp(a: TrendPoint, b: TrendPoint, t: number): TrendPoint {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}
