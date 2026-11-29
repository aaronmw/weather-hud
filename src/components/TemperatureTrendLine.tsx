import { useEffect, useId, useRef, useState } from 'react'
import type { HudAppearance } from '@/lib/hud-appearance'
import { colorAlpha, type HudColors } from '@/lib/hud-colors'
import { markerFillets, type TrendMarker } from '@/lib/marker-fillets'
import {
  cubicCommand,
  temperatureSegments,
  type TemperaturePoint,
} from '@/lib/temperature-trend'
import { trendLayers } from '@/lib/trend-paint'
import { Icon, type IconString } from './Icon'
import { PopBadgeShape } from './PopBadgeShape'
import { TrendRibbon } from './TrendRibbon'
import styles from './TemperatureCurveChart.module.css'

interface TrendLineProps {
  colors: HudColors
  colorMode: HudAppearance['trendColorMode']
  strokeWidth: number
  badgeRadius: number
  points: TemperaturePoint[]
  conditionIcons: IconString[]
  markers: TrendMarker[]
  smoothing: number
  lineThickness: number
  markerJoinRounding: number
}

export function TemperatureTrendLine({
  colors,
  colorMode,
  strokeWidth,
  points,
  badgeRadius,
  markers: requestedMarkers,
  conditionIcons,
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
  const layers = trendLayers(
    colors,
    byTemperature,
    size ? requestedMarkers : [],
    strokeWidth,
  )
  const { markers, tintedOutline, hasOutline, cutOutOutline } = layers
  const badges = size
    ? requestedMarkers.filter((m) => m.kind === 'badged-condition')
    : []
  const badgePaint = {
    href: `#${id}-badges`,
    color: colors['pop-background'],
  }
  const joins = markerFillets(
    segments,
    markers,
    lineThickness,
    markerJoinRounding,
  )
  const margin =
    Math.max(lineThickness / 2, ...markers.map(({ radius }) => radius)) +
    strokeWidth +
    (badges.length ? badgeRadius : 0) +
    2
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
  const outline = (paint: string) => (
    <g
      fill={paint}
      stroke={paint}
      strokeWidth={strokeWidth * 2}
      strokeLinejoin="round"
      mask={cutOutOutline ? `url(#${id}-outside)` : undefined}
    >
      <use
        href={`#${id}-curve`}
        strokeWidth={lineThickness + 2 * strokeWidth}
      />
      <use href={`#${id}-joins`} />
      <use href={`#${id}-markers`} />
    </g>
  )
  const ribbonProps = {
    colors,
    height,
    bounds,
    points,
    pixels,
    markers,
    byTemperature,
  }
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
          {markers.map(({ index: i, radius }) => (
            <circle
              key={i}
              cx={pixels[i].x}
              cy={pixels[i].y}
              r={radius}
            />
          ))}
        </g>
        {badges.length > 0 && strokeWidth > 0 && (
          <g id={`${id}-badge-outline`}>{outline('currentColor')}</g>
        )}
        <g id={`${id}-badges`}>
          {badges.map(({ index, radius, badgeAbove }) => (
            <PopBadgeShape
              key={index}
              id={`${id}-badge-${index}`}
              outlineHref={`#${id}-badge-outline`}
              center={pixels[index]}
              above={Boolean(badgeAbove)}
              radius={radius}
              badgeRadius={badgeRadius}
              strokeWidth={strokeWidth}
              rounding={markerJoinRounding / 2}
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
        {hasOutline && !tintedOutline && (
          <g opacity={layers.markerOpacity}>
            {outline(markerColor.slice(0, 7))}
          </g>
        )}
        {layers.useColorField ? (
          <TrendRibbon
            {...ribbonProps}
            id={id}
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
      {/* SVG paint order puts the complete badge over the condition glyph. */}
      {size &&
        requestedMarkers
          .filter(({ kind }) => kind !== 'pop')
          .map(({ index, radius }) => (
            <foreignObject
              key={index}
              x={pixels[index].x - radius}
              y={pixels[index].y - radius}
              width={radius * 2}
              height={radius * 2}
              opacity={colorAlpha(colors['icon-foreground'])}
            >
              <Icon
                name={conditionIcons[index]}
                className={styles.markerGlyph}
              />
            </foreignObject>
          ))}
      {tintedOutline ? (
        <TrendRibbon
          {...ribbonProps}
          id={`${id}-stroke`}
          outlineWidth={strokeWidth}
          badgePaint={badgePaint}
          silhouette={(paint) => (
            <>
              {outline(paint)}
              <use
                href={badgePaint.href}
                fill={paint}
              />
            </>
          )}
        />
      ) : (
        badges.length > 0 && (
          <use
            href={badgePaint.href}
            fill={badgePaint.color}
          />
        )
      )}
    </svg>
  )
}
