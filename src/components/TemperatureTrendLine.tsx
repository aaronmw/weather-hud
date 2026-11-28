import { useEffect, useRef, useState } from 'react'
import { colorAlpha } from '@/lib/hud-colors'
import { markerFillets } from '@/lib/marker-fillets'
import {
  cubicCommand,
  temperatureSegments,
  type TrendPoint,
} from '@/lib/temperature-trend'
import styles from './TemperatureCurveChart.module.css'

interface TrendLineProps {
  color: string
  markerColor: string
  points: TrendPoint[]
  markerIndices: number[]
  markerRadius: number
  smoothing: number
  lineThickness: number
  markerJoinRounding: number
}

export function TemperatureTrendLine({
  color,
  markerColor,
  points,
  markerIndices,
  markerRadius,
  smoothing,
  lineThickness,
  markerJoinRounding,
}: TrendLineProps) {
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
    // An HTML box gives the viewport size even for a flat or empty SVG path.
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
  const joins =
    size &&
    markerFillets(
      segments,
      markerIndices,
      markerRadius,
      lineThickness,
      markerJoinRounding,
    )

  const lineAlpha = colorAlpha(color)
  const markerAlpha = colorAlpha(markerColor)
  // Paint their common opacity once so joins never build up a darker stripe.
  // When the backing fades further, the continuous line shows through it.
  const opacity = Math.max(lineAlpha, markerAlpha)
  const divisor = opacity || 1
  return (
    <svg
      ref={svg}
      className={styles.line}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
    >
      <g opacity={opacity}>
        <g
          color={color.slice(0, 7)}
          opacity={lineAlpha / divisor}
        >
          {joins && markerAlpha > 0 && (
            <path
              d={joins}
              opacity={lineAlpha > markerAlpha ? markerAlpha / lineAlpha : 1}
              fill="currentColor"
            />
          )}
          <path
            d={line}
            fill="none"
            stroke="currentColor"
            strokeWidth={lineThickness}
            strokeLinecap="round"
            strokeLinejoin="round"
            vectorEffect={size ? undefined : 'non-scaling-stroke'}
          />
        </g>
        <g
          fill={markerColor.slice(0, 7)}
          opacity={markerAlpha / divisor}
        >
          {size &&
            markerIndices.map((i) => (
              <circle
                key={i}
                cx={pixels[i].x}
                cy={pixels[i].y}
                r={markerRadius}
              />
            ))}
        </g>
      </g>
    </svg>
  )
}
