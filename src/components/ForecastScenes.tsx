'use client'

import Image from 'next/image'
import { type ReactElement, useEffect, useId, useMemo, useRef } from 'react'
import type { HudColors } from '@/lib/hud-colors'
import { scenePaints, type SceneLayerId } from '@/lib/scene-colors'
import { getConditionPresentation } from '@/lib/condition-icons'
import { twJoin } from 'tailwind-merge'
import type { IconVariant } from './Icon/types'
import { PrecipitationScene } from './PrecipitationScene'
import styles from './TemperatureCurveChart.module.css'

const CLOUD_LAYER_WIDTH_CQH = (2782 / 1954) * 100
const LIGHTNING_LAYER_WIDTH_CQH = (739 / 977) * 100
const CLOUD_DRIFT_DURATION_SECONDS = 150
const LIGHTNING_MIN_INTERVAL_MS = 3_000
const LIGHTNING_MAX_INTERVAL_MS = 6_000

const CLOUD_DRIFT_SPRITES = [
  { id: 'base', timelineOffsetPercent: 50 },
  {
    id: 'bottom-right-small',
    scaleClassName: 'origin-bottom-right scale-30',
    timelineOffsetPercent: 25,
  },
  {
    id: 'top-left-small',
    scaleClassName: 'origin-top-left scale-55',
    timelineOffsetPercent: 75,
  },
]

interface ColumnSceneRun {
  layer: SceneLayerDefinition
  startIndex: number
  endIndex: number
}

interface SceneLayerDefinition {
  id: SceneLayerId
  renderElement: (
    animated: boolean,
    hourCount: number,
    variant: IconVariant,
  ) => ReactElement
}

function TiledSceneLayer({ src }: { src: string }) {
  return (
    <div
      className={styles.sky}
      style={{ backgroundImage: `url(${src})` }}
    />
  )
}

function CloudDriftSprite({
  animated,
  scaleClassName,
  timelineOffsetPercent,
}: {
  animated: boolean
  scaleClassName?: string
  timelineOffsetPercent: number
}) {
  return (
    <span
      className={twJoin(
        'absolute top-0 bottom-0 left-0',
        animated && 'weather-cloud-drift',
      )}
      style={{
        animationDelay: animated
          ? `-${(CLOUD_DRIFT_DURATION_SECONDS * timelineOffsetPercent) / 100}s`
          : undefined,
        width: `${CLOUD_LAYER_WIDTH_CQH}cqh`,
      }}
    >
      <span className={twJoin('absolute inset-0', scaleClassName)}>
        <Image
          src="/clouds-low.png"
          alt=""
          fill
          sizes={`${CLOUD_LAYER_WIDTH_CQH}cqh`}
          className="object-fill"
        />
      </span>
    </span>
  )
}

function CloudSceneLayer({ animated }: { animated: boolean }) {
  return (
    <div className="weather-cloud-fade-in [container-type:size] absolute inset-0 overflow-hidden">
      {[0, 50].flatMap((phaseOffset) =>
        CLOUD_DRIFT_SPRITES.map((sprite) => (
          <CloudDriftSprite
            key={`${sprite.id}-${phaseOffset}`}
            animated={animated}
            scaleClassName={sprite.scaleClassName}
            timelineOffsetPercent={
              (sprite.timelineOffsetPercent + phaseOffset) % 100
            }
          />
        )),
      )}
    </div>
  )
}

function LensFlareSceneLayer() {
  return (
    <div className="absolute inset-0 overflow-hidden">
      <Image
        src="/lens-flare.png"
        alt=""
        fill
        sizes="100vw"
        className="object-cover opacity-70 mix-blend-screen"
      />
    </div>
  )
}

function getRandomLightningDelayMs(): number {
  return (
    LIGHTNING_MIN_INTERVAL_MS +
    Math.random() * (LIGHTNING_MAX_INTERVAL_MS - LIGHTNING_MIN_INTERVAL_MS)
  )
}

