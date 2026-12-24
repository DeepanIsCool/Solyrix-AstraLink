/**
 * Everything the site reads from testnet, and the transactions it can prepare.
 *
 * Reading needs no wallet: a call is simulated by the public RPC server and nothing
 * is written. This file pulls in the Stellar SDK, so the walk-through loads it only
 * when its testnet panel comes into view.
 */
import {
  Account,
  Address,
  Contract,
  nativeToScVal,
  rpc,
  scValToNative,
  StrKey,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk'
import { actionToScVal, parseAction, parseRecord, type ComplianceRecord, type GovAction } from './actions.ts'
import {
  CONTRACT_VERSION,
  DECIMALS,
  IDENTITY_CONTRACT_ID,
  NETWORK_PASSPHRASE,
  RPC_URL,
  TOKEN_CONTRACT_ID,
  type TestnetState,
} from './deployment.ts'
import { contractErrorCode } from './errors.ts'
import { formatUnits } from './format.ts'

export const server = new rpc.Server(RPC_URL)

const address = (value: string) => new Address(value).toScVal()

export function isAddress(value: string): boolean {
  return StrKey.isValidEd25519PublicKey(value) || StrKey.isValidContract(value)
}

export type CallResult = { ok: true; value: unknown } | { ok: false; code: number | null }

/** Run a call without signing or sending it. The account only has to be a valid address. */
async function simulate(contractId: string, method: string, ...args: xdr.ScVal[]): Promise<CallResult> {
  const nobody = new Account(StrKey.encodeEd25519PublicKey(Buffer.alloc(32)), '0')
  const tx = new TransactionBuilder(nobody, { fee: '100', networkPassphrase: NETWORK_PASSPHRASE })
    .addOperation(new Contract(contractId).call(method, ...args))
    .setTimeout(30)
    .build()
  const result = await server.simulateTransaction(tx)
  if (rpc.Api.isSimulationError(result)) return { ok: false, code: contractErrorCode(result.error) }
  return { ok: true, value: result.result ? scValToNative(result.result.retval) : undefined }
}

/** A view that always has an answer. Anything else means testnet is not reachable or was reset. */
async function view<T>(contractId: string, method: string, ...args: xdr.ScVal[]): Promise<T> {
  const result = await simulate(contractId, method, ...args)
  if (!result.ok) throw new Error(`${method} did not answer`)
  return result.value as T
}

/**
 * The token's state, read from its storage. The first version has no view for its
 * governors, and both versions keep them under the same keys.
 */
export async function readTestnet(): Promise<TestnetState> {
  const keys = ['name', 'symbol', 'supply', 'govs', 'prop_cnt', 'restrict']
  const { entries } = await server.getLedgerEntries(
    ...keys.map((name) =>
      xdr.LedgerKey.contractData(
        new xdr.LedgerKeyContractData({
          contract: new Address(TOKEN_CONTRACT_ID).toScAddress(),
          key: xdr.ScVal.scvSymbol(name),
          durability: xdr.ContractDataDurability.persistent(),
        })
      )
    )
  )
  const stored = new Map(
    entries.map((entry) => {
      const data = entry.val.contractData()
      return [data.key().sym().toString(), scValToNative(data.val())]
    })
  )
  if (stored.size !== keys.length) throw new Error('The token is not on testnet')
  return {
    name: stored.get('name'),
    symbol: stored.get('symbol'),
    supply: formatUnits(stored.get('supply'), DECIMALS),
    governors: stored.get('govs').addresses,
    proposals: Number(stored.get('prop_cnt')),
    identityContract: stored.get('restrict').identity_contract ?? null,
  }
}

export interface AccountState {
  balance: bigint
  record: ComplianceRecord | null
  frozen: boolean
  identityToken: boolean
  pendingYield: bigint
}

export async function readAccount(account: string): Promise<AccountState> {
  const who = address(account)
  const [balance, record, frozen, identityToken, pendingYield] = await Promise.all([
    view<bigint>(TOKEN_CONTRACT_ID, 'balance', who),
    simulate(TOKEN_CONTRACT_ID, 'get_kyc_status', who),
    view<boolean>(TOKEN_CONTRACT_ID, 'is_frozen', who),
    view<boolean>(IDENTITY_CONTRACT_ID, 'has_sbt', who),
    view<bigint>(TOKEN_CONTRACT_ID, 'pending_yield', who),
  ])
  return {
    balance,
    record: record.ok ? parseRecord(record.value as Record<string, unknown>) : null,
    frozen,
    identityToken,
    pendingYield,
  }
}

/** Ask the deployed token whether it would accept a transfer. Nothing moves. */
export function dryRunTransfer(from: string, to: string, amount: bigint): Promise<CallResult> {
  return simulate(TOKEN_CONTRACT_ID, 'transfer', address(from), address(to), nativeToScVal(amount, { type: 'i128' }))
}

export interface Proposal {
  id: number
  action: GovAction
  approvals: string[]
  executed: boolean
  /** Past its last ledger without a second approval */
  expired: boolean
}

/** The latest proposals, newest first. Version 2 only: the first version stored them differently. */
export async function readProposals(limit = 20): Promise<Proposal[]> {
  if ((CONTRACT_VERSION as number) < 2) return []
  const [count, { sequence }] = await Promise.all([
    view<number>(TOKEN_CONTRACT_ID, 'proposal_count'),
    server.getLatestLedger(),
  ])
  const ids = Array.from({ length: Math.min(count, limit) }, (_, i) => count - 1 - i)
  return Promise.all(
    ids.map(async (id) => {
      const raw = await view<{ action: unknown[]; approvals: string[]; executed: boolean; expiry: bigint }>(
        TOKEN_CONTRACT_ID,
        'get_proposal',
        xdr.ScVal.scvU32(id)
      )
      return {
        id,
        action: parseAction(raw.action),
        approvals: raw.approvals,
        executed: raw.executed,
        expired: !raw.executed && sequence > Number(raw.expiry),
      }
    })
  )
}

/** The calls a wallet can sign. Names and argument types follow contracts/rwa-token/src/lib.rs. */
export type TokenCall =
  | { method: 'transfer'; from: string; to: string; amount: bigint }
  | { method: 'claim_yield'; user: string }
  | { method: 'deposit_yield'; governor: string; amount: bigint }
  | { method: 'propose'; proposer: string; action: GovAction; expiryLedgers: number }
  | { method: 'approve_proposal'; governor: string; id: number }

export function callArguments(call: TokenCall): xdr.ScVal[] {
  switch (call.method) {
    case 'transfer':
      return [address(call.from), address(call.to), nativeToScVal(call.amount, { type: 'i128' })]
    case 'claim_yield':
      return [address(call.user)]
    case 'deposit_yield':
      return [address(call.governor), nativeToScVal(call.amount, { type: 'i128' })]
    case 'propose':
      return [address(call.proposer), actionToScVal(call.action), xdr.ScVal.scvU32(call.expiryLedgers)]
    case 'approve_proposal':
      return [address(call.governor), xdr.ScVal.scvU32(call.id)]
  }
}

export class ContractRefusal extends Error {
  readonly code: number
  constructor(code: number) {
    super(`The contract refused the call with error ${code}`)
    this.code = code
  }
}

/** Build a call for `signer`, with the fee and footprint testnet asks for. Not yet signed. */
export async function prepare(signer: string, call: TokenCall): Promise<string> {
  const tx = new TransactionBuilder(await server.getAccount(signer), {
    fee: '100',
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(new Contract(TOKEN_CONTRACT_ID).call(call.method, ...callArguments(call)))
    .setTimeout(120)
    .build()
  const simulated = await server.simulateTransaction(tx)
  if (rpc.Api.isSimulationError(simulated)) {
    const code = contractErrorCode(simulated.error)
    throw code === null ? new Error('Testnet could not run this call.') : new ContractRefusal(code)
  }
  return rpc.assembleTransaction(tx, simulated).build().toXDR()
}

export const sendSigned = (signedXdr: string) =>
  server.sendTransaction(TransactionBuilder.fromXDR(signedXdr, NETWORK_PASSPHRASE))

export const getResult = (hash: string) => server.getTransaction(hash)
