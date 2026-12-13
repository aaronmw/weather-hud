import { mountPanel } from '@aaronmw/dev-panel'
import { hudSettingsCopy } from '@/lib/hud-settings'
import { forecastPreviewFields } from './forecast-preview-fields'
import {
  animationKeys,
  animationLabels,
  hudSizeRange,
  conditionMarkerSizeRange,
  iconScaleRange,
  timeSizeRange,
  fontWeightRange,
  colonBlinkRateRange,
  loadingIntervalRange,
  loadingCrossfadeRange,
  maxMarkerJoinRounding,
  maxSeamBlend,
  weatherFpsRange,
  maxTrendStrokeWidth,
  trendColorLimitRange,
} from '@/lib/hud-appearance'
import { hudColorKeys, hudColorTokens, markerPalettes } from '@/lib/hud-colors'
import { mountGoogleFontPicker } from './google-font-picker'

export { getPanelLauncherProps } from '@aaronmw/dev-panel'

/**
 * @param {HTMLElement} root
 * @param {() => import('./DevPanel').DevPanelProps} model
 * @param {(hidden: boolean) => void} onScreenshotChange
 */
export function mountWeatherPanel(root, model, onScreenshotChange) {
  const appearanceNumber = (
    id,
    label,
    range = hudSizeRange,
    unit = 'px',
    step = 1,
  ) => ({
    kind: 'number',
    id,
    label,
    ...range,
    step,
    unit,
    get: () => model()[id],
    set: (value) => model().onAppearanceChange({ [id]: value }),
  })
  const colorField = (key) => ({
    kind: 'color',
    alpha: true,
    id: `color-${key}`,
    label: hudColorTokens[key][0],
    get: () => model().colors[key],
    set: (value) => model().onColorChange(key, value),
  })
  const fields = [
    {
      kind: 'group',
      id: 'markers',
      label: 'Markers',
      fields: [
        ...markerPalettes.map(({ toggle, label }) => ({
          kind: 'toggle',
          id: toggle,
          label,
          get: () => model()[toggle],
          set: (value) => model().onAppearanceChange({ [toggle]: value }),
        })),
        {
          kind: 'toggle',
          id: 'hide-repeats',
          label: 'Don’t repeat condition icons',
          get: () => model().hideRepeatedIcons,
          set: (value) => model().onHideRepeatedIconsChange(value),
        },
        {
          kind: 'choice',
          id: 'icon-position',
          label: 'Icon position',
          choices: [
            { value: 'bottom', label: 'Bottom row' },
            { value: 'opposite', label: 'Opposite temperatures' },
            { value: 'marker', label: 'On the trend line' },
          ],
          get: () => model().iconPosition,
          set: (value) => model().onIconPositionChange(value),
        },
        appearanceNumber(
          'conditionMarkerSize',
          'Condition marker size',
          conditionMarkerSizeRange,
        ),
        appearanceNumber(
          'conditionIconScale',
          'Condition icon scale',
          iconScaleRange,
          '%',
        ),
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
        },
      ],
    },
    {
      kind: 'group',
      id: 'raindrops',
      label: 'POP markers and badges',
      fields: [
        appearanceNumber('rainMarkerSize', 'POP marker size'),
        appearanceNumber(
          'popMarkerIconScale',
          'POP marker icon scale',
          iconScaleRange,
          '%',
        ),
        appearanceNumber('rainBadgeSize', 'POP badge size'),
        appearanceNumber(
          'popBadgeIconScale',
          'POP badge icon scale',
          iconScaleRange,
          '%',
        ),
      ],
    },
    {
      kind: 'group',
      id: 'appearance',
      label: 'Typography',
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
        appearanceNumber('fontWeight', 'Font weight', fontWeightRange, ''),
        appearanceNumber('timeSize', 'Time size', timeSizeRange, 'px', 0.1),
        appearanceNumber(
          'colonBlinkRate',
          'Colon blink rate',
          colonBlinkRateRange,
          'Hz',
          0.1,
        ),
        appearanceNumber('tempSize', 'Temp size'),
        appearanceNumber(
          'minusSignScale',
          'Minus sign scale',
          { min: 0, max: 200 },
          '%',
        ),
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
          kind: 'toggle',
          id: 'show-bezier-handles',
          label: 'Show Bézier points and handles',
          get: () => model().showBezierHandles,
          set: (value) => model().onShowBezierHandlesChange(value),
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
        appearanceNumber(
          'projectionFadeDistance',
          'Projection fade distance',
          { min: 0, max: 100 },
          '%',
        ),
        {
          ...appearanceNumber(
            'projectionEndOpacity',
            'Projection end opacity',
            { min: 0, max: 100 },
            '%',
          ),
          disabled: () => model().projectionFadeDistance === 0,
        },
        {
          kind: 'number',
          id: 'trend-stroke-width',
          label: 'Stroke width',
          min: 0,
          max: maxTrendStrokeWidth,
          step: 1,
          unit: 'px',
          get: () => model().trendStrokeWidth,
          set: (trendStrokeWidth) =>
            model().onAppearanceChange({ trendStrokeWidth }),
        },
      ],
    },
    {
      kind: 'group',
      id: 'animations',
      label: 'Animations',
      fields: [
        appearanceNumber('fps', 'Animation FPS', weatherFpsRange, 'fps'),
        ...animationKeys.map((key) => ({
          kind: 'toggle',
          id: `animate-${key}`,
          label: animationLabels[key],
          get: () => model().animations[key],
          set: (value) => model().onAnimationChange(key, value),
        })),
      ],
    },
    {
      kind: 'group',
      id: 'conditions',
      label: 'Weather background',
      fields: [
        {
          kind: 'number',
          id: 'seam-blend',
          label: 'Seam blur',
          min: 0,
          max: maxSeamBlend,
          step: 1,
          unit: '%',
          get: () => model().seamBlend,
          set: (seamBlend) => model().onAppearanceChange({ seamBlend }),
        },
      ],
    },
    {
      kind: 'group',
      id: 'loading',
      label: 'Loading marker',
      fields: [
        appearanceNumber(
          'loadingIntervalMs',
          'Icon interval',
          loadingIntervalRange,
          'ms',
          50,
        ),
        appearanceNumber(
          'loadingCrossfadeMs',
          'Crossfade duration',
          loadingCrossfadeRange,
          'ms',
          50,
        ),
      ],
    },
    {
      kind: 'group',
      id: 'preview',
      label: 'Forecast preview',
      fields: forecastPreviewFields(model),
    },
    {
      kind: 'group',
      id: 'colors',
      label: 'Colours',
      fields: [
        {
          kind: 'choice',
          id: 'trend-color-mode',
          label: 'Line colour',
          choices: [
            { value: 'solid', label: 'Solid' },
            { value: 'temperature', label: 'By temperature' },
          ],
          get: () => model().trendColorMode,
          set: (trendColorMode) =>
            model().onAppearanceChange({ trendColorMode }),
        },
        {
          ...appearanceNumber(
            'trendColorLimit',
            'Temperature limit (±)',
            trendColorLimitRange,
            '°C',
          ),
          disabled: () => model().trendColorMode !== 'temperature',
        },
        {
          kind: 'toggle',
          id: 'connect-marker-colors',
          label: 'Connect marker colours',
          get: () => model().connectMarkerColors,
          set: (connectMarkerColors) =>
            model().onAppearanceChange({ connectMarkerColors }),
        },
        ...hudColorKeys.map(colorField),
      ],
    },
  ]
  const panel = mountPanel(root, {
    title: 'Weather HUD',
    fields,
    onScreenshotChange,
    copyChanges: hudSettingsCopy,
  })
  return panel
}
