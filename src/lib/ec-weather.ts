import { XMLParser } from 'fast-xml-parser'

import { CANMORE_TZ, NUM_FORECASTED_HOURS } from '@/lib/config'

const EC_BASE = 'https://dd.weather.gc.ca'

export interface WeatherData {
  location: string
  condition: string
  iconCode: string
  currentUsAqi: number | null
  currentHourForecast?: Pick<HourlyForecast, 'utc' | 'pop'>
  currentTemp: number
  todayHigh: number
  todayLow: number
  todayHighTime: string | null
  windSpeed: number
  windGust: number
  windDirection: number | null
  uvIndexNow: number | null
  uvIndexTodayHigh: number | null
  sevenDayForecast: DayForecast[]
  hourlyForecast: HourlyForecast[]
  trendLookaheadTemp?: number
}

export interface DayForecast {
  period: string
  periodDisplay: string
  condition: string
  iconCode: string
  high: number | null
  low: number | null
  pop: number | null
}

export interface HourlyForecast {
  utc: Date
  condition: string
  temp: number
  windSpeed: number
  windGust: number
  windDirection: number | null
  pop: number | null
  iconCode: string
  usAqi: number | null
}

const hourMs = 3_600_000

export function utcHourStart(timeMs: number) {
  return timeMs - (timeMs % hourMs)
}

export function currentHourPop(
  data: WeatherData,
  timeMs: number,
): number | null {
  const hour = utcHourStart(timeMs)
  // On an hour change a previously future forecast can now apply to “Now”.
  return (
    [data.currentHourForecast, ...data.hourlyForecast].find(
      (row) => row && utcHourStart(new Date(row.utc).getTime()) === hour,
    )?.pop ?? null
  )
}

// The clock keeps advancing when a cached response outlives its forecast hours.
export function forecastAtHour(
  data: WeatherData,
  hourStart: number,
): WeatherData {
  const hourlyForecast = data.hourlyForecast.filter(
    (row) => new Date(row.utc).getTime() >= hourStart + hourMs,
  )
  if (hourlyForecast.length === data.hourlyForecast.length) return data
  return {
    ...data,
    currentHourForecast: {
      utc: new Date(hourStart),
      pop: currentHourPop(data, hourStart),
    },
    hourlyForecast,
    trendLookaheadTemp: undefined,
  }
}

function num(s: string | undefined): number | null {
  if (s === undefined || s === '') return null
  const n = parseFloat(s)
  return isNaN(n) ? null : n
}

function roundTemp(n: number | null): number | null {
  return n != null ? Math.round(n) : null
}

function extractText(obj: unknown): string {
  if (obj == null) return ''
  if (typeof obj === 'string' || typeof obj === 'number') return String(obj)
  if (typeof obj === 'object') {
    const o = obj as Record<string, unknown>
    const text = o['#text'] ?? o['#']
    return text != null ? String(text) : ''
  }
  return ''
}

function usableCondition(condition: string): string {
  const value = condition.trim()
  return /^(not observed|not available|n\/?a|—|-)$/i.test(value) ? '' : value
}

const WEEKDAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
]

function periodLabel(name: string): string {
  return WEEKDAYS.includes(name) ? name[0] : name
}

const ICON_CODE_DESCRIPTIONS: Record<string, string> = {
  '00': 'Sunny',
  '01': 'A few clouds',
  '02': 'A mix of sun and cloud',
  '03': 'Cloudy periods',
  '04': 'Increasing cloudiness',
  '05': 'Clearing',
  '06': 'Chance of showers',
  '07': 'Chance of flurries or rain showers',
  '08': 'A few flurries',
  '09': 'Chance of thunderstorms',
  '10': 'Cloudy',
  '11': 'Overcast',
  '12': 'Showers',
  '13': 'Periods of rain',
  '14': 'Chance of freezing rain',
  '15': 'Rain or snow',
  '16': 'Flurries',
  '17': 'Periods of snow',
  '18': 'Blizzard',
  '19': 'Showers or thunderstorms',
  '20': 'Fog',
  '21': 'Fog patches',
  '22': 'Smoke',
  '23': 'Dust',
  '24': 'Blowing snow',
  '25': 'Ice pellets',
  '26': 'Freezing drizzle',
  '27': 'Freezing rain',
  '28': 'Rain',
  '29': 'Drizzle',
  '30': 'Windy',
  '31': 'Clear',
  '32': 'Partly cloudy',
  '33': 'Cloudy',
  '34': 'Cloudy',
  '35': 'Cloudy',
  '36': 'Cloudy',
  '37': 'Cloudy',
  '38': 'Cloudy',
  '39': 'Chance of thunderstorms',
  '40': 'Thunderstorms',
  '41': 'Thunderstorms',
  '42': 'Thunderstorms',
  '43': 'Thunderstorms',
  '44': 'Thunderstorms',
  '45': 'Thunderstorms',
  '46': 'Thunderstorms',
  '47': 'Chance of thunderstorms',
}

