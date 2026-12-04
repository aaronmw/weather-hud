import { Icon } from '@/components/Icon'
import type { ComponentProps } from 'react'

const launcherClass =
  'border-foreground/30 bg-background/80 fixed right-2 bottom-2 z-50 grid size-10 cursor-pointer list-none place-items-center rounded-full border opacity-60 hover:opacity-100 [&::-webkit-details-marker]:hidden'

export function WeatherPanelLauncher(
  props: { summary: true } | ComponentProps<'button'>,
) {
  const gear = (
    <Icon
      name="gear"
      className="grid place-items-center text-sm/none"
    />
  )
  if ('summary' in props) {
    return (
      <summary
        className={launcherClass}
        aria-label="Animation settings"
        title="Animation settings"
      >
        {gear}
      </summary>
    )
  }
  return (
    <button
      {...props}
      className={launcherClass}
    >
      {gear}
    </button>
  )
}
