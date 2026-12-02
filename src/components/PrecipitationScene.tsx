import { memo } from 'react'
import { Icon } from './Icon'
import type { IconVariant } from './Icon/types'
import styles from './PrecipitationScene.module.css'

type Props =
  | { kind: 'snow'; animated: boolean }
  | { kind: 'rain'; animated: boolean; hourCount: number; variant: IconVariant }

function rainBands(hourCount: number, variant: IconVariant) {
  const count = hourCount * 4
  const drops = Array.from({ length: count }, (_, i) => {
    const depth = ((i * 13 + 3) % 11) / 10
    return (
      <Icon
        key={i}
        name="droplet"
        variant={variant}
        className={styles.particle}
        style={{
          left: `${((i + 0.75) / count) * 100}%`,
          top: `${3 + ((i * 37 + 19) % 94)}%`,
          fontSize: `${0.55 + depth * 0.6}vh`,
          opacity: 0.24 + depth * 0.3,
        }}
      />
    )
  })
  return [0, 1, 2].map((band) => (
    <div
      key={band}
      className={styles.band}
    >
      {drops}
    </div>
  ))
}

export const PrecipitationScene = memo(function PrecipitationScene(props: Props) {
  return (
    <div
      className={styles.field}
      data-kind={props.kind}
      data-animated={props.animated || undefined}
      aria-hidden
    >
      <div className={styles.sheet}>
        {props.kind === 'rain' && rainBands(props.hourCount, props.variant)}
      </div>
    </div>
  )
})
