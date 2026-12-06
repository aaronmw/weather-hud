'use client'

import {
  type CSSProperties,
  type ReactNode,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { HudFrameClock } from '@/lib/hud-frame-clock'
import { twJoin } from 'tailwind-merge'

const DEFAULT_SCALE_TO = 0.95
const DEFAULT_CROSSING_DURATION_MS = 60_000

interface PreventBurnInProps {
  clock: HudFrameClock
  children: ReactNode
  enabled?: boolean
  scaleTo?: number
  speedPxPerSecond?: number
  crossingDurationMs?: number
  className?: string
}

interface Position {
  x: number
  y: number
}

function randomDirection(): Position {
  return {
    x: Math.random() < 0.5 ? -1 : 1,
    y: Math.random() < 0.5 ? -1 : 1,
  }
}

export function PreventBurnIn({
  clock,
  children,
  enabled = true,
  scaleTo = DEFAULT_SCALE_TO,
  speedPxPerSecond,
  crossingDurationMs = DEFAULT_CROSSING_DURATION_MS,
  className,
}: PreventBurnInProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const surfaceRef = useRef<HTMLDivElement | null>(null)
  const [direction] = useState(randomDirection)
  // Each axis starts at the centre, a quarter of the way through a round trip.
  const phaseRef = useRef<Position>({ x: 0.25, y: 0.25 })

  useLayoutEffect(() => {
    const container = containerRef.current
    const surface = surfaceRef.current
    if (!container || !surface) return

    const phase = phaseRef.current
    if (!enabled || clock.mode === 'static') {
      phase.x = 0.25
      phase.y = 0.25
    }

    let maxX = 0
    let maxY = 0
    let previousRightBleed = -1

    function advance(axis: keyof Position, limit: number, deltaMs: number) {
      if (limit === 0) return 0
      const cycles =
        speedPxPerSecond === undefined
          ? deltaMs / (2 * crossingDurationMs)
          : (deltaMs * speedPxPerSecond) / (4000 * limit)
      phase[axis] = (phase[axis] + cycles) % 1
      // Reflect at both edges, including travel left over after a slow frame.
      return direction[axis] * limit * (1 - 4 * Math.abs(phase[axis] - 0.5))
    }

    const paint = (deltaMs: number) => {
      const x = advance('x', maxX, deltaMs)
      const y = advance('y', maxY, deltaMs)
      surface.style.setProperty('translate', `${x}px ${y}px`)
      const rightBleed = Math.round((maxX - x) / scaleTo)
      if (rightBleed !== previousRightBleed) {
        surface.style.setProperty('--burn-in-right-bleed', `${rightBleed}px`)
        previousRightBleed = rightBleed
      }
    }

    const measureBounds = () => {
      const rect = container.getBoundingClientRect()
      maxX = Math.max(0, (rect.width - surface.offsetWidth * scaleTo) / 2)
      maxY = Math.max(0, (rect.height - surface.offsetHeight * scaleTo) / 2)
      paint(0)
    }

    measureBounds()
    const resizeObserver = new ResizeObserver(measureBounds)
    resizeObserver.observe(container)
    resizeObserver.observe(surface)
    window.addEventListener('resize', measureBounds)

    const stopMeasuring = () => {
      resizeObserver.disconnect()
      window.removeEventListener('resize', measureBounds)
    }
    if (!enabled || clock.mode !== 'playing') return stopMeasuring
    const unsubscribe = clock.subscribe((_, deltaMs) => paint(deltaMs))
    return () => {
      unsubscribe()
      stopMeasuring()
    }
  }, [clock, crossingDurationMs, direction, enabled, scaleTo, speedPxPerSecond])

  return (
    <div
      ref={containerRef}
      className={twJoin('relative overflow-visible', className)}
    >
      <div
        ref={surfaceRef}
        className="h-full w-full"
        style={
          {
            scale: scaleTo,
            // At either travel limit, one edge must cover the entire scale gap.
            // Express that distance in the surface's own (unscaled) coordinates.
            '--burn-in-bleed': scaleTo > 0 ? Math.max(0, 1 / scaleTo - 1) : 0,
            translate: '0px 0px',
            transformOrigin: 'center',
            willChange:
              enabled && clock.mode === 'playing' ? 'translate' : undefined,
          } as CSSProperties
        }
      >
        {children}
      </div>
    </div>
  )
}
