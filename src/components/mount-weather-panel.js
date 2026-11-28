// The local development build resolves these imports to the same shared panel as the games.
import { mountPanel } from '@aaronmw/dev-panel'
import '@aaronmw/dev-panel/style.css'
import { NUM_FORECASTED_HOURS } from '@/lib/config'
import { hudSizeRange, maxMarkerJoinRounding } from '@/lib/hud-appearance'
import { mountGoogleFontPicker } from './google-font-picker'

/**
 * @param {HTMLElement} root
 * @param {() => import('./DevPanel').DevPanelProps} model
 * @param {(hidden: boolean) => void} onScreenshotChange
 */
export function mountWeatherPanel(root, model, onScreenshotChange) {
  const sizeField = (id, label) => ({
    kind: 'number',
    id,
    label,
    ...hudSizeRange,
    step: 1,
    unit: 'px',
    get: () => model()[id],
    set: (value) => model().onAppearanceChange({ [id]: value }),
  })
  const fields = [
    {
      kind: 'group',
      id: 'appearance',
      label: 'Appearance',
      fields: [
        {
          kind: 'custom',
          id: 'base-font',
          label: 'Base font',
          mount: (host, signal) =>
            mountGoogleFontPicker(
              host,
              signal,
              () => model().baseFont,
              (baseFont) => {
                panel.message('')
                model().onAppearanceChange({ baseFont })
              },
            ),
        },
        sizeField('hourSize', 'Hour size'),
        {
          kind: 'number',
          id: 'number-size-increase',
          label: 'Number size increase',
          min: 1,
          max: 2,
          step: 0.01,
          unit: '×',
          get: () => model().numberSizeIncrease,
          set: (numberSizeIncrease) =>
            model().onAppearanceChange({ numberSizeIncrease }),
        },
        sizeField('tempSize', 'Temp size'),
        sizeField('conditionIconSize', 'Condition icon size'),
        ...[
          ['hourCircles', 'Hour circles'],
          ['tempCircles', 'Temperature circles'],
        ].map(([id, label]) => ({
          kind: 'toggle',
          id,
          label,
          get: () => model()[id],
          set: (value) => model().onAppearanceChange({ [id]: value }),
        })),
        {
          kind: 'choice',
          id: 'icon-weight',
          label: 'Icon weight',
          choices: [
            { value: 'thin', label: 'Thin' },
            { value: 'light', label: 'Light' },
            { value: 'regular', label: 'Regular' },
            { value: 'solid', label: 'Solid' },
          ],
          get: () => model().iconWeight,
          set: (iconWeight) => model().onAppearanceChange({ iconWeight }),
        },
        {
          kind: 'toggle',
          id: 'sharp-icons',
          label: 'Sharp icons',
          get: () => model().sharpIcons,
          set: (sharpIcons) => model().onAppearanceChange({ sharpIcons }),
        },
      ],
    },
    {
      kind: 'group',
      id: 'trend',
      label: 'Temperature trend',
      fields: [
        {
          kind: 'choice',
          id: 'label-position',
          label: 'Temperature labels',
          choices: [
            { value: 'above', label: 'Above the line' },
            { value: 'below', label: 'Below the line' },
          ],
          get: () => model().labelPosition,
          set: (value) => model().onLabelPositionChange(value),
        },
        {
          kind: 'number',
          id: 'smoothing',
          label: 'Line smoothing',
          min: 0,
          max: 100,
          step: 1,
          unit: '%',
          get: () => model().smoothing,
          set: (value) => model().onSmoothingChange(value),
        },
        {
          kind: 'number',
          id: 'thickness',
          label: 'Line thickness',
          min: 0,
          max: 100,
          step: 1,
          unit: 'px',
          get: () => model().lineThickness,
          set: (value) => model().onLineThicknessChange(value),
        },
      ],
    },
    {
      kind: 'group',
      id: 'conditions',
      label: 'Conditions',
      fields: [
        {
          kind: 'choice',
          id: 'icon-position',
          label: 'Condition icons',
          choices: [
            { value: 'bottom', label: 'Bottom row' },
            { value: 'opposite', label: 'Opposite temperatures' },
            { value: 'marker', label: 'As line markers' },
          ],
          get: () => model().iconPosition,
          set: (value) => model().onIconPositionChange(value),
        },
        {
          kind: 'number',
          id: 'marker-join-rounding',
          label: 'Marker join rounding',
          min: 0,
          max: maxMarkerJoinRounding,
          step: 1,
          unit: '%',
          get: () => model().markerJoinRounding,
          set: (value) => model().onMarkerJoinRoundingChange(value),
          disabled: () => model().iconPosition !== 'marker',
        },
        {
          kind: 'toggle',
          id: 'hide-repeats',
          label: 'Don’t repeat condition icons',
          get: () => model().hideRepeatedIcons,
          set: (value) => model().onHideRepeatedIconsChange(value),
        },
      ],
    },
    {
      kind: 'group',
      id: 'preview',
      label: 'Forecast preview',
      fields: [
        {
          kind: 'action',
          id: 'randomize',
          label: 'Randomize forecast',
          run: () => model().onRandomizeForecast(),
          disabled: () => !model().canRandomize,
        },
        {
          kind: 'choice',
          id: 'hour',
          label: 'Hour',
          choices: Array.from({ length: NUM_FORECASTED_HOURS + 1 }, (_, i) => ({
            value: String(i),
            label: i === 0 ? 'Now' : `+${i}h`,
          })),
          get: () => String(model().selectedHour),
          set: (value) => model().onSelectedHourChange(Number(value)),
        },
        {
          kind: 'number',
          id: 'temperature-offset',
          label: 'Temperature offset',
          min: -100,
          max: 100,
          step: 1,
          unit: '°',
          get: () => model().temperatureOffset,
          set: (value) => model().onTemperatureOffsetChange(value),
        },
        {
          kind: 'number',
          id: 'aqi-offset',
          label: 'AQI offset',
          min: -500,
          max: 500,
          step: 10,
          get: () => model().aqiOffset,
          set: (value) => model().onAqiOffsetChange(value),
        },
        {
          kind: 'custom',
          id: 'shadow',
          label: 'Text shadow',
          mount(host, signal) {
            const label = host.ownerDocument.createElement('label')
            label.className = 'dp-row'
            const input = host.ownerDocument.createElement('input')
            input.type = 'text'
            input.spellcheck = false
            input.value = model().textShadow
            label.append('Text shadow', input)
            host.append(label)
            input.addEventListener(
              'input',
              () => model().onTextShadowChange(input.value),
              { signal },
            )
            return {
              refresh(except) {
                if (input !== except) input.value = model().textShadow
              },
            }
          },
        },
      ],
    },
  ]
  const panel = mountPanel(root, {
    title: 'Weather HUD',
    fields,
    onScreenshotChange,
    snapshot: () =>
      JSON.stringify(
        Object.fromEntries(
          Object.entries(model()).filter(
            ([name, value]) =>
              typeof value !== 'function' && name !== 'canRandomize',
          ),
        ),
        null,
        2,
      ),
  })
  return panel
}
