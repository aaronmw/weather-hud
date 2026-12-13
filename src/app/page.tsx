'use client'

import dynamic from 'next/dynamic'
import { AnimationPanel } from '@/components/AnimationPanel'
import { LoadingConditionMarker } from '@/components/LoadingConditionMarker'
import { PreventBurnIn } from '@/components/PreventBurnIn'
import { TemperatureCurveChart } from '@/components/TemperatureCurveChart'
import {
  BURN_IN_BOUNCE_SPEED_PX_PER_SECOND,
  CANMORE_TZ,
  NUM_FORECASTED_HOURS,
  REFRESH_INTERVAL_MS,
} from '@/lib/config'
import {
  currentHourPop,
  describeIconCode,
  forecastAtHour,
  utcHourStart,
  type WeatherData,
} from '@/lib/ec-weather'
import {
  defaultAppearance,
  isWeatherFps,
  type AnimationKey,
  type HudAppearance,
} from '@/lib/hud-appearance'
import {
  colorAlpha,
  hudColorKeys,
  markerPalettes,
  resolveHudColors,
} from '@/lib/hud-colors'
import { useHudFrameClock } from '@/lib/hud-frame-clock'
import { updateHudSettings, useHudSettings } from '@/lib/hud-settings'
import {
  editForecast,
  forecastSlots,
  randomizeForecast,
  type ForecastEdit,
} from '@/lib/forecast-preview'
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { CSSProperties } from 'react'

