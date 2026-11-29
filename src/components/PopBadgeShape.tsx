import { markerFilletRadius } from '@/lib/marker-fillets'

type Point = { x: number; y: number }

// Work along the ray from the condition centre to the badge centre. The
// fillet centre is where the two boundaries offset by its radius intersect.
function joinPath(
  ring: number,
  badge: number,
  distance: number,
  rounding: number,
  inner: boolean,
  strokeWidth: number,
) {
  if (distance <= Math.abs(ring - badge) || distance >= ring + badge) return ''
  const desired = markerFilletRadius(badge, rounding)
  const fillet = inner
    ? Math.min(desired, (distance + ring - badge) / 2)
    : desired
  if (fillet <= 0) return ''

  function crossing(a: number, b: number): Point {
    const x = (a * a - b * b + distance * distance) / (2 * distance)
    return { x, y: Math.sqrt(Math.max(0, a * a - x * x)) }
  }
  const origin = { x: 0, y: 0 }
  const offsetRing = inner ? ring - fillet : ring + fillet
  const center = crossing(offsetRing, badge + fillet)
  const ringTouch = {
    x: (center.x * ring) / offsetRing,
    y: (center.y * ring) / offsetRing,
  }
  const badgeTouch = {
    x: distance + ((center.x - distance) * badge) / (badge + fillet),
    y: (center.y * badge) / (badge + fillet),
  }
  function arc(from: Point, to: Point, about: Point, radius: number) {
    const cross =
      (from.x - about.x) * (to.y - about.y) -
      (from.y - about.y) * (to.x - about.x)
    return `A ${radius} ${radius} 0 0 ${cross > 0 ? 1 : 0} ${to.x} ${to.y}`
  }
  // Close inside the badge and the stroke so rasterization cannot expose
  // a hairline along a shared antialiased edge.
  const inset = Math.min(strokeWidth / 2, badge / 4)
  const middle = inner ? ring + inset : ring - inset
  const anchor = crossing(middle, badge)
  const middleTouch = {
    x: (ringTouch.x * middle) / ring,
    y: (ringTouch.y * middle) / ring,
  }
  return [
    `M ${ringTouch.x} ${ringTouch.y}`,
    arc(ringTouch, badgeTouch, center, fillet),
    `L ${distance} 0 L ${anchor.x} ${anchor.y}`,
    arc(anchor, middleTouch, origin, middle),
    'Z',
  ].join(' ')
}

export function PopBadgeShape({
  radius,
  badgeRadius,
  strokeWidth,
  rounding,
}: {
  radius: number
  badgeRadius: number
  strokeWidth: number
  rounding: number
}) {
  const joins =
    strokeWidth && rounding
      ? [
          joinPath(radius, badgeRadius, radius, rounding, true, strokeWidth),
          joinPath(
            radius + strokeWidth,
            badgeRadius,
            radius,
            rounding,
            false,
            strokeWidth,
          ),
        ].join(' ')
      : ''
  return (
    <g transform="rotate(45)">
      <circle
        cx={radius}
        cy={0}
        r={badgeRadius}
      />
      {joins && (
        <>
          <path d={joins} />
          <path
            d={joins}
            transform="scale(1 -1)"
          />
        </>
      )}
    </g>
  )
}
