import { useSyncExternalStore } from 'react'
import type {
  IconPosition,
  LabelPosition,
} from '@/components/TemperatureCurveChart'
import { slotCount, visibleSlots as hours } from './forecast-preview'
import {
  type HudColors,
  resolveHudColors,
  restoreHudColors,
} from './hud-colors'
import {
  animationKeys,
  defaultAppearance,
  conditionMarkerSizeRange,
  iconScaleRange,
  isWeatherFps,
  hudSizeRange,
  fontWeightRange,
  timeSizeRange,
  colonBlinkRateRange,
  loadingIntervalRange,
  loadingCrossfadeRange,
  maxMarkerJoinRounding,
  maxSeamBlend,
  maxTrendStrokeWidth,
  trendColorLimitRange,
} from './hud-appearance'

const fullDevPanel = process.env.HUD_DEV_PANEL_AVAILABLE === '1'
const storageKey = fullDevPanel
  ? 'weather-hud:dev-settings:v1'
  : 'weather-hud:animation-settings:v1'
const defaults = {
  appearance: defaultAppearance,
  colors: {} as Partial<HudColors>,
  selectedHour: 0,
  temperatureOverrides: Array<number | null>(slotCount).fill(null),
  popOverrides: Array<number | null>(hours).fill(null),
  temperatureOffsets: Array<number>(hours).fill(0),
  aqiOffsets: Array<number>(hours).fill(0),
  conditionCodeOverrides: Array<string | null>(hours).fill(null),
  labelPosition: 'below' as LabelPosition,
  iconPosition: 'marker' as IconPosition,
  hideRepeatedIcons: true,
  lineThickness: 32,
  markerJoinRounding: 50,
  smoothing: 100,
  textShadow: '0px 5px 20px rgba(0,0,0,0.5)',
}

type Settings = typeof defaults
type Patch = Partial<Settings>

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function numberIn(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
    ? value
    : fallback
}

function choice<T extends string>(
  value: unknown,
  choices: readonly T[],
  fallback: T,
): T {
  return choices.includes(value as T) ? (value as T) : fallback
}

function offsets(value: unknown, limit: number) {
  return Array.from({ length: hours }, (_, i) =>
    numberIn(Array.isArray(value) ? value[i] : undefined, -limit, limit, 0),
  )
}

// Convert the original vh / column-width sizes once, at the viewport where
// the settings are first opened. Subsequent resizes keep the chosen pixels.
function legacyPixelSizes(
  appearance: Record<string, unknown>,
  marker: boolean,
) {
  const column = window.innerWidth / hours
  const height = window.innerHeight
  const pixels = (
    key: 'hourSize' | 'tempSize' | 'conditionIconSize',
    base: number,
    fallback: number,
  ) => {
    const percent = numberIn(appearance[key], 50, 150, NaN)
    if (!Number.isFinite(percent)) return fallback
    const size = Math.round((base * percent) / 100)
    return Math.min(hudSizeRange.max, Math.max(hudSizeRange.min, size))
  }
  return {
    hourSize: pixels('hourSize', Math.min(height * 0.036, column * 0.24), 32),
    tempSize: pixels(
      'tempSize',
      Math.min(height * 0.085, column * 0.37),
      defaultAppearance.tempSize,
    ),
    conditionIconSize: pixels(
      'conditionIconSize',
      marker
        ? Math.min(height * 0.07, column * 0.32)
        : Math.min(height * 0.15, column * 0.5),
      defaultAppearance.conditionMarkerSize / 2,
    ),
  }
}

function restoreMotion(a: Record<string, unknown>) {
  const animations = { ...defaultAppearance.animations }
  const saved = record(a.animations)
  for (const key of animationKeys) {
    const value = saved[key]
    if (typeof value === 'boolean') animations[key] = value
  }
  return {
    fps: isWeatherFps(a.fps) ? a.fps : defaultAppearance.fps,
    animations,
  }
}

