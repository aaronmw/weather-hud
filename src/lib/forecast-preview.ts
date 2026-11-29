import { NUM_FORECASTED_HOURS } from './config'
import {
  currentHourPop,
  describeIconCode,
  type WeatherData,
} from './ec-weather'

export const visibleSlots = NUM_FORECASTED_HOURS + 1
export const slotCount = visibleSlots + 1

export interface ForecastSettings {
  selectedHour: number
  temperatureOverrides: (number | null)[]
  popOverrides: (number | null)[]
  temperatureOffsets: number[]
  conditionCodeOverrides: (string | null)[]
  aqiOffsets: number[]
}

export interface ForecastSlot {
  temp: number
  pop: number | null
  condition: string | null
  iconCode: string | null
}

export function forecastSlots(
  data: WeatherData | null,
  settings: ForecastSettings,
  currentTime = Date.now(),
) {
  const slots = Array<ForecastSlot | null>(slotCount).fill(null)
  if (!data) return slots
  const live = [
    {
      temp: data.currentTemp,
      pop: currentHourPop(data, currentTime),
      iconCode: data.iconCode,
      condition: data.condition,
    },
    ...data.hourlyForecast.slice(0, NUM_FORECASTED_HOURS),
  ]
  for (const [i, hour] of live.entries()) {
    const override = settings.conditionCodeOverrides[i]
    const iconCode = override ?? hour.iconCode
    slots[i] = {
      pop: settings.popOverrides[i] ?? hour.pop ?? null,
      temp:
        settings.temperatureOverrides[i] ??
        hour.temp + (settings.temperatureOffsets[i] ?? 0),
      iconCode,
      condition: override
        ? describeIconCode(override)
        : hour.condition || describeIconCode(iconCode),
    }
  }
  if (data.trendLookaheadTemp != null && live.length === visibleSlots) {
    slots[visibleSlots] = {
      pop: null,
      temp:
        settings.temperatureOverrides[visibleSlots] ?? data.trendLookaheadTemp,
      condition: null,
      iconCode: null,
    }
  }
  return slots
}

export type ForecastEdit =
  | { kind: 'temperature' | 'nudgeAll' | 'aqi' | 'pop'; value: number }
  | { kind: 'condition'; code: string }
  | { kind: 'reset' }
  | { kind: 'resetHour' }

export function hasForecastOverride(settings: ForecastSettings, i: number) {
  return (
    settings.temperatureOverrides[i] != null ||
    settings.conditionCodeOverrides[i] != null ||
    settings.popOverrides[i] != null ||
    (settings.temperatureOffsets[i] ?? 0) !== 0 ||
    (settings.aqiOffsets[i] ?? 0) !== 0
  )
}

export function activeForecastHour(
  slots: (ForecastSlot | null)[],
  preferred: number,
) {
  return slots[preferred] ? preferred : Math.max(0, slots.findIndex(Boolean))
}

export function editForecast(
  data: WeatherData | null,
  settings: ForecastSettings,
  edit: ForecastEdit,
): Partial<ForecastSettings> {
  const slots = forecastSlots(data, settings)
  const hour = activeForecastHour(slots, settings.selectedHour)
  if (edit.kind === 'reset' || edit.kind === 'resetHour') {
    function clear<T>(values: T[], live: T) {
      return values.map((v, i) =>
        edit.kind === 'reset' || i === hour ? live : v,
      )
    }
    return {
      temperatureOverrides: clear(settings.temperatureOverrides, null),
      temperatureOffsets: clear(settings.temperatureOffsets, 0),
      conditionCodeOverrides: clear(settings.conditionCodeOverrides, null),
      popOverrides: clear(settings.popOverrides, null),
      aqiOffsets: clear(settings.aqiOffsets, 0),
    }
  }
  if (!slots[hour]) return {}
  if (edit.kind === 'aqi')
    return {
      aqiOffsets: settings.aqiOffsets.map((v, i) =>
        i === hour ? edit.value : v,
      ),
    }
  if (edit.kind === 'pop')
    return {
      popOverrides: settings.popOverrides.map((v, i) =>
        i === hour ? edit.value : v,
      ),
    }
  if (edit.kind === 'condition')
    return {
      conditionCodeOverrides: settings.conditionCodeOverrides.map((v, i) =>
        i === hour ? edit.code : v,
      ),
    }
  return {
    temperatureOffsets: settings.temperatureOffsets.map((v, i) =>
      (edit.kind === 'nudgeAll' ? slots[i] != null : i === hour) ? 0 : v,
    ),
    temperatureOverrides: settings.temperatureOverrides.map((v, i) => {
      const slot = slots[i]
      if (edit.kind === 'nudgeAll') return slot ? slot.temp + edit.value : v
      return i === hour ? edit.value : v
    }),
  }
}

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

export function randomizeForecast(
  data: WeatherData,
  settings: ForecastSettings,
): Partial<ForecastSettings> {
  const slots = forecastSlots(data, settings)
  const temperatureOverrides = [...settings.temperatureOverrides]
  const temperatureOffsets = [...settings.temperatureOffsets]
  const conditionCodeOverrides = [...settings.conditionCodeOverrides]
  let temp = randomNowTemp()
  let code = randomWeightedConditionCode()
  for (const [i, slot] of slots.entries()) {
    if (!slot) continue
    if (i > 0) temp = clamp(temp + randomTempNudge(), TEMP_MIN_C, TEMP_MAX_C)
    temperatureOverrides[i] = temp
    if (i < visibleSlots) {
      if (i > 0) code = randomNextConditionCode(code)
      conditionCodeOverrides[i] = code
      temperatureOffsets[i] = 0
    }
  }
  return { temperatureOverrides, temperatureOffsets, conditionCodeOverrides }
}
