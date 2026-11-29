import type { Metadata } from 'next'
import { Lexend } from 'next/font/google'
import Script from 'next/script'
import './globals.css'

// Keep the panel CSS in the layout stylesheet across Fast Refresh updates.
if (process.env.HUD_DEV_PANEL_AVAILABLE === '1') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- This optional CSS must load synchronously with the layout.
  require('@aaronmw/dev-panel/style.css')
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- Load host sizing with the shared panel styles.
  require('./weather-dev-panel.css')
}

const lexend = Lexend({
  variable: '--font-body',
  subsets: ['latin'],
})

export const metadata: Metadata = {
  title: 'Weather HUD',
  description: 'Ambient weather display using Environment Canada data',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      data-theme="dark"
    >
      <head>
        <Script
          crossOrigin="anonymous"
          src="https://kit.fontawesome.com/44d855bf5c.js"
          strategy="afterInteractive"
        />
      </head>
      <body className={`${lexend.variable} font-semibold antialiased`}>
        {children}
      </body>
    </html>
  )
}
