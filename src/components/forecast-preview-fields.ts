import { forecastConditionChoices } from '@/lib/ec-weather'
import {
  activeForecastHour,
  hasForecastOverride,
  slotCount,
  visibleSlots,
} from '@/lib/forecast-preview'
import type { DevPanelProps } from './DevPanel'

type GetModel = () => DevPanelProps

function activeHour(model: DevPanelProps) {
  return activeForecastHour(model.slots, model.selectedHour)
}

function button(
  host: HTMLElement,
  label: string,
  action: () => void,
  signal: AbortSignal,
) {
  const element = host.ownerDocument.createElement('button')
  element.type = 'button'
  element.className = 'dp-button'
  element.textContent = label
  element.addEventListener('click', action, { signal })
  host.append(element)
  return element
}

function fieldRow(host: HTMLElement, label: string, control: HTMLElement) {
  const row = host.ownerDocument.createElement('div')
  row.className = 'dp-row'
  const title = host.ownerDocument.createElement('label')
  title.textContent = label
  title.htmlFor = control.id
  row.append(title, control)
  host.append(row)
  return row
}

function mountHours(host: HTMLElement, signal: AbortSignal, get: GetModel) {
  const group = host.ownerDocument.createElement('div')
  group.className = 'forecast-hours'
  group.setAttribute('role', 'tablist')
  group.setAttribute('aria-label', 'Forecast hours')
  const panel = host.ownerDocument.createElement('div')
  panel.id = 'weather-preview-hour-panel'
  panel.setAttribute('role', 'tabpanel')
  host.append(group, panel)
  const buttons = Array.from({ length: slotCount }, (_, i) => {
    const tab = button(
      group,
      i === 0 ? 'Now' : `+${i}h`,
      () => get().onSelectHour(i),
      signal,
    )
    tab.id = `weather-preview-tab-${i}`
    tab.setAttribute('role', 'tab')
    tab.setAttribute('aria-controls', panel.id)
    if (i === visibleSlots) tab.title = 'Trend line only'
    return tab
  })
  group.addEventListener(
    'keydown',
    (event) => {
      const available = buttons.filter((tab) => !tab.disabled)
      const i = available.indexOf(event.target as HTMLButtonElement)
      if (i < 0) return
      let next: HTMLButtonElement
      switch (event.key) {
        case 'Home':
          next = available[0]
          break
        case 'End':
          next = available[available.length - 1]
          break
        case 'ArrowLeft':
          next = available[(i + available.length - 1) % available.length]
          break
        case 'ArrowRight':
          next = available[(i + 1) % available.length]
          break
        default:
          return
      }
      event.preventDefault()
      next.focus()
      next.click()
    },
    { signal },
  )
  const fields = [
    mountCondition(panel, signal, get),
    mountNumber(panel, signal, get, 'temperature'),
    mountNumber(panel, signal, get, 'pop'),
    mountNumber(panel, signal, get, 'aqi'),
  ]
  const resetHour = button(
    panel,
    'Reset this hour',
    () => get().onEditForecast({ kind: 'resetHour' }),
    signal,
  )
  function refresh(except?: HTMLElement) {
    const model = get()
    const hour = activeHour(model)
    buttons.forEach((tab, i) => {
      tab.disabled = !model.slots[i]
      tab.tabIndex = i === hour ? 0 : -1
      tab.setAttribute('aria-selected', String(i === hour))
    })
    panel.setAttribute('aria-labelledby', buttons[hour].id)
    fields.forEach((field) => field.refresh(except))
    resetHour.disabled = !hasForecastOverride(model, hour)
  }
  refresh()
  return { refresh }
}

function mountCondition(host: HTMLElement, signal: AbortSignal, get: GetModel) {
  const input = host.ownerDocument.createElement('select')
  input.id = 'weather-preview-condition'
  const current = new Option('', '')
  current.disabled = true
  input.append(
    current,
    ...forecastConditionChoices.map(
      ({ label, value }) => new Option(label, value),
    ),
  )
  const row = fieldRow(host, 'Condition', input)
  input.addEventListener(
    'change',
    () => {
      if (input.value)
        get().onEditForecast({ kind: 'condition', code: input.value })
    },
    { signal },
  )
  function refresh() {
    const model = get()
    const i = activeHour(model)
    const slot = model.slots[i]
    const name = slot?.condition ?? ''
    const override = model.conditionCodeOverrides[i]
    const choice =
      override && forecastConditionChoices.find((c) => c.label === name)
    row.hidden = i >= visibleSlots
    input.disabled = !slot || row.hidden
    const currentLabel = name && !override ? `Live · ${name}` : name || '—'
    if (current.textContent !== currentLabel) current.textContent = currentLabel
    current.hidden = Boolean(choice)
    const value = choice ? choice.value : ''
    if (input.value !== value) input.value = value
  }
  refresh()
  return { refresh }
}

