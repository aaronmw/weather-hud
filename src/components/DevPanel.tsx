'use client'

import { useLayoutEffect, useRef } from 'react'
import { Icon } from '@/components/Icon'
import type { HudAppearance } from '@/lib/hud-appearance'
import type { HudColorKey, HudColors } from '@/lib/hud-colors'
import type { IconPosition, LabelPosition } from './TemperatureCurveChart'
import { googleFontStylesheet } from './google-font-picker'
import styles from './DevPanel.module.css'
import { twJoin } from 'tailwind-merge'
import { mountWeatherPanel } from './mount-weather-panel'

import type {
  ForecastSlot,
  ForecastEdit,
  ForecastSettings,
} from '@/lib/forecast-preview'

export interface DevPanelProps extends HudAppearance, ForecastSettings {
  colors: HudColors
  onColorChange: (key: HudColorKey, value: string) => void
  onAppearanceChange: (patch: Partial<HudAppearance>) => void
  canRandomize: boolean
  onRandomizeForecast: () => void
  slots: (ForecastSlot | null)[]
  onToggleHour: (index: number) => void
  onEditForecast: (edit: ForecastEdit) => void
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
        className={twJoin(
          styles.popover,
          'fixed inset-auto right-2 bottom-14 m-0 w-[min(360px,95vw)] overflow-hidden rounded border border-white/20 bg-[#191b1e] text-white shadow-lg',
        )}
      />
    </>
  )
}
