import type { TrendMarker } from '@/lib/marker-fillets'
import type { ReactNode } from 'react'
import { colorAlpha, type HudColors } from '@/lib/hud-colors'
import {
  markerFace,
  mixColors,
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

type Connection = { from: Marker; to: Marker }

interface FieldProps {
  connections: Connection[]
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
  connections,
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
        {connections.map(({ from, to }) => {
          if (from.color === to.color) return null
          const distance = Math.hypot(to.x - from.x, to.y - from.y)
          const span = Math.max(distance, from.radius + to.radius)
          const start = from.radius / span
          const end = 1 - to.radius / span
          return (
            <linearGradient
              key={from.index}
              id={`${id}-connection-${from.index}`}
              gradientUnits="userSpaceOnUse"
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
            >
              {fade.map(({ t, weight }) => (
                <stop
                  key={t}
                  offset={start + t * (end - start)}
                  stopColor={channel(
                    mixColors(from.color, to.color, 1 - weight),
                  )}
                />
              ))}
            </linearGradient>
          )
        })}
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
      {connections.map(({ from, to }) => (
        <rect
          key={from.index}
          x={from.x}
          y={bounds.y}
          width={to.x - from.x}
          height={bounds.height}
          fill={
            from.color === to.color
              ? channel(from.color)
              : `url(#${id}-connection-${from.index})`
          }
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
    </>
  )
}

interface RibbonProps {
  id: string
  colors: HudColors
  colorLimit: number
  bounds: Bounds
  height: number
  points: TemperaturePoint[]
  pixels: TrendPoint[]
  markers: TrendMarker[]
  byTemperature: boolean
  connectMarkerColors?: boolean
  outlineWidth?: number
  silhouette: (fill: string) => ReactNode
}

export function TrendRibbon({
  id,
  colors,
  colorLimit,
  bounds,
  height,
  points,
  pixels,
  markers: discs,
  byTemperature,
  outlineWidth = 0,
  connectMarkerColors = false,
  silhouette,
}: RibbonProps) {
  const paint = outlineWidth
    ? colors['icon-background']
    : byTemperature
      ? temperaturePaint(points, height, colors, colorLimit)
      : colors.trend
  const radiusByIndex = new Map(
    discs.map(({ index, radius }) => [index, radius + outlineWidth]),
  )
  const markers = discs.map(({ index, radius: discRadius, kind }) => {
    const radius = discRadius + outlineWidth
    const center = pixels[index]
    const base = byTemperature
      ? temperatureColor(points[index].temperature, colors, colorLimit)
      : colors.trend
    const tint = colors[kind === 'pop' ? 'pop-background' : 'icon-background']
    const color = outlineWidth
      ? colors[
          kind === 'badged-condition' ? 'pop-background' : 'icon-background'
        ]
      : byTemperature && kind !== 'pop'
        ? base
        : markerFace(tint, base)
    const blend = outlineWidth
      ? kind === 'badged-condition'
      : byTemperature || kind === 'pop'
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
  const connections: Connection[] = []
  if (connectMarkerColors) {
    for (let i = 1; i < markers.length; i++) {
      const from = markers[i - 1]
      const to = markers[i]
      if (to.index === from.index + 1) connections.push({ from, to })
    }
  }
  const field = { bounds, palette, paint, markers, connections }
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
