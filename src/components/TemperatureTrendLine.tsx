import { useEffect, useId, useRef, useState } from 'react'
import type { HudAppearance } from '@/lib/hud-appearance'
import type { HudColors } from '@/lib/hud-colors'
import { markerFillets } from '@/lib/marker-fillets'
import {
  cubicCommand,
  temperatureSegments,
  type TemperaturePoint,
} from '@/lib/temperature-trend'
import { trendLayers } from '@/lib/trend-paint'
import { TrendRibbon } from './TrendRibbon'
import styles from './TemperatureCurveChart.module.css'

interface TrendLineProps {
  colors: HudColors
  colorMode: HudAppearance['trendColorMode']
  strokeWidth: number
  points: TemperaturePoint[]
  markerIndices: number[]
  markerRadius: number
  smoothing: number
  lineThickness: number
  markerJoinRounding: number
}

export function TemperatureTrendLine({
  colors,
  colorMode,
  strokeWidth,
  points,
  markerIndices,
  markerRadius,
  smoothing,
  lineThickness,
  markerJoinRounding,
}: TrendLineProps) {
  const id = useId()
  const svg = useRef<SVGSVGElement>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  )
  useEffect(() => {
    const plot = svg.current?.parentElement
    if (!plot) return
    // Use layout pixels, before the burn-in transform scales the whole HUD.
    const observer = new ResizeObserver(([{ contentRect }]) => {
      const { width, height } = contentRect
      setSize(width > 0 && height > 0 ? { width, height } : null)
    })
    observer.observe(plot)
    return () => observer.disconnect()
  }, [])

  const { width, height } = size ?? { width: 100, height: 100 }
  const pixels = points.map(({ x, y }) => ({
    x: (x * width) / 100,
    y: (y * height) / 100,
  }))
  const segments = temperatureSegments(pixels, smoothing)
  const start = pixels[0]
  const line = start
    ? `M ${start.x} ${start.y} ${segments.length ? segments.map(cubicCommand).join(' ') : 'h 0'}`
    : ''
  const byTemperature = colorMode === 'temperature'
  const markerColor = colors['icon-background']
  const layers = trendLayers(colors, byTemperature)
  const markers =
    size && (byTemperature || layers.markerOpacity > 0) ? markerIndices : []
  const joins = markerFillets(
    segments,
    markers,
    markerRadius,
    lineThickness,
    markerJoinRounding,
  )
  const hasOutline = strokeWidth > 0 && layers.markerOpacity > 0
  const cutOutOutline = hasOutline && layers.cutOutOutline
  const margin = Math.max(markerRadius, lineThickness / 2) + strokeWidth + 2
  const minY = Math.min(0, ...pixels.map((p) => p.y)) - margin
  const bounds = {
    x: -margin,
    y: minY,
    width: Math.max(width, ...pixels.map((p) => p.x)) + 2 * margin,
    height: Math.max(height, ...pixels.map((p) => p.y)) + margin - minY,
  }
  const ribbon = (fill: string, filletOpacity = 1) => (
    <>
      <use
        href={`#${id}-joins`}
        fill={fill}
        opacity={filletOpacity}
      />
      <use
        href={`#${id}-curve`}
        stroke={fill}
        strokeWidth={lineThickness}
      />
    </>
  )
  const silhouette = (fill: string) => (
    <>
      {ribbon(fill)}
      <use
        href={`#${id}-markers`}
        fill={fill}
      />
    </>
  )
  return (
    <svg
      ref={svg}
      className={styles.line}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
    >
      <defs>
        <path
          id={`${id}-curve`}
          d={line}
          fill="none"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect={size ? undefined : 'non-scaling-stroke'}
        />
        <path
          id={`${id}-joins`}
          d={joins}
        />
        <g id={`${id}-markers`}>
          {markers.map((i) => (
            <circle
              key={i}
              cx={pixels[i].x}
              cy={pixels[i].y}
              r={markerRadius}
            />
          ))}
        </g>
        {cutOutOutline && (
          <mask
            id={`${id}-outside`}
            maskUnits="userSpaceOnUse"
            {...bounds}
          >
            <rect
              {...bounds}
              fill="white"
            />
            {silhouette('black')}
          </mask>
        )}
      </defs>
      <g opacity={layers.opacity}>
        {hasOutline && (
          <g
            fill={markerColor.slice(0, 7)}
            stroke={markerColor.slice(0, 7)}
            opacity={layers.markerOpacity}
            mask={cutOutOutline ? `url(#${id}-outside)` : undefined}
            strokeWidth={strokeWidth * 2}
            strokeLinejoin="round"
          >
            <use
              href={`#${id}-curve`}
              strokeWidth={lineThickness + 2 * strokeWidth}
            />
            <use href={`#${id}-joins`} />
            <use href={`#${id}-markers`} />
          </g>
        )}
        {byTemperature ? (
          <TrendRibbon
            id={id}
            colors={colors}
            height={height}
            bounds={bounds}
            points={points}
            pixels={pixels}
            markerIndices={markers}
            radius={markerRadius}
            silhouette={silhouette}
          />
        ) : (
          <>
            <g opacity={layers.lineOpacity}>
              {ribbon(colors.trend.slice(0, 7), layers.filletOpacity)}
            </g>
            <use
              href={`#${id}-markers`}
              fill={markerColor.slice(0, 7)}
              opacity={layers.markerOpacity}
            />
          </>
        )}
      </g>
    </svg>
  )
}
