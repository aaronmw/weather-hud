import { memo, type CSSProperties } from 'react'
import { Icon } from './Icon'
import type { IconVariant } from './Icon/types'
import styles from './PrecipitationScene.module.css'

interface Props {
  kind: 'rain' | 'snow'
  animated: boolean
  hourCount: number
  variant: IconVariant
}

// Stable positions and phases keep the sky populated when the clock ticks
// or a forecast changes. Density follows the width of the weather run.
export const PrecipitationScene = memo(function PrecipitationScene({
  kind,
  animated,
  hourCount,
  variant,
}: Props) {
  const snow = kind === 'snow'
  const count = hourCount * (snow ? 16 : 8)
  return (
    <div
      className={styles.field}
      data-kind={kind}
      data-animated={animated || undefined}
      aria-hidden
    >
      {Array.from({ length: count }, (_, i) => {
        const seed = snow ? i + 17 : i
        const phase = ((seed * 37 + 19) % 101) / 101
        const depth = ((seed * 13 + 3) % 11) / 10
        const duration = snow ? 12 - 4 * depth : 2.5 - depth
        return (
          <span
            key={i}
            className={styles.particle}
            style={
              {
                left: `${((i + (snow ? 0.25 : 0.75)) / count) * 100}%`,
                '--rest-y': `${phase * 100}%`,
                fontSize: `${(snow ? 0.8 : 0.55) + depth * 0.6}vh`,
                opacity: 0.24 + depth * 0.3,
                '--fall-time': `${duration}s`,
                '--fall-delay': `${-phase * duration}s`,
                '--sway-time': `${1.6 + depth}s`,
              } as CSSProperties
            }
          >
            <Icon
              name={snow ? 'snowflake' : 'droplet'}
              variant={variant}
              className={styles.glyph}
            />
          </span>
        )
      })}
    </div>
  )
})
