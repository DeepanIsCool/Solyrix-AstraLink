/** 1500000n with 6 decimals is "1.5" */
export function formatUnits(units: bigint, decimals: number): string {
  const digits = units.toString().padStart(decimals + 1, '0')
  const whole = BigInt(digits.slice(0, -decimals)).toLocaleString('en-US')
  const fraction = digits.slice(-decimals).replace(/0+$/, '')
  return fraction ? `${whole}.${fraction}` : whole
}

/** The contract counts in an i128. The Stellar SDK wraps anything larger into another number, without an error. */
export const MAX_UNITS = 2n ** 127n - 1n

/** "1.5" with 6 decimals is 1500000n. Anything the token cannot hold gives a sentence that says why. */
export function parseUnits(text: string, decimals: number): bigint | string {
  const match = /^(\d+)(?:\.(\d+))?$/.exec(text.trim())
  const fraction = match?.[2] ?? ''
  const units = match && fraction.length <= decimals ? BigInt(match[1] + fraction.padEnd(decimals, '0')) : 0n
  if (units === 0n) return `Enter an amount above zero, with at most ${decimals} decimals.`
  if (units > MAX_UNITS) return 'This amount is too large for the contract.'
  return units
}

export function shorten(address: string): string {
  return `${address.slice(0, 6)}…${address.slice(-6)}`
}
