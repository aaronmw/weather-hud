import { useMemo, type ComponentProps, type CSSProperties } from 'react'
import { twJoin } from 'tailwind-merge'
import { AirQualityBadge } from './AirQualityBadge'
import { ForecastScenes } from './ForecastScenes'
import { Icon } from './Icon'
import { TemperatureTrendLine } from './TemperatureTrendLine'
import { getConditionIcon } from '@/lib/condition-icons'
import {
  CANMORE_LAT,
  CANMORE_LNG,
  CANMORE_TZ,
  NUM_FORECASTED_HOURS,
} from '@/lib/config'
import type { ForecastSlot } from '@/lib/forecast-preview'
import { type WeatherData } from '@/lib/ec-weather'
import { formatNumeric } from '@/lib/format'
import type { HudAppearance } from '@/lib/hud-appearance'
import type { HudColors } from '@/lib/hud-colors'
import { getSunTimes } from '@/lib/sun'
import type { TrendMarker } from '@/lib/marker-fillets'
import { temperaturePoints } from '@/lib/temperature-trend'
import styles from './TemperatureCurveChart.module.css'

export type LabelPosition = 'above' | 'below'
export type IconPosition = 'bottom' | 'opposite' | 'marker'

interface ChartProps {
  appearance: HudAppearance
  colors: HudColors
  data: WeatherData | null
  currentDateMs: number
  animated: boolean
  iconPosition: IconPosition
  hideRepeatedIcons: boolean
  labelPosition: LabelPosition
  lineThickness: number
  markerJoinRounding: number
  smoothing: number
  slots: (ForecastSlot | null)[]
  aqiOffsets: number[]
}

const hourFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: CANMORE_TZ,
  hour: 'numeric',
  hour12: true,
})

function ChartLabel({
  badge,
  circle,
  className,
  children,
  ...props
}: ComponentProps<'span'> & { circle: boolean; badge?: React.ReactNode }) {
  return (
    <span
      className={twJoin(className, circle && styles.circle)}
      {...props}
    >
      <span className={styles.labelInk}>{children}</span>
      {badge}
    </span>
  )
}