function restore(saved: Record<string, unknown>): Settings {
  const a = record(saved.appearance)
  const d = defaults.appearance
  const sizes =
    a.sizeUnit === 'px'
      ? a
      : legacyPixelSizes(
          a,
          saved.iconPosition !== 'bottom' && saved.iconPosition !== 'opposite',
        )
  const { min, max } = hudSizeRange
  const conditionMarkerSize = numberIn(
    a.conditionMarkerSize,
    conditionMarkerSizeRange.min,
    conditionMarkerSizeRange.max,
    2 * numberIn(sizes.conditionIconSize, min, max, d.conditionMarkerSize / 2),
  )
  const iconScale = (value: unknown) =>
    numberIn(value, iconScaleRange.min, iconScaleRange.max, 100)
  // Earlier saves included both raindrop sizes even when they were never edited.
  const oldDefaults = saved.version === undefined
  const markerSize =
    oldDefaults && a.rainMarkerSize === 64 ? undefined : a.rainMarkerSize
  const badgeSize =
    oldDefaults && a.rainBadgeSize === 44 ? undefined : a.rainBadgeSize
  const codes = saved.conditionCodeOverrides
  const markers = {
    hourCircles:
      typeof a.hourCircles === 'boolean' ? a.hourCircles : d.hourCircles,
    tempCircles:
      typeof a.tempCircles === 'boolean' ? a.tempCircles : d.tempCircles,
    iconCircles:
      typeof a.iconCircles === 'boolean'
        ? a.iconCircles
        : saved.iconPosition !== 'bottom' && saved.iconPosition !== 'opposite',
  }
  return {
    colors: restoreHudColors(record(saved.colors), markers),
    appearance: {
      sizeUnit: 'px',
      baseFont:
        typeof a.baseFont === 'string' && a.baseFont.trim()
          ? a.baseFont
          : d.baseFont,
      fontWeight: numberIn(
        a.fontWeight,
        fontWeightRange.min,
        fontWeightRange.max,
        d.fontWeight,
      ),
      colonBlinkRate: numberIn(
        a.colonBlinkRate,
        colonBlinkRateRange.min,
        colonBlinkRateRange.max,
        d.colonBlinkRate,
      ),
      timeSize: numberIn(
        a.timeSize,
        timeSizeRange.min,
        timeSizeRange.max,
        numberIn(sizes.hourSize, min, max, 32) *
          numberIn(a.numberSizeIncrease, 1, 2, 1.6),
      ),
      tempSize: numberIn(sizes.tempSize, min, max, d.tempSize),
      minusSignScale: numberIn(a.minusSignScale, 0, 200, d.minusSignScale),
      ...markers,
      rainMarkerSize: numberIn(markerSize, min, max, d.rainMarkerSize),
      rainBadgeSize: numberIn(badgeSize, min, max, d.rainBadgeSize),
      conditionMarkerSize,
      conditionIconScale: iconScale(a.conditionIconScale),
      popMarkerIconScale: iconScale(a.popMarkerIconScale),
      popBadgeIconScale: iconScale(a.popBadgeIconScale),
      iconWeight: choice(
        a.iconWeight,
        ['thin', 'light', 'regular', 'solid'],
        d.iconWeight,
      ),
      sharpIcons:
        typeof a.sharpIcons === 'boolean' ? a.sharpIcons : d.sharpIcons,
      trendColorMode: choice(
        a.trendColorMode,
        ['solid', 'temperature'],
        d.trendColorMode,
      ),
      connectMarkerColors: a.connectMarkerColors === true,
      trendColorLimit: numberIn(
        a.trendColorLimit,
        trendColorLimitRange.min,
        trendColorLimitRange.max,
        d.trendColorLimit,
      ),
      projectionFadeDistance: numberIn(
        a.projectionFadeDistance,
        0,
        100,
        d.projectionFadeDistance,
      ),
      projectionEndOpacity: numberIn(
        a.projectionEndOpacity,
        0,
        100,
        d.projectionEndOpacity,
      ),
      trendStrokeWidth: numberIn(
        a.trendStrokeWidth,
        0,
        maxTrendStrokeWidth,
        d.trendStrokeWidth,
      ),
      loadingIntervalMs: numberIn(
        a.loadingIntervalMs,
        loadingIntervalRange.min,
        loadingIntervalRange.max,
        d.loadingIntervalMs,
      ),
      loadingCrossfadeMs: numberIn(
        a.loadingCrossfadeMs,
        loadingCrossfadeRange.min,
        loadingCrossfadeRange.max,
        d.loadingCrossfadeMs,
      ),
      ...restoreMotion(a),
      seamBlend: numberIn(a.seamBlend, 0, maxSeamBlend, d.seamBlend),
    },
    selectedHour: Math.trunc(
      numberIn(
        saved.selectedHour ??
          (Array.isArray(saved.selectedHours)
            ? saved.selectedHours.find(
                (i) => Number.isInteger(i) && i >= 0 && i < slotCount,
              )
            : undefined),
        0,
        slotCount - 1,
        0,
      ),
    ),
    temperatureOverrides: defaults.temperatureOverrides.map((_, i) => {
      const value = Array.isArray(saved.temperatureOverrides)
        ? saved.temperatureOverrides[i]
        : null
      return Number.isSafeInteger(value) ? value : null
    }),
    temperatureOffsets: offsets(saved.temperatureOffsets, 100),
    popOverrides: defaults.popOverrides.map((_, i) => {
      const value = Array.isArray(saved.popOverrides)
        ? saved.popOverrides[i]
        : null
      return Number.isInteger(value) && value >= 0 && value <= 100
        ? value
        : null
    }),
    aqiOffsets: offsets(saved.aqiOffsets, 500),
    conditionCodeOverrides: defaults.conditionCodeOverrides.map((_, i) => {
      const code = Array.isArray(codes) ? codes[i] : null
      return typeof code === 'string' && /^\d{2}$/.test(code) ? code : null
    }),
    labelPosition: choice(
      saved.labelPosition,
      ['above', 'below'],
      defaults.labelPosition,
    ),
    iconPosition: choice(
      saved.iconPosition,
      ['bottom', 'opposite', 'marker'],
      defaults.iconPosition,
    ),
    hideRepeatedIcons:
      typeof saved.hideRepeatedIcons === 'boolean'
        ? saved.hideRepeatedIcons
        : defaults.hideRepeatedIcons,
    lineThickness: numberIn(
      saved.lineThickness,
      0,
      100,
      defaults.lineThickness,
    ),
    // Stepped forecasts ignored the stored smoothing slider.
    smoothing:
      typeof a.stepAmount === 'number' && a.stepAmount > 0
        ? defaults.smoothing
        : numberIn(saved.smoothing, 0, 100, defaults.smoothing),
    markerJoinRounding: numberIn(
      saved.markerJoinRounding,
      0,
      maxMarkerJoinRounding,
      defaults.markerJoinRounding,
    ),
    textShadow:
      typeof saved.textShadow === 'string'
        ? saved.textShadow
        : defaults.textShadow,
  }
}

