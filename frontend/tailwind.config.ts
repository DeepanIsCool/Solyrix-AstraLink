import type { Config } from 'tailwindcss'
import { fontFamily } from 'tailwindcss/defaultTheme'

/**
 * The site looks like a share transfer slip: ink and rubber stamps on tinted safety
 * paper. Every text colour is at least 4.6:1 on both grounds.
 */
const config: Config = {
  content: ['./components/**/*.{ts,tsx}', './app/**/*.{ts,tsx}'],
  theme: {
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      white: '#FFFFFF',
      paper: '#D9E6DF', // page ground
      sheet: '#F9FCFA', // forms and tables
      ink: '#0E3B32', // text and buttons
      quiet: '#4C6A60', // secondary text
      control: '#5F8174', // outlines of inputs
      line: '#A9C2B7', // rules between rows, decoration only
      stamp: '#4A3A8C', // passed
      cancel: '#A81C2B', // returned
    },
    extend: {
      fontFamily: {
        sans: ['var(--font-archivo)', ...fontFamily.sans],
        serif: ['var(--font-besley)', ...fontFamily.serif],
        mark: ['Barbra', 'var(--font-besley)', ...fontFamily.serif],
      },
      fontSize: {
        small: ['0.9375rem', { lineHeight: '1.5' }],
        base: ['1.0625rem', { lineHeight: '1.6' }],
        lead: ['1.1875rem', { lineHeight: '1.55' }],
        title: ['1.375rem', { lineHeight: '1.3' }],
        section: ['clamp(1.625rem, 1.3rem + 1.4vw, 2.25rem)', { lineHeight: '1.15' }],
        display: ['clamp(2.125rem, 1.3rem + 3.4vw, 3.75rem)', { lineHeight: '1.05' }],
      },
      maxWidth: { page: '74rem', text: '40rem' },
    },
  },
  plugins: [],
}

export default config