const DevPanel =
  process.env.HUD_DEV_PANEL_AVAILABLE === '1'
    ? dynamic(
        () => import('@/components/DevPanel').then((module) => module.DevPanel),
        { ssr: false },
      )
    : null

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
  const rows = [
    {
      hour: 'Now',
      condition: d.condition || describeIconCode(d.iconCode),
      iconCode: d.iconCode,
      usAqi: d.currentUsAqi,
      tempC: d.currentTemp,
      popPct: currentHourPop(d, Date.now()),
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

function subscribeToSearch(notify: () => void) {
  window.addEventListener('popstate', notify)
  return () => window.removeEventListener('popstate', notify)
}

function weatherMotion(search: string) {
  const params = new URLSearchParams(search)
  const rawFps = params.get('fps')?.trim()
  const fps = rawFps ? Number(rawFps) : undefined
  return {
    animated: params.get('animated') !== 'false',
    fps: isWeatherFps(fps) ? fps : undefined,
  }
}

function changeAppearance(patch: Partial<HudAppearance>) {
  if (patch.fps !== undefined) {
    if (!isWeatherFps(patch.fps)) return
    const url = new URL(window.location.href)
    if (url.searchParams.has('fps') || url.searchParams.get('animated') === 'false') {
      url.searchParams.delete('fps')
      url.searchParams.delete('animated')
      window.history.replaceState(window.history.state, '', url)
    }
  }
  updateHudSettings(({ appearance }) => ({
    appearance: { ...appearance, ...patch },
  }))
}

function changeAnimationFps(fps: number) {
  changeAppearance({ fps })
}

function changeAnimation(key: AnimationKey, enabled: boolean) {
  updateHudSettings(({ appearance }) => ({
    appearance: {
      ...appearance,
      animations: { ...appearance.animations, [key]: enabled },
    },
  }))
}

export default function Home() {
  const [showBezierHandles, setShowBezierHandles] = useState(false)
  const [snapshot, setSnapshot] = useState<WeatherData | null>(null)
  const [refreshFailed, setRefreshFailed] = useState(false)
  const [lastSyncTime, setLastSyncTime] = useState<number | null>(null)
  const [now, setNow] = useState(() => Date.now())
  const search = useSyncExternalStore(
    subscribeToSearch,
    () => window.location.search,
    () => '',
  )
  const { animated: weatherAnimationsEnabled, fps: urlFps } = useMemo(
    () => weatherMotion(search),
    [search],
  )

  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    let nextRefreshAt = 0
    async function refresh() {
      clearTimeout(timer)
      nextRefreshAt = Infinity
      const started = Date.now()
      try {
        const weather = await fetchWeather(controller.signal)
        if (controller.signal.aborted) return
        logFetchedWeatherData(weather)
        const received = Date.now()
        setNow(received)
        setSnapshot(weather)
        setRefreshFailed(false)
        setLastSyncTime(received)
        nextRefreshAt = Math.min(
          started + REFRESH_INTERVAL_MS,
          utcHourStart(started) + 3_600_000,
        )
      } catch {
        if (controller.signal.aborted) return
        setRefreshFailed(true)
        nextRefreshAt = Date.now() + 60_000
      }
      timer = setTimeout(refresh, Math.max(0, nextRefreshAt - Date.now()))
    }
    function resume() {
      if (document.visibilityState === 'hidden') return
      const time = Date.now()
      setNow(time)
      if (time >= nextRefreshAt) void refresh()
    }
    document.addEventListener('visibilitychange', resume)
    window.addEventListener('pageshow', resume)
    window.addEventListener('focus', resume)
    void refresh()
    return () => {
      controller.abort()
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', resume)
      window.removeEventListener('pageshow', resume)
      window.removeEventListener('focus', resume)
    }
  }, [])

  useEffect(() => {
    if (!lastSyncTime) return
    const id = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(id)
  }, [lastSyncTime])

  const settings = useHudSettings()
  const currentHour = utcHourStart(now)
  const data = useMemo(
    () => snapshot && forecastAtHour(snapshot, currentHour),
    [snapshot, currentHour],
  )
  const slots = useMemo(
    () => forecastSlots(data, settings, currentHour),
    [data, settings, currentHour],
  )
  const {
    selectedHour,
    aqiOffsets,
    labelPosition,
    iconPosition,
    hideRepeatedIcons,
    lineThickness,
    markerJoinRounding,
    smoothing,
    textShadow,
    appearance,
    colors: colorOverrides,
  } = settings
  const fps = urlFps ?? appearance.fps
  const motionFps = weatherAnimationsEnabled ? fps : 0
  const clock = useHudFrameClock(motionFps)
  const colors = useMemo(
    () => resolveHudColors(colorOverrides, appearance),
    [colorOverrides, appearance],
  )
  const hudStyle = {
    ...Object.fromEntries(
      hudColorKeys.map((key) => [`--hud-${key}`, colors[key]]),
    ),
    ...Object.fromEntries(
      markerPalettes.flatMap(({ foreground }) => [
        [`--hud-${foreground}-ink`, colors[foreground].slice(0, 7)],
        [`--hud-${foreground}-alpha`, colorAlpha(colors[foreground])],
      ]),
    ),
    '--hud-text-shadow': textShadow,
    fontWeight: appearance.fontWeight,
    fontFamily:
      appearance.baseFont === defaultAppearance.baseFont
        ? undefined
        : `${JSON.stringify(appearance.baseFont)}, var(--font-body), sans-serif`,
  } as CSSProperties

  function applyEdit(edit: ForecastEdit) {
    updateHudSettings((previous) => editForecast(data, previous, edit))
  }

  const devPanel = DevPanel ? (
    <DevPanel
      {...appearance}
      fps={motionFps}
      onAnimationChange={changeAnimation}
      colors={colors}
      onColorChange={(key, value) =>
        updateHudSettings((prev) => ({
          colors: { ...prev.colors, [key]: value },
        }))
      }
      onAppearanceChange={changeAppearance}
      canRandomize={data != null}
      onRandomizeForecast={() =>
        data &&
        updateHudSettings((previous) => randomizeForecast(data, previous))
      }
      slots={slots}
      temperatureOverrides={settings.temperatureOverrides}
      popOverrides={settings.popOverrides}
      temperatureOffsets={settings.temperatureOffsets}
      conditionCodeOverrides={settings.conditionCodeOverrides}
      selectedHour={selectedHour}
      onSelectHour={(selectedHour) => updateHudSettings({ selectedHour })}
      onEditForecast={applyEdit}
      aqiOffsets={aqiOffsets}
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
      showBezierHandles={showBezierHandles}
      onShowBezierHandlesChange={setShowBezierHandles}
      lineThickness={lineThickness}
      onLineThicknessChange={(lineThickness) =>
        updateHudSettings({ lineThickness })
      }
      textShadow={textShadow}
      onTextShadowChange={(textShadow) => updateHudSettings({ textShadow })}
    />
  ) : (
    <AnimationPanel
      fps={motionFps}
      animations={appearance.animations}
      onFpsChange={changeAnimationFps}
      onToggle={changeAnimation}
    />
  )

  if (refreshFailed && !data) {
    return (
      <>
        <main
          className="flex min-h-screen w-screen flex-col items-center justify-center overflow-hidden bg-black p-8"
          style={hudStyle}
        >
          <PreventBurnIn
            clock={clock}
            enabled={appearance.animations.burnIn}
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
      {data ? (
        <PreventBurnIn
          clock={clock}
          enabled={appearance.animations.burnIn}
          className="min-h-0 w-full flex-1"
          scaleTo={0.95}
          speedPxPerSecond={BURN_IN_BOUNCE_SPEED_PX_PER_SECOND}
        >
          <TemperatureCurveChart
            appearance={appearance}
            colors={colors}
            data={data}
            currentDateMs={now}
            clock={clock}
            labelPosition={labelPosition}
            iconPosition={iconPosition}
            markerJoinRounding={markerJoinRounding}
            hideRepeatedIcons={hideRepeatedIcons}
            smoothing={smoothing}
            showBezierHandles={showBezierHandles}
            lineThickness={lineThickness}
            slots={slots}
            aqiOffsets={aqiOffsets}
          />
        </PreventBurnIn>
      ) : (
        <LoadingConditionMarker
          appearance={appearance}
          animated={motionFps > 0 && appearance.animations.loading}
        />
      )}
      {(data?.location || lastSyncedText) && (
        <div
          className="absolute right-0 bottom-4 left-0 flex justify-center gap-2 text-[16px] text-(--hud-caption) opacity-30"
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
