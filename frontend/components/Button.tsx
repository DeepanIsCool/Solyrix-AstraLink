import type { ButtonHTMLAttributes } from 'react'

export function Button({
  quiet = false,
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { quiet?: boolean }) {
  const look = quiet
    ? 'border border-ink bg-transparent text-ink hover:bg-white'
    : 'border border-ink bg-ink text-sheet hover:bg-[#0A2C25]'
  return (
    <button
      type="button"
      className={`min-h-11 px-5 py-2 font-semibold disabled:cursor-not-allowed disabled:border-control disabled:bg-transparent disabled:text-quiet ${look} ${className}`}
      {...props}
    />
  )
}
