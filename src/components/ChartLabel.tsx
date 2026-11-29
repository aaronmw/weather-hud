import type { ComponentProps, ReactNode } from 'react'
import { twJoin } from 'tailwind-merge'
import styles from './TemperatureCurveChart.module.css'

export function ChartLabel({
  badge,
  circle,
  className,
  children,
  ...props
}: ComponentProps<'span'> & { circle: boolean; badge?: ReactNode }) {
  return (
    <span
      className={twJoin(className, circle && styles.circle)}
      {...props}
    >
      <span className={styles.labelInk}>{children}</span>
      {badge}
    </span>
  )
}
