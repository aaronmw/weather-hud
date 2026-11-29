import { markerFilletRadius } from '@/lib/marker-fillets'
import type { TrendPoint } from '@/lib/temperature-trend'

export function PopBadgeShape({
  id,
  outlineHref,
  center,
  above,
  radius,
  badgeRadius,
  strokeWidth,
  rounding,
}: {
  id: string
  outlineHref: string
  center: TrendPoint
  above: boolean
  radius: number
  badgeRadius: number
  strokeWidth: number
  rounding: number
}) {
  const offset = radius * Math.SQRT1_2
  const cx = center.x + offset
  const cy = center.y + (above ? -offset : offset)
  const disc = { cx, cy, r: badgeRadius }
  if (!rounding || !strokeWidth) return <circle {...disc} />

  // Round the union of the badge and the actual stroked contour, including
  // the part that has already turned away from the marker towards the line.
  const blur = markerFilletRadius(badgeRadius, rounding) / 2
  const reach = badgeRadius + Math.ceil(4 * blur) + 2
  const bounds = {
    x: cx - reach,
    y: cy - reach,
    width: 2 * reach,
    height: 2 * reach,
  }
  const contrast = Math.max(1, blur * 2.5)
  const threshold = {
    type: 'linear' as const,
    slope: contrast,
    intercept: (1 - contrast) / 2,
  }
  return (
    <>
      <defs>
        <filter
          id={`${id}-round`}
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
          {...bounds}
        >
          <feGaussianBlur stdDeviation={blur} />
          <feComponentTransfer>
            <feFuncR {...threshold} />
            <feFuncG {...threshold} />
            <feFuncB {...threshold} />
          </feComponentTransfer>
          {/* Red is the union. Subtract the outline (green) and exposed disc
              (blue) so isolated edges contribute no rounding. */}
          <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  1 -1 -1 0 0" />
        </filter>
        <mask
          id={`${id}-join`}
          maskUnits="userSpaceOnUse"
          {...bounds}
        >
          <g filter={`url(#${id}-round)`}>
            <rect
              {...bounds}
              fill="black"
            />
            <circle
              {...disc}
              fill="#ff00ff"
            />
            <use
              href={outlineHref}
              color="yellow"
            />
          </g>
          <use
            href={outlineHref}
            color="black"
          />
          <circle
            {...disc}
            fill="white"
          />
        </mask>
      </defs>
      <rect
        {...bounds}
        mask={`url(#${id}-join)`}
      />
    </>
  )
}
