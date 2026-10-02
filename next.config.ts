import { networkInterfaces } from 'node:os'
import type { NextConfig } from 'next'

const lanDevOrigins = Object.values(networkInterfaces())
  .flatMap((addresses) => addresses ?? [])
  .filter(({ family, internal }) => family === 'IPv4' && !internal)
  .map(({ address }) => address)

const nextConfig: NextConfig = {
  allowedDevOrigins: ['weather-hud.localhost', ...lanDevOrigins],
}

export default nextConfig
