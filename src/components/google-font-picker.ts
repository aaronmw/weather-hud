import fontData from 'next/dist/compiled/@next/font/dist/google/font-data.json'
import { defaultAppearance } from '@/lib/hud-appearance'

// This catalog ships with next/font and is only imported by the dev panel.
const catalog = new Map<string, { weights: string[] }>(Object.entries(fontData))
const names = new Map(
  Array.from(catalog.keys(), (name) => [name.toLowerCase(), name]),
)

export function googleFontStylesheet(family: string) {
  if (family === defaultAppearance.baseFont) return undefined
  const weights = catalog
    .get(family)
    ?.weights.map(Number)
    .filter(Number.isFinite)
  let selector = family
  if (weights?.length) {
    const nearest = (target: number) =>
      weights.reduce((best, weight) =>
        Math.abs(weight - target) < Math.abs(best - target) ? weight : best,
      )
    const selected = new Set([nearest(400), nearest(600)])
    selector += `:wght@${Array.from(selected).join(';')}`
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
  input.value = get()
  const list = doc.createElement('datalist')
  list.id = 'weather-google-fonts'
  input.setAttribute('list', list.id)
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
  input.addEventListener(
    'change',
    () => {
      const typed = input.value.trim().replace(/\s+/g, ' ')
      input.value =
        names.get(typed.toLowerCase()) ?? (typed || defaultAppearance.baseFont)
      set(input.value)
    },
    { signal },
  )
  label.append('Base font', input)
  host.append(label, list)
  return {
    refresh(except?: HTMLInputElement) {
      if (except !== input && input.value !== get()) input.value = get()
    },
  }
}