function LightningSceneLayer() {
  const strikeRef = useRef<HTMLSpanElement>(null)
  const afterglowRef = useRef<HTMLSpanElement>(null)
  const flashRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    let timeoutId: number | null = null

    function triggerStrike() {
      const strikeEl = strikeRef.current
      const afterglowEl = afterglowRef.current
      const flashEl = flashRef.current
      if (strikeEl && afterglowEl && flashEl) {
        strikeEl.style.left = `${Math.random() * 100}%`
        afterglowEl.classList.remove('weather-lightning-afterglow')
        flashEl.classList.remove('weather-lightning-flash')
        void afterglowEl.offsetWidth
        afterglowEl.classList.add('weather-lightning-afterglow')
        flashEl.classList.add('weather-lightning-flash')
      }
      scheduleStrike()
    }

    function scheduleStrike() {
      timeoutId = window.setTimeout(() => {
        triggerStrike()
      }, getRandomLightningDelayMs())
    }

    scheduleStrike()
    return () => {
      if (timeoutId != null) window.clearTimeout(timeoutId)
    }
  }, [])

  return (
    <div className="[container-type:size] absolute inset-0 overflow-hidden">
      <span
        ref={strikeRef}
        className="absolute top-0 bottom-0 -translate-x-1/2"
        style={{
          left: '50%',
          width: `${LIGHTNING_LAYER_WIDTH_CQH}cqh`,
        }}
      >
        <span
          ref={afterglowRef}
          className="absolute inset-0 opacity-0"
        >
          <Image
            src="/lightning-afterglow.png"
            alt=""
            fill
            sizes={`${LIGHTNING_LAYER_WIDTH_CQH}cqh`}
            className="object-fill"
          />
        </span>
        <span
          ref={flashRef}
          className="absolute inset-0 opacity-0"
        >
          <Image
            src="/lightning-flash.png"
            alt=""
            fill
            sizes={`${LIGHTNING_LAYER_WIDTH_CQH}cqh`}
            className="object-fill"
          />
        </span>
      </span>
    </div>
  )
}

const SCENE_LAYERS = {
  night: {
    id: 'night',
    renderElement: () => <TiledSceneLayer src="/night.png" />,
  },
  day: {
    id: 'day',
    renderElement: () => <TiledSceneLayer src="/day.png" />,
  },
  lensFlare: {
    id: 'lens-flare',
    renderElement: () => <LensFlareSceneLayer />,
  },
  dayCloudy: {
    id: 'day-cloudy',
    renderElement: () => <TiledSceneLayer src="/day-cloudy.png" />,
  },
  clouds: {
    id: 'clouds',
    renderElement: (animated) => <CloudSceneLayer animated={animated} />,
  },
  skyStormy: {
    id: 'sky-stormy',
    renderElement: () => <TiledSceneLayer src="/sky-stormy.png" />,
  },
  rain: {
    id: 'rain',
    renderElement: (animated, hourCount, variant) => (
      <PrecipitationScene
        kind="rain"
        animated={animated}
        hourCount={hourCount}
        variant={variant}
      />
    ),
  },
  snow: {
    id: 'snow',
    renderElement: (animated, hourCount, variant) => (
      <PrecipitationScene
        kind="snow"
        animated={animated}
        hourCount={hourCount}
        variant={variant}
      />
    ),
  },
  lightning: {
    id: 'lightning',
    renderElement: () => <LightningSceneLayer />,
  },
} satisfies Record<string, SceneLayerDefinition>

const BASE_SKIES: SceneLayerDefinition[] = [
  SCENE_LAYERS.night,
  SCENE_LAYERS.day,
  SCENE_LAYERS.dayCloudy,
]

const WEATHER_EFFECTS = [
  SCENE_LAYERS.lensFlare,
  SCENE_LAYERS.clouds,
  SCENE_LAYERS.skyStormy,
  SCENE_LAYERS.rain,
  SCENE_LAYERS.snow,
  SCENE_LAYERS.lightning,
]

