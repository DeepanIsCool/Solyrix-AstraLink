/** The governor actions of the token contract, as the web app writes and reads them */
import { Address, nativeToScVal, xdr } from '@stellar/stellar-sdk'
import { DECIMALS } from './deployment.ts'
import { formatUnits, shorten } from './format.ts'

export const STATUSES = ['Unverified', 'KYCPending', 'Accredited', 'Institutional', 'Qualified', 'Restricted'] as const
export const JURISDICTIONS = ['US', 'SG', 'EU', 'UAE'] as const
export type Status = (typeof STATUSES)[number]
export type Jurisdiction = (typeof JURISDICTIONS)[number]

export interface ComplianceRecord {
  /** Read by the contract only when no identity contract is set */
  identityFlag: boolean
  status: Status
  jurisdictions: Jurisdiction[]
  /** Unix seconds, 0 for no expiry */
  accreditationExpiry: number
}

export type GovAction =
  | { type: 'Mint' | 'Burn'; address: string; amount: bigint }
  | { type: 'SetFrozen'; address: string; frozen: boolean }
  | { type: 'SetRecord'; address: string; record: ComplianceRecord }
  | { type: 'SetIdentityContract' | 'SetYieldToken'; address: string }
  | { type: 'SetTradingHalted'; halted: boolean }

const symbol = (name: string) => xdr.ScVal.scvSymbol(name)
const bool = (value: boolean) => xdr.ScVal.scvBool(value)
const address = (value: string) => new Address(value).toScVal()
const unit = (name: string) => xdr.ScVal.scvVec([symbol(name)])

/** Soroban writes a struct as a map with its keys in alphabetical order */
function recordToScVal(record: ComplianceRecord): xdr.ScVal {
  const entry = (key: string, val: xdr.ScVal) => new xdr.ScMapEntry({ key: symbol(key), val })
  return xdr.ScVal.scvMap([
    entry('accreditation_expiry', nativeToScVal(BigInt(record.accreditationExpiry), { type: 'u64' })),
    entry('investor_status', unit(record.status)),
    entry('jurisdictions', xdr.ScVal.scvVec(record.jurisdictions.map(unit))),
    entry('kyc_verified', bool(record.identityFlag)),
  ])
}

function values(action: GovAction): xdr.ScVal[] {
  switch (action.type) {
    case 'Mint':
    case 'Burn':
      return [address(action.address), nativeToScVal(action.amount, { type: 'i128' })]
    case 'SetFrozen':
      return [address(action.address), bool(action.frozen)]
    case 'SetRecord':
      return [address(action.address), recordToScVal(action.record)]
    case 'SetIdentityContract':
    case 'SetYieldToken':
      return [address(action.address)]
    case 'SetTradingHalted':
      return [bool(action.halted)]
  }
}

export function actionToScVal(action: GovAction): xdr.ScVal {
  return xdr.ScVal.scvVec([symbol(action.type), ...values(action)])
}

/** A compliance record as `scValToNative` returns it, from either contract version */
export function parseRecord(raw: Record<string, unknown>): ComplianceRecord {
  return {
    identityFlag: raw.kyc_verified as boolean,
    status: (raw.investor_status as [Status])[0],
    jurisdictions: (raw.jurisdictions as [Jurisdiction][]).map(([name]) => name),
    accreditationExpiry: Number(raw.accreditation_expiry),
  }
}

/** An action as `scValToNative` returns it: the name, then its values */
export function parseAction(raw: unknown[]): GovAction {
  const [type, first, second] = raw as [GovAction['type'], unknown, unknown]
  switch (type) {
    case 'Mint':
    case 'Burn':
      return { type, address: first as string, amount: second as bigint }
    case 'SetFrozen':
      return { type, address: first as string, frozen: second as boolean }
    case 'SetRecord':
      return { type, address: first as string, record: parseRecord(second as Record<string, unknown>) }
    case 'SetIdentityContract':
    case 'SetYieldToken':
      return { type, address: first as string }
    case 'SetTradingHalted':
      return { type, halted: first as boolean }
  }
}

export function describeAction(action: GovAction): string {
  switch (action.type) {
    case 'Mint':
      return `Create ${formatUnits(action.amount, DECIMALS)} tokens for ${shorten(action.address)}`
    case 'Burn':
      return `Destroy ${formatUnits(action.amount, DECIMALS)} tokens held by ${shorten(action.address)}`
    case 'SetFrozen':
      return `${action.frozen ? 'Freeze' : 'Unfreeze'} ${shorten(action.address)}`
    case 'SetRecord':
      return `Write the record of ${shorten(action.address)}: ${action.record.status}, ${action.record.jurisdictions.join(' and ') || 'no jurisdiction'}`
    case 'SetIdentityContract':
      return `Use ${shorten(action.address)} as the identity contract`
    case 'SetYieldToken':
      return `Pay yield in ${shorten(action.address)}`
    case 'SetTradingHalted':
      return action.halted ? 'Halt every transfer' : 'Reopen transfers'
  }
}
