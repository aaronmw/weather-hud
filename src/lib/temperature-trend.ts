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
  // Identify the whole run before fitting its entrance. Allow for roundoff
  // from scaling the hourly points to pixels.
  const continues = intervals.map(
    ({ slope }, i) => i > 0 && Math.abs(slope - intervals[i - 1].slope) < 1e-9,
  )
  const straight = intervals.map(
    ({ slope }, i) => slope === 0 || continues[i] || continues[i + 1],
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

  // Round the turn across the hour. Both outgoing controls lie on the
  // steady line, so the curve can approach its slope without passing it.
  if (!strength || !lineThickness) return segments
  for (let i = 1; i < intervals.length - 1; i++) {
    const { slope, width } = intervals[i]
    if (!continues[i + 1] || continues[i] || slope === 0) continue
    const before = intervals[i - 1]
    const { x, y } = points[i]
    const left = segments[i - 1]
    const right = segments[i]

    if (before.slope * slope < 0 && !straight[i - 1]) {
      // At a peak or valley, keep the tangent horizontal at the hour.
      // Intersect it with the steady line to get the outgoing handle.
      const offset =
        strength *
        Math.min(
          lineThickness / 3,
          (Math.abs(slope) * width) / 3,
          (Math.abs(before.slope) * before.width) / 3,
        )
      const join = { x, y: y + Math.sign(slope) * offset }
      const inReach = (strength * before.width) / 3
      const outReach = offset / Math.abs(slope)
      left[2] = { x: x - inReach, y: join.y }
      left[3] = right[0] = join
      right[1] = { x: x + outReach, y: join.y }

      // At a horizontal tangent, curvature scales with the opposite
      // control's height divided by the square of the handle length.
      const height = (left[1].y - join.y) * (outReach / inReach) ** 2
      const fraction = Math.max(
        0,
        Math.min(2 / 3, height / (right[3].y - join.y)),
      )
      right[2] = lerp(right[1], right[3], fraction)
      continue
    }

    if (!straight[i - 1]) continue
    const change = slope - before.slope
    const reach =
      strength *
      Math.min(
        before.width / 3,
        width / 3,
        (2 * lineThickness) / (3 * Math.abs(change)),
      )
    // Matching handles on the two original lines give a single turn.
    // Keep their midpoint within one third of a stroke of the hour.
    const incoming = { x: x - reach, y: y - before.slope * reach }
    const outgoing = { x: x + reach, y: y + slope * reach }
    const join = lerp(incoming, outgoing, 0.5)
    left[2] = incoming
    left[3] = right[0] = join
    right[1] = outgoing
  }
  return segments
}

export function lerp(a: TrendPoint, b: TrendPoint, t: number): TrendPoint {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}
