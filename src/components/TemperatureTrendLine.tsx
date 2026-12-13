import { type CSSProperties, useEffect, useId, useRef, useState } from 'react'
import type { HudAppearance } from '@/lib/hud-appearance'
import { colorAlpha, type HudColors } from '@/lib/hud-colors'
import {
  markerReach,
  markerFillets,
  type TrendMarker,
} from '@/lib/marker-fillets'
import {
  cubicCommand,
  temperatureSegments,
  type TemperaturePoint,
  type TrendSegment,
} from '@/lib/temperature-trend'
import {
  markerFace,
  temperatureColor,
  temperaturePalette,
} from '@/lib/trend-paint'
import { Icon, type IconString } from './Icon'
import { PopBadgeShape } from './PopBadgeShape'
import { TrendRibbon } from './TrendRibbon'
import styles from './TemperatureCurveChart.module.css'

interface TrendLineProps {
  colors: HudColors
  colorMode: HudAppearance['trendColorMode']
  colorLimit: number
  projectionFadeDistance: number
  projectionEndOpacity: number
  connectMarkerColors: boolean
  strokeWidth: number
  badgeRadius: number
  points: TemperaturePoint[]
  conditionIcons: IconString[]
  markers: TrendMarker[]
  smoothing: number
  showBezierHandles: boolean
  lineThickness: number
  markerJoinRounding: number
}