let current = defaults
let lastRead: string | null = null

function saveCurrent() {
  const { fps, animations } = current.appearance
  const raw = JSON.stringify(
    fullDevPanel ? { version: 2, ...current } : { fps, animations },
  )
  window.localStorage.setItem(storageKey, raw)
  lastRead = raw
}

function readStorage() {
  try {
    const raw = window.localStorage.getItem(storageKey)
    if (raw !== lastRead) {
      lastRead = raw
      current = defaults
      if (!raw) return
      const saved = record(JSON.parse(raw))
      if (!fullDevPanel) {
        current = {
          ...defaults,
          appearance: { ...defaultAppearance, ...restoreMotion(saved) },
        }
        return
      }
      current = restore(saved)
      const appearance = record(saved.appearance)
      if (
        saved.appearance &&
        (appearance.sizeUnit !== 'px' ||
          (appearance.conditionMarkerSize === undefined &&
            appearance.conditionIconSize !== undefined))
      )
        saveCurrent()
    }
  } catch {
    // Browser storage can be disabled. In-memory edits still work.
  }
}

function snapshot({ appearance, colors, ...forecast }: Settings) {
  return {
    ...appearance,
    colors: resolveHudColors(colors, appearance),
    ...forecast,
  }
}

export const hudSettingsCopy = {
  defaults: () => snapshot(defaults),
  current: () => {
    readStorage()
    return snapshot(current)
  },
  indexedArrays: [
    'popOverrides',
    'temperatureOverrides',
    'temperatureOffsets',
    'conditionCodeOverrides',
    'aqiOffsets',
  ],
}

function subscribe(notify: () => void) {
  readStorage()
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) {
      readStorage()
      notify()
    }
  }
  window.addEventListener('storage', onStorage)
  window.addEventListener(storageKey, notify)
  return () => {
    window.removeEventListener('storage', onStorage)
    window.removeEventListener(storageKey, notify)
  }
}

export function useHudSettings() {
  return useSyncExternalStore(
    subscribe,
    () => current,
    () => defaults,
  )
}

export function updateHudSettings(
  change: Patch | ((previous: Settings) => Patch),
) {
  readStorage()
  current = {
    ...current,
    ...(typeof change === 'function' ? change(current) : change),
  }
  try {
    saveCurrent()
  } catch {
    // Keep the edit for this session if the browser cannot save it.
  }
  window.dispatchEvent(new Event(storageKey))
}
