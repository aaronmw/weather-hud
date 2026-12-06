import { memo } from 'react'
import {
  animationKeys,
  animationLabels,
  weatherFpsRange,
  type AnimationKey,
  type HudAnimations,
} from '@/lib/hud-appearance'
import { WeatherPanelLauncher } from './WeatherPanelLauncher'

interface Props {
  fps: number
  animations: HudAnimations
  onFpsChange: (fps: number) => void
  onToggle: (key: AnimationKey, enabled: boolean) => void
}

export const AnimationPanel = memo(function AnimationPanel({
  fps,
  animations,
  onFpsChange,
  onToggle,
}: Props) {
  return (
    <details
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !event.currentTarget.open) return
        event.currentTarget.open = false
        event.currentTarget.querySelector('summary')?.focus()
      }}
    >
      <WeatherPanelLauncher summary />
      <section
        aria-label="Animation settings"
        className="fixed right-2 bottom-14 z-50 max-h-[calc(100vh-4rem)] w-[min(20rem,95vw)] overflow-y-auto rounded border border-white/20 bg-[#191b1e] font-sans text-[13px] leading-normal font-normal text-white shadow-lg"
      >
        <h2 className="border-b border-white/15 px-3 py-2 font-semibold">
          Animations
        </h2>
        <div className="flex items-center gap-2 border-b border-white/15 px-3 py-2">
          <label
            htmlFor="weather-motion-fps"
            className="mr-auto"
          >
            Animation FPS
          </label>
          <input
            id="weather-motion-fps"
            type="range"
            {...weatherFpsRange}
            step={1}
            value={fps}
            onChange={(event) => onFpsChange(event.currentTarget.valueAsNumber)}
            className="w-20 accent-[#a5c3db]"
          />
          <input
            aria-label="Exact animation FPS"
            type="number"
            {...weatherFpsRange}
            step={1}
            value={fps}
            onChange={(event) => onFpsChange(event.currentTarget.valueAsNumber)}
            className="w-12 rounded-sm border border-white/20 bg-white/5 px-1 text-right tabular-nums"
          />
        </div>
        {animationKeys.map((key) => (
          <label
            key={key}
            className="flex cursor-pointer items-center justify-between gap-2 px-3 py-1.5 hover:bg-white/5"
          >
            {animationLabels[key]}
            <input
              type="checkbox"
              checked={animations[key]}
              onChange={(event) => onToggle(key, event.currentTarget.checked)}
              className="accent-[#a5c3db]"
            />
          </label>
        ))}
      </section>
    </details>
  )
})
