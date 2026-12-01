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

export function lerp(a: TrendPoint, b: TrendPoint, t: number): TrendPoint {
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t }
}

function straight(a: TrendPoint, b: TrendPoint): TrendSegment {
  return [a, lerp(a, b, 1 / 3), lerp(a, b, 2 / 3), b]
}

export interface MarkerClearance {
  rim: number
  join: number // Extra horizontal distance beyond the rim to the tangent point.
}

const noMarker: MarkerClearance = { rim: 0, join: 0 }

function steppedSpan(
  a: TrendPoint,
  b: TrendPoint,
  startMarker: MarkerClearance,
  endMarker: MarkerClearance,
  step: number,
  rounding: number,
): TrendSegment[] {
  if (a.y === b.y) return [straight(a, b)]

  const rimGap = b.x - a.x - startMarker.rim - endMarker.rim
  const joins = startMarker.join + endMarker.join
  // Give both joins their tangent points, sharing the free space when tight.
  const fit = joins > 0 ? Math.min(1, Math.max(0, rimGap) / joins) : 1
  const left = a.x + startMarker.rim + startMarker.join * fit
  const right = b.x - endMarker.rim - endMarker.join * fit
  const gap = Math.max(0, right - left)
  const smallerRim = Math.min(startMarker.rim, endMarker.rim)
  // A step squeezed between two discs reads as a notch. Use the direct
  // connector until the free run exceeds half the smaller marker's radius.
  if (smallerRim > 0 && gap <= smallerRim / 2) return [straight(a, b)]

  const middle = rimGap >= 0 ? (left + right) / 2 : (a.x + b.x) / 2
  const rampWidth = gap * (1 - step)
  const first = { x: middle - rampWidth / 2, y: a.y }
  const last = { x: middle + rampWidth / 2, y: b.y }
  const rise = b.y - a.y
  const rampLength = Math.hypot(rampWidth, rise)

  // Round the elbows within the space left beyond both marker joins.
  const trim = Math.min((gap * step) / 2, rampLength / 2) * rounding
  const ramp = { x: rampWidth / rampLength, y: rise / rampLength }
  const horizontal = { x: 1, y: 0 }
  // Cubic approximation of a circular arc, tangent to both straight legs.
  const angle = Math.atan2(Math.abs(rise), rampWidth)
  const handle = (trim * (4 / 3) * Math.tan(angle / 4)) / Math.tan(angle / 2)
  function elbow(
    vertex: TrendPoint,
    incoming: TrendPoint,
    outgoing: TrendPoint,
  ): TrendSegment {
    const along = (direction: TrendPoint, distance: number) => ({
      x: vertex.x + direction.x * distance,
      y: vertex.y + direction.y * distance,
    })
    return [
      along(incoming, -trim),
      along(incoming, handle - trim),
      along(outgoing, trim - handle),
      along(outgoing, trim),
    ]
  }

  const enter = elbow(first, horizontal, ramp)
  const exit = elbow(last, ramp, horizontal)
  const segments = [
    straight(a, enter[0]),
    enter,
    straight(enter[3], exit[0]),
    exit,
    straight(exit[3], b),
  ].filter(
    ([start, , , end]) => Math.hypot(end.x - start.x, end.y - start.y) > 1e-7,
  )
  if (gap >= smallerRim) return segments

  // Between half a radius and a full radius, ease the control points from
  // the centre-to-centre diagonal to the selected step. This preserves the
  // tangent at each rounded elbow as the available room changes.
  const t = (2 * gap) / smallerRim - 1
  const weight = t * t * (3 - 2 * t)
  function blend(point: TrendPoint): TrendPoint {
    const fraction = (point.x - a.x) / (b.x - a.x)
    const diagonalY = a.y + fraction * rise
    return { x: point.x, y: diagonalY + weight * (point.y - diagonalY) }
  }
  return segments.map(([p0, p1, p2, p3]) => [
    blend(p0),
    blend(p1),
    blend(p2),
    blend(p3),
  ])
}

export function temperatureSpans(
  points: TrendPoint[],
  clearances: ReadonlyMap<number, MarkerClearance>,
  smoothing: number,
  stepAmount: number,
  cornerRounding: number,
): TrendSegment[][] {
  function continuesThrough(i: number) {
    const before = points[i - 1]
    const after = points[i + 1]
    if (!before || !after || clearances.has(i)) return false
    const y = points[i].y
    return (y - before.y) * (after.y - y) > 0
  }

  const curves = temperatureSegments(points, stepAmount ? 100 : smoothing)
  return curves.map((curve, i) => {
    // Share a tangent across an unmarked hour in a steady climb or fall.
    // Flattening either side would introduce a pause in the middle of the run.
    if (!stepAmount || continuesThrough(i) || continuesThrough(i + 1))
      return [curve]
    return steppedSpan(
      curve[0],
      curve[3],
      clearances.get(i) ?? noMarker,
      clearances.get(i + 1) ?? noMarker,
      stepAmount / 100,
      cornerRounding / 100,
    )
  })
}