const numberFields = {
  temperature: {
    label: 'Temperature °C',
    range: null,
    step: 1,
    read: (model, i) => model.slots[i]!.temp,
  },
  pop: {
    label: 'POP %',
    range: [0, 100],
    step: 1,
    read: (model, i) => model.slots[i]!.pop,
  },
  aqi: {
    label: 'AQI offset',
    range: [-500, 500],
    step: 10,
    read: (model, i) => model.aqiOffsets[i],
  },
} satisfies Record<
  string,
  {
    label: string
    range: [number, number] | null
    step: number
    read: (model: DevPanelProps, index: number) => number | null
  }
>

function mountNumber(
  host: HTMLElement,
  signal: AbortSignal,
  get: GetModel,
  kind: keyof typeof numberFields,
) {
  const { label, range, step, read } = numberFields[kind]
  const input = host.ownerDocument.createElement('input')
  input.type = 'number'
  input.step = String(step)
  input.id = `weather-preview-${kind}`
  const row = fieldRow(host, label, input)
  const controls = host.ownerDocument.createElement('div')
  controls.className = 'forecast-adjust'
  row.append(controls)
  let slider: HTMLInputElement | undefined
  if (range) {
    slider = host.ownerDocument.createElement('input')
    slider.type = 'range'
    slider.min = input.min = String(range[0])
    slider.max = input.max = String(range[1])
    slider.step = input.step
    slider.setAttribute('aria-label', label)
    slider.addEventListener(
      'input',
      () => get().onEditForecast({ kind, value: slider!.valueAsNumber }),
      { signal },
    )
    controls.append(slider)
  }
  controls.append(input)
  input.addEventListener(
    'change',
    () => {
      if (Number.isSafeInteger(input.valueAsNumber) && input.validity.valid)
        get().onEditForecast({
          kind,
          value: input.valueAsNumber,
        })
    },
    { signal },
  )
  function refresh(except?: HTMLElement) {
    const model = get()
    const i = activeHour(model)
    row.hidden = i >= visibleSlots && kind !== 'temperature'
    input.disabled = !model.slots[i] || row.hidden
    const value = input.disabled ? null : read(model, i)
    input.placeholder = '—'
    if (input !== except) input.value = value == null ? '' : String(value)
    if (slider) {
      slider.disabled = input.disabled
      if (slider !== except) slider.value = String(value ?? 0)
    }
  }
  input.addEventListener('blur', () => refresh(), { signal })
  refresh()
  return { refresh }
}

function mountAllTemperatures(
  host: HTMLElement,
  signal: AbortSignal,
  get: GetModel,
) {
  const row = host.ownerDocument.createElement('div')
  row.className = 'dp-row'
  const controls = host.ownerDocument.createElement('div')
  controls.className = 'forecast-adjust'
  row.append('All temperatures', controls)
  host.append(row)
  const nudges = [-1, 1].map((delta) => {
    const control = button(
      controls,
      delta < 0 ? '−1°' : '+1°',
      () => get().onEditForecast({ kind: 'nudgeAll', value: delta }),
      signal,
    )
    control.setAttribute(
      'aria-label',
      delta < 0
        ? 'Lower all temperatures by one degree'
        : 'Raise all temperatures by one degree',
    )
    return control
  })
  function refresh() {
    for (const nudge of nudges) nudge.disabled = !get().slots.some(Boolean)
  }
  refresh()
  return { refresh }
}

export function forecastPreviewFields(model: GetModel) {
  return [
    {
      kind: 'custom',
      id: 'hour',
      label:
        'Forecast hours, condition, temperature, POP, AQI and reset this hour',
      mount: (host: HTMLElement, signal: AbortSignal) =>
        mountHours(host, signal, model),
    },
    {
      kind: 'custom',
      id: 'all-temperatures',
      label: 'All temperatures',
      mount: (host: HTMLElement, signal: AbortSignal) =>
        mountAllTemperatures(host, signal, model),
    },
    {
      kind: 'action',
      id: 'live-forecast',
      label: 'Use live forecast',
      run: () => model().onEditForecast({ kind: 'reset' }),
      disabled: () => {
        const settings = model()
        return !settings.temperatureOverrides.some((_, i) =>
          hasForecastOverride(settings, i),
        )
      },
    },
    {
      kind: 'action',
      id: 'randomize',
      label: 'Randomize forecast',
      run: () => model().onRandomizeForecast(),
      disabled: () => !model().canRandomize,
    },
  ]
}
