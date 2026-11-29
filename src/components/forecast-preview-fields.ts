import { forecastConditionChoices } from '@/lib/ec-weather'
import { slotCount, visibleSlots } from '@/lib/forecast-preview'
import type { DevPanelProps } from './DevPanel'

type GetModel = () => DevPanelProps

function selected(model: DevPanelProps, visibleOnly = false) {
  return model.selectedHours.filter(
    (i) => model.slots[i] && (!visibleOnly || i < visibleSlots),
  )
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
  group.setAttribute('role', 'group')
  group.setAttribute('aria-label', 'Forecast hours')
  host.append(group)
  const buttons = Array.from({ length: slotCount }, (_, i) => {
    const item = button(
      group,
      i === 0 ? 'Now' : `+${i}h`,
      () => get().onToggleHour(i),
      signal,
    )
    if (i === visibleSlots) {
      item.title = 'Trend line only'
      item.setAttribute('aria-label', `+${i}h, trend line only`)
    }
    return item
  })
  function refresh() {
    const { slots, selectedHours } = get()
    buttons.forEach((item, i) => {
      item.disabled = !slots[i]
      item.setAttribute(
        'aria-pressed',
        String(!item.disabled && selectedHours.includes(i)),
      )
    })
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
  fieldRow(host, 'Condition', input)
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
    const indices = selected(model, true)
    const names = new Set(indices.map((i) => model.slots[i]?.condition))
    const name = model.slots[indices[0]]?.condition ?? ''
    const isLive = indices.every((i) => !model.conditionCodeOverrides[i])
    const choice =
      names.size === 1 &&
      !isLive &&
      forecastConditionChoices.find((c) => c.label === name)
    input.disabled = !indices.length
    const currentLabel =
      names.size > 1 ? 'Mixed' : name && isLive ? `Live · ${name}` : name || '—'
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
  const nudges: HTMLButtonElement[] = []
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
  } else {
    for (const delta of [-1, 1]) {
      const nudge = button(
        controls,
        delta < 0 ? '−1°' : '+1°',
        () => get().onEditForecast({ kind: 'nudge', value: delta }),
        signal,
      )
      nudge.setAttribute(
        'aria-label',
        delta < 0
          ? 'Decrease temperature by one degree'
          : 'Increase temperature by one degree',
      )
      nudges.push(nudge)
    }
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
    const indices = selected(model, kind !== 'temperature')
    const values = new Set(indices.map((i) => read(model, i)))
    const value = values.size === 1 ? [...values][0] : undefined
    input.disabled = !indices.length
    input.placeholder = values.size > 1 ? 'Mixed' : '—'
    if (input !== except) input.value = value == null ? '' : String(value)
    if (slider) {
      slider.disabled = input.disabled
      slider.hidden = values.size > 1
      if (slider !== except) slider.value = String(value ?? 0)
    }
    nudges.forEach((b) => {
      b.disabled = input.disabled
    })
  }
  input.addEventListener('blur', () => refresh(), { signal })
  refresh()
  return { refresh }
}

export function forecastPreviewFields(model: GetModel) {
  const custom = (
    id: string,
    label: string,
    mount: (
      host: HTMLElement,
      signal: AbortSignal,
      get: GetModel,
    ) => { refresh(except?: HTMLElement): void },
  ) => ({
    kind: 'custom',
    id,
    label,
    mount: (host: HTMLElement, signal: AbortSignal) =>
      mount(host, signal, model),
  })
  return [
    custom('hour', 'Forecast hours', mountHours),
    custom('forecast-condition', 'Condition', mountCondition),
    custom('temperature', 'Temperature', (host, signal, get) =>
      mountNumber(host, signal, get, 'temperature'),
    ),
    custom('forecast-pop', 'POP %', (host, signal, get) =>
      mountNumber(host, signal, get, 'pop'),
    ),
    {
      kind: 'action',
      id: 'live-forecast',
      label: 'Use live forecast',
      run: () => model().onEditForecast({ kind: 'reset' }),
      disabled: () => !selected(model()).length,
    },
    {
      kind: 'action',
      id: 'randomize',
      label: 'Randomize forecast',
      run: () => model().onRandomizeForecast(),
      disabled: () => !model().canRandomize,
    },
    custom('aqi-offset', 'AQI offset', (host, signal, get) =>
      mountNumber(host, signal, get, 'aqi'),
    ),
  ]
}