export function TemperatureTrendLine({
  colors,
  colorMode,
  colorLimit,
  projectionFadeDistance,
  projectionEndOpacity,
  connectMarkerColors,
  strokeWidth,
  points,
  badgeRadius,
  markers: requestedMarkers,
  conditionIcons,
  smoothing,
  showBezierHandles,
  lineThickness,
  markerJoinRounding,
}: TrendLineProps) {
  const id = useId()
  const plotRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  )
  useEffect(() => {
    const plot = plotRef.current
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
  const markers = size ? requestedMarkers : []
  const segments = temperatureSegments(pixels, smoothing, lineThickness)
  const start = pixels[0]
  const line = start
    ? `M ${start.x} ${start.y} ${segments.length ? segments.map(cubicCommand).join(' ') : 'h 0'}`
    : ''
  const byTemperature = colorMode === 'temperature'
  const markerColor = colors['icon-background']
  const badges = markers
    .filter((m) => m.kind === 'badged-condition')
    .map((marker) => ({
      ...marker,
      href: `#${id}-badge-face-${marker.index}`,
      color: markerFace(
        colors['pop-background'],
        byTemperature
          ? temperatureColor(points[marker.index].temperature, colors, colorLimit)
          : colors.trend,
      ),
    }))
  const translucentBadges = badges.filter(({ color }) => colorAlpha(color) < 1)
  // Later badges own their overlap, including when their sampled line is translucent.
  function belowBadgesAfter(index: number) {
    const first = translucentBadges.find((badge) => badge.index > index)
    return first ? `url(#${id}-under-badge-${first.index})` : undefined
  }
  const tintedOutline = strokeWidth > 0 && badges.length > 0
  const cutOutOutline =
    strokeWidth > 0 &&
    (tintedOutline ||
      (byTemperature ? temperaturePalette(colors) : [colors.trend]).some(
        (c) => colorAlpha(c) < 1,
      ))
  const joins = markerFillets(
    segments,
    pixels,
    markers,
    lineThickness,
    markerJoinRounding,
  )
  const margin =
    Math.max(lineThickness / 2, ...markers.map(({ radius }) => radius)) +
    strokeWidth +
    (badges.length ? badgeRadius : 0) +
    2
  // The spline can turn beyond its hourly values. Include its Bézier controls
  // so the paint and outline masks cover those turns too.
  const curveYs = [
    ...pixels.map(({ y }) => y),
    ...segments.flatMap(([, b, c]) => [b.y, c.y]),
  ]
  const minY = Math.min(0, ...curveYs) - margin
  const bounds = {
    x: -margin,
    y: minY,
    width: Math.max(width, ...pixels.map((p) => p.x)) + 2 * margin,
    height: Math.max(height, ...curveYs) + margin - minY,
  }
  const silhouette = (fill: string) => (
    <>
      <use
        href={`#${id}-joins`}
        fill={fill}
      />
      <use
        href={`#${id}-curve`}
        stroke={fill}
        strokeWidth={lineThickness}
      />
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
    colorLimit,
    height,
    bounds,
    points,
    pixels,
    markers,
    byTemperature,
  }
  const graphic = (
    <svg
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
        {badges.map(({ index, radius, badgeAbove, href }) => (
          <g
            key={index}
            id={href.slice(1)}
          >
            <PopBadgeShape
              id={`${id}-badge-${index}`}
              outlineHref={`#${id}-badge-outline`}
              center={pixels[index]}
              above={Boolean(badgeAbove)}
              radius={radius}
              badgeRadius={badgeRadius}
              strokeWidth={strokeWidth}
              rounding={markerJoinRounding / 2}
            />
          </g>
        ))}
        {translucentBadges.map(({ index }, i) => (
          <mask
            key={index}
            id={`${id}-under-badge-${index}`}
            maskUnits="userSpaceOnUse"
            {...bounds}
          >
            <rect
              {...bounds}
              fill="white"
            />
            {translucentBadges.slice(i).map(({ href }) => (
              <use
                key={href}
                href={href}
                fill="black"
              />
            ))}
          </mask>
        ))}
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
      <g mask={belowBadgesAfter(-1)}>
        {strokeWidth > 0 && !tintedOutline && (
          <g opacity={colorAlpha(markerColor)}>
            {outline(markerColor.slice(0, 7))}
          </g>
        )}
        <TrendRibbon
          {...ribbonProps}
          connectMarkerColors={connectMarkerColors}
          id={id}
          silhouette={silhouette}
        />
        {/* SVG paint order puts the complete badge over the condition glyph. */}
        {markers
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
        {tintedOutline && (
          <TrendRibbon
            {...ribbonProps}
            id={`${id}-stroke`}
            outlineWidth={strokeWidth}
            silhouette={outline}
          />
        )}
      </g>
      {badges.map(({ href, color, index }) => (
        <use
          key={href}
          href={href}
          fill={color.slice(0, 7)}
          mask={belowBadgesAfter(index)}
          opacity={colorAlpha(color)}
        />
      ))}
    </svg>
  )

  const lastVisible = pixels.at(-2)
  let fadeStyle: CSSProperties | undefined
  if (
    size &&
    lastVisible &&
    projectionFadeDistance > 0 &&
    projectionEndOpacity < 100
  ) {
    // Only the exposed line participates, past any visible disc, join or badge.
    const projectionStart = Math.max(
      lastVisible.x,
      ...markers.map(({ index, kind, radius }) => {
        const reach = markerReach(
          radius,
          lineThickness,
          strokeWidth,
          markerJoinRounding,
        )
        const badgeRight =
          kind === 'badged-condition' ? radius * Math.SQRT1_2 + badgeRadius : 0
        return pixels[index].x + Math.max(reach, badgeRight)
      }),
    )
    fadeStyle = {
      '--projection-start': `${projectionStart}px`,
      '--fade-distance': projectionFadeDistance / 100,
      '--end-opacity': projectionEndOpacity / 100,
    } as CSSProperties
  }
  const trend = (
    <div
      className={styles.trendLayer}
      data-projection-fade={fadeStyle ? true : undefined}
      style={fadeStyle}
      aria-hidden
    >
      <div
        ref={plotRef}
        className={styles.plot}
      >
        {graphic}
      </div>
    </div>
  )

  const showGuides =
    process.env.HUD_DEV_PANEL_AVAILABLE === '1' &&
    showBezierHandles &&
    size &&
    segments.length > 0

  // Keep the guides above the marker glyphs and outside the projection mask.
  return (
    <>
      {trend}
      {showGuides && (
        <div
          className={styles.plot}
          style={{ zIndex: 2 }}
          aria-hidden
        >
          <svg
            className={styles.line}
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
          >
            <BezierGuides segments={segments} />
          </svg>
        </div>
      )}
    </>
  )
}

function BezierGuides({ segments }: { segments: TrendSegment[] }) {
  const anchors = [segments[0][0], ...segments.map((segment) => segment[3])]
  const handles = segments.flatMap(([, a, b]) => [a, b])
  const arms = segments
    .map(
      ([start, a, b, end]) =>
        `M ${start.x} ${start.y} L ${a.x} ${a.y} M ${end.x} ${end.y} L ${b.x} ${b.y}`,
    )
    .join(' ')

  return (
    <g
      color="#ff3045"
      stroke="white"
      strokeWidth={2}
      fill="currentColor"
    >
      <path
        d={arms}
        strokeWidth={4}
      />
      <path
        d={arms}
        stroke="currentColor"
      />
      {handles.map(({ x, y }, index) => (
        <circle
          key={index}
          cx={x}
          cy={y}
          r={5}
        />
      ))}
      {anchors.map(({ x, y }, index) => (
        <rect
          key={index}
          x={x - 6}
          y={y - 6}
          width={12}
          height={12}
        />
      ))}
    </g>
  )
}
