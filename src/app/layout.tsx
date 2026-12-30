import type { Metadata } from 'next'
import type { ReactNode } from 'react'

import { Providers } from '@/modules/kid/components'

import './globals.css'

export const metadata: Metadata = { title: 'Kai Next.js starter' }

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="bar">
          <span className="logo" aria-hidden />
          Your app
        </header>
        <main>
          <Providers>{children}</Providers>
        </main>
      </body>
    </html>
  )
}
