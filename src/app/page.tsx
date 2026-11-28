'use client'

import dynamic from 'next/dynamic'
import { PreventBurnIn } from '@/components/PreventBurnIn'
import { TemperatureCurveChart } from '@/components/TemperatureCurveChart'
import {
  BURN_IN_BOUNCE_SPEED_PX_PER_SECOND,
  CANMORE_TZ,
  NUM_FORECASTED_HOURS,
  REFRESH_INTERVAL_MS,
} from '@/lib/config'
import { describeIconCode, type WeatherData } from '@/lib/ec-weather'
import { defaultAppearance } from '@/lib/hud-appearance'
import { updateHudSettings, useHudSettings } from '@/lib/hud-settings'
import { useEffect, useState } from 'react'
import type { CSSProperties } from 'react'

const DevPanel =
  process.env.HUD_DEV_PANEL_AVAILABLE === '1'
    ? dynamic(
        () => import('@/components/DevPanel').then((module) => module.DevPanel),
        { ssr: false },
      )
    : null

const DEV_FORECAST_HOURS = NUM_FORECASTED_HOURS + 1
const TEMP_MIN_C = -30
const TEMP_MAX_C = 30
const DEV_CONDITION_CODES = ['00', '01', '02', '03', '10', '12', '16', '39']
const DEV_CONDITION_WEIGHTS = [10, 16, 24, 16, 12, 14, 5, 3]
const DEV_CONDITION_TRANSITIONS: Record<string, string[]> = {
  '00': ['00', '01', '02'],
  '01': ['00', '01', '02', '03'],
  '02': ['01', '02', '03', '10'],
  '03': ['02', '03', '10', '12'],
  '10': ['03', '10', '12', '16'],
  '12': ['03', '10', '12', '16', '39'],
  '16': ['10', '12', '16'],
  '39': ['10', '12', '39'],
}
function fetchWeather(signal: AbortSignal): Promise<WeatherData> {
  return fetch('/api/weather', { signal }).then((res) => {
    if (!res.ok) throw new Error(res.statusText)
    return res.json()
  })
}

