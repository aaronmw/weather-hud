import type { TrendMarker } from '@/lib/marker-fillets'
import type { ReactNode } from 'react'
import { colorAlpha, type HudColors } from '@/lib/hud-colors'
import {
  temperatureColor,
  temperaturePaint,
  temperaturePalette,
} from '@/lib/trend-paint'
import type { TemperaturePoint, TrendPoint } from '@/lib/temperature-trend'

interface Bounds {
  x: number
  y: number
  width: number
  height: number
}
interface Marker extends TrendPoint {
  index: number
  color: string
  reach: number
  radius: number
}

type BadgePaint = { href: string; color: string }

interface FieldProps {
  badgePaint?: BadgePaint
  id: string
  bounds: Bounds
  palette: string[]
  paint: string | { coldY: number; hotY: number }
  markers: Marker[]
  alpha?: boolean
}

// Approximate smoothstep with native gradient stops. Both ends are tangent
// to the constant colour inside the disc and the original trend outside.
const fade = Array.from({ length: 9 }, (_, i) => {
  const t = i / 8
  return { t, weight: 1 - t * t * (3 - 2 * t) }
})

function RibbonField({
  id,
  bounds,
  palette,
  paint,
  markers,
  badgePaint,
  alpha,
}: FieldProps) {
  const blends = markers.filter(({ reach, radius }) => reach > radius)
  function channel(hex: string) {
    if (!alpha) return hex.slice(0, 7)
    const byte = hex.slice(7) || 'ff'
    return '#' + byte.repeat(3)
  }

  return (
    <>
      <defs>
        {typeof paint !== 'string' && (
          <linearGradient
            id={`${id}-scale`}
            gradientUnits="userSpaceOnUse"
            x1={0}
            x2={0}
            y1={paint.coldY}
            y2={paint.hotY}
          >
            {palette.map((color, i) => (
              <stop
                key={i}
                offset={i / 2}
                stopColor={channel(color)}
              />
            ))}
          </linearGradient>
        )}
        {blends.map(({ index, color, reach, radius }) => (
          <radialGradient
            key={index}
            id={`${id}-blend-${index}`}
          >
            {fade.map(({ t, weight }) => (
              <stop
                key={t}
                offset={(radius + t * (reach - radius)) / reach}
                stopColor={channel(color)}
                stopOpacity={weight}
              />
            ))}
          </radialGradient>
        ))}
      </defs>
      <rect
        {...bounds}
        fill={typeof paint === 'string' ? channel(paint) : `url(#${id}-scale)`}
      />
      {blends.map(({ index, x, y, reach }) => (
        <circle
          key={index}
          cx={x}
          cy={y}
          r={reach}
          fill={`url(#${id}-blend-${index})`}
        />
      ))}
      {/* Give intersecting discs a solid face in the same stacking order as their hours. */}
      {markers.map(({ index, x, y, color, radius }) => (
        <circle
          key={index}
          cx={x}
          cy={y}
          r={radius}
          fill={channel(color)}
        />
      ))}
      {badgePaint && (
        <use
          href={badgePaint.href}
          fill={channel(badgePaint.color)}
        />
      )}
    </>
  )
}

interface RibbonProps {
  id: string
  colors: HudColors
  bounds: Bounds
  height: number
  points: TemperaturePoint[]
  pixels: TrendPoint[]
  markers: TrendMarker[]
  byTemperature: boolean
  badgePaint?: BadgePaint
  outlineWidth?: number
  silhouette: (fill: string) => ReactNode
}

export function TrendRibbon({
  id,
  colors,
  bounds,
  height,
  points,
  pixels,
  markers: discs,
  byTemperature,
  outlineWidth = 0,
  badgePaint,
  silhouette,
}: RibbonProps) {
  const paint = outlineWidth
    ? colors['icon-background']
    : byTemperature
      ? temperaturePaint(points, height, colors)
      : colors.trend
  const radiusByIndex = new Map(
    discs.map(({ index, radius }) => [index, radius + outlineWidth]),
  )
  const markers = discs.map(({ index, radius: discRadius, kind }) => {
    const radius = discRadius + outlineWidth
    const center = pixels[index]
    const color = outlineWidth
      ? colors[
          kind === 'badged-condition' ? 'pop-background' : 'icon-background'
        ]
      : kind === 'pop'
        ? colors['pop-background']
        : byTemperature
          ? temperatureColor(points[index].temperature, colors)
          : colors['icon-background']
    const blend = outlineWidth
      ? kind === 'badged-condition'
      : kind === 'pop' || byTemperature
    let feather = blend ? radius : 0
    // Limit the blend by the actual size of each neighbouring disc.
    for (const [i, point] of pixels.entries()) {
      if (i === index) continue
      const gap =
        Math.hypot(point.x - center.x, point.y - center.y) -
        radius -
        (radiusByIndex.get(i) ?? 0)
      if (gap >= 0) feather = Math.min(feather, gap)
    }
    return { ...center, index, radius, reach: radius + feather, color }
  })
  if (typeof paint === 'string' && markers.every((m) => m.color === paint))
    return <g opacity={colorAlpha(paint)}>{silhouette(paint.slice(0, 7))}</g>

  const palette =
    typeof paint === 'string' ? [paint] : temperaturePalette(colors)
  const opacities = [...palette, ...markers.map((m) => m.color)].map(colorAlpha)
  const varyingOpacity = !opacities.every((a) => a === opacities[0])
  const field = { bounds, palette, paint, markers, badgePaint }
  return (
    <>
      <defs>
        <mask
          id={`${id}-silhouette`}
          maskUnits="userSpaceOnUse"
          {...bounds}
        >
          {silhouette('white')}
        </mask>
        {varyingOpacity && (
          <mask
            id={`${id}-alpha`}
            maskUnits="userSpaceOnUse"
            colorInterpolation="sRGB"
            {...bounds}
          >
            <RibbonField
              {...field}
              id={`${id}-opacity`}
              alpha
            />
          </mask>
        )}
      </defs>
      <g
        mask={`url(#${id}-silhouette)`}
        opacity={varyingOpacity ? 1 : opacities[0]}
      >
        <g mask={varyingOpacity ? `url(#${id}-alpha)` : undefined}>
          <RibbonField
            {...field}
            id={`${id}-rgb`}
          />
        </g>
      </g>
    </>
  )
}
