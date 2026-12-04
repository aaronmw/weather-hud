import {
  useEffect,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react'
import { twJoin } from 'tailwind-merge'
import { conditionIconNames } from '@/lib/condition-icons'
import { conditionIconVariant, type HudAppearance } from '@/lib/hud-appearance'
import { ChartLabel } from './ChartLabel'
import { Icon } from './Icon'
import styles from './TemperatureCurveChart.module.css'

function shuffledIcons() {
  const icons = [...conditionIconNames]
  for (let i = icons.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const swap = icons[i]
    icons[i] = icons[j]
    icons[j] = swap
  }
  return icons
}

// The order stays fixed for the lifetime of this loading screen.
const subscribeToOrder = () => () => {}
const serverOrder = () => conditionIconNames

export function LoadingConditionMarker({
  appearance,
  animated,
}: {
  appearance: HudAppearance
  animated: boolean
}) {
  const { loadingIntervalMs, loadingCrossfadeMs } = appearance
  // Use the same initial glyph for server rendering and hydration.
  const [clientOrder] = useState(shuffledIcons)
  const icons = useSyncExternalStore(
    subscribeToOrder,
    () => clientOrder,
    serverOrder,
  )
  const [step, setStep] = useState(0)
  useEffect(() => {
    if (!animated) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let timer: number | undefined
    function sync() {
      window.clearInterval(timer)
      if (!motion.matches)
        timer = window.setInterval(
          () => setStep((s) => s + 1),
          loadingIntervalMs,
        )
    }
    sync()
    motion.addEventListener('change', sync)
    return () => {
      window.clearInterval(timer)
      motion.removeEventListener('change', sync)
    }
  }, [animated, loadingIntervalMs])

  const fade = animated && step > 0 && loadingCrossfadeMs > 0
  const variant = conditionIconVariant(appearance)
  return (
    <div
      className={styles.loading}
      role="status"
      style={
        {
          '--condition-marker-size': `${appearance.conditionMarkerSize}px`,
          '--condition-icon-scale': appearance.conditionIconScale / 100,
          '--trend-stroke': `${appearance.trendStrokeWidth}px`,
          '--loading-fade': `${Math.min(loadingCrossfadeMs, loadingIntervalMs)}ms`,
        } as CSSProperties
      }
    >
      <span className="sr-only">Loading forecast…</span>
      <ChartLabel
        className={styles.icon}
        circle={appearance.iconCircles}
        aria-hidden
      >
        <span
          key={step}
          className={styles.loadingGlyphs}
        >
          {fade && (
            <Icon
              name={icons[(step - 1) % icons.length]}
              variant={variant}
              className={twJoin(styles.iconGlyph, styles.fadeOut)}
            />
          )}
          <Icon
            name={icons[step % icons.length]}
            variant={variant}
            className={twJoin(styles.iconGlyph, fade && styles.fadeIn)}
          />
        </span>
      </ChartLabel>
    </div>
  )
}
