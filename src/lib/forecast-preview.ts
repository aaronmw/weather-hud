import { NUM_FORECASTED_HOURS } from './config'
import { describeIconCode, type WeatherData } from './ec-weather'

export const visibleSlots = NUM_FORECASTED_HOURS + 1
export const slotCount = visibleSlots + 1

export interface ForecastSettings {
  selectedHours: number[]
  temperatureOverrides: (number | null)[]
  temperatureOffsets: number[]
  conditionCodeOverrides: (string | null)[]
  aqiOffsets: number[]
}

export interface ForecastSlot {
  temp: number
  condition: string | null
  iconCode: string | null
}

export function forecastSlots(
  data: WeatherData | null,
  settings: ForecastSettings,
) {
  const slots = Array<ForecastSlot | null>(slotCount).fill(null)
  if (!data) return slots
  const live = [
    {
      temp: data.currentTemp,
      iconCode: data.iconCode,
      condition: data.condition,
    },
    ...data.hourlyForecast.slice(0, NUM_FORECASTED_HOURS),
  ]
  for (const [i, hour] of live.entries()) {
    const override = settings.conditionCodeOverrides[i]
    const iconCode = override ?? hour.iconCode
    slots[i] = {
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
      temp:
        settings.temperatureOverrides[visibleSlots] ?? data.trendLookaheadTemp,
      condition: null,
      iconCode: null,
    }
  }
  return slots
}

export type ForecastEdit =
  | { kind: 'temperature' | 'nudge' | 'aqi'; value: number }
  | { kind: 'condition'; code: string }
  | { kind: 'reset' }

export function editForecast(
  data: WeatherData | null,
  settings: ForecastSettings,
  edit: ForecastEdit,
): Partial<ForecastSettings> {
  const slots = forecastSlots(data, settings)
  const selected = settings.selectedHours.filter((i) => slots[i] != null)
  const visible = selected.filter((i) => i < visibleSlots)
  if (edit.kind === 'aqi')
    return {
      aqiOffsets: settings.aqiOffsets.map((v, i) =>
        visible.includes(i) ? edit.value : v,
      ),
    }
  const patch: Partial<ForecastSettings> = {}
  if (edit.kind === 'condition' || edit.kind === 'reset') {
    patch.conditionCodeOverrides = settings.conditionCodeOverrides.map(
      (v, i) =>
        visible.includes(i) ? (edit.kind === 'reset' ? null : edit.code) : v,
    )
  }
  if (edit.kind !== 'condition') {
    patch.temperatureOffsets = settings.temperatureOffsets.map((v, i) =>
      selected.includes(i) ? 0 : v,
    )
    patch.temperatureOverrides = settings.temperatureOverrides.map((v, i) => {
      const slot = slots[i]
      if (!slot || !selected.includes(i)) return v
      if (edit.kind === 'reset') return null
      return edit.kind === 'nudge' ? slot.temp + edit.value : edit.value
    })
  }
  return patch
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
