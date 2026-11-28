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
import { describeIconCode, type WeatherData } from '@/lib/ec-weather'
import { formatNumeric } from '@/lib/format'
import type { HudAppearance } from '@/lib/hud-appearance'
import { getSunTimes } from '@/lib/sun'
import { temperaturePoints } from '@/lib/temperature-trend'
import styles from './TemperatureCurveChart.module.css'

export type LabelPosition = 'above' | 'below'
export type IconPosition = 'bottom' | 'opposite' | 'marker'

interface ChartProps {
  appearance: HudAppearance
  data: WeatherData | null
  currentDateMs: number
  animated: boolean
  iconPosition: IconPosition
  hideRepeatedIcons: boolean
  labelPosition: LabelPosition
  lineThickness: number
  markerJoinRounding: number
  smoothing: number
  temperatureOffsets: number[]
  conditionCodeOverrides: (string | null)[]
  aqiOffsets: number[]
}

const hourFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: CANMORE_TZ,
  hour: 'numeric',
  hour12: true,
})
const hourMs = 3_600_000

function ChartLabel({
  circle,
  className,
  ...props
}: ComponentProps<'span'> & { circle: boolean }) {
  return (
    <span
      className={twJoin(className, circle && styles.circle)}
      {...props}
    />
  )
}

export function TemperatureCurveChart({
  appearance,
  data,
  currentDateMs,
  animated,
  iconPosition,
  hideRepeatedIcons,
  labelPosition,
  smoothing,
  lineThickness,
  markerJoinRounding,
  temperatureOffsets,
  conditionCodeOverrides,
  aqiOffsets,
}: ChartProps) {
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
        const override = conditionCodeOverrides[i]
        const iconCode = override ?? hour.iconCode
        const condition = override
          ? describeIconCode(override)
          : hour.condition || describeIconCode(iconCode)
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
          temp: hour.temp + (temperatureOffsets[i] ?? 0),
          hourIndex: Math.floor(date.getTime() / hourMs),
          iconCode,
          icon,
          isDaylight,
          condition,
          aqi,
          group: icon + ':' + condition.trim().toLowerCase(),
        }
      },
    )
  }, [
    data,
    temperatureOffsets,
    conditionCodeOverrides,
    aqiOffsets,
    minute,
    iconVariant,
  ])
  const points = temperaturePoints(
    hours.map((hour) => hour.temp),
    data?.trendLookaheadTemp,
  )
  const count = hours.length || NUM_FORECASTED_HOURS + 1
  const columns = Array.from({ length: count }, (_, i) => {
    const hour = hours[i]
    const previous = hours[i - 1]
    const beginsGroup = hour
      ? !previous ||
        hour.group !== previous.group ||
        hour.hourIndex !== previous.hourIndex + 1
      : i === 0
    return { hour, showIcon: !hideRepeatedIcons || beginsGroup }
  })

  return (
    <section
      className={styles.chart}
      data-position={labelPosition}
      data-icons={iconPosition}
      data-hour-circles={appearance.hourCircles || undefined}
      data-temp-circles={appearance.tempCircles || undefined}
      style={
        {
          '--trend-width': `${lineThickness}px`,
          '--hour-size': `${appearance.hourSize}px`,
          '--hour-number-scale': appearance.numberSizeIncrease,
          '--temp-size': `${appearance.tempSize}px`,
          '--icon-size': `${appearance.conditionIconSize}px`,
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
        hours={hours}
        animated={animated}
      />
      <div className={styles.foreground}>
        <ol
          className={styles.columns}
          style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
        >
          {columns.map(({ hour, showIcon }, i) => {
            const pointStyle = { top: `${points[i]?.y ?? 50}%` }
            const icon = showIcon && (
              <ChartLabel
                circle={iconPosition === 'marker'}
                className={styles.icon}
                style={iconPosition === 'bottom' ? undefined : pointStyle}
                aria-hidden
              >
                {hour ? (
                  <Icon
                    name={hour.icon}
                    className={styles.iconGlyph}
                  />
                ) : (
                  <span className={styles.placeholder} />
                )}
              </ChartLabel>
            )
            return (
              <li
                key={i}
                className={styles.column}
              >
                <ChartLabel
                  className={styles.hour}
                  circle={appearance.hourCircles}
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
                </div>
                {hour && <span className="sr-only">{hour.condition}</span>}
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
              points={points}
              markerIndices={
                iconPosition === 'marker'
                  ? columns.flatMap(({ showIcon }, i) => (showIcon ? [i] : []))
                  : []
              }
              markerRadius={appearance.conditionIconSize}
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
