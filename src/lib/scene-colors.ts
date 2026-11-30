import {
  colorAlpha,
  hudColorTokens,
  type HudColorKey,
  type HudColors,
} from './hud-colors'

// Each weight is an affine function of the source pixel's sRGB channels.
// The matrix adds the chosen colour change in proportion to that weight.
// Alpha, texture detail, and channels unrelated to a swatch pass through.
type Weight = readonly [
  red: number,
  green: number,
  blue: number,
  offset: number,
]
type Stop = readonly [HudColorKey, Weight]
const solid: Weight = [0, 0, 0, 1]

function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
}

function remaining(...weights: Weight[]): Weight {
  return weights.reduce<Weight>(
    (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2], a[3] - b[3]],
    solid,
  )
}

function skyRamp(sky: HudColorKey, horizon: HudColorKey): Stop[] {
  // Red increases monotonically from zenith to horizon in both day textures.
  const top = rgb(hudColorTokens[sky][1])[0]
  const span = rgb(hudColorTokens[horizon][1])[0] - top
  const towardHorizon: Weight = [1 / span, 0, 0, -top / span]
  return [
    [sky, remaining(towardHorizon)],
    [horizon, towardHorizon],
  ]
}

// In the night texture the sky is blue and stars are neutral. Blue minus
// red isolates the horizon, while red carries the brightness of the stars.
const nightBlue = rgb(hudColorTokens['night-horizon'][1])[2]
const nightHorizon: Weight = [-1 / nightBlue, 0, 1 / nightBlue, 0]
const stars: Weight = [1, 0, 0, 0]

const layers = {
  day: skyRamp('day-sky', 'day-horizon'),
  'day-cloudy': skyRamp('overcast-sky', 'overcast-horizon'),
  night: [
    ['night-sky', remaining(nightHorizon, stars)],
    ['night-horizon', nightHorizon],
    ['stars', stars],
  ],
  'lens-flare': [['sunlight', solid]],
  clouds: [['clouds', solid]],
  'sky-stormy': [['storm', solid]],
  lightning: [['lightning', solid]],
} satisfies Record<string, Stop[]>

type TextureLayerId = keyof typeof layers
export type SceneLayerId = TextureLayerId | 'rain' | 'snow'

interface ScenePaint {
  matrix?: string
  opacity?: number
  gradient?: string
}

export function scenePaints(colors: HudColors) {
  const result: Partial<Record<SceneLayerId, ScenePaint>> = {}
  for (const layer of Object.keys(layers) as TextureLayerId[]) {
    const stops: Stop[] = layers[layer]
    if (
      stops.every(
        ([key]) =>
          colors[key].slice(0, 7) === hudColorTokens[key][1] &&
          colorAlpha(colors[key]) === 1,
      )
    )
      continue

    // The sky tiles are vertical ramps. When an endpoint is transparent,
    // let CSS interpolate the two RGBA stops in premultiplied colour space.
    if (
      stops.length > 1 &&
      stops.some(([key]) => colorAlpha(colors[key]) < 1)
    ) {
      const [[sky], [horizon]] = stops
      const gradient = `linear-gradient(${colors[sky]}, ${colors[horizon]})`
      const paint: ScenePaint = { gradient }
      if (layer === 'night') {
        // The red channel in the original night tile contains its star mask.
        // Composite the stars separately so a hidden star reveals the local sky.
        const [r, g, b] = rgb(colors.stars)
        const a = colorAlpha(colors.stars)
        paint.matrix = `0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} ${a} 0 0 0 0`
      }
      result[layer] = paint
      continue
    }

    const paint: ScenePaint = {}
    if (stops.length === 1) paint.opacity = colorAlpha(colors[stops[0][0]])
    if (
      stops.some(([key]) => colors[key].slice(0, 7) !== hudColorTokens[key][1])
    ) {
      const matrix = [
        1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0,
      ]
      for (const [key, weight] of stops) {
        const source = rgb(hudColorTokens[key][1])
        rgb(colors[key]).forEach((channel, row) => {
          const delta = channel - source[row]
          const start = row * 5
          matrix[start] += delta * weight[0]
          matrix[start + 1] += delta * weight[1]
          matrix[start + 2] += delta * weight[2]
          matrix[start + 4] += delta * weight[3]
        })
      }
      paint.matrix = matrix.join(' ')
    }
    result[layer] = paint
  }
  return result
}