export function TemperatureCurveChart({
  appearance,
  colors,
  data,
  currentDateMs,
  animated,
  iconPosition,
  hideRepeatedIcons,
  labelPosition,
  smoothing,
  lineThickness,
  markerJoinRounding,
  slots,
  aqiOffsets,
}: ChartProps) {
  const lineMountedIcons = iconPosition === 'marker' && appearance.iconCircles
  const minute = Math.floor(currentDateMs / 60_000)
  const iconVariant = appearance.sharpIcons
    ? (`sharp-${appearance.iconWeight}` as const)
    : appearance.iconWeight
  const hours = useMemo(() => {
    if (!data) return []
    const current = {
      utc: new Date(minute * 60_000),
      temp: data.currentTemp,
      condition: data.condition,
      iconCode: data.iconCode,
      usAqi: data.currentUsAqi,
    }
    return [current, ...data.hourlyForecast.slice(0, NUM_FORECASTED_HOURS)].map(
      (hour, i) => {
        const date = new Date(hour.utc)
        const { sunrise, sunset } = getSunTimes(
          CANMORE_LAT,
          CANMORE_LNG,
          date,
          CANMORE_TZ,
        )
        const isDaylight = date >= sunrise && date < sunset
        const slot = slots[i]!
        const iconCode = slot.iconCode ?? hour.iconCode
        const condition = slot.condition ?? hour.condition
        const icon = getConditionIcon(
          iconCode,
          iconVariant,
          isDaylight,
          condition,
        )
        const offset = aqiOffsets[i] ?? 0
        const aqi =
          hour.usAqi === null && offset === 0
            ? null
            : Math.max(0, Math.min(500, (hour.usAqi ?? 50) + offset))
        return {
          time:
            i === 0
              ? 'Now'
              : hourFormat
                  .formatToParts(date)
                  .find((part) => part.type === 'hour')?.value,
          temp: slot.temp,
          pop: slot.pop,
          iconCode,
          icon,
          isDaylight,
          condition,
          aqi,
        }
      },
    )
  }, [data, slots, aqiOffsets, minute, iconVariant])
  const points = temperaturePoints(
    hours.map((hour) => hour.temp),
    slots[NUM_FORECASTED_HOURS + 1]?.temp,
  )
  const count = hours.length || NUM_FORECASTED_HOURS + 1
  const columns = Array.from({ length: count }, (_, i) => {
    const hour = hours[i]
    const showIcon =
      !hideRepeatedIcons || i === 0 || hour?.icon !== hours[i - 1]?.icon
    const hasPrecipitation = hour?.pop != null && hour.pop >= 50
    return { hour, showIcon, hasPrecipitation }
  })

  return (
    <section
      className={styles.chart}
      data-position={labelPosition}
      data-icons={iconPosition}
      data-hour-circles={appearance.hourCircles || undefined}
      data-icon-circles={appearance.iconCircles || undefined}
      data-temp-circles={appearance.tempCircles || undefined}
      style={
        {
          '--trend-width': `${lineThickness}px`,
          '--trend-stroke': `${appearance.trendStrokeWidth}px`,
          '--seam-blend-scale': appearance.seamBlend / 100,
          '--hour-size': `${appearance.hourSize}px`,
          '--hour-number-scale': appearance.numberSizeIncrease,
          '--temp-size': `${appearance.tempSize}px`,
          '--icon-size': `${appearance.conditionIconSize}px`,
          '--rain-marker-size': `${appearance.rainMarkerSize}px`,
          '--rain-badge-size': `${appearance.rainBadgeSize}px`,
        } as CSSProperties
      }
      aria-label="Hourly weather"
      aria-busy={!data}
    >
      <span
        className="sr-only"
        role="status"
      >
        {!data && 'Loading forecast…'}
      </span>
      <ForecastScenes
        colors={colors}
        hours={hours}
        animated={animated}
      />
      <div className={styles.foreground}>
        <ol
          className={styles.columns}
          style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
        >
          {columns.map(({ hour, showIcon, hasPrecipitation }, i) => {
            const pointStyle = { top: `${points[i]?.y ?? 50}%` }
            const raindrop = hasPrecipitation && (
              <Icon
                name="droplet"
                variant={iconVariant}
                className={twJoin(
                  styles.raindrop,
                  showIcon ? styles.rainBadge : styles.rainMarker,
                )}
                style={showIcon ? undefined : pointStyle}
                aria-hidden
              />
            )
            const icon = showIcon && (
              <ChartLabel
                badge={raindrop}
                circle={appearance.iconCircles}
                className={styles.icon}
                style={iconPosition === 'bottom' ? undefined : pointStyle}
                aria-hidden
              >
                {!hour && <span className={styles.placeholder} />}
                {hour && !lineMountedIcons && (
                  <Icon
                    name={hour.icon}
                    className={styles.iconGlyph}
                  />
                )}
              </ChartLabel>
            )
            return (
              <li
                key={i}
                className={styles.column}
                data-raindrop={
                  hasPrecipitation ? (showIcon ? 'badge' : 'marker') : undefined
                }
              >
                <ChartLabel
                  className={styles.hour}
                  circle={appearance.hourCircles}
                  data-daylight={hour?.isDaylight || undefined}
                >
                  <span className={i === 0 ? undefined : styles.hourNumber}>
                    {hour?.time ?? <span className={styles.placeholder} />}
                  </span>
                </ChartLabel>
                <div className={styles.plot}>
                  <ChartLabel
                    className={styles.temperature}
                    circle={appearance.tempCircles}
                    style={pointStyle}
                  >
                    {hour ? (
                      `${formatNumeric(hour.temp)}°`
                    ) : (
                      <span className={styles.placeholder} />
                    )}
                  </ChartLabel>
                  {iconPosition !== 'bottom' && icon}
                  {!showIcon && raindrop}
                </div>
                {hour && (
                  <span className="sr-only">
                    {hour.condition}
                    {hasPrecipitation &&
                      `, ${hour.pop}% chance of precipitation`}
                  </span>
                )}
                {iconPosition === 'bottom' && icon}
                {hour?.aqi != null && hour.aqi > 50 && (
                  <span className={styles.airQuality}>
                    <AirQualityBadge
                      value={hour.aqi}
                      iconVariant={iconVariant}
                    />
                  </span>
                )}
              </li>
            )
          })}
        </ol>
        {points.length > 0 && (
          <div
            className={styles.plot}
            aria-hidden
          >
            <TemperatureTrendLine
              colors={colors}
              colorMode={appearance.trendColorMode}
              strokeWidth={appearance.trendStrokeWidth}
              badgeRadius={appearance.rainBadgeSize / 2}
              points={points}
              conditionIcons={hours.map(({ icon }) => icon)}
              markers={columns.flatMap<TrendMarker>(
                ({ showIcon, hasPrecipitation }, index) => {
                  if (!showIcon && hasPrecipitation)
                    return [
                      {
                        index,
                        radius: appearance.rainMarkerSize / 2,
                        kind: 'pop',
                      },
                    ]
                  if (showIcon && lineMountedIcons)
                    return [
                      {
                        index,
                        radius: appearance.conditionIconSize,
                        kind: hasPrecipitation
                          ? 'badged-condition'
                          : 'condition',
                      },
                    ]
                  return []
                },
              )}
              smoothing={smoothing}
              lineThickness={lineThickness}
              markerJoinRounding={markerJoinRounding}
            />
          </div>
        )}
      </div>
    </section>
  )
}
