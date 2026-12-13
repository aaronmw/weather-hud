import { useMemo, type CSSProperties } from 'react'
import { twJoin } from 'tailwind-merge'
import { ChartLabel } from './ChartLabel'
import { AirQualityBadge } from './AirQualityBadge'
import { ForecastScenes } from './ForecastScenes'
import { Icon } from './Icon'
import { TemperatureTrendLine } from './TemperatureTrendLine'
import { getConditionIcon, getPopIcon } from '@/lib/condition-icons'
import {
  CANMORE_LAT,
  CANMORE_LNG,
  CANMORE_TZ,
  NUM_FORECASTED_HOURS,
} from '@/lib/config'
import type { ForecastSlot } from '@/lib/forecast-preview'
import { type WeatherData } from '@/lib/ec-weather'
import { conditionIconVariant, type HudAppearance } from '@/lib/hud-appearance'
import type { HudFrameClock } from '@/lib/hud-frame-clock'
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
  data: WeatherData
  currentDateMs: number
  clock: HudFrameClock
  iconPosition: IconPosition
  hideRepeatedIcons: boolean
  labelPosition: LabelPosition
  lineThickness: number
  markerJoinRounding: number
  smoothing: number
  showBezierHandles: boolean
  slots: (ForecastSlot | null)[]
  aqiOffsets: number[]
}

const hourFormat = new Intl.DateTimeFormat('en-CA', {
  timeZone: CANMORE_TZ,
  hour: 'numeric',
  minute: '2-digit',
  hourCycle: 'h12',
})

export function TemperatureCurveChart({
  appearance,
  colors,
  data,
  currentDateMs,
  clock,
  iconPosition,
  hideRepeatedIcons,
  labelPosition,
  smoothing,
  showBezierHandles,
  lineThickness,
  markerJoinRounding,
  slots,
  aqiOffsets,
}: ChartProps) {
  const lineMountedIcons = iconPosition === 'marker' && appearance.iconCircles
  const minute = Math.floor(currentDateMs / 60_000)
  const iconVariant = conditionIconVariant(appearance)
  const hours = useMemo(() => {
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
        const time = hourFormat.formatToParts(date)
        return {
          hourLabel: time.find((part) => part.type === 'hour')?.value,
          minutes:
            i === 0
              ? time.find((part) => part.type === 'minute')?.value
              : undefined,
          temp: slot.temp,
          pop: slot.pop,
          popIcon: getPopIcon(condition, slot.temp),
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
  const columns = hours.map((hour, i) => {
    const showIcon =
      !hideRepeatedIcons || i === 0 || hour.icon !== hours[i - 1]?.icon
    const hasPrecipitation = hour.pop != null && hour.pop >= 50
    const next = slots[i + 1]
    const badgeAbove = Boolean(next && next.temp < hour.temp)
    return { hour, showIcon, hasPrecipitation, badgeAbove }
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
          '--clock-blink-cycle':
            appearance.colonBlinkRate > 0
              ? `${1 / appearance.colonBlinkRate}s`
              : undefined,
          '--time-size': `${appearance.timeSize}px`,
          '--temp-size': `${appearance.tempSize}px`,
          '--minus-sign-scale': appearance.minusSignScale / 100,
          '--condition-marker-size': `${appearance.conditionMarkerSize}px`,
          '--condition-icon-scale': appearance.conditionIconScale / 100,
          '--pop-marker-icon-scale': appearance.popMarkerIconScale / 100,
          '--pop-badge-icon-scale': appearance.popBadgeIconScale / 100,
          '--rain-marker-size': `${appearance.rainMarkerSize}px`,
          '--rain-badge-size': `${appearance.rainBadgeSize}px`,
        } as CSSProperties
      }
      aria-label="Hourly weather"
    >
      <ForecastScenes
        iconVariant={iconVariant}
        colors={colors}
        hours={hours}
        clock={clock}
        animations={appearance.animations}
      />
      <div className={styles.foreground}>
        <ol
          className={styles.columns}
          style={{
            gridTemplateColumns: `repeat(${hours.length}, minmax(0, 1fr))`,
          }}
        >
          {columns.map((column, i) => {
            const { hour, showIcon, hasPrecipitation, badgeAbove } = column
            const pointStyle = { top: `${points[i]?.y ?? 50}%` }
            const popIcon = hasPrecipitation && (
              <Icon
                name={hour.popIcon}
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
                badge={popIcon}
                circle={appearance.iconCircles}
                className={styles.icon}
                style={iconPosition === 'bottom' ? undefined : pointStyle}
                aria-hidden
              >
                {!lineMountedIcons && (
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
                data-badge-above={
                  (hasPrecipitation && showIcon && badgeAbove) || undefined
                }
                data-raindrop={
                  hasPrecipitation ? (showIcon ? 'badge' : 'marker') : undefined
                }
              >
                <ChartLabel
                  className={styles.hour}
                  circle={appearance.hourCircles}
                  data-current={i === 0 || undefined}
                  data-daylight={hour.isDaylight || undefined}
                >
                  {hour.hourLabel}
                  {hour.minutes && (
                    <>
                      <span
                        className={styles.clockColon}
                        data-blink={
                          (appearance.animations.colon &&
                            clock.mode === 'playing' &&
                            appearance.colonBlinkRate > 0) ||
                          undefined
                        }
                      >
                        :
                      </span>
                      {hour.minutes}
                    </>
                  )}
                </ChartLabel>
                <div className={styles.plot}>
                  <ChartLabel
                    className={styles.temperature}
                    circle={appearance.tempCircles}
                    style={pointStyle}
                  >
                    {hour.temp < 0 && (
                      <span className={styles.minusSign}>−</span>
                    )}
                    {Math.abs(hour.temp)}°
                  </ChartLabel>
                  {iconPosition !== 'bottom' && icon}
                  {!showIcon && popIcon}
                </div>
                <span className="sr-only">
                  {hour.condition}
                  {hasPrecipitation && `, ${hour.pop}% chance of precipitation`}
                </span>
                {iconPosition === 'bottom' && icon}
                {hour.aqi != null && hour.aqi > 50 && (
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
          <TemperatureTrendLine
            colors={colors}
            colorMode={appearance.trendColorMode}
            colorLimit={appearance.trendColorLimit}
            projectionFadeDistance={
              points.length > hours.length ? appearance.projectionFadeDistance : 0
            }
            projectionEndOpacity={appearance.projectionEndOpacity}
            connectMarkerColors={appearance.connectMarkerColors}
            strokeWidth={appearance.trendStrokeWidth}
            badgeRadius={appearance.rainBadgeSize / 2}
            points={points}
            conditionIcons={hours.map(({ icon }) => icon)}
            markers={columns.flatMap<TrendMarker>(
              ({ showIcon, hasPrecipitation, badgeAbove }, index) => {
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
                      radius: appearance.conditionMarkerSize / 2,
                      badgeAbove,
                      kind: hasPrecipitation
                        ? 'badged-condition'
                        : 'condition',
                    },
                  ]
                return []
              },
            )}
            smoothing={smoothing}
            showBezierHandles={showBezierHandles}
            lineThickness={lineThickness}
            markerJoinRounding={markerJoinRounding}
          />
        )}
      </div>
    </section>
  )
}
