import { useLayoutEffect, useMemo, useState, useSyncExternalStore } from 'react'

const reducedMotionQuery = '(prefers-reduced-motion: reduce)'

function subscribeToPlayback(notify: () => void) {
  const motion = window.matchMedia(reducedMotionQuery)
  motion.addEventListener('change', notify)
  document.addEventListener('visibilitychange', notify)
  return () => {
    motion.removeEventListener('change', notify)
    document.removeEventListener('visibilitychange', notify)
  }
}

function playback() {
  if (window.matchMedia(reducedMotionQuery).matches) return 'static'
  return document.hidden ? 'paused' : 'playing'
}

const staticPlayback = () => 'static' as const
type DrawFrame = (timeMs: number, deltaMs: number) => void

function createFrameClock() {
  const listeners = new Set<DrawFrame>()
  let timer: number | undefined
  let frameRate = 0
  let elapsed = 0

  function stop() {
    window.clearInterval(timer)
    timer = undefined
  }

  function start() {
    if (timer !== undefined || frameRate === 0 || !listeners.size) return
    let previous = performance.now()
    timer = window.setInterval(() => {
      const now = performance.now()
      const delta = now - previous
      previous = now
      elapsed += delta
      for (const draw of listeners) draw(elapsed, delta)
    }, 1000 / frameRate)
  }

  function configure(fps: number, mode: ReturnType<typeof playback>) {
    stop()
    frameRate = mode === 'playing' ? fps : 0
    if (mode === 'static') {
      elapsed = 0
      for (const draw of listeners) draw(0, 0)
    }
    start()
  }

  function subscribe(draw: DrawFrame) {
    listeners.add(draw)
    draw(elapsed, 0)
    start()
    return () => {
      listeners.delete(draw)
      if (!listeners.size) stop()
    }
  }
  return { configure, subscribe, stop }
}

export function useHudFrameClock(fps: number) {
  const visibility = useSyncExternalStore(
    subscribeToPlayback,
    playback,
    staticPlayback,
  )
  const mode = fps === 0 ? 'static' : visibility
  const [clock] = useState(createFrameClock)
  useLayoutEffect(() => {
    clock.configure(fps, mode)
    return clock.stop
  }, [clock, fps, mode])
  return useMemo(() => ({ mode, subscribe: clock.subscribe }), [clock, mode])
}

export type HudFrameClock = ReturnType<typeof useHudFrameClock>
