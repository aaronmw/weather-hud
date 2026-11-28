import { homedir, networkInterfaces } from 'node:os'
import { existsSync } from 'node:fs'
import { createRequire } from 'node:module'
import { resolve } from 'node:path'
import type { NextConfig } from 'next'

const lanDevOrigins = Object.values(networkInterfaces())
  .flatMap((addresses) => addresses ?? [])
  .filter(({ family, internal }) => family === 'IPv4' && !internal)
  .map(({ address }) => address)

const development = process.env.NODE_ENV === 'development'
const panelCheckouts = process.env.DEV_PANEL_PATH
  ? [process.env.DEV_PANEL_PATH]
  : ['../dev-panel', resolve(homedir(), 'Projects/dev-panel')]
const panelSource =
  development && !process.env.CI
    ? panelCheckouts
        .map((checkout) => resolve(checkout, 'src'))
        .find((src) =>
          ['index.ts', 'panel.css'].every((file) =>
            existsSync(resolve(src, file)),
          ),
        )
    : undefined

function installedPanelAvailable() {
  try {
    createRequire(resolve('package.json')).resolve(
      '@aaronmw/dev-panel/style.css',
    )
    return true
  } catch {
    return false
  }
}

const hasPanel = Boolean(panelSource) || installedPanelAvailable()

const nextConfig: NextConfig = {
  env: { HUD_DEV_PANEL_AVAILABLE: development && hasPanel ? '1' : '0' },
  transpilePackages: panelSource ? ['@aaronmw/dev-panel'] : undefined,
  turbopack: {},
  webpack(config) {
    if (panelSource) {
      config.resolve.alias['@aaronmw/dev-panel$'] = resolve(
        panelSource,
        'index.ts',
      )
      config.resolve.alias['@aaronmw/dev-panel/style.css$'] = resolve(
        panelSource,
        'panel.css',
      )
      // The panel's TypeScript modules use NodeNext .js import specifiers.
      config.module.rules.push({
        include: panelSource,
        test: /\.ts$/,
        resolve: { extensionAlias: { '.js': ['.js', '.ts'] } },
      })
    } else if (!hasPanel) {
      config.resolve.alias['@aaronmw/dev-panel$'] = false
      config.resolve.alias['@aaronmw/dev-panel/style.css$'] = false
    }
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
