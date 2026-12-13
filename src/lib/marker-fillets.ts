import {
  cubicCommand,
  lerp,
  type TrendPoint,
  type TrendSegment,
} from './temperature-trend'

// Split at the contact so the inside of the patch follows the exact trend.
function contact(
  segment: TrendSegment,
  t: number,
  side: number,
  halfStroke: number,
) {
  const [a, b, c, d] = segment
  const ab = lerp(a, b, t)
  const bc = lerp(b, c, t)
  const abc = lerp(ab, bc, t)
  const bcd = lerp(bc, lerp(c, d, t), t)
  const point = lerp(abc, bcd, t)
  const dx = bcd.x - abc.x
  const dy = bcd.y - abc.y
  const length = Math.hypot(dx, dy)
  const normal = { x: (-side * dy) / length, y: (side * dx) / length }
  const edge = {
    x: point.x + halfStroke * normal.x,
    y: point.y + halfStroke * normal.y,
  }
  const prefix: TrendSegment = [a, ab, abc, point]
  return { normal, edge, prefix }
}

function filletOnSide(
  marker: TrendPoint,
  branch: TrendSegment[],
  extent: number,
  markerRadius: number,
  halfStroke: number,
  radius: number,
  side: number,
) {
  const start = branch[0][0]
  let prefix = `M ${start.x} ${start.y}`
  let bestRadius = 0
  let path = ''

  function patch(hit: ReturnType<typeof contact>, r: number) {
    const { edge, normal } = hit
    const center = { x: edge.x + r * normal.x, y: edge.y + r * normal.y }
    const touch = lerp(marker, center, markerRadius / (markerRadius + r))
    return `${prefix} ${cubicCommand(hit.prefix)} L ${edge.x} ${edge.y} A ${r} ${r} 0 0 ${side < 0 ? 1 : 0} ${touch.x} ${touch.y} Z`
  }

  for (let i = 0; i < extent; i++) {
    const segment = branch[i]
    const end = Math.min(1, extent - i)
    // The fillet center lies one radius along the stroke normal and exactly
    // markerRadius + radius from the marker. Squaring cancels the r² terms.
    function geometry(t: number) {
      const hit = contact(segment, t, side, halfStroke)
      const x = hit.edge.x - marker.x
      const y = hit.edge.y - marker.y
      const numerator = x * x + y * y - markerRadius * markerRadius
      const denominator =
        2 * (markerRadius - x * hit.normal.x - y * hit.normal.y)
      return {
        hit,
        gap: numerator - radius * denominator,
        fittingRadius: numerator / denominator,
        denominator,
      }
    }

    let previousGap = geometry(0).gap
    const samples = 12
    for (let j = 1; j <= samples; j++) {
      const t = (j * end) / samples
      const sample = geometry(t)
      if (previousGap <= 0 && sample.gap >= 0) {
        let low = ((j - 1) * end) / samples
        let high = t
        for (let k = 0; k < 22; k++) {
          const mid = (low + high) / 2
          if (geometry(mid).gap < 0) low = mid
          else high = mid
        }
        return patch(geometry((low + high) / 2).hit, radius)
      }
      // A short span or a sharp turn can leave room for only a smaller arc.
      if (
        sample.denominator > 0 &&
        sample.fittingRadius > bestRadius &&
        sample.fittingRadius <= radius
      ) {
        bestRadius = sample.fittingRadius
        path = patch(sample.hit, bestRadius)
      }
      previousGap = sample.gap
    }
    prefix += ` ${cubicCommand(segment)}`
  }
  return path
}

export interface TrendMarker {
  index: number
  radius: number
  kind: 'condition' | 'badged-condition' | 'pop'
  badgeAbove?: boolean
}

// At 100%, the construction circle is two-thirds the radius of the marker.
export function markerFilletRadius(markerRadius: number, rounding: number) {
  return (markerRadius * rounding) / 150
}

export function markerReach(
  radius: number,
  lineThickness: number,
  strokeWidth: number,
  rounding: number,
): number {
  const rim = radius + strokeWidth
  const halfLine = lineThickness / 2
  if (!rounding || !halfLine || radius <= halfLine) return rim

  // The fillet centre is R + r from the marker centre and h + r from
  // the centreline. Its horizontal position is the contact on the line.
  const fillet = markerFilletRadius(radius, rounding)
  const contactX = Math.sqrt(
    (radius - halfLine) * (radius + halfLine + 2 * fillet),
  )
  return Math.max(rim, contactX)
}

export function markerFillets(
  segments: TrendSegment[],
  points: TrendPoint[],
  markers: TrendMarker[],
  lineThickness: number,
  rounding: number,
) {
  const halfStroke = lineThickness / 2
  if (!segments.length || !rounding || !halfStroke) return ''
  const paths: string[] = []
  for (const [i, { index, radius: markerRadius }] of markers.entries()) {
    if (markerRadius <= halfStroke) continue
    const radius = markerFilletRadius(markerRadius, rounding)
    for (const direction of [-1, 1]) {
      const neighbor = markers[i + direction]?.index
      const branch =
        direction === 1
          ? segments.slice(index)
          : segments
              .slice(0, index)
              .reverse()
              .map(([a, b, c, d]): TrendSegment => [d, c, b, a])
      const extent =
        neighbor === undefined ? branch.length : Math.abs(neighbor - index) / 2
      if (!extent) continue
      for (const side of [-1, 1]) {
        paths.push(
          filletOnSide(
            points[index],
            branch,
            extent,
            markerRadius,
            halfStroke,
            radius,
            side,
          ),
        )
      }
    }
  }
  return paths.join(' ')
}