// Codes can share a description. The preview offers one choice per name.
export const forecastConditionChoices = Object.entries(ICON_CODE_DESCRIPTIONS)
  .map(([value, label]) => ({ value, label }))
  .sort(
    (a, b) =>
      a.label.localeCompare(b.label, 'en') || a.value.localeCompare(b.value),
  )
  .filter((choice, i, choices) => choice.label !== choices[i - 1]?.label)

export function describeIconCode(iconCode: string): string {
  return ICON_CODE_DESCRIPTIONS[iconCode] ?? `Icon ${iconCode}`
}

async function fetchWeatherXml(
  siteCode: string,
  province: string,
  now: number,
) {
  const suffix = `_MSC_CitypageWeather_${siteCode}_en.xml`
  for (let attempt = 0; attempt < 3; attempt++) {
    const utc = new Date(now - attempt * 3_600_000).toISOString()
    const day = utc.slice(0, 10).replaceAll('-', '')
    const directory = `${EC_BASE}/${day}/WXO-DD/citypage_weather/${province}/${utc.slice(11, 13)}/`
    const dirRes = await fetch(directory)
    if (dirRes.status === 404) continue
    if (!dirRes.ok)
      throw new Error(`Weather directory returned HTTP ${dirRes.status}`)
    const dirHtml = await dirRes.text()
    const files = dirHtml.matchAll(
      /href="(\d{8}T\d{6}\.\d+Z_MSC_CitypageWeather_s\d+_en\.xml)"/g,
    )
    let latest = ''
    for (const [, file] of files) {
      if (file.endsWith(suffix) && file > latest) latest = file
    }
    if (!latest) continue
    const xmlRes = await fetch(directory + latest)
    if (xmlRes.status === 404) continue
    if (!xmlRes.ok)
      throw new Error(`Weather file returned HTTP ${xmlRes.status}`)
    return xmlRes.text()
  }
  throw new Error(`Weather file not found for ${siteCode} in ${province}`)
}

