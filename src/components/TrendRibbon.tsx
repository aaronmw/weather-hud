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
}

interface FieldProps {
  id: string
  bounds: Bounds
  palette: string[]
  paint: { coldY: number; hotY: number }
  markers: Marker[]
  radius: number
  alpha?: boolean
}

// Approximate smoothstep with native gradient stops. Both ends are tangent
// to the constant colour inside the disc and the original trend outside.
const fade = Array.from({ length: 9 }, (_, i) => {
  const t = i / 8
  return { t, weight: 1 - t * t * (3 - 2 * t) }
})

function TemperatureField({
  id,
  bounds,
  palette,
  paint,
  markers,
  radius,
  alpha,
}: FieldProps) {
  function channel(hex: string) {
    if (!alpha) return hex.slice(0, 7)
    const byte = hex.slice(7) || 'ff'
    return '#' + byte.repeat(3)
  }

  return (
    <>
      <defs>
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
        {markers.map(({ index, color, reach }) => (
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
        fill={`url(#${id}-scale)`}
      />
      {markers.map(({ index, x, y, reach }) => (
        <circle
          key={index}
          cx={x}
          cy={y}
          r={reach}
          fill={`url(#${id}-blend-${index})`}
        />
      ))}
      {/* Give intersecting discs a solid face in the same stacking order as their hours. */}
      {markers.map(({ index, x, y, color }) => (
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
  bounds: Bounds
  height: number
  points: TemperaturePoint[]
  pixels: TrendPoint[]
  markerIndices: number[]
  radius: number
  silhouette: (fill: string) => ReactNode
}

export function TrendRibbon({
  id,
  colors,
  bounds,
  height,
  points,
  pixels,
  markerIndices,
  radius,
  silhouette,
}: RibbonProps) {
  const paint = temperaturePaint(points, height, colors)
  if (typeof paint === 'string')
    return <g opacity={colorAlpha(paint)}>{silhouette(paint.slice(0, 7))}</g>

  const palette = temperaturePalette(colors)
  const opacities = palette.map(colorAlpha)
  const varyingOpacity = !opacities.every((a) => a === opacities[0])
  const markers = markerIndices.map((index) => {
    const center = pixels[index]
    let feather = radius
    // Stop the local blend before another hour's centre or another disc's edge.
    for (const [i, point] of pixels.entries()) {
      if (i === index) continue
      const gap =
        Math.hypot(point.x - center.x, point.y - center.y) -
        radius -
        (markerIndices.includes(i) ? radius : 0)
      if (gap >= 0) feather = Math.min(feather, gap)
    }
    return {
      ...center,
      index,
      reach: radius + feather,
      color: temperatureColor(points[index].temperature, colors),
    }
  })
  const field = { bounds, palette, paint, markers, radius }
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
            <TemperatureField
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
          <TemperatureField
            {...field}
            id={`${id}-rgb`}
          />
        </g>
      </g>
    </>
  )
}