function formatLastSynced(msAgo: number): string {
  const sec = Math.floor(msAgo / 1000)
  if (sec < 60) return `Last synced ${sec} second${sec === 1 ? '' : 's'} ago`
  const min = Math.floor(sec / 60)
  return `Last synced ${min} minute${min === 1 ? '' : 's'} ago`
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function randomInt(min: number, max: number): number {
  return Math.round(min + Math.random() * (max - min))
}

function randomNowTemp(): number {
  return Math.round(
    (randomInt(TEMP_MIN_C, TEMP_MAX_C) + randomInt(TEMP_MIN_C, TEMP_MAX_C)) / 2,
  )
}

function randomTempNudge(): number {
  return Math.random() < 0.15 ? randomInt(-5, 5) : randomInt(-2, 2)
}

function randomWeightedConditionCode(): string {
  const total = DEV_CONDITION_WEIGHTS.reduce((sum, weight) => sum + weight, 0)
  let cursor = Math.random() * total
  for (let i = 0; i < DEV_CONDITION_CODES.length; i++) {
    cursor -= DEV_CONDITION_WEIGHTS[i] ?? 0
    if (cursor <= 0) return DEV_CONDITION_CODES[i] ?? '02'
  }
  return '02'
}

function randomNextConditionCode(previous: string): string {
  if (Math.random() < 0.65) return previous
  const options = DEV_CONDITION_TRANSITIONS[previous] ?? DEV_CONDITION_CODES
  return options[randomInt(0, options.length - 1)] ?? previous
}

function formatConsoleHour(utc: Date | string): string {
  const date = typeof utc === 'string' ? new Date(utc) : utc
  return date.toLocaleTimeString('en-CA', {
    timeZone: CANMORE_TZ,
    hour: 'numeric',
    minute: '2-digit',
    hour12: false,
  })
}

function logFetchedWeatherData(d: WeatherData): void {
  const nowPop = d.hourlyForecast[0]?.pop ?? d.sevenDayForecast[0]?.pop ?? null
  const rows = [
    {
      hour: 'Now',
      condition: d.condition || describeIconCode(d.iconCode),
      iconCode: d.iconCode,
      usAqi: d.currentUsAqi,
      tempC: d.currentTemp,
      popPct: nowPop,
      windKmh: Math.max(d.windSpeed, d.windGust),
      windSpeedKmh: d.windSpeed,
      windGustKmh: d.windGust,
    },
    ...d.hourlyForecast.slice(0, NUM_FORECASTED_HOURS).map((hour) => ({
      hour: formatConsoleHour(hour.utc),
      condition: hour.condition || describeIconCode(hour.iconCode),
      iconCode: hour.iconCode,
      usAqi: hour.usAqi,
      tempC: hour.temp,
      popPct: hour.pop,
      windKmh: Math.max(hour.windSpeed, hour.windGust),
      windSpeedKmh: hour.windSpeed,
      windGustKmh: hour.windGust,
    })),
  ]

  console.info(`[Weather HUD] fetched weather data for ${d.location}`, rows)
  console.table(rows)
}

function areWeatherAnimationsEnabled(search: string): boolean {
  return new URLSearchParams(search).get('animated') !== 'false'
}

export default function Home() {
  const [data, setData] = useState<WeatherData | null>(null)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const [lastSyncTime, setLastSyncTime] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const [weatherAnimationsEnabled, setWeatherAnimationsEnabled] = useState(
    () =>
      typeof window === 'undefined'
        ? true
        : areWeatherAnimationsEnabled(window.location.search),
  )

  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    async function refresh() {
      let nextRefresh = REFRESH_INTERVAL_MS
      try {
        const weather = await fetchWeather(controller.signal)
        if (controller.signal.aborted) return
        logFetchedWeatherData(weather)
        setData(weather)
        setRefreshFailed(false)
        setLastSyncTime(Date.now())
      } catch {
        if (controller.signal.aborted) return
        setRefreshFailed(true)
        nextRefresh = 60_000
      }
      timer = setTimeout(refresh, nextRefresh)
    }
    void refresh()
    return () => {
      controller.abort()
      clearTimeout(timer)
    }
  }, [])

  useEffect(() => {
    if (!lastSyncTime) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [lastSyncTime])

  useEffect(() => {
    const syncWeatherAnimationsEnabled = () => {
      setWeatherAnimationsEnabled(
        areWeatherAnimationsEnabled(window.location.search),
      )
    }

    window.addEventListener('popstate', syncWeatherAnimationsEnabled)
    return () =>
      window.removeEventListener('popstate', syncWeatherAnimationsEnabled)
  }, [])

  const {
    selectedHour,
    temperatureOffsets,
    aqiOffsets,
    conditionCodeOverrides,
    labelPosition,
    iconPosition,
    hideRepeatedIcons,
    lineThickness,
    markerJoinRounding,
    smoothing,
    textShadow,
    appearance,
  } = useHudSettings()
  const hudStyle = {
    '--hud-text-shadow': textShadow,
    fontFamily:
      appearance.baseFont === defaultAppearance.baseFont
        ? undefined
        : `${JSON.stringify(appearance.baseFont)}, var(--font-body), sans-serif`,
  } as CSSProperties

  const randomizeForecast = () => {
    if (!data) return

    const targetTemps = Array<number>(DEV_FORECAST_HOURS)
    const targetConditionCodes = Array<string>(DEV_FORECAST_HOURS)

    targetTemps[0] = randomNowTemp()
    targetConditionCodes[0] = randomWeightedConditionCode()
    for (let i = 1; i < DEV_FORECAST_HOURS; i++) {
      targetTemps[i] = clamp(
        targetTemps[i - 1] + randomTempNudge(),
        TEMP_MIN_C,
        TEMP_MAX_C,
      )
      targetConditionCodes[i] = randomNextConditionCode(
        targetConditionCodes[i - 1] ?? '02',
      )
    }

    const nextTemperatureOffsets = targetTemps.map((target, index) => {
      const base =
        index === 0
          ? data.currentTemp
          : (data.hourlyForecast[index - 1]?.temp ?? 0)
      return target - base
    })
    updateHudSettings({
      temperatureOffsets: nextTemperatureOffsets,
      conditionCodeOverrides: targetConditionCodes,
    })
  }

  function changeHourOffset(
    field: 'temperatureOffsets' | 'aqiOffsets',
    value: number,
  ) {
    updateHudSettings((previous) => ({
      [field]: previous[field].map((offset, i) =>
        i === selectedHour ? value : offset,
      ),
    }))
  }

  const devPanel = DevPanel ? (
    <DevPanel
      {...appearance}
      onAppearanceChange={(patch) =>
        updateHudSettings((prev) => ({
          appearance: { ...prev.appearance, ...patch },
        }))
      }
      canRandomize={data != null}
      onRandomizeForecast={randomizeForecast}
      selectedHour={selectedHour}
      onSelectedHourChange={(selectedHour) =>
        updateHudSettings({ selectedHour })
      }
      temperatureOffset={temperatureOffsets[selectedHour] ?? 0}
      onTemperatureOffsetChange={(value) =>
        changeHourOffset('temperatureOffsets', value)
      }
      labelPosition={labelPosition}
      onLabelPositionChange={(labelPosition) =>
        updateHudSettings({ labelPosition })
      }
      iconPosition={iconPosition}
      markerJoinRounding={markerJoinRounding}
      onMarkerJoinRoundingChange={(markerJoinRounding) =>
        updateHudSettings({ markerJoinRounding })
      }
      onIconPositionChange={(iconPosition) =>
        updateHudSettings({ iconPosition })
      }
      hideRepeatedIcons={hideRepeatedIcons}
      onHideRepeatedIconsChange={(hideRepeatedIcons) =>
        updateHudSettings({ hideRepeatedIcons })
      }
      smoothing={smoothing}
      onSmoothingChange={(smoothing) => updateHudSettings({ smoothing })}
      lineThickness={lineThickness}
      onLineThicknessChange={(lineThickness) =>
        updateHudSettings({ lineThickness })
      }
      aqiOffset={aqiOffsets[selectedHour] ?? 0}
      onAqiOffsetChange={(value) => changeHourOffset('aqiOffsets', value)}
      textShadow={textShadow}
      onTextShadowChange={(textShadow) => updateHudSettings({ textShadow })}
    />
  ) : null

  if (refreshFailed && !data) {
    return (
      <>
        <main
          className="flex min-h-screen w-screen flex-col items-center justify-center overflow-hidden bg-black p-8"
          style={hudStyle}
        >
          <PreventBurnIn
            className="min-h-screen w-full"
            scaleTo={0.95}
            speedPxPerSecond={BURN_IN_BOUNCE_SPEED_PX_PER_SECOND}
          >
            <div className="flex min-h-screen w-full flex-col items-center justify-center">
              <p className="text-big text-red-600">
                Weather is unavailable. Retrying in a minute.
              </p>
            </div>
          </PreventBurnIn>
        </main>
        {devPanel}
      </>
    )
  }

  const lastSyncedText =
    lastSyncTime != null ? formatLastSynced(now - lastSyncTime) : null

  return (
    <main
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-black"
      style={hudStyle}
    >
      <PreventBurnIn
        className="min-h-0 w-full flex-1"
        scaleTo={0.95}
        speedPxPerSecond={BURN_IN_BOUNCE_SPEED_PX_PER_SECOND}
      >
        <TemperatureCurveChart
          appearance={appearance}
          data={data}
          currentDateMs={now}
          animated={weatherAnimationsEnabled}
          labelPosition={labelPosition}
          iconPosition={iconPosition}
          markerJoinRounding={markerJoinRounding}
          hideRepeatedIcons={hideRepeatedIcons}
          smoothing={smoothing}
          lineThickness={lineThickness}
          temperatureOffsets={temperatureOffsets}
          conditionCodeOverrides={conditionCodeOverrides}
          aqiOffsets={aqiOffsets}
        />
      </PreventBurnIn>
      {(data?.location || lastSyncedText) && (
        <div
          className="absolute right-0 bottom-4 left-0 flex justify-center gap-2 text-[16px] opacity-30"
          aria-live="polite"
        >
          {data?.location && <span>{data.location}</span>}
          {data?.location && lastSyncedText && <span>&bull;</span>}
          {lastSyncedText && <span>{lastSyncedText}</span>}
          {data &&
            (data.currentUsAqi != null ||
              data.hourlyForecast.some((hour) => hour.usAqi != null)) && (
              <>
                <span>&bull;</span>
                <span>Air quality: Open-Meteo / CAMS</span>
              </>
            )}
        </div>
      )}
      {devPanel}
    </main>
  )
}
