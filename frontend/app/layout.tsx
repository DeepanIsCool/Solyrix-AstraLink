import type { Metadata } from 'next'
import { Archivo, Besley } from 'next/font/google'
import { CONTRACT_VERSION } from '@/lib/deployment'
import './globals.css'

const besley = Besley({ subsets: ['latin'], variable: '--font-besley', display: 'swap' })
const archivo = Archivo({ subsets: ['latin'], variable: '--font-archivo', display: 'swap' })

const title = 'AstraLink: a token that checks both sides before it moves'
const where =
  (CONTRACT_VERSION as number) < 2
    ? 'A prototype on Stellar. Testnet still holds its first version.'
    : 'A prototype on Stellar testnet.'
const description = `${where} Fill in a transfer slip on sample identities and see whether the contract’s eleven checks let it through. No wallet needed.`

export const metadata: Metadata = {
  metadataBase: new URL('https://astralink.deepansadhukhan.com'),
  title: { default: title, template: '%s | AstraLink' },
  description,
  openGraph: {
    type: 'website',
    url: '/',
    siteName: 'AstraLink',
    title,
    description,
    images: [{ url: '/og.png', width: 1200, height: 630, alt: 'A sample transfer slip, returned at check 7 of 11' }],
  },
  twitter: { card: 'summary_large_image', title, description, images: ['/og.png'] },
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${besley.variable} ${archivo.variable}`}>
      <body>
        {/* A stamp lands from twice its size, which must not widen the page on a phone */}
        <div className="overflow-x-clip">{children}</div>
      </body>
    </html>
  )
}
