'use client'

import { useLayoutEffect, useRef } from 'react'
import { Icon } from '@/components/Icon'
import type { HudAppearance } from '@/lib/hud-appearance'
import type { IconPosition, LabelPosition } from './TemperatureCurveChart'
import { googleFontStylesheet } from './google-font-picker'
import { mountWeatherPanel } from './mount-weather-panel'

export interface DevPanelProps extends HudAppearance {
  onAppearanceChange: (patch: Partial<HudAppearance>) => void
  canRandomize: boolean
  onRandomizeForecast: () => void
  selectedHour: number
  onSelectedHourChange: (hour: number) => void
  temperatureOffset: number
  onTemperatureOffsetChange: (value: number) => void
  labelPosition: LabelPosition
  onLabelPositionChange: (position: LabelPosition) => void
  iconPosition: IconPosition
  onIconPositionChange: (position: IconPosition) => void
  markerJoinRounding: number
  onMarkerJoinRoundingChange: (value: number) => void
  hideRepeatedIcons: boolean
  onHideRepeatedIconsChange: (hide: boolean) => void
  smoothing: number
  onSmoothingChange: (value: number) => void
  lineThickness: number
  onLineThicknessChange: (value: number) => void
  aqiOffset: number
  onAqiOffsetChange: (value: number) => void
  textShadow: string
  onTextShadowChange: (value: string) => void
}

export function DevPanel(props: DevPanelProps) {
  const host = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const model = useRef(props)
  const panel = useRef<ReturnType<typeof mountWeatherPanel> | null>(null)
  const fontUrl = googleFontStylesheet(props.baseFont)

  function reportFontError(link: HTMLLinkElement) {
    if (link.isConnected) {
      panel.current?.message(
        `Couldn’t load ${props.baseFont}. Check the font name or your connection.`,
      )
    }
  }

  useLayoutEffect(() => {
    model.current = props
    panel.current?.refresh(
      document.activeElement instanceof HTMLInputElement
        ? document.activeElement
        : undefined,
    )
  }, [props])

  useLayoutEffect(() => {
    const root = host.current
    const button = trigger.current
    if (!root || !button) return
    const mounted = mountWeatherPanel(
      root,
      () => model.current,
      (hidden: boolean) => {
        root.style.visibility = hidden ? 'hidden' : ''
        button.hidden = hidden
      },
    )
    panel.current = mounted
    return () => {
      mounted.dispose()
      panel.current = null
    }
  }, [])

  return (
    <>
      {fontUrl && (
        <link
          key={fontUrl}
          rel="stylesheet"
          href={fontUrl}
          onError={(event) => reportFontError(event.currentTarget)}
          onLoad={(event) => {
            const link = event.currentTarget
            void document.fonts
              .load(`600 16px ${JSON.stringify(props.baseFont)}`, 'Now 12°')
              .catch(() => reportFontError(link))
          }}
        />
      )}
      <button
        type="button"
        ref={trigger}
        aria-label="Dev panel"
        popoverTarget="weather-dev-panel"
        className="border-foreground/30 bg-background/80 fixed right-2 bottom-2 z-50 grid size-10 place-items-center rounded-full border opacity-60 hover:opacity-100"
      >
        <Icon
          name="gear"
          className="text-sm"
        />
      </button>
      <div
        id="weather-dev-panel"
        popover="auto"
        role="dialog"
        aria-label="Weather settings"
        ref={host}
        className="fixed inset-auto right-2 bottom-14 m-0 max-h-[82vh] w-[min(360px,95vw)] overflow-auto rounded border border-white/20 bg-[#191b1e] text-white shadow-lg"
      />
    </>
  )
}
