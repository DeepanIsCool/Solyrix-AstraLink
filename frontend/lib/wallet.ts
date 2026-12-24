'use client'

import { getAddress, getNetworkDetails, isAllowed, isConnected, requestAccess, signTransaction } from '@stellar/freighter-api'
import { create } from 'zustand'
import { NETWORK_PASSPHRASE, signingEnabled } from './deployment'
import { explain } from './errors'
import { signAndSend } from './submit'
import type { TokenCall } from './contract'

interface Wallet {
  address: string | null
  /** Why connecting did not work, in a sentence */
  problem: string | null
  connect(): Promise<void>
  /** Pick up a wallet this site was already allowed to see. Never opens a window. */
  resume(): Promise<void>
  disconnect(): void
}

export const useWallet = create<Wallet>((set) => ({
  address: null,
  problem: null,

  connect: async () => {
    set({ problem: null })
    // Freighter answers with an object. The first version tested the object itself, which is always true.
    if (!(await isConnected()).isConnected) {
      set({ problem: 'Freighter is not installed in this browser.' })
      return
    }
    const { address, error } = await requestAccess()
    if (error || !address) {
      set({ problem: 'Freighter did not share an address.' })
      return
    }
    const network = await getNetworkDetails()
    set({
      address,
      problem: network.networkPassphrase === NETWORK_PASSPHRASE ? null : 'Freighter is on another network. Switch it to testnet.',
    })
  },

  resume: async () => {
    if (!(await isConnected()).isConnected || !(await isAllowed()).isAllowed) return
    const { address } = await getAddress()
    if (address) set({ address })
  },

  disconnect: () => set({ address: null, problem: null }),
}))

/** Build, sign and send one call. Resolves once testnet has written it to a ledger. */
export async function submitCall(signer: string, call: TokenCall): Promise<{ hash: string }> {
  const { ContractRefusal, getResult, prepare, sendSigned } = await import('./contract')
  try {
    return await signAndSend(await prepare(signer, call), {
      signingEnabled,
      sign: async (xdr) => {
        const { signedTxXdr, error } = await signTransaction(xdr, {
          networkPassphrase: NETWORK_PASSPHRASE,
          address: signer,
        })
        return error ? null : signedTxXdr
      },
      send: sendSigned,
      get: getResult,
      wait: () => new Promise((resolve) => setTimeout(resolve, 2000)),
    })
  } catch (error) {
    if (error instanceof ContractRefusal) throw new Error(explain(error.code) ?? error.message)
    throw error
  }
}
