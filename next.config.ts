import { networkInterfaces } from 'node:os'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import type { NextConfig } from 'next'

const lanDevOrigins = Object.values(networkInterfaces())
  .flatMap((addresses) => addresses ?? [])
  .filter(({ family, internal }) => family === 'IPv4' && !internal)
  .map(({ address }) => address)

// The private shared panel is only used by the local development HUD.
const panelDist = resolve(process.env.DEV_PANEL_PATH ?? '../dev-panel', 'dist')
const hasDevPanel =
  process.env.NODE_ENV === 'development' &&
  existsSync(resolve(panelDist, 'index.js'))

const nextConfig: NextConfig = {
  env: { HUD_DEV_PANEL_AVAILABLE: hasDevPanel ? '1' : '0' },
  turbopack: {},
  webpack(config) {
    config.resolve.alias['@aaronmw/dev-panel$'] =
      hasDevPanel && resolve(panelDist, 'index.js')
    config.resolve.alias['@aaronmw/dev-panel/style.css$'] =
      hasDevPanel && resolve(panelDist, 'panel.css')
    return config
  },
  allowedDevOrigins: [
    ...(process.env.BOOTSTRAPPER_PREVIEW_HOST
      ? [process.env.BOOTSTRAPPER_PREVIEW_HOST]
      : []),
    'weather-hud.localhost',
    ...lanDevOrigins,
  ],
}

export default nextConfig
