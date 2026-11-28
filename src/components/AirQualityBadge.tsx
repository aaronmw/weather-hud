import { Icon } from './Icon'
import type { IconVariant } from './Icon/types'
import { twJoin } from 'tailwind-merge'
function getAqiCategory(usAqi: number): string {
  if (usAqi <= 100) return 'moderate'
  if (usAqi <= 150) return 'unhealthy for sensitive groups'
  if (usAqi <= 200) return 'unhealthy'
  if (usAqi <= 300) return 'very unhealthy'
  return 'hazardous'
}

function getAqiBackgroundClass(usAqi: number): string {
  if (usAqi <= 100) return 'bg-[#795500]'
  if (usAqi <= 150) return 'bg-[#8a3f00]'
  if (usAqi <= 200) return 'bg-[#760000]'
  if (usAqi <= 300) return 'bg-[#4d225c]'
  return 'bg-[#4b1928]'
}

export function AirQualityBadge({
  value,
  iconVariant,
}: {
  value: number
  iconVariant: IconVariant
}) {
  return (
    <span
      role="img"
      aria-label={`US AQI ${value}, ${getAqiCategory(value)}`}
      className={twJoin(
        'inline-flex items-center gap-[0.3em] rounded-full px-[0.5em] py-[0.15em] text-white',
        getAqiBackgroundClass(value),
      )}
    >
      <Icon
        name="smog"
        variant={iconVariant}
        aria-hidden
      />
      {value}
    </span>
  )
}
