import {
  cubicCommand,
  lerp,
  type MarkerClearance,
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
  branch: TrendSegment[],
  extent: number,
  markerRadius: number,
  halfStroke: number,
  radius: number,
  side: number,
) {
  const marker = branch[0][0]
  let prefix = `M ${marker.x} ${marker.y}`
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

export function markerClearance(
  radius: number,
  lineThickness: number,
  strokeWidth: number,
  rounding: number,
): MarkerClearance {
  const rim = radius + strokeWidth
  const halfLine = lineThickness / 2
  if (!rounding || !halfLine || radius <= halfLine) return { rim, join: 0 }

  // The fillet centre is R + r from the marker centre and h + r from
  // the centreline. Its horizontal position is the contact on the line.
  const fillet = markerFilletRadius(radius, rounding)
  const contactX = Math.sqrt(
    (radius - halfLine) * (radius + halfLine + 2 * fillet),
  )
  return { rim, join: Math.max(0, contactX - rim) }
}

export function markerFillets(
  spans: TrendSegment[][],
  markers: TrendMarker[],
  lineThickness: number,
  rounding: number,
  stepped = false,
) {
  const halfStroke = lineThickness / 2
  if (!spans.length || !rounding || !halfStroke) return ''
  const segments = spans.flat()
  // A step has several cubics per hour. Limit each fillet search to halfway
  // towards the next marker while keeping the complete centreline as its path.
  const offsets = [0]
  for (const span of spans)
    offsets.push(offsets[offsets.length - 1] + span.length)
  function segmentOffset(hour: number) {
    const i = Math.floor(hour)
    return offsets[i] + (hour - i) * (spans[i]?.length ?? 0)
  }
  const paths: string[] = []
  for (const [i, { index, radius: markerRadius }] of markers.entries()) {
    if (markerRadius <= halfStroke) continue
    const radius = markerFilletRadius(markerRadius, rounding)
    for (const direction of [-1, 1]) {
      const neighbor = markers[i + direction]?.index
      const start = offsets[index]
      const branch =
        direction === 1
          ? segments.slice(start)
          : segments
              .slice(0, start)
              .reverse()
              .map(([a, b, c, d]): TrendSegment => [d, c, b, a])
      const extent =
        neighbor === undefined
          ? branch.length
          : Math.abs(segmentOffset((neighbor + index) / 2) - start)
      if (!extent) continue
      // On a step, both sides of the marker must meet the same horizontal
      // leg. Searching past its elbow can fill the wedge down to the ramp.
      const joinExtent = stepped ? Math.min(1, extent) : extent
      for (const side of [-1, 1]) {
        paths.push(
          filletOnSide(
            branch,
            joinExtent,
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