export async function fetchWeather(
  siteCode: string,
  province: string,
): Promise<WeatherData> {
  const now = Date.now()
  const xml = await fetchWeatherXml(siteCode, province, now)
  const parser = new XMLParser({ ignoreAttributes: false })
  const doc = parser.parse(xml) as Record<string, unknown>

  const siteData = doc?.siteData as Record<string, unknown> | undefined
  if (!siteData) throw new Error('Invalid XML structure')

  const locationObj = siteData?.location as Record<string, unknown> | undefined
  const locationName = extractText(locationObj?.name)
  const locationProvince = extractText(
    (locationObj?.province as Record<string, unknown>) ?? locationObj?.province,
  )
  const current = siteData?.currentConditions as
    Record<string, unknown> | undefined
  const currentCondition = usableCondition(extractText(current?.condition))
  const currentIcon = extractText(current?.iconCode)
  const currentIconCode =
    currentCondition && currentIcon ? String(currentIcon).padStart(2, '0') : ''
  const forecastGroup = siteData?.forecastGroup as
    Record<string, unknown> | undefined
  const forecasts = forecastGroup?.forecast
  const forecastList = Array.isArray(forecasts)
    ? forecasts
    : forecasts
      ? [forecasts]
      : []

  const currentTemp = roundTemp(num(extractText(current?.temperature))) ?? 0
  const windObj = current?.wind as Record<string, unknown> | undefined
  const windSpeed = num(extractText(windObj?.speed)) ?? 0
  const windGustRaw = extractText(windObj?.gust)
  const windGust =
    windGustRaw === '00' || windGustRaw === ''
      ? windSpeed
      : (num(windGustRaw) ?? windSpeed)
  const windBearing = num(extractText(windObj?.bearing))
  const windDirection =
    windBearing != null && windBearing >= 0 && windBearing <= 360
      ? windBearing
      : null

  let todayHigh = 0
  let todayLow = 0
  let uvIndexTodayHigh: number | null = null
  let forecastCondition = ''
  let forecastIconCode = ''

  const dayForecasts: DayForecast[] = []
  for (let i = 0; i < forecastList.length; i++) {
    const f = forecastList[i] as Record<string, unknown>
    const periodObj = f?.period as Record<string, string> | undefined
    const period = extractText(periodObj)
    const textForecastName = periodObj?.['@_textForecastName'] ?? ''
    const abbrev = f?.abbreviatedForecast as Record<string, unknown> | undefined
    const cloudPrecip = f?.cloudPrecip as Record<string, unknown> | undefined
    const icon = extractText(abbrev?.iconCode)
    const textSummary = extractText(abbrev?.textSummary)
    const cloudPrecipSummary = extractText(cloudPrecip?.textSummary)
    const temps = f?.temperatures as Record<string, unknown> | undefined
    const tempList = temps?.temperature
    const tempArr = Array.isArray(tempList)
      ? tempList
      : tempList
        ? [tempList]
        : []
    const highTemp = tempArr.find(
      (t: Record<string, unknown>) =>
        (t as Record<string, string>)['@_class'] === 'high',
    )
    const lowTemp = tempArr.find(
      (t: Record<string, unknown>) =>
        (t as Record<string, string>)['@_class'] === 'low',
    )
    const high = highTemp ? roundTemp(num(extractText(highTemp))) : null
    const low = lowTemp ? roundTemp(num(extractText(lowTemp))) : null
    const popObj = abbrev?.pop
    const pop = num(extractText(popObj))
    const uv = f?.uv as Record<string, unknown> | undefined
    const uvIndex = uv ? num(extractText(uv?.index)) : null

    if (textForecastName === 'Today') {
      todayHigh = high ?? currentTemp
      uvIndexTodayHigh = uvIndex
      forecastIconCode = icon ? String(icon).padStart(2, '0') : '02'
      forecastCondition =
        textSummary ||
        cloudPrecipSummary ||
        currentCondition ||
        ICON_CODE_DESCRIPTIONS[forecastIconCode] ||
        ICON_CODE_DESCRIPTIONS['02']
    }
    if (textForecastName === 'Tonight') {
      todayLow = low ?? currentTemp
    }

    const isDayPeriod =
      !textForecastName.toLowerCase().includes('night') &&
      textForecastName !== 'Tonight'
    if (isDayPeriod && dayForecasts.length < 7) {
      const nextF = forecastList[i + 1] as Record<string, unknown> | undefined
      const nextTemps = nextF?.temperatures as
        Record<string, unknown> | undefined
      const nextTempList = nextTemps?.temperature
      const nextTempArr = Array.isArray(nextTempList)
        ? nextTempList
        : nextTempList
          ? [nextTempList]
          : []
      const nextLow = nextTempArr.find(
        (t: Record<string, unknown>) =>
          (t as Record<string, string>)['@_class'] === 'low',
      )
      const nightLow = nextLow ? roundTemp(num(extractText(nextLow))) : null

      const fullPeriod = textForecastName || period
      dayForecasts.push({
        period: fullPeriod,
        periodDisplay: periodLabel(fullPeriod),
        condition:
          textSummary ||
          cloudPrecipSummary ||
          ICON_CODE_DESCRIPTIONS[icon ? String(icon).padStart(2, '0') : '00'] ||
          '',
        iconCode: icon ? String(icon).padStart(2, '0') : '00',
        high,
        low: nightLow,
        pop,
      })
    }
  }

  if (!forecastCondition && dayForecasts.length > 0) {
    const first = dayForecasts[0]
    forecastIconCode = first.iconCode
    forecastCondition =
      first.condition ||
      currentCondition ||
      ICON_CODE_DESCRIPTIONS[forecastIconCode] ||
      ICON_CODE_DESCRIPTIONS['02']
    if (todayHigh === 0) todayHigh = first.high ?? currentTemp
  }

  let todayHighTime: string | null = null
  const hourlyGroup = siteData?.hourlyForecastGroup as
    Record<string, unknown> | undefined
  const forecastIssueLocal = (hourlyGroup ?? forecastGroup)?.dateTime
  const issueDateTimes = Array.isArray(forecastIssueLocal)
    ? forecastIssueLocal
    : forecastIssueLocal
      ? [forecastIssueLocal]
      : []
  const issueMst =
    issueDateTimes.find((dt: Record<string, unknown>) =>
      String((dt as Record<string, string>)['@_zone'] ?? '').match(
        /^(MST|MDT|America\/Edmonton)$/i,
      ),
    ) ?? issueDateTimes[0]
  const issueYear = num(extractText(issueMst?.year))
  const issueMonth = num(extractText(issueMst?.month))
  const issueDay = num(extractText(issueMst?.day))
  const todayLocal =
    issueYear != null && issueMonth != null && issueDay != null
      ? `${issueYear}-${String(issueMonth).padStart(2, '0')}-${String(issueDay).padStart(2, '0')}`
      : null

  const hourlyList = hourlyGroup?.hourlyForecast
  const hourlies = Array.isArray(hourlyList)
    ? hourlyList
    : hourlyList
      ? [hourlyList]
      : []
  const parsedHourlies: HourlyForecast[] = []
  let currentHourForecast: WeatherData['currentHourForecast']
  for (const h of hourlies) {
    const ho = h as Record<string, unknown>
    const dtUtc = (ho['@_dateTimeUTC'] ?? ho['dateTimeUTC']) as
      string | undefined
    if (!dtUtc || dtUtc.length < 12) continue
    const y = parseInt(dtUtc.slice(0, 4), 10)
    const m = parseInt(dtUtc.slice(4, 6), 10) - 1
    const d = parseInt(dtUtc.slice(6, 8), 10)
    const hr = parseInt(dtUtc.slice(8, 10), 10)
    const min = parseInt(dtUtc.slice(10, 12), 10) || 0
    const utcDate = new Date(Date.UTC(y, m, d, hr, min))
    const pop = num(extractText(ho?.lop))
    if (utcHourStart(utcDate.getTime()) === utcHourStart(now)) {
      currentHourForecast = { utc: utcDate, pop }
    }
    const temp = roundTemp(num(extractText(ho?.temperature)))
    if (temp == null) continue
    const windObj = ho?.wind as Record<string, unknown> | undefined
    const speed = num(extractText(windObj?.speed)) ?? 0
    const gustRaw = extractText(windObj?.gust)
    const gust =
      gustRaw === '00' || gustRaw === '' ? speed : (num(gustRaw) ?? speed)
    const bearing = num(extractText(windObj?.bearing))
    const dir =
      bearing != null && bearing >= 0 && bearing <= 360 ? bearing : null
    const condition = usableCondition(extractText(ho?.condition))
    const icon = extractText(ho?.iconCode)
    const iconCode = icon ? String(icon).padStart(2, '0') : '00'
    parsedHourlies.push({
      utc: utcDate,
      condition,
      temp,
      windSpeed: speed,
      windGust: gust,
      windDirection: dir,
      pop,
      iconCode,
      usAqi: null,
    })
  }

  const futureHours = parsedHourlies
    .filter((hour) => hour.utc.getTime() > now)
    .sort((a, b) => a.utc.getTime() - b.utc.getTime())
  const hourlyForecast = futureHours.slice(0, NUM_FORECASTED_HOURS)
  const lastShown = hourlyForecast[NUM_FORECASTED_HOURS - 1]
  const following = futureHours[NUM_FORECASTED_HOURS]

  if (todayLocal) {
    const todayHours = parsedHourlies.filter(
      (entry) =>
        entry.utc.toLocaleDateString('en-CA', { timeZone: CANMORE_TZ }) ===
        todayLocal,
    )
    const maxEntry = todayHours.reduce(
      (best, cur) =>
        cur.temp > best.temp ||
        (cur.temp === best.temp && cur.utc.getTime() < best.utc.getTime())
          ? cur
          : best,
      {
        utc: new Date(0),
        condition: '',
        temp: -999,
        windSpeed: 0,
        windGust: 0,
        windDirection: null,
        pop: null,
        iconCode: '00',
        usAqi: null,
      } as HourlyForecast,
    )
    if (maxEntry.temp === todayHigh) {
      todayHighTime = maxEntry.utc.toISOString()
    }
  }

  const nearestHourly = hourlyForecast[0]
  const nearestHourlyWithCondition = parsedHourlies.find(
    (hour) => hour.condition,
  )
  const resolvedIconCode =
    currentIconCode ||
    nearestHourlyWithCondition?.iconCode ||
    nearestHourly?.iconCode ||
    forecastIconCode ||
    '00'
  const resolvedCondition =
    currentCondition ||
    nearestHourlyWithCondition?.condition ||
    forecastCondition ||
    ICON_CODE_DESCRIPTIONS[resolvedIconCode] ||
    '—'

  return {
    location: locationProvince
      ? `${locationName}, ${locationProvince}`
      : locationName || province,
    condition: resolvedCondition,
    iconCode: resolvedIconCode,
    currentUsAqi: null,
    currentHourForecast,
    currentTemp,
    todayHigh,
    todayLow,
    todayHighTime,
    windSpeed,
    windGust,
    windDirection,
    uvIndexNow: uvIndexTodayHigh,
    uvIndexTodayHigh,
    sevenDayForecast: dayForecasts,
    hourlyForecast,
    trendLookaheadTemp:
      following &&
      lastShown &&
      following.utc.getTime() - lastShown.utc.getTime() === 3_600_000
        ? following.temp
        : undefined,
  }
}
