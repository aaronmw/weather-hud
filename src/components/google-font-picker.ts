import fontData from 'next/dist/compiled/@next/font/dist/google/font-data.json'
import { defaultAppearance } from '@/lib/hud-appearance'

// This catalog ships with next/font and is only imported by the dev panel.
type FontMetadata = {
  weights: string[]
  axes?: { tag: string; min: number; max: number }[]
}
const catalog = new Map<string, FontMetadata>(Object.entries(fontData))
const names = new Map(
  Array.from(catalog.keys(), (name) => [name.toLowerCase(), name]),
)
const triedFontsKey = 'weather-hud:tried-fonts:v1'

export function googleFontStylesheet(family: string) {
  if (family === defaultAppearance.baseFont) return undefined
  const font = catalog.get(family)
  const weightAxis = font?.axes?.find((axis) => axis.tag === 'wght')
  let selector = family
  if (weightAxis) {
    selector += `:wght@${weightAxis.min}..${weightAxis.max}`
  } else if (font) {
    const weights = font.weights
      .map(Number)
      .filter(Number.isFinite)
      .sort((a, b) => a - b)
    if (weights.length) selector += `:wght@${weights.join(';')}`
  }
  return (
    'https://fonts.googleapis.com/css2?' +
    new URLSearchParams({
      family: selector,
      display: 'swap',
    })
  )
}

export function mountGoogleFontPicker(
  host: HTMLElement,
  signal: AbortSignal,
  get: () => string,
  set: (value: string) => void,
) {
  const doc = host.ownerDocument
  const label = doc.createElement('label')
  label.className = 'dp-row'
  const input = doc.createElement('input')
  input.type = 'text'
  input.spellcheck = false
  const list = doc.createElement('datalist')
  list.id = 'weather-google-fonts'
  input.setAttribute('list', list.id)

  const historyRow = doc.createElement('label')
  historyRow.className = 'dp-row'
  const history = doc.createElement('select')
  historyRow.append('Tried fonts', history)
  const tried = new Map<string, string>()

  function remember(value: string) {
    const name = value.trim().replace(/\s+/g, ' ') || defaultAppearance.baseFont
    const key = name.toLowerCase()
    const existing = tried.get(key)
    if (existing) return existing
    const family = names.get(key) ?? name
    tried.set(key, family)
    const option = doc.createElement('option')
    option.value = option.textContent = family
    history.append(option)
    if (tried.size === 2) host.append(historyRow)
    return family
  }

  function readHistory() {
    try {
      const saved: unknown = JSON.parse(
        doc.defaultView?.localStorage.getItem(triedFontsKey) ?? '[]',
      )
      if (Array.isArray(saved)) {
        for (const family of saved) {
          if (typeof family === 'string' && family.trim()) remember(family)
        }
      }
    } catch {
      // Keep the picker usable when storage is unavailable.
    }
  }

  function selectFont(value: string) {
    readHistory()
    const family = remember(value)
    input.value = history.value = family
    try {
      doc.defaultView?.localStorage.setItem(
        triedFontsKey,
        JSON.stringify([...tried.values()]),
      )
    } catch {
      // The choices are still available for this session.
    }
    set(family)
  }

  input.addEventListener(
    'focus',
    () => {
      const options = doc.createDocumentFragment()
      for (const family of catalog.keys()) {
        const option = doc.createElement('option')
        option.value = family
        options.append(option)
      }
      list.append(options)
    },
    { once: true, signal },
  )
  input.addEventListener('change', () => selectFont(input.value), { signal })
  history.addEventListener('change', () => selectFont(history.value), { signal })
  label.append('Base font', input)
  host.append(label, list)
  readHistory()
  function refresh(except?: HTMLInputElement) {
    const family = remember(get())
    if (except !== input && input.value !== family) input.value = family
    if (history.value !== family) history.value = family
  }
  refresh()
  return { refresh }
}