interface SceneHour {
  iconCode: string
  condition: string
  isDaylight: boolean
}
function getColumnSceneLayers(label: SceneHour): SceneLayerDefinition[] {
  const condition = getConditionPresentation(label.iconCode, label.condition)
  const layers: SceneLayerDefinition[] = []

  if (label.isDaylight) {
    layers.push(
      condition.usesDayCloudySky ? SCENE_LAYERS.dayCloudy : SCENE_LAYERS.day,
    )
    if (condition.showsLensFlare) layers.push(SCENE_LAYERS.lensFlare)
  } else {
    layers.push(SCENE_LAYERS.night)
  }
  if (condition.hasClouds) layers.push(SCENE_LAYERS.clouds)
  if (condition.showsStormSky) layers.push(SCENE_LAYERS.skyStormy)
  if (condition.showsRain) layers.push(SCENE_LAYERS.rain)
  if (condition.showsSnow) layers.push(SCENE_LAYERS.snow)
  if (condition.showsLightning) layers.push(SCENE_LAYERS.lightning)

  return layers
}

function getColumnSceneRuns(labelData: SceneHour[]): ColumnSceneRun[] {
  const layerSets = labelData.map((label) => {
    return new Set(getColumnSceneLayers(label).map((layer) => layer.id))
  })

  function runsFor(layer: SceneLayerDefinition) {
    const runs: ColumnSceneRun[] = []
    let index = 0
    while (index < layerSets.length) {
      if (!layerSets[index].has(layer.id)) {
        index += 1
        continue
      }
      const startIndex = index
      while (
        index + 1 < layerSets.length &&
        layerSets[index + 1].has(layer.id)
      ) {
        index += 1
      }
      runs.push({ layer, startIndex, endIndex: index })
      index += 1
    }
    return runs
  }

  // An incoming sky fades over the previous, fully opaque sky.
  const skies = BASE_SKIES.flatMap(runsFor).sort(
    (a, b) => a.startIndex - b.startIndex,
  )
  return [...skies, ...WEATHER_EFFECTS.flatMap(runsFor)]
}

export function ForecastScenes({
  hours,
  animated,
  colors,
  iconVariant,
}: {
  hours: SceneHour[]
  iconVariant: IconVariant
  animated: boolean
  colors: HudColors
}) {
  const filterId = useId()
  const paints = useMemo(() => scenePaints(colors), [colors])
  return (
    <div
      className={styles.scenes}
      aria-hidden
      style={{
        gridTemplateColumns: `var(--bleed-x) repeat(${hours.length || 1}, minmax(0, 1fr)) var(--bleed-x)`,
      }}
    >
      {Object.values(paints).some((paint) => paint.matrix) && (
        <svg
          className="absolute size-0"
          aria-hidden
          focusable="false"
        >
          <defs>
            {Object.entries(paints).map(
              ([layer, { matrix }]) =>
                matrix && (
                  <filter
                    key={layer}
                    id={`${filterId}-${layer}`}
                    colorInterpolationFilters="sRGB"
                    x="0%"
                    y="0%"
                    width="100%"
                    height="100%"
                  >
                    <feColorMatrix
                      type="matrix"
                      values={matrix}
                    />
                  </filter>
                ),
            )}
          </defs>
        </svg>
      )}
      {getColumnSceneRuns(hours).map(({ layer, startIndex, endIndex }) => {
        const paint = paints[layer.id]
        return (
          <div
            key={`${layer.id}-${startIndex}`}
            className={styles.sceneRun}
            data-blend-left={startIndex > 0 || undefined}
            data-blend-right={endIndex < hours.length - 1 || undefined}
            data-base-sky={BASE_SKIES.includes(layer) || undefined}
            style={{
              gridColumnStart: startIndex === 0 ? 1 : startIndex + 2,
              gridColumnEnd: endIndex === hours.length - 1 ? -1 : endIndex + 3,
            }}
          >
            {paint?.gradient && (
              <div
                className="absolute inset-0"
                style={{ backgroundImage: paint.gradient }}
              />
            )}
            {(!paint?.gradient || layer.id === 'night') && (
              <div
                className="absolute inset-0"
                style={{
                  opacity: paint?.opacity,
                  filter: paint?.matrix
                    ? `url(#${filterId}-${layer.id})`
                    : undefined,
                }}
              >
                {layer.renderElement(
                  animated,
                  endIndex - startIndex + 1,
                  iconVariant,
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
