import { useId, type CSSProperties } from 'react'
import { temperaturePath, type TrendPoint } from '@/lib/temperature-trend'
import styles from './TemperatureCurveChart.module.css'

interface TrendLineProps {
  points: TrendPoint[]
  markers: TrendPoint[]
  smoothing: number
  lineThickness: number
  markerJoinRounding: number
}

export function TemperatureTrendLine({
  points,
  markers,
  smoothing,
  lineThickness,
  markerJoinRounding,
}: TrendLineProps) {
  const id = useId()
  const filterId = `${id}-join`
  const clipId = `${id}-markers`
  const blur = (Math.min(24, lineThickness * 0.55) * markerJoinRounding) / 100
  const roundJoins = markers.length > 0 && points.length > 1 && blur > 0
  // A steeper alpha threshold keeps a larger fillet's edge just as crisp.
  const slope = Math.max(1, blur * 2.5)
  const path =
    points.length === 1
      ? `M ${points[0].x} ${points[0].y} h 0`
      : temperaturePath(points, smoothing)
  const stroke = (
    <svg
      width="100%"
      height="100%"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      overflow="visible"
    >
      <path
        d={path}
        fill="none"
        stroke="white"
        strokeWidth={lineThickness}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )

  return (
    <svg
      className={styles.line}
      style={{ '--join-padding': `${3 * blur}px` } as CSSProperties}
    >
      <defs>
        {roundJoins && (
          <>
            <clipPath id={clipId}>
              {markers.map(({ x, y }) => (
                <circle
                  key={x}
                  cx={`${x}%`}
                  cy={`${y}%`}
                  className={styles.joinClip}
                />
              ))}
            </clipPath>
            <filter id={filterId}>
              <feGaussianBlur stdDeviation={blur} />
              <feComponentTransfer>
                <feFuncA
                  type="linear"
                  slope={slope}
                  intercept={(1 - slope) / 2}
                />
              </feComponentTransfer>
            </filter>
          </>
        )}
      </defs>
      {stroke}
      {roundJoins && (
        <g clipPath={`url(#${clipId})`}>
          <g filter={`url(#${filterId})`}>
            {stroke}
            {markers.map(({ x, y }) => (
              <circle
                key={x}
                cx={`${x}%`}
                cy={`${y}%`}
                className={styles.markerDisk}
              />
            ))}
          </g>
        </g>
      )}
    </svg>
  )
}
