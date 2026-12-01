import { memo } from 'react'
import { Icon } from './Icon'
import type { IconVariant } from './Icon/types'
import styles from './PrecipitationScene.module.css'

interface Props {
  kind: 'rain' | 'snow'
  animated: boolean
  hourCount: number
  variant: IconVariant
}

export const PrecipitationScene = memo(function PrecipitationScene({
  kind,
  animated,
  hourCount,
  variant,
}: Props) {
  const snow = kind === 'snow'
  // Each band covers half the sky. Two visible bands keep the density at
  // 16 flakes or 8 drops per hour. The third wraps in from above.
  const count = hourCount * (snow ? 8 : 4)
  // A repeatable shuffle keeps flakes stable across HUD updates and tile seams.
  let snowSeed = 928
  function nextSnowSample() {
    snowSeed = (snowSeed * 48271) % 2147483647
    return snowSeed / 2147483647
  }
  const glyphs = Array.from({ length: count }, (_, i) => {
    const seed = snow ? i + 17 : i
    const depth = ((seed * 13 + 3) % 11) / 10
    const size = snow
      ? (0.8 + nextSnowSample() * (2.8 - 0.8)).toFixed(1)
      : 0.55 + depth * 0.6
    const blurred = snow && nextSnowSample() < 0.25
    const top = `${3 + ((seed * 37 + 19) % 94)}%`
    return (
      <Icon
        key={i}
        name={snow ? 'snowflake' : 'droplet'}
        variant={variant}
        className={styles.particle}
        style={{
          left: `${((i + (snow ? 0.25 : 0.75)) / count) * 100}%`,
          top: snow ? `min(${top}, calc(100% - 1.3em))` : top,
          fontSize: `${size}vh`,
          filter: blurred ? 'blur(0.08em)' : undefined,
          opacity: 0.24 + depth * 0.3,
        }}
      />
    )
  })
  return (
    <div
      className={styles.field}
      data-kind={kind}
      data-animated={animated || undefined}
      aria-hidden
    >
      <div className={styles.sheet}>
        {[0, 1, 2].map((band) => (
          <div
            key={band}
            className={styles.band}
          >
            {glyphs}
          </div>
        ))}
      </div>
    </div>
  )
})
